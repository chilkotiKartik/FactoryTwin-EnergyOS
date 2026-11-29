"use client";

import { useMemo, useRef, useState, useEffect, useId } from "react";
import { useRouter } from "next/navigation";
import { X } from "lucide-react";
import { hhmm, fmt, inr } from "@/lib/format";
import { windowStats } from "@/domain/window";

export interface TimelineHeat {
  id: string;
  heatNo: string;
  startMin: number;
  meltEndMin: number | null;
  tapMin: number | null;
  holdingMinutes: number | null;
  flagged: boolean;
  mouldSet: number | null;
  mouldReadyMin: number | null;
}

export interface TimelineProps {
  points: { m: number; kw: number | null }[];
  heats: TimelineHeat[];
  tariffBands: { startMin: number; endMin: number; kind: string; label: string; ratePaise: number }[];
  fromMin?: number;
  toMin?: number;
  highlightHeatId?: string | null;
  /** Holding phases from the trace (minute ranges) to emphasise. */
  holdSpans?: { fromMin: number; toMin: number }[];
  height?: number;
  linkHeats?: boolean;
  ariaLabel: string;
}

const BAND_FILL: Record<string, string> = { SOLAR: "var(--band-solar)", PEAK: "var(--band-peak)", OFFPEAK: "var(--band-offpeak)" };

function useWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [w, setW] = useState(800);
  useEffect(() => {
    if (!ref.current) return;
    const ro = new ResizeObserver(([e]) => setW(Math.max(280, Math.round(e.contentRect.width))));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, w] as const;
}

/**
 * The core evidence view: 1-minute furnace power with tariff windows behind it
 * and each heat's melting and holding intervals beneath. Gaps in meter data are
 * drawn as gaps, never interpolated.
 */
export function EnergyTimeline({ points, heats, tariffBands, fromMin, toMin, highlightHeatId, holdSpans, height = 260, linkHeats = true, ariaLabel }: TimelineProps) {
  const router = useRouter();
  const pid = useId().replace(/:/g, "");
  const [wrapRef, width] = useWidth<HTMLDivElement>();
  const [hover, setHover] = useState<number | null>(null);
  // Window inspector: drag across the plot to select a time window.
  const [dragFrom, setDragFrom] = useState<number | null>(null);
  const [sel, setSel] = useState<{ a: number; b: number } | null>(null);

  const auto = useMemo(() => {
    const active = points.filter((p) => p.kw !== null && p.kw > 1).map((p) => p.m);
    const hs = heats.flatMap((h) => [h.startMin, h.tapMin ?? h.startMin]);
    const all = [...active, ...hs];
    if (!all.length) return { a: 300, b: 1320 };
    return { a: Math.max(0, Math.floor((Math.min(...all) - 30) / 60) * 60), b: Math.min(1440, Math.ceil((Math.max(...all) + 30) / 60) * 60) };
  }, [points, heats]);
  const x0 = fromMin ?? auto.a;
  const x1 = toMin ?? auto.b;

  const padL = 44;
  const padR = 10;
  const plotTop = 22;
  const laneH = 26;
  const plotH = height - plotTop - laneH - 30;
  const innerW = width - padL - padR;
  const maxKw = Math.max(600, ...points.map((p) => p.kw ?? 0)) * 1.05;
  const sx = (m: number) => padL + ((m - x0) / (x1 - x0)) * innerW;
  const sy = (kw: number) => plotTop + plotH - (kw / maxKw) * plotH;

  const visible = points.filter((p) => p.m >= x0 && p.m <= x1);
  const segments: string[] = [];
  const areas: string[] = [];
  let cur = "";
  let segX0 = 0;
  let segX1 = 0;
  const base = sy(0).toFixed(1);
  const close = () => {
    if (!cur) return;
    segments.push(cur);
    areas.push(`${cur}L${segX1.toFixed(1)},${base}L${segX0.toFixed(1)},${base}Z`);
  };
  for (const p of visible) {
    if (p.kw === null) {
      close();
      cur = "";
      continue;
    }
    if (!cur) segX0 = sx(p.m);
    segX1 = sx(p.m + 1);
    // Step shape: each reading holds its value for its minute.
    cur += `${cur ? "L" : "M"}${sx(p.m).toFixed(1)},${sy(p.kw).toFixed(1)}L${sx(p.m + 1).toFixed(1)},${sy(p.kw).toFixed(1)}`;
  }
  close();
  const gaps: { a: number; b: number }[] = [];
  let gs: number | null = null;
  for (const p of visible) {
    if (p.kw === null && gs === null) gs = p.m;
    if (p.kw !== null && gs !== null) {
      gaps.push({ a: gs, b: p.m });
      gs = null;
    }
  }
  if (gs !== null) gaps.push({ a: gs, b: x1 });
  // Only show gaps that fall inside heats (missing data where production ran).
  const heatGaps = gaps.filter((g) => heats.some((h) => h.tapMin !== null && g.a < h.tapMin && h.startMin < g.b));

  const tickStep = x1 - x0 > 600 ? 120 : x1 - x0 > 240 ? 60 : 15;
  const ticks: number[] = [];
  for (let t = Math.ceil(x0 / tickStep) * tickStep; t <= x1; t += tickStep) ticks.push(t);
  const kwTicks = [0, 200, 400, 600].filter((k) => k <= maxKw);

  const laneY = plotTop + plotH + 8;
  const hoverPoint = hover !== null ? points[hover] : null;
  const hoverHeat = hover !== null ? heats.find((h) => h.tapMin !== null && hover >= h.startMin && hover < h.tapMin) : null;
  const hoverBand = hover !== null ? tariffBands.find((b) => hover >= b.startMin && hover < b.endMin) : null;
  const phase = hoverHeat ? (hoverHeat.meltEndMin !== null && hover! >= hoverHeat.meltEndMin ? "holding / waiting" : "melting") : "between heats";

  function minuteAt(e: React.PointerEvent<SVGSVGElement>): number | null {
    const r = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * width;
    if (px < padL || px > width - padR) return null;
    return Math.max(0, Math.min(1439, Math.floor(x0 + ((px - padL) / innerW) * (x1 - x0))));
  }

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    const m = minuteAt(e);
    if (dragFrom !== null && m !== null) setSel({ a: dragFrom, b: m + 1 });
    setHover(dragFrom !== null ? null : m);
  }

  function onDown(e: React.PointerEvent<SVGSVGElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    const py = ((e.clientY - r.top) / r.height) * height;
    const m = minuteAt(e);
    // Only the power plot starts a selection; the heat lane keeps its click-to-open.
    if (m === null || py > plotTop + plotH || e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    setDragFrom(m);
    setSel(null);
  }

  function onUp() {
    if (dragFrom === null) return;
    setDragFrom(null);
    setSel((cur) => (cur && Math.abs(cur.b - cur.a) >= 3 ? cur : null));
  }

  useEffect(() => {
    if (!sel) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSel(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [sel]);

  const stats = sel && dragFrom === null ? windowStats(points, tariffBands, heats, sel.a, sel.b) : null;
  const selA = sel ? Math.min(sel.a, sel.b) : 0;
  const selB = sel ? Math.max(sel.a, sel.b) : 0;

  return (
    <div ref={wrapRef} className="relative w-full select-none overflow-x-clip">
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={ariaLabel}
        data-testid="energy-timeline"
        onPointerMove={onMove}
        onPointerDown={onDown}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        onDoubleClick={() => setSel(null)}
        onPointerLeave={() => setHover(null)}
        className="block cursor-crosshair touch-pan-y"
      >
        <defs>
          <pattern id={`hold-${pid}`} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(135)">
            <rect width="6" height="6" fill="var(--amber-soft)" />
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--amber-mark)" strokeWidth="2.2" />
          </pattern>
          <pattern id={`gap-${pid}`} patternUnits="userSpaceOnUse" width="6" height="6" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="6" stroke="var(--ink-3)" strokeWidth="1" />
          </pattern>
          <linearGradient id={`area-${pid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.32" />
            <stop offset="60%" stopColor="#22c55e" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
          </linearGradient>
          <linearGradient id={`line-${pid}`} x1="0" y1="0" x2="1" y2="0">
            <stop offset="0%" stopColor="#4ade80" />
            <stop offset="55%" stopColor="#22d3ee" />
            <stop offset="100%" stopColor="#a78bfa" />
          </linearGradient>
          <linearGradient id={`melt-${pid}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#64748b" />
            <stop offset="100%" stopColor="#334155" />
          </linearGradient>
          <filter id={`glow-${pid}`} x="-5%" y="-20%" width="110%" height="140%">
            <feGaussianBlur stdDeviation="2.2" result="b" />
            <feMerge>
              <feMergeNode in="b" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
          <clipPath id={`clip-${pid}`}>
            <rect x={padL} y={0} width={innerW} height={height} />
          </clipPath>
        </defs>

        <g clipPath={`url(#clip-${pid})`}>
          {tariffBands
            .filter((b) => b.kind !== "NORMAL" && b.endMin > x0 && b.startMin < x1)
            .map((b) => (
              <g key={`${b.startMin}-${b.kind}`}>
                <rect x={sx(Math.max(b.startMin, x0))} y={plotTop} width={sx(Math.min(b.endMin, x1)) - sx(Math.max(b.startMin, x0))} height={plotH} fill={BAND_FILL[b.kind] ?? "transparent"} />
                <text
                  {...(padL + innerW - sx(Math.max(b.startMin, x0)) < 170 ? { x: sx(Math.min(b.endMin, x1)) - 4, textAnchor: "end" as const } : { x: sx(Math.max(b.startMin, x0)) + 4 })}
                  y={plotTop - 6}
                  className="fill-ink-3 text-[10.5px]"
                >
                  {b.label} · ₹{(b.ratePaise / 100).toFixed(2)}
                </text>
              </g>
            ))}
          {highlightHeatId
            ? heats
                .filter((h) => h.id === highlightHeatId && h.tapMin !== null)
                .map((h) => <rect key="hl" x={sx(h.startMin)} y={plotTop} width={sx(h.tapMin!) - sx(h.startMin)} height={plotH} fill="var(--blue)" opacity={0.06} />)
            : null}
          {holdSpans?.map((s) => (
            <rect key={`hs-${s.fromMin}`} x={sx(s.fromMin)} y={plotTop} width={sx(s.toMin) - sx(s.fromMin)} height={plotH} fill={`url(#hold-${pid})`} opacity={0.55} />
          ))}
          {heatGaps.map((g) => (
            <g key={`gap-${g.a}`}>
              <rect x={sx(g.a)} y={plotTop} width={sx(g.b) - sx(g.a)} height={plotH} fill={`url(#gap-${pid})`} opacity={0.5} />
              <text x={sx(g.a) + 3} y={plotTop + 12} className="fill-ink-2 text-[10.5px] font-semibold">
                No data
              </text>
            </g>
          ))}
        </g>

        {kwTicks.map((k) => (
          <g key={k}>
            <line x1={padL} x2={width - padR} y1={sy(k)} y2={sy(k)} stroke="var(--line)" strokeDasharray={k === 0 ? undefined : "2 3"} />
            <text x={padL - 6} y={sy(k) + 3.5} textAnchor="end" className="num fill-ink-3 text-[10.5px]">
              {k}
            </text>
          </g>
        ))}
        <text x={4} y={plotTop - 6} className="fill-ink-3 text-[10.5px]">
          kW
        </text>

        <g clipPath={`url(#clip-${pid})`}>
          {areas.map((d, i) => (
            <path key={`a${i}`} d={d} fill={`url(#area-${pid})`} className="fade-in-late" />
          ))}
          {segments.map((d, i) => (
            <path key={i} d={d} pathLength={1} fill="none" stroke={`url(#line-${pid})`} strokeWidth={1.6} strokeLinejoin="round" filter={`url(#glow-${pid})`} className="draw" />
          ))}
        </g>

        {/* Heat lane */}
        <g clipPath={`url(#clip-${pid})`}>
          {heats
            .filter((h) => h.tapMin !== null && h.tapMin > x0 && h.startMin < x1)
            .map((h) => {
              const meltEnd = h.meltEndMin ?? h.tapMin!;
              const xa = sx(h.startMin);
              const xm = sx(meltEnd);
              const xb = sx(h.tapMin!);
              const isHl = highlightHeatId === h.id;
              const label = xb - xa > 26;
              const body = (
                <g>
                  <title>{`${h.heatNo}: ${hhmm(h.startMin)}–${hhmm(h.tapMin)}${h.holdingMinutes ? `, holding ${Math.round(h.holdingMinutes)} min` : ""}${h.flagged ? " (flagged)" : ""}`}</title>
                  <rect x={xa} y={laneY} width={Math.max(1, xm - xa - 1)} height={laneH - 8} rx={2} fill={isHl ? "var(--blue)" : `url(#melt-${pid})`} opacity={isHl || !highlightHeatId ? 1 : 0.45} className="transition-opacity" />
                  {xb > xm ? <rect x={xm} y={laneY} width={Math.max(1, xb - xm - 1)} height={laneH - 8} rx={2} fill={`url(#hold-${pid})`} stroke="var(--amber-mark)" strokeWidth={0.8} /> : null}
                  {h.flagged ? <rect x={xa - 1.5} y={laneY - 1.5} width={xb - xa + 2} height={laneH - 5} rx={3} fill="none" stroke="var(--amber-mark)" strokeWidth={1.5} className="glow-amber" /> : null}
                  {label ? (
                    <text x={xa + 3} y={laneY + laneH + 4} className={`num text-[10px] ${h.flagged ? "fill-amber font-semibold" : "fill-ink-3"}`}>
                      {h.heatNo}
                    </text>
                  ) : null}
                  {h.mouldReadyMin !== null && h.mouldReadyMin > h.startMin && h.mouldReadyMin <= (h.tapMin ?? 0) + 1 && h.holdingMinutes ? (
                    <line x1={sx(h.mouldReadyMin)} x2={sx(h.mouldReadyMin)} y1={laneY - 4} y2={laneY + laneH - 4} stroke="var(--teal)" strokeWidth={2} className="glow-teal" />
                  ) : null}
                </g>
              );
              return linkHeats ? (
                <g
                  key={h.id}
                  role="link"
                  tabIndex={0}
                  aria-label={`Open heat ${h.heatNo}`}
                  className="cursor-pointer transition-opacity hover:opacity-80 focus:outline-none [&:focus>g>rect]:stroke-blue"
                  onClick={() => router.push(`/heats/${h.id}`)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") router.push(`/heats/${h.id}`);
                  }}
                >
                  {body}
                </g>
              ) : (
                <g key={h.id}>{body}</g>
              );
            })}
        </g>

        {ticks.map((t) => (
          <text key={t} x={sx(t)} y={height - 4} textAnchor="middle" className="num fill-ink-3 text-[10.5px]">
            {hhmm(t)}
          </text>
        ))}

        {sel ? (
          <g pointerEvents="none" data-testid="window-selection">
            <rect x={sx(Math.max(selA, x0))} y={plotTop} width={Math.max(1, sx(Math.min(selB, x1)) - sx(Math.max(selA, x0)))} height={plotH} fill="var(--blue)" opacity={0.12} />
            <line x1={sx(selA)} x2={sx(selA)} y1={plotTop} y2={plotTop + plotH} stroke="var(--blue)" strokeWidth={1.5} />
            <line x1={sx(selB)} x2={sx(selB)} y1={plotTop} y2={plotTop + plotH} stroke="var(--blue)" strokeWidth={1.5} />
          </g>
        ) : null}

        {hover !== null ? (
          <g pointerEvents="none">
            <line x1={sx(hover + 0.5)} x2={sx(hover + 0.5)} y1={plotTop} y2={laneY + laneH - 6} stroke="#22d3ee" strokeWidth={1} opacity={0.7} strokeDasharray="3 3" />
            {hoverPoint?.kw != null ? <circle cx={sx(hover + 0.5)} cy={sy(hoverPoint.kw)} r={4} fill="#22d3ee" stroke="var(--canvas)" strokeWidth={2} filter={`url(#glow-${pid})`} /> : null}
          </g>
        ) : null}
      </svg>

      {hover !== null ? (
        <div
          className="pointer-events-none absolute z-10 rounded-lg border border-accent-2/30 bg-surface-solid/90 px-3 py-2 text-[12px] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.8),0_0_20px_-8px_rgba(34,211,238,0.5)] backdrop-blur-md"
          style={{ left: Math.min(Math.max(sx(hover) + 12, 0), width - 190), top: 8, width: 180 }}
        >
          <p className="num font-semibold text-accent-2">{hhmm(hover)}</p>
          <p className="num text-ink-2">{hoverPoint?.kw === null || hoverPoint === null ? "No reading" : `${fmt(hoverPoint?.kw, 0)} kW`}</p>
          <p className="text-ink-3">{hoverHeat ? `${hoverHeat.heatNo} · ${phase}` : "No heat in the log"}</p>
          <p className="text-ink-3">{hoverBand ? `${hoverBand.label} · ₹${(hoverBand.ratePaise / 100).toFixed(2)}/kWh` : "—"}</p>
        </div>
      ) : null}

      {stats ? (
        <div role="status" aria-live="polite" data-testid="window-stats" className="mt-1 flex animate-fade-up flex-wrap items-center gap-x-4 gap-y-1 rounded-control border border-blue/25 bg-blue-soft px-3 py-2 text-[12.5px] text-ink-2">
          <span className="num font-semibold text-ink">
            {hhmm(stats.fromMin)}–{hhmm(stats.toMin)} · {stats.minutes} min
          </span>
          <span className="num">
            <b className="text-ink">{fmt(stats.kwh, 0)}</b> kWh
          </span>
          <span className="num">
            <b className="text-ink">{stats.costPaise === null ? "—" : inr(stats.costPaise)}</b> at the tariff
          </span>
          {stats.kwh > 0 ? (
            <span className="num">
              {(["SOLAR", "NORMAL", "PEAK", "OFFPEAK"] as const)
                .filter((k) => (stats.kwhByKind[k] ?? 0) > 0.05)
                .map((k) => `${Math.round(((stats.kwhByKind[k] ?? 0) / stats.kwh) * 100)}% ${k === "OFFPEAK" ? "off-peak" : k.toLowerCase()}`)
                .join(" · ")}
            </span>
          ) : null}
          <span className="num">avg {fmt(stats.avgKw, 0)} kW</span>
          {stats.holdingMinutes > 0 ? <span className="num text-amber">{Math.round(stats.holdingMinutes)} min holding</span> : null}
          <span className="num">{stats.heatsTouched} {stats.heatsTouched === 1 ? "heat" : "heats"}</span>
          {stats.coveredMinutes < stats.minutes ? <span className="num text-ink-3">{stats.minutes - stats.coveredMinutes} min without readings</span> : null}
          <button type="button" onClick={() => setSel(null)} className="ml-auto inline-flex items-center gap-1 rounded-control px-1.5 py-0.5 text-ink-2 hover:bg-white/70" aria-label="Clear selected window">
            <X className="size-3.5" aria-hidden /> Clear
          </button>
        </div>
      ) : null}

      <ul className="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-[11.5px] text-ink-3" aria-label="Legend">
        <li className="flex items-center gap-1.5">
          <span className="h-0.5 w-4 rounded-full bg-gradient-to-r from-green-400 via-cyan-400 to-violet shadow-[0_0_6px_rgba(34,211,238,0.8)]" aria-hidden /> Furnace power (1-min)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm bg-gradient-to-b from-slate-500 to-slate-700" aria-hidden /> Melting
        </li>
        <li className="flex items-center gap-1.5">
          <span className="hatch-amber h-2.5 w-4 rounded-sm border border-amber-mark" aria-hidden /> Holding (metal waiting)
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-3 w-0.5 bg-teal" aria-hidden /> Mould ready
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm" style={{ background: "var(--band-solar)" }} aria-hidden /> Solar window
        </li>
        <li className="flex items-center gap-1.5">
          <span className="h-2.5 w-4 rounded-sm" style={{ background: "var(--band-peak)" }} aria-hidden /> Peak window
        </li>
        {!stats ? <li className="text-blue sm:ml-auto">Drag across the chart to measure a time window</li> : null}
      </ul>
    </div>
  );
}
