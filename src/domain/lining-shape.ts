import type { LiningOutlook, LiningPoint } from "./lining";

/**
 * Thinnest point after a number of heats: straight lines between checks, then the forecast rate the
 * outlook uses. Null when nothing has been measured, or past the last check with no known rate.
 */
export function thinnestAt(heats: number, installedMm: number, checks: LiningPoint[], o: Pick<LiningOutlook, "averageWear" | "recentWear">): number | null {
  if (!checks.length) return null;
  // Two checks at the same heat count: the later one is the truth. One before the first heat replaces the new thickness.
  const byHeats = new Map([[0, installedMm], ...checks.map((c) => [c.heats, c.minMm] as [number, number])]);
  const pts = [...byHeats].map(([h, minMm]) => ({ heats: h, minMm })).sort((a, b) => a.heats - b.heats);
  const i = pts.findIndex((p) => p.heats >= heats);
  if (i === 0) return pts[0].minMm;
  if (i > 0) {
    const [a, b] = [pts[i - 1], pts[i]];
    return a.minMm + ((b.minMm - a.minMm) * (heats - a.heats)) / (b.heats - a.heats);
  }
  const last = pts[pts.length - 1];
  return Math.max(0, last.minMm - Math.max(o.averageWear ?? 0, o.recentWear ?? 0) * (heats - last.heats));
}
