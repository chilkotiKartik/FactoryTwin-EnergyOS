import { and, eq, gte, lt, ne, or, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { meterReadings } from "@/db/schema";
import type { Actor } from "../context";
import { requirePerm } from "../context";
import { readyTimes } from "./common";

export interface HeatCurve {
  /** Average power for each minute since the start. Null where the meter gave nothing. */
  kw: (number | null)[];
  /** Minutes after the start when the metal was ready. Null when unknown. */
  readyMin: number | null;
}

/** The power of a page of heats, read in one request. Heats still in the furnace have no curve. */
export async function heatCurves(db: DB, actor: Actor, list: { id: string; startAt: number; tapAt: number | null; meltEndAt: number | null }[]): Promise<Map<string, HeatCurve>> {
  requirePerm(actor, "view");
  const done = list.filter((h) => h.tapAt !== null && h.tapAt > h.startAt).slice(0, 100);
  if (!done.length) return new Map();
  const rows = db
    .select({ ts: meterReadings.ts, kw: meterReadings.powerKw })
    .from(meterReadings)
    .where(and(eq(meterReadings.factoryId, actor.factory.id), ne(meterReadings.quality, "INVALID"), or(...done.map((h) => and(gte(meterReadings.ts, h.startAt), lt(meterReadings.ts, h.tapAt!))))))
    .orderBy(meterReadings.ts)
    .as("r");
  const [packed] = await db.select({ json: sql<string>`json_group_array(json_array(${rows.ts}, ${rows.kw}))` }).from(rows);
  const readings = (JSON.parse(packed.json) as [number, number][]).map(([ts, powerKw]) => ({ ts, powerKw, energyKwh: 0, quality: "OK" as const, provenance: "MEASURED" as const }));
  const ready = await readyTimes(db, actor.factory, done, readings, Infinity);
  const out = new Map<string, HeatCurve>();
  for (const h of done) {
    const n = Math.min(24 * 60, Math.ceil((h.tapAt! - h.startAt) / 60000));
    const sum = new Array<number>(n).fill(0);
    const count = new Array<number>(n).fill(0);
    for (const r of readings) {
      if (r.ts < h.startAt || r.ts >= h.tapAt!) continue;
      const m = Math.floor((r.ts - h.startAt) / 60000);
      if (m >= n) continue;
      sum[m] += r.powerKw;
      count[m]++;
    }
    const at = ready.get(h.id) ?? null;
    out.set(h.id, { kw: sum.map((s, i) => (count[i] ? Math.round(s / count[i]) : null)), readyMin: at === null ? null : Math.max(0, (at - h.startAt) / 60000) });
  }
  return out;
}
