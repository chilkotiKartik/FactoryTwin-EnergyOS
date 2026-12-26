import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { furnaces, meterReadings, meters, modelFits, tariffPeriods, tariffVersions } from "@/db/schema";
import { metalReady, type MeltTimes } from "@/domain/metal-ready";
import type { TariffVersion } from "@/domain/tariff";
import { physicsPrior, type EnergyModel } from "@/domain/model";
import { notFound } from "../errors";

export async function loadTariffVersions(db: DB, factoryId: string): Promise<TariffVersion[]> {
  const versions = await db.select().from(tariffVersions).where(eq(tariffVersions.factoryId, factoryId)).orderBy(asc(tariffVersions.version));
  if (!versions.length) return [];
  const periods = await db
    .select()
    .from(tariffPeriods)
    .where(inArray(tariffPeriods.tariffVersionId, versions.map((v) => v.id)));
  return versions.map((v) => ({
    id: v.id,
    version: v.version,
    name: v.name,
    effectiveFrom: v.effectiveFrom,
    timeZone: v.timeZone,
    normalRatePaise: v.normalRatePaise,
    periods: periods
      .filter((p) => p.tariffVersionId === v.id)
      .sort((a, b) => a.startMin - b.startMin)
      .map((p) => ({ kind: p.kind, label: p.label, startMin: p.startMin, endMin: p.endMin, ratePaise: p.ratePaise })),
  }));
}

export async function primaryFurnace(db: DB, factoryId: string) {
  const f = await db.query.furnaces.findFirst({ where: eq(furnaces.factoryId, factoryId), orderBy: asc(furnaces.name) });
  return f ?? null;
}

export async function requireFurnace(db: DB, factoryId: string) {
  const f = await primaryFurnace(db, factoryId);
  if (!f) throw notFound("Furnace");
  return f;
}

export async function primaryMeter(db: DB, factoryId: string) {
  const m = await db.query.meters.findFirst({ where: eq(meters.factoryId, factoryId), orderBy: asc(meters.name) });
  return m ?? null;
}

type Reading = Pick<typeof meterReadings.$inferSelect, "ts" | "powerKw" | "energyKwh" | "quality" | "provenance">;

/**
 * Readings in time order. The database packs them into one JSON value: a month is about
 * 30,000 rows, and handing them over one by one takes twice as long. SQLite writes 15 digits
 * into JSON unless told otherwise; 17 bring every number back exactly.
 */
export async function readingsBetween(db: DB, factoryId: string, from: number, to: number): Promise<Reading[]> {
  const rows = db
    .select({ ts: meterReadings.ts, powerKw: meterReadings.powerKw, energyKwh: meterReadings.energyKwh, quality: meterReadings.quality, provenance: meterReadings.provenance })
    .from(meterReadings)
    .where(and(eq(meterReadings.factoryId, factoryId), gte(meterReadings.ts, from), lt(meterReadings.ts, to)))
    .orderBy(asc(meterReadings.ts))
    .as("r");
  const [packed] = await db.select({ json: sql<string>`json_group_array(json_array(${rows.ts}, json(printf('%!.17g', ${rows.powerKw})), json(printf('%!.17g', ${rows.energyKwh})), ${rows.quality}, ${rows.provenance}))` }).from(rows);
  const list = JSON.parse(packed.json) as [number, number, number, Reading["quality"], Reading["provenance"]][];
  return list.map(([ts, powerKw, energyKwh, quality, provenance]) => ({ ts, powerKw, energyKwh, quality, provenance }));
}

/**
 * When each heat's metal was ready, by heat id. `readings` are the ones already loaded, up to `until`.
 * A heat that ran past that, such as the last one of a night, has its own readings fetched.
 */
export async function readyTimes(db: DB, f: { id: string; holdingKw: number; timeZone: string }, list: (MeltTimes & { id: string })[], readings: Reading[], until: number): Promise<Map<string, number | null>> {
  if (!list.length) return new Map();
  const [furnace, meter] = await Promise.all([primaryFurnace(db, f.id), primaryMeter(db, f.id)]);
  if (!furnace) return new Map(list.map((h) => [h.id, h.meltEndAt]));
  const cfg = { ratedKw: furnace.ratedKw, holdingKw: f.holdingKw, nominalMeltMinutes: furnace.nominalMeltMinutes, intervalSeconds: meter?.intervalSeconds ?? 60, timeZone: f.timeZone };
  const usable = (r: Reading[]) => r.filter((x) => x.quality !== "INVALID");
  const known = usable(readings);
  const out = new Map<string, number | null>();
  const next = (h: MeltTimes) => list.reduce<number | null>((a, x) => (x.startAt > h.startAt && (a === null || x.startAt < a) ? x.startAt : a), null);
  for (const h of list) out.set(h.id, metalReady(h.tapAt === null ? { ...h, nextStartAt: next(h) } : h, h.tapAt !== null && h.tapAt > until ? usable(await readingsBetween(db, f.id, h.startAt, h.tapAt)) : known, cfg));
  return out;
}

export async function latestModel(db: DB, factoryId: string, furnace: { ratedKw: number; nominalMeltMinutes: number; capacityKg: number }, factory: { coldExtraMinutes: number; holdingKw: number }): Promise<{ model: EnergyModel; fitId: string | null; createdAt: number | null }> {
  const fit = await db.query.modelFits.findFirst({ where: eq(modelFits.factoryId, factoryId), orderBy: desc(modelFits.createdAt) });
  if (!fit) {
    return {
      model: physicsPrior(furnace.ratedKw, furnace.nominalMeltMinutes, furnace.capacityKg / 1000, factory.coldExtraMinutes, factory.holdingKw),
      fitId: null,
      createdAt: null,
    };
  }
  const c = fit.coefficients;
  return {
    model: {
      version: fit.version,
      kind: fit.kind as EnergyModel["kind"],
      coefficients: { intercept: c.intercept ?? 0, perTonne: c.perTonne ?? 0, coldStart: c.coldStart ?? 0, perHoldMinute: c.perHoldMinute ?? 0 },
      n: fit.n,
      r2: fit.r2,
      rmseKwh: fit.rmseKwh,
      note: fit.note,
    },
    fitId: fit.id,
    createdAt: fit.createdAt,
  };
}
