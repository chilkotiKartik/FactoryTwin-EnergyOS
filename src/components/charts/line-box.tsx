export interface LineSeries {
  name: string;
  color: string;
  dashed?: boolean;
  dots?: boolean;
  points: { x: number; y: number; title?: string }[];
}

/**
 * A small line chart. Lines are SVG and stretch to the box; all text is HTML, so it
 * stays the same size on a phone.
 */
export function LineBox({ label, series, x, y, refs = [], unit, height = 220 }: { label: string; series: LineSeries[]; x: { min: number; max: number; ticks: { at: number; label: string }[] }; y: { min: number; max: number; ticks: number[] }; refs?: { at: number; label: string; color: string }[]; unit: string; height?: number }) {
  const px = (v: number) => (100 * (v - x.min)) / Math.max(1e-9, x.max - x.min);
  const py = (v: number) => 100 - (100 * (v - y.min)) / Math.max(1e-9, y.max - y.min);
  return (
    <figure className="min-w-0">
      <ul className="mb-3 flex flex-wrap gap-x-5 gap-y-1 text-[14px] text-ink-2">
        {series.map((s) => (
          <li key={s.name} className="flex items-center gap-2">
            <span aria-hidden className="w-5 border-t-2" style={{ borderColor: s.color, borderStyle: s.dashed ? "dashed" : "solid" }} />
            {s.name}
          </li>
        ))}
        {refs.map((r) => (
          <li key={r.label} className="flex items-center gap-2">
            <span aria-hidden className="w-5 border-t" style={{ borderColor: r.color }} />
            {r.label}
          </li>
        ))}
        <li className="text-ink-3">{unit}</li>
      </ul>
      <div className="flex">
        <div className="relative w-14 shrink-0" style={{ height }} aria-hidden>
          {y.ticks.map((t) => (
            <span key={t} className="num absolute right-2 -translate-y-1/2 text-[13px] text-ink-3" style={{ top: `${py(t)}%` }}>
              {t.toLocaleString("en-IN")}
            </span>
          ))}
        </div>
        <div className="relative min-w-0 flex-1" style={{ height }} role="img" aria-label={label}>
          <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible" aria-hidden>
            {y.ticks.map((t) => (
              <line key={t} x1="0" x2="100" y1={py(t)} y2={py(t)} stroke="var(--line)" vectorEffect="non-scaling-stroke" />
            ))}
            {refs.map((r) => (
              <line key={r.label} x1="0" x2="100" y1={py(r.at)} y2={py(r.at)} stroke={r.color} vectorEffect="non-scaling-stroke" />
            ))}
            {series.map((s) => (
              <polyline key={s.name} points={s.points.map((p) => `${px(p.x)},${py(p.y)}`).join(" ")} fill="none" stroke={s.color} strokeWidth="2" strokeDasharray={s.dashed ? "5 4" : undefined} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
            ))}
          </svg>
          {series
            .filter((s) => s.dots)
            .flatMap((s) => s.points.map((p) => <span key={`${s.name}-${p.x}`} title={p.title} className="absolute size-2 -translate-x-1/2 -translate-y-1/2 rounded-full" style={{ left: `${px(p.x)}%`, top: `${py(p.y)}%`, background: s.color }} />))}
        </div>
      </div>
      <div className="relative ml-14 mt-2 h-5" aria-hidden>
        {x.ticks.map((t, i) => (
          <span key={t.label} className="num absolute whitespace-nowrap text-[13px] text-ink-3" style={{ left: `${px(t.at)}%`, transform: i === 0 ? undefined : i === x.ticks.length - 1 ? "translateX(-100%)" : "translateX(-50%)" }}>
            {t.label}
          </span>
        ))}
      </div>
    </figure>
  );
}

/** Three or so round tick values covering a range. */
export function niceTicks(min: number, max: number, n = 4): number[] {
  const raw = Math.max(1e-9, max - min) / n;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((k) => k * mag).find((s) => s >= raw)!;
  const out: number[] = [];
  for (let v = Math.floor(min / step) * step; v < max + step - 1e-9; v += step) out.push(Number(v.toFixed(6)));
  return out;
}
