import { dayDemand, type BillConfig, type DemandWindow } from "./bill";
import { evaluateSchedule, meltMinutesFor, optimise, type OptimizerInput, type ScheduleEvaluation } from "./optimizer";

/**
 * What happens to a schedule when moulds are late. The crew keeps the planned start
 * times but cannot start a heat before the last one is tapped and the furnace turned round.
 */
export function replay(input: OptimizerInput, starts: number[], lateBy: number[]): ScheduleEvaluation {
  const late: OptimizerInput = { ...input, heats: input.heats.map((h, k) => ({ ...h, mouldReadyMin: h.mouldReadyMin === null ? null : h.mouldReadyMin + (lateBy[k] ?? 0) })) };
  const actual: number[] = [];
  let prevTap: number | null = null;
  late.heats.forEach((h, k) => {
    const s = prevTap === null ? starts[k] : Math.max(starts[k], prevTap + input.process.turnaroundMinutes);
    const cold = prevTap === null || s - prevTap > input.process.coldGapMinutes;
    actual.push(s);
    prevTap = Math.max(s + meltMinutesFor(late, k, cold), h.mouldReadyMin ?? -Infinity);
  });
  return evaluateSchedule(late, actual);
}

export interface StressRow {
  id: string;
  label: string;
  lateMinutes: number;
  costPaise: number;
  extraPaise: number;
  holdMinutes: number;
  longestHold: number;
  lastTapMin: number;
  /** Rules that break, by their check label. */
  broken: string[];
}

const row = (id: string, label: string, lateMinutes: number, e: ScheduleEvaluation, basePaise: number): StressRow => ({
  id,
  label,
  lateMinutes,
  costPaise: e.totals.costPaise,
  extraPaise: e.totals.costPaise - basePaise,
  holdMinutes: e.totals.holdMinutes,
  longestHold: Math.max(0, ...e.items.map((i) => i.holdMin)),
  lastTapMin: e.totals.lastTapMin ?? 0,
  broken: e.checks.filter((c) => c.status === "FAIL").map((c) => c.label),
});

export const LATE_STEPS = [10, 20, 30, 45] as const;

export interface StressResult {
  onTime: ScheduleEvaluation;
  /** Every mould late by the same amount. */
  allLate: StressRow[];
  /** One mould late by 30 minutes, for each heat. */
  oneLate: StressRow[];
  /** Largest delay on every mould at once that still keeps every rule, in minutes up to 120. */
  tolerance: number;
}

export function stressTest(input: OptimizerInput, starts: number[]): StressResult {
  const n = input.heats.length;
  const all = (m: number) => replay(input, starts, Array(n).fill(m));
  const onTime = all(0);
  const base = onTime.totals.costPaise;
  let tolerance = 0;
  if (onTime.feasible) while (tolerance < 120 && all(tolerance + 1).feasible) tolerance++;
  return {
    onTime,
    allLate: LATE_STEPS.map((m) => row(`all-${m}`, `Every mould ${m} min late`, m, all(m), base)),
    oneLate: input.heats
      .map((h, k) => ({ h, k }))
      .filter(({ h }) => h.mouldReadyMin !== null)
      .map(({ h, k }) => row(h.key, h.label, 30, replay(input, starts, Array.from({ length: n }, (_, i) => (i === k ? 30 : 0))), base)),
    tolerance,
  };
}

/** The cheapest schedule if every mould were `buffer` minutes later than planned. Null when none fits. */
export function bufferedStarts(input: OptimizerInput, buffer: number): number[] | null {
  const r = optimise({ ...input, heats: input.heats.map((h) => ({ ...h, mouldReadyMin: h.mouldReadyMin === null ? null : h.mouldReadyMin + buffer })) });
  return r.recommended?.items.map((i) => i.startMin) ?? null;
}

/** Highest demand windows of a planned day, with the plant's other load added. */
export function scheduleDemand(input: OptimizerInput, e: ScheduleEvaluation, config: BillConfig, day: string): DemandWindow[] {
  const kwh = new Float64Array(1440);
  for (const i of e.items) {
    const melt = i.meltEndMin - i.startMin;
    for (let m = Math.max(0, i.startMin); m < Math.min(1440, i.meltEndMin); m++) kwh[m] += i.meltKwh / melt;
    for (let m = Math.max(0, i.meltEndMin); m < Math.min(1440, i.tapMin); m++) kwh[m] += input.process.holdingKw / 60;
  }
  return dayDemand(config, day, kwh, true).sort((a, b) => b.kva - a.kva);
}
