import { and, eq, gte, lt, ne, sql } from "drizzle-orm";
import type { DB } from "@/db/client";
import { meterReadings } from "@/db/schema";
import { addDays, localDate, localDayStart } from "@/domain/time";
import type { Actor } from "../context";
import { requirePerm } from "../context";
import { primaryMeter } from "./common";

export interface HourCell {
  kwh: number;
  /** Share of the readings that should be there, 0 to 1. */
  covered: number;
}
export interface MonthHours {
  month: string;
  days: { day: string; hours: (HourCell | null)[] }[];
  top: number;
}

const SLOT = 15 * 60_000;

/** A month of days against 24 hours. The database adds up quarter hours, so no reading travels on its own. */
export async function monthHours(db: DB, actor: Actor, month: string, now = Date.now()): Promise<MonthHours> {
  requirePerm(actor, "view");
  const tz = actor.factory.timeZone;
  const first = `${month}-01`;
  const next = `${addDays(first, 31).slice(0, 7)}-01`;
  const slot = sql<number>`cast(${meterReadings.ts} / ${sql.raw(String(SLOT))} as integer)`;
  const [rows, meter] = await Promise.all([
    db
      .select({ slot, kwh: sql<number>`sum(${meterReadings.energyKwh})`, n: sql<number>`count(*)` })
      .from(meterReadings)
      .where(and(eq(meterReadings.factoryId, actor.factory.id), ne(meterReadings.quality, "INVALID"), gte(meterReadings.ts, localDayStart(first, tz)), lt(meterReadings.ts, localDayStart(next, tz))))
      .groupBy(slot),
    primaryMeter(db, actor.factory.id),
  ]);
  const perHour = 3600 / (meter?.intervalSeconds ?? 60);
  const days: MonthHours["days"] = [];
  for (let d = first; d < next; d = addDays(d, 1)) days.push({ day: d, hours: new Array<HourCell | null>(24).fill(null) });
  const at = new Map(days.map((d) => [d.day, d]));
  for (const r of rows) {
    const ts = Number(r.slot) * SLOT;
    const day = localDate(ts, tz);
    const h = Math.min(23, Math.floor((ts - localDayStart(day, tz)) / 3_600_000));
    const d = at.get(day);
    if (!d) continue;
    const c = (d.hours[h] ??= { kwh: 0, covered: 0 });
    c.kwh += Number(r.kwh);
    c.covered += Number(r.n) / perHour;
  }
  // An hour with nothing between two readings is a gap. The hour still running is not.
  if (rows.length) {
    const slots = rows.map((r) => Number(r.slot) * SLOT);
    const [a, b] = [Math.min(...slots), Math.max(...slots)];
    for (const d of days)
      for (let h = 0; h < 24; h++) {
        const ts = localDayStart(d.day, tz) + h * 3_600_000;
        if (!d.hours[h] && ts > a && ts < b) d.hours[h] = { kwh: 0, covered: 0 };
        else if (d.hours[h] && now >= ts && now < ts + 3_600_000) d.hours[h]!.covered = 1;
      }
  }
  return { month, days, top: Math.max(1, ...days.flatMap((d) => d.hours.map((h) => h?.kwh ?? 0))) };
}
