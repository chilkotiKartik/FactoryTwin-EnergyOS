import { and, asc, desc, eq, gte, lt, lte } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/client";
import { delays, heats, shiftHandovers, users } from "@/db/schema";
import { DELAY_CODE_LIST, DELAY_PHASE_LIST, delayKwh, findLostTime, HANDOVER_ITEMS, shiftAt, SHIFTS, type LostTime, type ShiftId } from "@/domain/delays";
import { rateAt } from "@/domain/tariff";
import { addDays, isIsoDate, localDate, localDayStart, localMinuteOfDay } from "@/domain/time";
import type { Actor } from "../context";
import { requirePerm } from "../context";
import { audit } from "../audit";
import { conflict, forbidden, notFound, validation } from "../errors";
import { newId } from "../ids";
import { loadTariffVersions, readingsBetween, readyTimes } from "./common";
import { liningOverview } from "./linings";

/** The production day and shift an instant belongs to. Before 06:00 it is still last night. */
export function shiftOf(ts: number, tz: string): { day: string; shift: ShiftId } {
  const m = localMinuteOfDay(ts, tz);
  const d = localDate(ts, tz);
  return { day: m < SHIFTS[0].fromMin ? addDays(d, -1) : d, shift: shiftAt(m) };
}
const shiftWindow = (day: string, shift: ShiftId, tz: string) => {
  const s = SHIFTS.find((x) => x.id === shift)!;
  const start = localDayStart(day, tz);
  return { from: start + s.fromMin * 60000, to: start + s.toMin * 60000 };
};
/** ₹ paid for holding energy over a span, priced minute by minute at the tariff in force. */
function holdCost(versions: Awaited<ReturnType<typeof loadTariffVersions>>, startAt: number, minutes: number, kwh: number) {
  let paise = 0;
  for (let m = 0; m < minutes; m++) paise += ((rateAt(versions, startAt + m * 60000)?.ratePaise ?? 0) * kwh) / minutes;
  return Math.round(paise);
}

const delaySchema = z.object({
  heatId: z.string().nullable(),
  code: z.enum(DELAY_CODE_LIST, { message: "Choose a reason." }),
  phase: z.enum(DELAY_PHASE_LIST, { message: "Choose what the furnace was doing." }),
  startAt: z.number().int().positive("Enter when the wait began."),
  minutes: z.number().int().min(1, "A delay lasts at least one minute.").max(1440, "Record delays longer than a day as separate days."),
  note: z.string().trim().max(300),
});

export async function recordDelay(db: DB, actor: Actor, raw: unknown) {
  requirePerm(actor, "heat.write");
  const p = delaySchema.safeParse(raw);
  if (!p.success) throw validation(p.error.issues[0].message);
  const v = p.data;
  const f = actor.factory;
  if (!f.isSimulation && v.startAt > Date.now()) throw validation("The wait has not happened yet.");
  const where = shiftOf(v.startAt, f.timeZone);
  if (v.heatId) {
    const h = await db.query.heats.findFirst({ where: and(eq(heats.id, v.heatId), eq(heats.factoryId, f.id)) });
    if (!h) throw notFound("Heat");
  }
  const signed = await db.query.shiftHandovers.findFirst({ where: and(eq(shiftHandovers.factoryId, f.id), eq(shiftHandovers.dayDate, where.day), eq(shiftHandovers.shift, where.shift)) });
  if (signed?.acceptedAt) throw conflict("That shift has been handed over and accepted. Its record is closed.");
  // Two waits cannot fill the same minutes, or the total would count them twice.
  const near = await db.select().from(delays).where(and(eq(delays.factoryId, f.id), gte(delays.startAt, v.startAt - 1440 * 60000), lt(delays.startAt, v.startAt + v.minutes * 60000)));
  if (near.some((d) => d.startAt + d.minutes * 60000 > v.startAt)) throw conflict("Another delay already covers part of that time.");
  const kwh = delayKwh(v.phase, v.minutes, f.holdingKw);
  const costPaise = holdCost(await loadTariffVersions(db, f.id), v.startAt, v.minutes, kwh);
  const id = newId("dly");
  await db.transaction(async (tx) => {
    await tx.insert(delays).values({ id, factoryId: f.id, ...v, dayDate: where.day, shift: where.shift, kwh, costPaise, provenance: f.isSimulation ? "SIMULATED" : "MANUAL", createdBy: actor.userId });
    await audit(tx, actor, "delay.record", "delay", id, { ...v, ...where, kwh });
  });
  return { id };
}

export async function deleteDelay(db: DB, actor: Actor, id: string) {
  requirePerm(actor, "heat.write");
  const d = await db.query.delays.findFirst({ where: and(eq(delays.id, id), eq(delays.factoryId, actor.factory.id)) });
  if (!d) throw notFound("Delay");
  if (actor.role === "OPERATOR" && d.createdBy !== actor.userId) throw forbidden("Operators can remove only the delays they recorded.");
  const signed = await db.query.shiftHandovers.findFirst({ where: and(eq(shiftHandovers.factoryId, d.factoryId), eq(shiftHandovers.dayDate, d.dayDate), eq(shiftHandovers.shift, d.shift)) });
  if (signed?.acceptedAt) throw conflict("That shift has been handed over and accepted. Its record is closed.");
  await db.transaction(async (tx) => {
    await tx.delete(delays).where(eq(delays.id, id));
    await audit(tx, actor, "delay.delete", "delay", id, { code: d.code, minutes: d.minutes, startAt: d.startAt });
  });
}

export async function listDelays(db: DB, actor: Actor, fromDay: string, toDay: string) {
  requirePerm(actor, "view");
  return db
    .select({ d: delays, heatNo: heats.heatNo, by: users.name })
    .from(delays)
    .leftJoin(heats, eq(heats.id, delays.heatId))
    .leftJoin(users, eq(users.id, delays.createdBy))
    .where(and(eq(delays.factoryId, actor.factory.id), gte(delays.dayDate, fromDay), lte(delays.dayDate, toDay)))
    .orderBy(asc(delays.startAt));
}

/**
 * Lost time the log shows that nobody has given a reason for yet. A night shift belongs to the day it
 * began, so this reads the next morning too and keeps what falls in this day's shifts. Gaps are not
 * looked for between two calendar days: the furnace is normally off then.
 */
export async function unexplainedTime(db: DB, actor: Actor, day: string): Promise<(LostTime & { kwh: number; shift: ShiftId })[]> {
  requirePerm(actor, "view");
  const f = actor.factory;
  const next = addDays(day, 1);
  const [hs, known] = await Promise.all([db.select().from(heats).where(and(eq(heats.factoryId, f.id), gte(heats.dayDate, day), lte(heats.dayDate, next))).orderBy(asc(heats.startAt)), listDelays(db, actor, addDays(day, -1), next)]);
  if (!hs.length) return [];
  const until = Math.max(...hs.map((h) => h.tapAt ?? h.startAt));
  const readyAt = await readyTimes(db, f, hs, await readingsBetween(db, f.id, hs[0].startAt, until), until);
  const timed = hs.map((h) => ({ ...h, meltEndAt: readyAt.get(h.id) ?? null }));
  return [day, next]
    .flatMap((d) => findLostTime(timed.filter((h) => h.dayDate === d), f.turnaroundMinutes))
    .map((t) => ({ ...t, kwh: delayKwh(t.phase, t.minutes, f.holdingKw), at: shiftOf(t.startAt, f.timeZone) }))
    .filter((t) => t.at.day === day && !known.some(({ d }) => d.startAt < t.startAt + t.minutes * 60000 && d.startAt + d.minutes * 60000 > t.startAt))
    .map(({ at, ...t }) => ({ ...t, shift: at.shift }));
}

export interface ShiftSnapshot {
  heatsTapped: number;
  tonnes: number;
  kwh: number;
  heatRunning: string | null;
  delayMinutes: number;
  unexplainedMinutes: number;
  liningHeats: number | null;
  liningState: string | null;
}

/** What the app already knows about a shift, so nobody has to copy it by hand. */
export async function shiftSnapshot(db: DB, actor: Actor, day: string, shift: ShiftId): Promise<ShiftSnapshot> {
  requirePerm(actor, "view");
  const f = actor.factory;
  const w = shiftWindow(day, shift, f.timeZone);
  const [hs, rs, ds, lost, lining] = await Promise.all([
    db.select().from(heats).where(and(eq(heats.factoryId, f.id), gte(heats.startAt, w.from - 12 * 3600_000), lt(heats.startAt, w.to))).orderBy(asc(heats.startAt)),
    readingsBetween(db, f.id, w.from, w.to),
    listDelays(db, actor, day, day),
    unexplainedTime(db, actor, day),
    liningOverview(db, actor),
  ]);
  const tapped = hs.filter((h) => h.tapAt !== null && h.tapAt >= w.from && h.tapAt < w.to);
  const running = hs.find((h) => h.tapAt === null || h.tapAt >= w.to);
  return {
    heatsTapped: tapped.length,
    tonnes: tapped.reduce((s, h) => s + (h.pouredKg ?? 0), 0) / 1000,
    kwh: rs.reduce((s, r) => s + (r.quality === "INVALID" ? 0 : r.energyKwh), 0),
    heatRunning: running?.heatNo ?? null,
    delayMinutes: ds.filter((d) => d.d.shift === shift).reduce((s, d) => s + d.d.minutes, 0),
    unexplainedMinutes: lost.filter((l) => l.shift === shift).reduce((s, l) => s + l.minutes, 0),
    liningHeats: lining.active?.heatsNow ?? null,
    liningState: lining.active?.outlook.state ?? null,
  };
}

const answer = z.object({ state: z.enum(["OK", "ATTENTION"]), note: z.string().trim().max(400) });
const handoverSchema = z.object({
  day: z.string().refine(isIsoDate, "Choose a day."),
  shift: z.enum(["A", "B", "C"]),
  items: z.record(z.string(), answer),
  message: z.string().trim().max(1000),
});

export async function signHandover(db: DB, actor: Actor, raw: unknown) {
  requirePerm(actor, "heat.write");
  const p = handoverSchema.safeParse(raw);
  if (!p.success) throw validation(p.error.issues[0].message);
  const v = p.data;
  const items: Record<string, z.infer<typeof answer>> = {};
  for (const i of HANDOVER_ITEMS) {
    const a = v.items[i.id];
    if (!a) throw validation(`Answer “${i.label}”. If there is nothing to report, say so.`);
    if (a.state === "ATTENTION" && a.note.length < 3) throw validation(`Describe the problem under “${i.label}”.`);
    items[i.id] = a;
  }
  const f = actor.factory;
  if (await db.query.shiftHandovers.findFirst({ where: and(eq(shiftHandovers.factoryId, f.id), eq(shiftHandovers.dayDate, v.day), eq(shiftHandovers.shift, v.shift)) })) throw conflict("This shift has already been signed over.");
  const snapshot = await shiftSnapshot(db, actor, v.day, v.shift);
  const id = newId("hnd");
  await db.transaction(async (tx) => {
    await tx.insert(shiftHandovers).values({ id, factoryId: f.id, dayDate: v.day, shift: v.shift, items, message: v.message, snapshot: snapshot as unknown as Record<string, unknown>, outgoingId: actor.userId, outgoingName: actor.name, signedAt: Date.now() });
    await audit(tx, actor, "handover.sign", "shift_handover", id, { day: v.day, shift: v.shift, attention: Object.keys(items).filter((k) => items[k].state === "ATTENTION") });
  });
  return { id };
}

export async function acceptHandover(db: DB, actor: Actor, id: string, question: string) {
  requirePerm(actor, "heat.write");
  const q = String(question ?? "").trim().slice(0, 500);
  await db.transaction(async (tx) => {
    const h = await tx.query.shiftHandovers.findFirst({ where: and(eq(shiftHandovers.id, id), eq(shiftHandovers.factoryId, actor.factory.id)) });
    if (!h) throw notFound("Handover");
    if (h.acceptedAt) throw conflict("This handover has already been accepted.");
    if (h.outgoingId === actor.userId) throw forbidden("The person taking over has to accept. You signed this one out.");
    await tx.update(shiftHandovers).set({ incomingId: actor.userId, incomingName: actor.name, acceptedAt: Date.now(), question: q }).where(eq(shiftHandovers.id, id));
    await audit(tx, actor, "handover.accept", "shift_handover", id, { day: h.dayDate, shift: h.shift, question: q });
  });
}

export async function listHandovers(db: DB, actor: Actor, limit = 12) {
  requirePerm(actor, "view");
  return db.select().from(shiftHandovers).where(eq(shiftHandovers.factoryId, actor.factory.id)).orderBy(desc(shiftHandovers.dayDate), desc(shiftHandovers.shift)).limit(limit);
}
