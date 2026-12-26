import { and, asc, count, desc, eq, gt, gte, isNotNull, isNull, lte } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/client";
import { heats, liningMeasurements, linings } from "@/db/schema";
import { energyByLiningAge, liningOutlook } from "@/domain/lining";
import { isIsoDate, localDate } from "@/domain/time";
import type { Actor } from "../context";
import { requirePerm } from "../context";
import { audit } from "../audit";
import { conflict, notFound, validation } from "../errors";
import { newId } from "../ids";
import { requireFurnace } from "./common";

type Lining = typeof linings.$inferSelect;
const day = z.string().refine(isIsoDate, "Choose a date.");

/** Tapped heats on a lining up to a day. The app counts them, so nobody has to keep a tally. */
async function heatsOn(db: Pick<DB, "select">, l: Pick<Lining, "factoryId" | "furnaceId" | "installedOn" | "retiredOn" | "heatsBefore">, upTo?: string) {
  const end = upTo && (!l.retiredOn || upTo < l.retiredOn) ? upTo : l.retiredOn;
  const [r] = await db
    .select({ n: count() })
    .from(heats)
    .where(and(eq(heats.factoryId, l.factoryId), eq(heats.furnaceId, l.furnaceId), isNotNull(heats.tapAt), gte(heats.dayDate, l.installedOn), end ? lte(heats.dayDate, end) : undefined));
  return l.heatsBefore + r.n;
}

export async function liningOverview(db: DB, actor: Actor) {
  requirePerm(actor, "view");
  const f = actor.factory;
  const all = await db.select().from(linings).where(eq(linings.factoryId, f.id)).orderBy(desc(linings.installedOn), desc(linings.createdAt));
  const active = all.find((l) => !l.retiredOn) ?? null;
  const history = await Promise.all(all.filter((l) => l.retiredOn).map(async (l) => ({ ...l, heats: await heatsOn(db, l) })));
  if (!active) return { active: null, history };
  const [checks, heatsNow, rows] = await Promise.all([
    db.select().from(liningMeasurements).where(eq(liningMeasurements.liningId, active.id)).orderBy(asc(liningMeasurements.day)),
    heatsOn(db, active),
    db
      .select({ meterKwh: heats.meterKwh, holdingKwh: heats.holdingKwh, pouredKg: heats.pouredKg, coldStart: heats.coldStart })
      .from(heats)
      .where(and(eq(heats.factoryId, f.id), eq(heats.furnaceId, active.furnaceId), isNotNull(heats.tapAt), gte(heats.dayDate, active.installedOn)))
      .orderBy(asc(heats.startAt)),
  ]);
  return { active: { lining: active, checks, heatsNow, outlook: liningOutlook(active, checks, heatsNow), energy: energyByLiningAge(rows, 25, active.heatsBefore + 1) }, history };
}

const startSchema = z
  .object({
    name: z.string().trim().min(1, "Name the lining.").max(60),
    material: z.string().trim().max(80),
    installedOn: day,
    installedMm: z.number().positive("Enter the thickness when new.").max(1000),
    limitMm: z.number().positive().max(1000).nullable(),
    limitSource: z.string().trim().max(200),
    plannedHeats: z.number().int().min(1, "Planned life must be at least one heat.").max(5000),
    heatsBefore: z.number().int().min(0).max(5000),
  })
  .refine((v) => v.limitMm === null || v.limitMm < v.installedMm, { message: "The minimum thickness must be less than the new thickness." })
  .refine((v) => v.limitMm === null || v.limitSource.length >= 3, { message: "Say who gave the minimum thickness, for example the furnace maker's manual." });

export async function startLining(db: DB, actor: Actor, raw: unknown) {
  requirePerm(actor, "lining.manage");
  const p = startSchema.safeParse(raw);
  if (!p.success) throw validation(p.error.issues[0].message);
  const f = actor.factory;
  if (p.data.installedOn > localDate(Date.now(), f.timeZone)) throw validation("The install date is in the future.");
  const furnace = await requireFurnace(db, f.id);
  const id = newId("lin");
  await db.transaction(async (tx) => {
    if (await tx.query.linings.findFirst({ where: and(eq(linings.factoryId, f.id), eq(linings.furnaceId, furnace.id), isNull(linings.retiredOn)) })) throw conflict("This furnace already has a lining in use. Record its removal first.");
    const last = await tx.query.linings.findFirst({ where: and(eq(linings.factoryId, f.id), eq(linings.furnaceId, furnace.id)), orderBy: desc(linings.retiredOn) });
    if (last?.retiredOn && p.data.installedOn <= last.retiredOn) throw validation(`The last lining was removed on ${last.retiredOn}. The new one must start after that day.`);
    await tx.insert(linings).values({ id, factoryId: f.id, furnaceId: furnace.id, ...p.data, provenance: f.isSimulation ? "SIMULATED" : "MANUAL", createdBy: actor.userId });
    await audit(tx, actor, "lining.start", "lining", id, p.data);
  });
  return { id };
}

const checkSchema = z.object({
  liningId: z.string().min(1),
  day,
  minMm: z.number().positive("Enter the thinnest reading.").max(1000),
  position: z.string().trim().min(2, "Say where the lining is thinnest.").max(80),
  note: z.string().trim().max(300),
});

export async function recordLiningCheck(db: DB, actor: Actor, raw: unknown) {
  requirePerm(actor, "heat.write");
  const p = checkSchema.safeParse(raw);
  if (!p.success) throw validation(p.error.issues[0].message);
  const v = p.data;
  const f = actor.factory;
  await db.transaction(async (tx) => {
    const l = await tx.query.linings.findFirst({ where: and(eq(linings.id, v.liningId), eq(linings.factoryId, f.id)) });
    if (!l) throw notFound("Lining");
    if (l.retiredOn) throw conflict("This lining has been removed.");
    if (v.day < l.installedOn || v.day > localDate(Date.now(), f.timeZone)) throw validation("The check must fall between the install date and today.");
    if (v.minMm > l.installedMm) throw validation(`The lining was ${l.installedMm} mm when new. It cannot be thicker than that; slag build-up is not lining.`);
    if (await tx.query.liningMeasurements.findFirst({ where: and(eq(liningMeasurements.liningId, l.id), eq(liningMeasurements.day, v.day)) })) throw conflict("A check is already recorded for that day.");
    const near = await tx.select().from(liningMeasurements).where(eq(liningMeasurements.liningId, l.id)).orderBy(asc(liningMeasurements.day));
    const before = near.filter((n) => n.day < v.day).at(-1);
    if (before && v.minMm > before.minMm) throw validation(`The check on ${before.day} measured ${before.minMm} mm. A lining does not grow back. Measure again, or note a patch as a new lining.`);
    const heatsThen = await heatsOn(tx, l, v.day);
    await tx.insert(liningMeasurements).values({ id: newId("lnm"), factoryId: f.id, liningId: l.id, day: v.day, heats: heatsThen, minMm: v.minMm, position: v.position, note: v.note, provenance: f.isSimulation ? "SIMULATED" : "MANUAL", createdBy: actor.userId });
    await audit(tx, actor, "lining.check", "lining", l.id, { ...v, heats: heatsThen });
  });
}

const retireSchema = z.object({ liningId: z.string().min(1), day, reason: z.string().trim().min(3, "Say why the lining came out.").max(300) });

export async function retireLining(db: DB, actor: Actor, raw: unknown) {
  requirePerm(actor, "lining.manage");
  const p = retireSchema.safeParse(raw);
  if (!p.success) throw validation(p.error.issues[0].message);
  const f = actor.factory;
  await db.transaction(async (tx) => {
    const l = await tx.query.linings.findFirst({ where: and(eq(linings.id, p.data.liningId), eq(linings.factoryId, f.id)) });
    if (!l) throw notFound("Lining");
    if (l.retiredOn) throw conflict("This lining has already been removed.");
    if (p.data.day < l.installedOn || p.data.day > localDate(Date.now(), f.timeZone)) throw validation("The removal date must fall between the install date and today.");
    const later = await tx.query.liningMeasurements.findFirst({ where: and(eq(liningMeasurements.liningId, l.id), gt(liningMeasurements.day, p.data.day)) });
    if (later) throw validation(`A thickness check is recorded on ${later.day}, after that date.`);
    await tx.update(linings).set({ retiredOn: p.data.day, retireReason: p.data.reason }).where(eq(linings.id, l.id));
    await audit(tx, actor, "lining.retire", "lining", l.id, { day: p.data.day, reason: p.data.reason, heats: await heatsOn(tx, { ...l, retiredOn: p.data.day }) });
  });
}
