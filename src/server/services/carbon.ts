import { z } from "zod";
import { eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import { factories } from "@/db/schema";
import { carbonByMonth, GRID_FACTORS } from "@/domain/carbon";
import { addDays, isIsoDate } from "@/domain/time";
import type { Actor } from "../context";
import { requirePerm } from "../context";
import { audit } from "../audit";
import { validation } from "../errors";
import { dailySeries, availableDays } from "./analytics";
import { readPlantSetting, writePlantSetting } from "./plant-settings";

export const carbonSettingsSchema = z.object({
  goodYieldPct: z.number().min(10, "Good-casting yield must be 10 to 100%.").max(100, "Good-casting yield must be 10 to 100%.").nullable(),
  yieldSource: z.string().trim().max(200),
});

export async function getCarbonSettings(db: DB, actor: Actor) {
  requirePerm(actor, "view");
  return readPlantSetting(db, actor, "CARBON", carbonSettingsSchema, { goodYieldPct: null, yieldSource: "" });
}

export async function saveCarbonSettings(db: DB, actor: Actor, raw: unknown, expectedRevision: number) {
  requirePerm(actor, "verification.create");
  await writePlantSetting(db, actor, "CARBON", carbonSettingsSchema, raw, expectedRevision);
}

/** Up to 13 months of electricity CO₂, ending at the latest production day. */
export async function carbonReport(db: DB, actor: Actor) {
  requirePerm(actor, "view");
  const last = (await availableDays(db, actor))[0];
  if (!last || !isIsoDate(last)) return null;
  const { value } = await getCarbonSettings(db, actor);
  const from = `${addDays(`${last.slice(0, 7)}-01`, -365).slice(0, 7)}-01`;
  const days = await dailySeries(db, actor, from, last);
  return { rows: carbonByMonth(days.map((d) => ({ day: d.day, kwh: d.energyKwh, tonnes: d.tonnes })), value.goodYieldPct), last };
}

/** Use a published grid factor everywhere else in the app too. */
export async function applyGridFactor(db: DB, actor: Actor, fy: string) {
  requirePerm(actor, "factory.configure");
  const g = GRID_FACTORS.find((x) => x.fy === fy);
  if (!g) throw validation("Unknown year.");
  await db.transaction(async (tx) => {
    await tx.update(factories).set({ emissionFactor: g.kgPerKwh, emissionFactorSource: `${g.source}, FY ${g.fy} (${g.url})` }).where(eq(factories.id, actor.factory.id));
    await audit(tx, actor, "factory.emission_factor", "factory", actor.factory.id, { from: actor.factory.emissionFactor, to: g.kgPerKwh, fy });
  });
}
