import type { LivePlan } from "./live-shift";

const START_READINGS = 5;
const POUR_READINGS = 3;

/**
 * Taps the furnace crew may have forgotten, judged from the meter. A suggestion only:
 * the crew says yes or no, and nothing is saved without their tap.
 */
export function missedTaps(
  readings: { min: number; kw: number }[],
  plan: LivePlan,
  cfg: { ratedKw: number; holdingKw: number },
): { kind: "START" | "POUR"; heatId: string; atMin: number }[] {
  const heat = plan.heats.find((h) => h.heat.id === plan.currentId);
  if (!heat) return [];
  // Power drawn before the last pour belongs to the heat before.
  const since = heat.started ? heat.metalReadyMin : Math.max(-Infinity, ...plan.heats.filter((h) => h.poured).map((h) => h.pourMin + 1));
  const fits = heat.started ? (kw: number) => kw < cfg.holdingKw / 2 : (kw: number) => kw >= cfg.ratedKw / 2;
  let run = 0;
  let first = 0;
  for (let i = readings.length - 1; i >= 0 && readings[i].min >= since && fits(readings[i].kw); i--) {
    run++;
    first = readings[i].min;
  }
  if (run < (heat.started ? POUR_READINGS : START_READINGS)) return [];
  return [{ kind: heat.started ? "POUR" : "START", heatId: heat.heat.id, atMin: first }];
}
