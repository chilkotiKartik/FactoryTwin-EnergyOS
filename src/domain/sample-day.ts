import { deckDayInput, deckPeriods } from "./deck";
import { optimise, type ScheduleEvaluation } from "./optimizer";

export interface RateWindow {
  startMin: number;
  endMin: number;
  kind: string;
  ratePaise: number;
}

/** The day's tariff as back-to-back windows, including the normal hours between the named ones. */
function windowsOf(pricePaise: ArrayLike<number>): RateWindow[] {
  const named = deckPeriods();
  const kindAt = (m: number) => named.find((w) => m >= w.startMin && m < w.endMin)?.kind ?? "NORMAL";
  const out: RateWindow[] = [];
  for (let m = 0; m < 1440; m++) {
    const last = out[out.length - 1];
    if (last && last.kind === kindAt(m) && last.ratePaise === pricePaise[m]) last.endMin = m + 1;
    else out.push({ startMin: m, endMin: m + 1, kind: kindAt(m), ratePaise: pricePaise[m] });
  }
  return out;
}

/**
 * The simulated day the public pages talk about: 12 heats as they ran, the
 * optimiser's plan for the same heats, and the heat that waited longest.
 */
export function sampleDay() {
  const input = deckDayInput();
  const { current, recommended } = optimise(input);
  if (!recommended) throw new Error("The sample day should always have a feasible schedule.");
  const late = current.items.reduce((a, b) => (b.holdMin > a.holdMin ? b : a));
  const lateNo = current.items.indexOf(late) + 1;
  const latePlanned = recommended.items[lateNo - 1];
  let holdPaise = 0;
  for (let m = late.meltEndMin; m < late.tapMin; m++) holdPaise += (input.process.holdingKw / 60) * input.pricePaise[m];
  const costPaise = (e: ScheduleEvaluation) => e.totals.costPaise;
  return { input, current, recommended, late, lateNo, latePlanned, holdPaise, savedPaise: costPaise(current) - costPaise(recommended), windows: windowsOf(input.pricePaise) };
}
