import { and, desc, eq } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/client";
import { chargeMixes } from "@/db/schema";
import { computeCharge, DEFAULT_CHARGE, GRADES, type ChargeResult } from "@/domain/charge";
import type { Actor } from "../context";
import { requirePerm } from "../context";
import { audit } from "../audit";
import { conflict, notFound, validation } from "../errors";
import { newId } from "../ids";
import { requireFurnace } from "./common";
import { readPlantSetting, writePlantSetting } from "./plant-settings";

const el = z.number().min(0, "Element percentages cannot be negative.").max(10, "Element percentages above 10% are not iron scrap.");
const key = z.string().regex(/^[a-z0-9-]{1,40}$/, "Bad material id.");
const price = z.number().min(0).max(100000).nullable();
export const chargeSettingsSchema = z
  .object({
    materials: z.array(z.object({ id: key, name: z.string().trim().min(1, "Name every material.").max(60), C: el, Si: el, Mn: el, S: el, P: el, yieldPct: z.number().min(50, "Metal yield must be 50 to 100%.").max(100, "Metal yield must be 50 to 100%."), price, maxPct: z.number().min(0).max(100) })).min(1, "Keep at least one material.").max(12),
    additives: z.array(z.object({ id: key, name: z.string().trim().min(1).max(60), element: z.enum(["C", "Si", "Mn"]), contentPct: z.number().min(1).max(100), recoveryPct: z.number().min(10, "Recovery must be 10 to 100%.").max(100, "Recovery must be 10 to 100%."), price })).max(3),
    meltLossPct: z.object({ C: z.number().min(0).max(50), Si: z.number().min(0).max(50), Mn: z.number().min(0).max(50) }),
    source: z.string().trim().min(3, "Say where these values come from.").max(400),
  })
  .refine((v) => new Set(v.materials.map((m) => m.id)).size === v.materials.length, { message: "Two materials share an id." })
  .refine((v) => new Set(v.additives.map((a) => a.element)).size === v.additives.length, { message: "Use one additive per element." });

export async function getChargeSettings(db: DB, actor: Actor) {
  requirePerm(actor, "view");
  return readPlantSetting(db, actor, "CHARGE", chargeSettingsSchema, DEFAULT_CHARGE);
}

export async function saveChargeSettings(db: DB, actor: Actor, raw: unknown, expectedRevision: number) {
  requirePerm(actor, "plan.write");
  await writePlantSetting(db, actor, "CHARGE", chargeSettingsSchema, raw, expectedRevision);
}

const mixSchema = z.object({
  name: z.string().trim().min(2, "Give the mix a name.").max(80),
  gradeId: z.string(),
  lines: z.array(z.object({ materialId: key, kg: z.number().min(0).max(100000) })).min(1).max(12),
});

export async function saveChargeMix(db: DB, actor: Actor, raw: unknown) {
  requirePerm(actor, "plan.write");
  const p = mixSchema.safeParse(raw);
  if (!p.success) throw validation(p.error.issues[0].message);
  const grade = GRADES.find((g) => g.id === p.data.gradeId);
  if (!grade) throw validation("Choose a grade.");
  const [{ value: settings }, furnace] = await Promise.all([getChargeSettings(db, actor), requireFurnace(db, actor.factory.id)]);
  const lines = p.data.lines.filter((l) => l.kg > 0);
  if (lines.some((l) => !settings.materials.some((m) => m.id === l.materialId))) throw validation("A material in this mix is no longer in your list.");
  if (new Set(lines.map((l) => l.materialId)).size !== lines.length) throw validation("A material appears twice.");
  // Recalculated here: the browser's numbers are never stored.
  const result = computeCharge(settings, grade, lines);
  if (!result) throw validation("Enter a weight for at least one material.");
  if (result.chargedKg > furnace.capacityKg) throw validation(`The charge is ${Math.round(result.chargedKg)} kg. The furnace holds ${furnace.capacityKg} kg.`);
  if (await db.query.chargeMixes.findFirst({ where: and(eq(chargeMixes.factoryId, actor.factory.id), eq(chargeMixes.name, p.data.name)) })) throw conflict("A mix with this name exists. Choose another name.");
  const id = newId("mix");
  await db.transaction(async (tx) => {
    await tx.insert(chargeMixes).values({ id, factoryId: actor.factory.id, name: p.data.name, gradeId: grade.id, lines, result: result as unknown as Record<string, unknown>, settings: settings as unknown as Record<string, unknown>, createdBy: actor.userId });
    await audit(tx, actor, "charge_mix.save", "charge_mix", id, { name: p.data.name, grade: grade.id, lines, ok: result.ok });
  });
  return { id };
}

export async function deleteChargeMix(db: DB, actor: Actor, id: string) {
  requirePerm(actor, "plan.write");
  const row = await db.query.chargeMixes.findFirst({ where: and(eq(chargeMixes.id, id), eq(chargeMixes.factoryId, actor.factory.id)) });
  if (!row) throw notFound("Charge mix");
  await db.transaction(async (tx) => {
    await tx.delete(chargeMixes).where(eq(chargeMixes.id, id));
    await audit(tx, actor, "charge_mix.delete", "charge_mix", id, { name: row.name, lines: row.lines });
  });
}

export async function listChargeMixes(db: DB, actor: Actor) {
  requirePerm(actor, "view");
  const rows = await db.select().from(chargeMixes).where(eq(chargeMixes.factoryId, actor.factory.id)).orderBy(desc(chargeMixes.createdAt)).limit(50);
  return rows.map((r) => ({ id: r.id, name: r.name, gradeId: r.gradeId, lines: r.lines, createdAt: r.createdAt, result: r.result as unknown as ChargeResult }));
}
