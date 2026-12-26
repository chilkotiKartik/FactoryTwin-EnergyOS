import "server-only";
import { getDb } from "@/db/client";
import type { BandData } from "@/components/foundry/machine-band";
import { openingMinute, type FoundryHeat } from "@/domain/foundry";
import { heatName } from "@/lib/format";
import type { Actor } from "./context";
import { dayTrace, type TraceData } from "./services/analytics";
import { getBillConfig, monthBill } from "./services/bills";
import { liningOverview } from "./services/linings";

/** The day's heats as the foundry view needs them. */
export function foundryHeats(t: TraceData): FoundryHeat[] {
  return t.heats.map((h) => ({ id: h.id, name: heatName(h.heatNo), startMin: h.startMin, readyMin: h.meltEndMin, tapMin: h.tapMin, mouldReadyMin: h.mouldReadyMin, mouldSet: h.mouldSet, flagged: h.flagged, chargeKg: h.chargeKg, grade: h.grade }));
}

/** The day's machines for the picture above a working page, at the moment the day's worst wait is about. */
export async function bandData(actor: Actor, day: string | null): Promise<BandData | null> {
  if (!day) return null;
  try {
    const t = await dayTrace(getDb(), actor, day);
    const heats = foundryHeats(t);
    const wait = (h: FoundryHeat) => (h.readyMin !== null && h.tapMin !== null ? h.tapMin - h.readyMin : 0);
    const worst = heats.filter((h) => h.flagged).sort((a, b) => wait(b) - wait(a))[0];
    const minute = openingMinute(heats, worst?.id ?? null);
    return { heats, day, minute, kw: t.points[minute]?.kw ?? null };
  } catch (e) {
    console.error("[foundry] could not load the day for the picture", e);
    return null;
  }
}

export interface LiningFacts {
  name: string;
  heats: number;
  leftMm: number | null;
  newMm: number;
  limitMm: number | null;
  heatsLeft: number | null;
  where: string | null;
  alert: boolean;
}
export interface BillFacts {
  month: string;
  peakKva: number;
  contractKva: number;
  floorKva: number;
  total: number;
  estimate: boolean;
  setBy: "peak" | "minimum";
  peakAt: { day: string; startMin: number; heats: string[] } | null;
}
export interface PlaceFacts {
  lining: LiningFacts | null;
  bill: BillFacts | null;
}

/** Facts that do not follow the time of day. They arrive after the page, because a month's bill takes longer to work out. */
export async function placeFacts(actor: Actor, day: string): Promise<PlaceFacts> {
  const [lining, bill] = await Promise.allSettled([liningFacts(actor), billFacts(actor, day.slice(0, 7))]);
  for (const r of [lining, bill]) if (r.status === "rejected") console.error("[foundry] could not load a place", r.reason);
  return { lining: lining.status === "fulfilled" ? lining.value : null, bill: bill.status === "fulfilled" ? bill.value : null };
}

export async function liningFacts(actor: Actor): Promise<LiningFacts | null> {
  const { active } = await liningOverview(getDb(), actor);
  if (!active) return null;
  const { lining: l, outlook: o, checks, heatsNow } = active;
  return { name: l.name, heats: heatsNow, leftMm: o.estimatedMm, newMm: l.installedMm, limitMm: l.limitMm, heatsLeft: o.heatsLeft, where: checks.at(-1)?.position ?? null, alert: o.state === "PLAN_RELINE" || o.state === "STOP_AND_INSPECT" };
}

async function billFacts(actor: Actor, month: string): Promise<BillFacts | null> {
  const db = getDb();
  const { value: c } = await getBillConfig(db, actor);
  const b = await monthBill(db, actor, month, c);
  if (!b) return null;
  const full = b.fullMonth ?? b.bill;
  const p = b.peaks[0];
  return {
    month,
    peakKva: b.usage.mdKva,
    contractKva: c.contractKva,
    floorKva: full.floorKva,
    total: full.total,
    estimate: b.fullMonth !== null,
    setBy: b.usage.mdKva >= full.floorKva ? "peak" : "minimum",
    peakAt: p ? { day: p.day, startMin: p.startMin, heats: p.heats.map((h) => heatName(h.heatNo)) } : null,
  };
}

/** Share of the lining left, for the 3D furnace. New when nothing is known. */
export const liningShare = (l: LiningFacts | null): number => (l?.leftMm ? Math.max(0.2, Math.min(1, l.leftMm / l.newMm)) : 1);
