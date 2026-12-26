import type { HeatCurve } from "@/server/services/curves";

const TOP_KW = 640;

/** One heat's power, drawn on the same time scale as its neighbours. The waiting part is shaded. */
export function Curve({ curve, minutes, className, name }: { curve: HeatCurve | undefined; minutes: number; className?: string; name: string }) {
  if (!curve || curve.kw.every((k) => k === null)) return <span className="text-[14px] text-ink-3">No meter readings</span>;
  const n = curve.kw.length;
  let d = "";
  let down = false;
  curve.kw.forEach((kw, m) => {
    if (kw === null) {
      down = false;
      return;
    }
    d += `${down ? "L" : "M"}${m},${(TOP_KW - Math.min(kw, TOP_KW)).toFixed(0)}H${m + 1}`;
    down = true;
  });
  const waits = curve.readyMin !== null && n - curve.readyMin >= 1;
  return (
    <svg viewBox={`0 0 ${minutes} ${TOP_KW}`} preserveAspectRatio="none" className={className} role="img" aria-label={`${name}: power over ${n} minutes${waits ? `, waiting for the last ${Math.round(n - curve.readyMin!)}` : ""}`}>
      {waits ? <rect x={curve.readyMin!} width={n - curve.readyMin!} height={TOP_KW} fill="#f2a48a" opacity={0.75} /> : null}
      <path d={d} fill="none" stroke="var(--ink)" strokeWidth={1.6} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <line x1={0} x2={minutes} y1={TOP_KW} y2={TOP_KW} stroke="var(--line-strong)" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** Where a heat landed against its expected energy: the middle mark is expected, the ends are 20% either side. */
export function Gauge({ pct, alert }: { pct: number; alert: boolean }) {
  const x = 50 + Math.max(-20, Math.min(20, pct)) * 2.4;
  return (
    <span aria-hidden className="relative inline-block h-5 w-[104px] shrink-0 align-middle">
      <i className="absolute inset-x-0 top-1/2 border-t border-line-strong" />
      <i className="absolute inset-y-0.5 left-1/2 border-l-2 border-ink" />
      <i className="absolute top-1/2 h-1.5 -translate-y-1/2" style={{ left: `${Math.min(50, x)}%`, width: `${Math.abs(x - 50)}%`, background: alert ? "#d9764f" : "#9fb0ac" }} />
      <i className={`absolute top-0.5 h-4 w-[5px] -translate-x-1/2 ${alert ? "bg-amber" : "bg-ink-2"}`} style={{ left: `${x}%` }} />
    </span>
  );
}
