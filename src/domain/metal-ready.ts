import { segmentTrace, type AnalysisConfig, type TracePoint } from "./anomaly";

/** A gap this short cannot hide when full power ended, so it does not make the time unknown. */
const SMALL_GAP_MIN = 2;

export interface MeltTimes {
  startAt: number;
  tapAt: number | null;
  /** Written with the heat. Heats that people log themselves have none. */
  meltEndAt: number | null;
  /** When the next heat started. It ends the search for a heat nobody wrote a tap time for. */
  nextStartAt?: number | null;
}

/**
 * When a heat's metal was ready: the end of the last full-power melting period on the meter.
 * Without readings it is the stored time. Null means nobody can tell, or the heat is still melting.
 * `points` must be in time order.
 */
export function metalReady(h: MeltTimes, points: TracePoint[], cfg: AnalysisConfig): number | null {
  const step = cfg.intervalSeconds * 1000;
  const from = firstAt(points, h.startAt);
  const stop = h.tapAt ?? h.nextStartAt ?? null;
  const to = stop === null ? points.length : firstAt(points, stop);
  if (to <= from) return h.meltEndAt;
  const end = h.tapAt ?? points[to - 1].ts + step;
  const phases = segmentTrace(points.slice(from, to), h.startAt, end, cfg);
  const i = phases.findLastIndex((p) => p.kind === "MELT");
  if (i < 0) return h.meltEndAt;
  const after = phases[i + 1];
  if (!after) return h.tapAt;
  return after.kind === "MISSING" && after.minutes > SMALL_GAP_MIN ? null : phases[i].to;
}

function firstAt(points: TracePoint[], ts: number): number {
  let lo = 0;
  let hi = points.length;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (points[mid].ts < ts) lo = mid + 1;
    else hi = mid;
  }
  return lo;
}
