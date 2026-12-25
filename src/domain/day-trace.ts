/** Furnace power over one day, as drawn on the chart paper. Minutes are local minutes of the day. */
export interface RunHeat {
  key: string;
  startMin: number;
  meltEndMin: number;
  tapMin: number;
  /** Energy used while melting, kWh. */
  meltKwh: number;
}

export interface TracePoint {
  m: number;
  kw: number | null;
}

export interface RateBand {
  startMin: number;
  endMin: number;
  ratePaise: number;
}

/** Top of the printed scale. */
export const CHART_KW = 640;

const meltKw = (h: RunHeat) => (h.meltEndMin > h.startMin ? (h.meltKwh * 60) / (h.meltEndMin - h.startMin) : 0);

/** Minute readings a planned day would give: full power while melting, holding power until the tap. */
export function pointsFromRun(heats: RunHeat[], holdingKw: number, fromMin: number, toMin: number): TracePoint[] {
  const out: TracePoint[] = [];
  for (let m = fromMin; m < toMin; m++) {
    const h = heats.find((x) => m >= x.startMin && m < x.tapMin);
    out.push({ m, kw: !h ? 0 : m < h.meltEndMin ? meltKw(h) : holdingKw });
  }
  return out;
}

const y = (kw: number) => +(CHART_KW - Math.min(kw, CHART_KW)).toFixed(1);

/** SVG path for a planned day. Accepts fractional minutes, so it can be drawn part-way between two plans. */
export function runPath(heats: RunHeat[], holdingKw: number, fromMin: number, toMin: number): string {
  let d = `M${fromMin},${y(0)}`;
  for (const h of [...heats].sort((a, b) => a.startMin - b.startMin)) {
    d += `H${+h.startMin.toFixed(2)}V${y(meltKw(h))}H${+h.meltEndMin.toFixed(2)}`;
    if (h.tapMin > h.meltEndMin) d += `V${y(holdingKw)}H${+h.tapMin.toFixed(2)}`;
    d += `V${y(0)}`;
  }
  return `${d}H${toMin}`;
}

/** SVG path for meter readings. A missing reading lifts the pen: gaps stay blank and are never joined up. */
export function readingsPath(points: TracePoint[], fromMin: number, toMin: number): string {
  let d = "";
  let down = false;
  for (const p of points) {
    if (p.m < fromMin || p.m >= toMin) continue;
    if (p.kw === null) {
      down = false;
      continue;
    }
    d += `${down ? "L" : "M"}${p.m},${y(p.kw)}H${p.m + 1}`;
    down = true;
  }
  return d;
}

/** Energy and cost up to (not including) a minute. Minutes with no reading or no rate add nothing. */
export function runningTotals(points: TracePoint[], bands: RateBand[], untilMin: number): { kwh: number; costPaise: number } {
  let kwh = 0;
  let costPaise = 0;
  for (const p of points) {
    if (p.m >= untilMin || !p.kw) continue;
    const e = p.kw / 60;
    kwh += e;
    costPaise += e * (bands.find((b) => p.m >= b.startMin && p.m < b.endMin)?.ratePaise ?? 0);
  }
  return { kwh, costPaise };
}
