"use client";

import Link from "next/link";
import { useId } from "react";
import { cn } from "@/lib/cn";
import { hhmm } from "@/lib/format";
import { CHART_KW } from "@/domain/day-trace";

export interface PaperHeat {
  key: string;
  /** Short number written on the paper, for example "7". */
  no: string;
  startMin: number;
  meltEndMin: number;
  tapMin: number;
  flagged?: boolean;
  href?: string;
  /** Read out for the link. */
  said?: string;
}

export interface PaperBand {
  startMin: number;
  endMin: number;
  kind: string;
  ratePaise: number;
}

const RATE: Record<string, { text: string; cls: string }> = {
  NORMAL: { text: "Normal rate", cls: "bg-[var(--band-normal)] text-ink-2" },
  SOLAR: { text: "Cheaper solar hours", cls: "bg-[var(--band-solar)] text-[var(--band-solar-ink)]" },
  PEAK: { text: "Peak rate", cls: "bg-[var(--band-peak)] text-ink" },
  OFFPEAK: { text: "Off-peak rate", cls: "bg-[var(--band-offpeak)] text-ink" },
};

/** What the furnace is doing at a minute, in words. */
export function furnaceAt(heats: PaperHeat[], minute: number): { heat: PaperHeat | null; text: string; holding: boolean } {
  const heat = heats.find((h) => minute >= h.startMin && minute < h.tapMin) ?? null;
  if (!heat) return { heat, text: "Furnace empty", holding: false };
  const holding = minute >= heat.meltEndMin;
  return { heat, text: `Heat ${heat.no}, ${holding ? "holding" : "melting"}`, holding };
}

/**
 * One day of furnace power, drawn like the roll in a plant chart recorder. The
 * line under the pen can be dragged, or moved with the arrow keys.
 */
export function ChartPaper({
  path,
  heats,
  bands,
  from,
  to,
  minute,
  kw,
  onMinute,
  drawnTo,
  sliderLabel,
  valueText,
  heightClass,
}: {
  path: string;
  heats: PaperHeat[];
  bands: PaperBand[];
  from: number;
  to: number;
  minute: number;
  kw: number | null;
  onMinute: (m: number) => void;
  /** Only draw up to this minute (while the day is playing). */
  drawnTo?: number;
  sliderLabel: string;
  valueText: string;
  heightClass: string;
}) {
  const id = useId().replace(/:/g, "");
  const span = Math.max(1, to - from);
  const x = (m: number) => (100 * (Math.min(Math.max(m, from), to) - from)) / span;
  const step = span > 800 ? 240 : span > 300 ? 120 : 60;
  const hours: number[] = [];
  for (let m = Math.ceil(from / step) * step; m <= to; m += step) hours.push(m);
  const fine: number[] = [];
  for (let m = Math.ceil(from / 30) * 30; m <= to; m += 30) fine.push(m);
  // Only the longest hold is written on the paper, so notes never collide.
  const worst = heats.filter((h) => h.tapMin - h.meltEndMin >= 20).sort((a, b) => b.tapMin - b.meltEndMin - (a.tapMin - a.meltEndMin))[0];
  const limit = drawnTo ?? to;

  return (
    <div className="overflow-x-clip bg-paper text-ink">
      <div className="feed-holes" aria-hidden />
      <div className={cn("relative", heightClass)}>
        <svg viewBox={`${from} 0 ${span} ${CHART_KW}`} preserveAspectRatio="none" className="absolute inset-0 size-full" aria-hidden>
          <defs>
            <clipPath id={`drawn-${id}`}>
              <rect x={from} y={0} width={Math.max(0, limit - from)} height={CHART_KW} />
            </clipPath>
          </defs>
          {fine.map((m) => (
            <line key={m} x1={m} x2={m} y1={0} y2={CHART_KW} stroke={m % 60 ? "var(--paper-grid)" : "var(--paper-grid-strong)"} vectorEffect="non-scaling-stroke" />
          ))}
          {[0, 100, 200, 300, 400, 500, 600].map((k) => (
            <line key={k} x1={from} x2={to} y1={CHART_KW - k} y2={CHART_KW - k} stroke={k % 300 ? "var(--paper-grid)" : "var(--paper-grid-strong)"} vectorEffect="non-scaling-stroke" />
          ))}
          <g clipPath={`url(#drawn-${id})`}>
            {heats.map((h) => (h.tapMin > h.meltEndMin ? <rect key={h.key} x={h.meltEndMin} y={0} width={h.tapMin - h.meltEndMin} height={CHART_KW} fill="var(--paper-hold)" /> : null))}
            <path d={path} fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
          </g>
        </svg>
        {[300, 600].map((k) => (
          <span key={k} className="absolute left-1.5 bg-paper px-0.5 text-[13px] leading-none text-ink-3" style={{ top: `${(100 * (CHART_KW - k)) / CHART_KW}%`, transform: "translateY(-50%)" }} aria-hidden>
            {k} kW
          </span>
        ))}
        {worst && limit >= worst.tapMin ? (
          <span
            className="pointer-events-none absolute top-[24%] z-[5] -translate-x-1/2 whitespace-nowrap rounded-xs bg-paper px-1.5 py-0.5 text-[14px] font-semibold text-amber"
            style={{ left: `${(x(worst.meltEndMin) + x(worst.tapMin)) / 2}%` }}
            aria-hidden
          >
            Held {Math.round(worst.tapMin - worst.meltEndMin)} min
          </span>
        ) : null}
        <input
          type="range"
          min={Math.ceil(from)}
          max={Math.floor(to)}
          step={1}
          value={Math.round(minute)}
          onChange={(e) => onMinute(Number(e.target.value))}
          onPointerMove={(e) => {
            if (e.pointerType !== "mouse") return;
            const r = e.currentTarget.getBoundingClientRect();
            onMinute(Math.round(from + ((e.clientX - r.left) / r.width) * span));
          }}
          aria-label={sliderLabel}
          aria-valuetext={valueText}
          className="pen-range peer absolute inset-0 z-10 m-0 size-full"
        />
        <span className="pointer-events-none absolute inset-0 hidden outline-[3px] -outline-offset-[3px] peer-focus-visible:block" style={{ outlineStyle: "solid", outlineColor: "var(--focus)" }} aria-hidden />
        <span className="pointer-events-none absolute inset-y-0 w-0.5 -translate-x-1/2 bg-ink" style={{ left: `${x(minute)}%` }} aria-hidden />
        {kw === null ? null : (
          <span
            className="pointer-events-none absolute size-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full border-[3px] border-paper bg-ink"
            style={{ left: `${x(minute)}%`, top: `${(100 * (CHART_KW - Math.min(kw, CHART_KW))) / CHART_KW}%` }}
            aria-hidden
          />
        )}
      </div>

      <ol className="relative mt-2 h-[52px]">
        {heats.map((h) => {
          const width = Math.max(1, h.tapMin - h.startMin);
          const melt = (100 * (h.meltEndMin - h.startMin)) / width;
          const body = (
            <>
              <span className={cn("flex h-7 overflow-hidden rounded-xs", h.href && "group-hover:brightness-110")}>
                <span className="bg-melt" style={{ width: `${melt}%` }} />
                <span className="hatch-amber" style={{ width: `${100 - melt}%` }} />
              </span>
              <span className={cn("mt-1 block text-[13px] leading-none", h.flagged ? "font-bold text-amber" : "text-ink-2")}>{h.no}</span>
            </>
          );
          return (
            <li key={h.key} className={cn("absolute top-0", limit < h.startMin && "opacity-0")} style={{ left: `${x(h.startMin)}%`, width: `${(100 * width) / span}%` }}>
              {h.href ? (
                <Link href={h.href} aria-label={h.said} title={h.said} className="group block pb-1">
                  {body}
                </Link>
              ) : (
                <span title={h.said}>
                  <span className="sr-only">{h.said}</span>
                  <span aria-hidden>{body}</span>
                </span>
              )}
            </li>
          );
        })}
      </ol>
      <div className="relative h-6 text-[13px] leading-6">
        {bands
          .filter((b) => b.endMin > from && b.startMin < to)
          .map((b) => {
            const w = x(b.endMin) - x(b.startMin);
            const r = RATE[b.kind] ?? RATE.NORMAL;
            return (
              <span
                key={b.startMin}
                title={`${r.text}, ₹${(b.ratePaise / 100).toFixed(2)} per kWh`}
                className={cn("absolute top-0 h-full overflow-hidden whitespace-nowrap", r.cls, w > 12 && "pl-2")}
                style={{ left: `${x(b.startMin)}%`, width: `${w}%` }}
              >
                {w > 12 ? r.text : <span className="sr-only">{r.text}</span>}
              </span>
            );
          })}
      </div>
      <div className="relative mt-1 h-5 text-[13px] text-ink-2" aria-hidden>
        {hours.map((m) => (
          <span key={m} className={cn("absolute", x(m) > 94 ? "-translate-x-full pr-1" : x(m) < 3 ? "pl-1.5" : "-translate-x-1/2")} style={{ left: `${x(m)}%` }}>
            {hhmm(m)}
          </span>
        ))}
      </div>
      <div className="feed-holes" aria-hidden />
    </div>
  );
}
