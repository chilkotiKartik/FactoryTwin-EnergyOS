import { and, asc, desc, eq, gte, lte, max, min } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/client";
import { heats, meterReadings, utilityBills } from "@/db/schema";
import { bestContract, computeBill, dayDemand, dayUsage, daysInMonth, DEFAULT_BILL_CONFIG, type Bill, type BillConfig, type BillUsage, type DemandWindow } from "@/domain/bill";
import { combineProvenance, type Provenance } from "@/domain/evidence";
import { addDays, localDate, localDayStart } from "@/domain/time";
import type { Actor } from "../context";
import { requirePerm } from "../context";
import { audit } from "../audit";
import { validation } from "../errors";
import { newId } from "../ids";
import { primaryMeter, readingsBetween } from "./common";
import { readPlantSetting, writePlantSetting } from "./plant-settings";

const minute = z.number().int().min(0).max(1440);
const rate = z.number().min(0).max(5000);
export const billConfigSchema = z
  .object({
    contractKva: z.number().min(10, "Contract demand must be at least 10 kVA.").max(100000),
    powerFactor: z.number().min(0.5, "Power factor must be between 0.5 and 1.").max(1, "Power factor must be between 0.5 and 1."),
    otherKva: z.number().min(0).max(100000),
    otherFromMin: minute,
    otherToMin: minute,
    demandRate: rate,
    energyRate: rate,
    wheelingRate: rate,
    fuelRate: z.number().min(-50).max(50),
    dutyPct: z.number().min(0).max(50),
    saleTaxRate: z.number().min(0).max(50),
    floorPct: z.number().min(0).max(100),
    excessPct: z.number().min(0).max(500),
    dutyOnExcess: z.boolean(),
    singleShift: z.boolean(),
    windowMin: z.number().refine((v): boolean => v === 15 || v === 30, "Demand is averaged over 15 or 30 minutes."),
    stepMin: z.number().refine((v) => [5, 10, 15, 30].includes(v), "The window can step by 5, 10, 15 or 30 minutes."),
    demandFromMin: minute,
    demandToMin: minute,
    zones: z.array(z.object({ label: z.string().trim().min(1, "Name every time zone.").max(40), startMin: minute, endMin: minute, summerPct: z.number().min(-100).max(200), winterPct: z.number().min(-100).max(200) })).max(6),
    source: z.string().trim().min(3, "Say where these rates come from.").max(400),
  })
  .refine((v) => v.demandToMin - v.demandFromMin >= v.windowMin, { message: "Demand hours must end after they start." })
  .refine(
    (v) => {
      const seen = new Uint8Array(1440);
      for (const z of v.zones) {
        if (z.startMin === z.endMin) return false;
        for (let m = z.startMin; m !== z.endMin % 1440 || m === z.startMin; m = (m + 1) % 1440) if (seen[m % 1440]++) return false;
      }
      return true;
    },
    { message: "Time zones must not overlap or be empty." },
  );

export async function getBillConfig(db: DB, actor: Actor) {
  requirePerm(actor, "view");
  return readPlantSetting(db, actor, "BILL", billConfigSchema, DEFAULT_BILL_CONFIG);
}

export async function saveBillConfig(db: DB, actor: Actor, raw: unknown, expectedRevision: number) {
  requirePerm(actor, "tariff.write");
  await writePlantSetting(db, actor, "BILL", billConfigSchema, raw, expectedRevision);
}

/** Months with meter readings, newest first. */
export async function billMonths(db: DB, actor: Actor): Promise<string[]> {
  requirePerm(actor, "view");
  const [r] = await db.select({ a: min(meterReadings.ts), b: max(meterReadings.ts) }).from(meterReadings).where(eq(meterReadings.factoryId, actor.factory.id));
  if (r.a === null || r.b === null) return [];
  const out: string[] = [];
  const last = localDate(r.b, actor.factory.timeZone).slice(0, 7);
  for (let m = localDate(r.a, actor.factory.timeZone).slice(0, 7); m <= last && out.length < 60; m = addDays(`${m}-01`, 32).slice(0, 7)) out.push(m);
  return out.reverse();
}

export interface PeakWindow extends DemandWindow {
  heats: { id: string; heatNo: string }[];
}

export interface MonthBill {
  month: string;
  config: BillConfig;
  usage: BillUsage;
  bill: Bill;
  /** Production days in the month with readings, and calendar days the readings span. */
  workingDays: number;
  coveredDays: number;
  daysInMonth: number;
  /** The same bill if the rest of the month runs like the days so far. Null for a complete month. */
  fullMonth: Bill | null;
  peaks: PeakWindow[];
  dailyPeaks: { day: string; kva: number }[];
  furnaceKwh: number;
  otherKwh: number;
  evidence: string;
  actual: typeof utilityBills.$inferSelect | null;
}

export async function monthBill(db: DB, actor: Actor, month: string, config?: BillConfig): Promise<MonthBill | null> {
  requirePerm(actor, "view");
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) throw validation("Choose a month.");
  const f = actor.factory;
  const c = config ?? (await getBillConfig(db, actor)).value;
  const first = `${month}-01`;
  const nDays = daysInMonth(month);
  const lastDay = addDays(first, nDays - 1);
  const [readings, heatRows, meter, actual] = await Promise.all([
    readingsBetween(db, f.id, localDayStart(first, f.timeZone), localDayStart(addDays(lastDay, 1), f.timeZone)),
    db
      .select({ id: heats.id, heatNo: heats.heatNo, dayDate: heats.dayDate, startAt: heats.startAt, tapAt: heats.tapAt })
      .from(heats)
      .where(and(eq(heats.factoryId, f.id), gte(heats.dayDate, first), lte(heats.dayDate, lastDay)))
      .orderBy(asc(heats.startAt)),
    primaryMeter(db, f.id),
    db.query.utilityBills.findFirst({ where: and(eq(utilityBills.factoryId, f.id), eq(utilityBills.month, month)) }),
  ]);
  if (!readings.length) return null;

  const spread = Math.max(1, Math.round((meter?.intervalSeconds ?? 60) / 60));
  const working = new Set(heatRows.map((h) => h.dayDate));
  const usage: BillUsage = { month, kwh: 0, kvah: 0, zoneKvah: c.zones.map(() => 0), mdKva: 0 };
  const all: DemandWindow[] = [];
  const dailyPeaks: MonthBill["dailyPeaks"] = [];
  let furnaceKwh = 0;
  let coveredDays = 0;
  let i = 0;
  for (let d = 0; d < nDays; d++) {
    const day = addDays(first, d);
    const start = localDayStart(day, f.timeZone);
    const end = localDayStart(addDays(day, 1), f.timeZone);
    const minutes = new Float64Array(1440);
    let any = false;
    for (; i < readings.length && readings[i].ts < end; i++) {
      const r = readings[i];
      any = true;
      if (r.quality === "INVALID") continue;
      const m = Math.floor((r.ts - start) / 60000);
      for (let k = 0; k < spread; k++) if (m + k >= 0 && m + k < 1440) minutes[m + k] += r.energyKwh / spread;
      furnaceKwh += r.energyKwh;
    }
    if (!any) continue;
    coveredDays++;
    const on = working.has(day);
    const u = dayUsage(c, minutes, on);
    usage.kwh += u.kwh;
    usage.kvah += u.kvah;
    u.zoneKvah.forEach((v, z) => (usage.zoneKvah[z] += v));
    const w = dayDemand(c, day, minutes, on);
    const top = w.reduce((a, b) => (b.kva > a.kva ? b : a));
    if (on) dailyPeaks.push({ day, kva: top.kva });
    all.push(...w);
  }
  all.sort((a, b) => b.kva - a.kva);
  // Overlapping windows describe the same moment, so keep the highest of each.
  const peaks: PeakWindow[] = [];
  for (const w of all) {
    if (peaks.length === 10 || w.kva <= 0) break;
    if (peaks.some((p) => p.day === w.day && Math.abs(p.startMin - w.startMin) < c.windowMin)) continue;
    const from = localDayStart(w.day, f.timeZone) + w.startMin * 60000;
    const to = from + c.windowMin * 60000;
    peaks.push({ ...w, heats: heatRows.filter((h) => h.startAt < to && (h.tapAt ?? h.startAt) > from).map((h) => ({ id: h.id, heatNo: h.heatNo })) });
  }
  usage.mdKva = all[0]?.kva ?? 0;
  const k = coveredDays ? nDays / coveredDays : 1;
  return {
    month,
    config: c,
    usage,
    bill: computeBill(c, usage),
    workingDays: working.size,
    coveredDays,
    daysInMonth: nDays,
    fullMonth: coveredDays < nDays ? computeBill(c, { ...usage, kwh: usage.kwh * k, kvah: usage.kvah * k, zoneKvah: usage.zoneKvah.map((v) => v * k) }) : null,
    peaks,
    dailyPeaks,
    furnaceKwh,
    otherKwh: usage.kwh - furnaceKwh,
    evidence: combineProvenance(new Set(readings.map((r) => r.provenance as Provenance))),
    actual: actual ?? null,
  };
}

/**
 * Contract demand that would have cost least over the last months on record (up to 12).
 * Pass a bill already worked out with the saved rates and that month is not worked out again.
 */
export async function contractAdvice(db: DB, actor: Actor, months: string[], known?: MonthBill) {
  const c = (await getBillConfig(db, actor)).value;
  const rows: BillUsage[] = [];
  for (const m of months.slice(0, 12)) {
    const b = known?.month === m ? known : await monthBill(db, actor, m, c);
    if (b) rows.push(b.usage);
  }
  const best = bestContract(c, rows);
  return best ? { ...best, months: rows.length } : null;
}

const actualSchema = z.object({
  month: z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/, "Choose a month."),
  total: z.number().positive("Enter the bill total.").max(1e10),
  kwh: z.number().min(0).max(1e9).nullable(),
  maxDemandKva: z.number().min(0).max(1e6).nullable(),
  note: z.string().trim().max(300),
});

/** Save (or correct) the figures from the bill that arrived. */
export async function saveActualBill(db: DB, actor: Actor, raw: unknown) {
  requirePerm(actor, "tariff.write");
  const p = actualSchema.safeParse(raw);
  if (!p.success) throw validation(p.error.issues[0].message);
  const v = p.data;
  const set = { totalPaise: Math.round(v.total * 100), kwh: v.kwh, maxDemandKva: v.maxDemandKva, note: v.note, createdBy: actor.userId, updatedAt: Date.now() };
  await db.transaction(async (tx) => {
    const old = await tx.query.utilityBills.findFirst({ where: and(eq(utilityBills.factoryId, actor.factory.id), eq(utilityBills.month, v.month)) });
    if (old) await tx.update(utilityBills).set(set).where(eq(utilityBills.id, old.id));
    else await tx.insert(utilityBills).values({ id: newId("bil"), factoryId: actor.factory.id, month: v.month, provenance: actor.factory.isSimulation ? "SIMULATED" : "MANUAL", ...set });
    await audit(tx, actor, "utility_bill.save", "utility_bill", v.month, { fromPaise: old?.totalPaise ?? null, toPaise: set.totalPaise, kwh: v.kwh, maxDemandKva: v.maxDemandKva });
  });
}

export async function listActualBills(db: DB, actor: Actor) {
  requirePerm(actor, "view");
  return db.select().from(utilityBills).where(eq(utilityBills.factoryId, actor.factory.id)).orderBy(desc(utilityBills.month));
}
