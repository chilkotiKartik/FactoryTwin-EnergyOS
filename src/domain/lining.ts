/**
 * Lining wear from thickness measurements.
 *
 *   wear per heat = (installed − thinnest measured) / heats
 *   heats left    = (thinnest measured − limit) / wear per heat
 *
 * The limit has to come from the furnace or refractory maker. Without one the app
 * gives no estimate. A number here never replaces looking at the lining.
 */

export interface LiningSpec {
  installedMm: number;
  limitMm: number | null;
  plannedHeats: number;
}

export interface LiningPoint {
  heats: number;
  minMm: number;
}

export interface LiningOutlook {
  heats: number;
  latestMm: number | null;
  wornPct: number | null;
  /** mm per heat over the whole campaign and between the last two checks. */
  averageWear: number | null;
  recentWear: number | null;
  /** Thickness expected now, from the last check and the faster of the two rates. */
  estimatedMm: number | null;
  heatsLeft: number | null;
  heatsSinceCheck: number | null;
  state: "NO_LIMIT" | "NO_CHECK" | "ON_TRACK" | "PLAN_RELINE" | "STOP_AND_INSPECT";
  reason: string;
}

/** Plan the reline when fewer heats than this remain. Two working days at 12 heats a day. */
export const RELINE_NOTICE_HEATS = 24;

export function liningOutlook(spec: LiningSpec, points: LiningPoint[], heatsNow: number): LiningOutlook {
  const pts = [...points].sort((a, b) => a.heats - b.heats);
  const last = pts.at(-1) ?? null;
  const base = {
    heats: heatsNow,
    latestMm: last?.minMm ?? null,
    wornPct: null,
    averageWear: null,
    recentWear: null,
    estimatedMm: null,
    heatsLeft: null,
    heatsSinceCheck: last ? Math.max(0, heatsNow - last.heats) : null,
  };
  if (!last) return { ...base, state: "NO_CHECK", reason: "No thickness has been measured on this lining yet." };
  const averageWear = last.heats > 0 ? Math.max(0, (spec.installedMm - last.minMm) / last.heats) : null;
  const before = [...pts].reverse().find((p) => p.heats < last.heats);
  const recentWear = before ? Math.max(0, (before.minMm - last.minMm) / (last.heats - before.heats)) : null;
  const rate = Math.max(averageWear ?? 0, recentWear ?? 0);
  const estimatedMm = last.minMm - rate * (heatsNow - last.heats);
  const out = { ...base, averageWear, recentWear, estimatedMm };
  if (spec.limitMm === null) return { ...out, state: "NO_LIMIT", reason: "Enter the minimum thickness from your furnace or refractory maker to get an estimate." };
  const wornPct = (100 * (spec.installedMm - estimatedMm)) / Math.max(1e-9, spec.installedMm - spec.limitMm);
  const heatsLeft = rate > 0 ? Math.max(0, Math.floor((estimatedMm - spec.limitMm) / rate)) : null;
  const full = { ...out, wornPct, heatsLeft };
  if (last.minMm <= spec.limitMm) return { ...full, heatsLeft: 0, state: "STOP_AND_INSPECT", reason: `The last check measured ${last.minMm} mm. The limit is ${spec.limitMm} mm.` };
  if (estimatedMm <= spec.limitMm) return { ...full, heatsLeft: 0, state: "STOP_AND_INSPECT", reason: "At the measured wear rate the lining has reached its limit since the last check." };
  if (heatsLeft !== null && heatsLeft <= RELINE_NOTICE_HEATS) return { ...full, state: "PLAN_RELINE", reason: `About ${heatsLeft} heats remain at the faster measured wear rate.` };
  if (heatsNow >= spec.plannedHeats) return { ...full, state: "PLAN_RELINE", reason: `The lining has passed its planned life of ${spec.plannedHeats} heats.` };
  return { ...full, state: "ON_TRACK", reason: heatsLeft === null ? "No wear has been measured yet." : `About ${heatsLeft} heats remain at the faster measured wear rate.` };
}

export interface LiningEnergyPoint {
  fromHeat: number;
  toHeat: number;
  kwhPerTonne: number;
  heats: number;
}

/** Melting energy per tonne (holding taken out) in groups of heats, to compare a new lining with a worn one. */
export function energyByLiningAge(heats: { meterKwh: number | null; holdingKwh: number | null; pouredKg: number | null; coldStart: boolean }[], size = 25, firstHeat = 1): LiningEnergyPoint[] {
  const out: LiningEnergyPoint[] = [];
  for (let i = 0; i < heats.length; i += size) {
    const g = heats.slice(i, i + size).filter((h) => !h.coldStart && h.meterKwh !== null && h.pouredKg);
    if (g.length < 5) continue;
    const kwh = g.reduce((s, h) => s + h.meterKwh! - (h.holdingKwh ?? 0), 0);
    const t = g.reduce((s, h) => s + h.pouredKg! / 1000, 0);
    out.push({ fromHeat: firstHeat + i, toHeat: firstHeat + Math.min(heats.length, i + size) - 1, kwhPerTonne: kwh / t, heats: g.length });
  }
  return out;
}
