"use client";

import Link from "next/link";
import { memo, useMemo } from "react";
import { cn } from "@/lib/cn";
import { hhmm } from "@/lib/format";
import { CHART_KW, readingsPath } from "@/domain/day-trace";
import type { FoundryHeat } from "@/domain/foundry";
import type { TraceData } from "@/server/services/analytics";

const BAND: Record<string, { text: string; cls: string }> = {
  NORMAL: { text: "Normal rate", cls: "bg-[var(--band-normal)]" },
  SOLAR: { text: "Cheaper solar hours", cls: "bg-[var(--band-solar)] text-[var(--band-solar-ink)]" },
  PEAK: { text: "Peak rate", cls: "bg-[var(--band-peak)]" },
  OFFPEAK: { text: "Off-peak rate", cls: "bg-[var(--band-offpeak)]" },
};

interface StripProps {
  trace: TraceData;
  heats: FoundryHeat[];
  from: number;
  to: number;
  minute: number;
  onMinute: (m: number) => void;
  valueText: string;
}

/** The day's furnace power. The blue line is the moment the foundry shows; drag it, or use the arrow keys. */
export function DayStrip({ trace, heats, from, to, minute, onMinute, valueText }: StripProps) {
  const x = (m: number) => (100 * (Math.min(Math.max(m, from), to) - from)) / Math.max(1, to - from);
  return (
    <div className="relative">
      <div className="relative">
        <Curve trace={trace} heats={heats} from={from} to={to} />
        <input type="range" min={Math.ceil(from)} max={Math.floor(to)} step={1} value={Math.round(minute)} onChange={(e) => onMinute(Number(e.target.value))} aria-label="Time of day" aria-valuetext={valueText} className="pen-range peer absolute inset-0 z-10 m-0 size-full cursor-ew-resize" />
        <span className="pointer-events-none absolute inset-0 hidden outline-[3px] outline-offset-2 peer-focus-visible:block" style={{ outlineStyle: "solid", outlineColor: "var(--focus)" }} aria-hidden />
        <span className="pointer-events-none absolute -top-1 bottom-0 z-[5] w-[3px] -translate-x-1/2 bg-pen" style={{ left: `${x(minute)}%` }} aria-hidden>
          <i className="absolute -left-[7px] top-0 block h-3 w-[17px] rounded-b-lg rounded-t-xs bg-pen" />
        </span>
      </div>
      <Foot trace={trace} heats={heats} from={from} to={to} />
    </div>
  );
}

const Curve = memo(function Curve({ trace, heats, from, to }: Pick<StripProps, "trace" | "heats" | "from" | "to">) {
  const path = useMemo(() => readingsPath(trace.points, from, to), [trace.points, from, to]);
  const hours: number[] = [];
  for (let m = Math.ceil(from / 60) * 60; m <= to; m += 60) hours.push(m);
  return (
    <svg viewBox={`${from} 0 ${Math.max(1, to - from)} ${CHART_KW}`} preserveAspectRatio="none" className="block h-16 w-full bg-surface-solid sm:h-20" aria-hidden>
      {hours.map((m) => (
        <line key={m} x1={m} x2={m} y1={0} y2={CHART_KW} stroke="var(--line)" vectorEffect="non-scaling-stroke" />
      ))}
      {heats.map((h) => (h.readyMin !== null && h.tapMin !== null && h.tapMin > h.readyMin ? <rect key={h.id} x={h.readyMin} y={0} width={h.tapMin - h.readyMin} height={CHART_KW} fill="#f2a48a" opacity={h.flagged ? 1 : 0.55} /> : null))}
      <path d={path} fill="none" stroke="var(--ink)" strokeWidth={1.7} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
      <line x1={from} x2={to} y1={CHART_KW - 1} y2={CHART_KW - 1} stroke="var(--ink)" vectorEffect="non-scaling-stroke" />
    </svg>
  );
});

const Foot = memo(function Foot({ trace, heats, from, to }: Pick<StripProps, "trace" | "heats" | "from" | "to">) {
  const span = Math.max(1, to - from);
  const x = (m: number) => (100 * (Math.min(Math.max(m, from), to) - from)) / span;
  const step = span > 800 ? 240 : span > 300 ? 120 : 60;
  const hours: number[] = [];
  for (let m = Math.ceil(from / step) * step; m <= to; m += step) hours.push(m);
  return (
    <>
      <ol className="relative h-7" aria-label="Heats of the day">
        {heats.map((h, i) => {
          const end = h.tapMin ?? h.readyMin ?? h.startMin + 5;
          const held = h.readyMin !== null && h.tapMin !== null ? Math.round(h.tapMin - h.readyMin) : null;
          return (
            <li key={h.id} className={cn("absolute top-0 -translate-x-1/2", heats.length > 14 && i % 2 && "max-lg:hidden", heats.length > 8 && i % 2 && "max-sm:hidden")} style={{ left: `${x((h.startMin + end) / 2)}%` }}>
              <Link
                href={`/heats/${h.id}`}
                aria-label={`${h.name}, ${hhmm(h.startMin)} to ${h.tapMin === null ? "not tapped yet" : hhmm(h.tapMin)}${held === null ? "" : `, waited ${held} ${held === 1 ? "minute" : "minutes"}`}`}
                className={cn("block min-w-6 px-1 py-1 text-center text-[15px] leading-5 hover:underline", h.flagged && "font-bold text-amber")}
              >
                {h.name.replace(/^Heat /, "")}
              </Link>
            </li>
          );
        })}
      </ol>
      <div className="relative h-5 text-[13px] leading-5" title="Electricity rate through the day">
        {trace.tariffBands
          .filter((b) => b.endMin > from && b.startMin < to)
          .map((b) => {
            const w = x(b.endMin) - x(b.startMin);
            const r = BAND[b.kind] ?? BAND.NORMAL;
            return (
              <span key={b.startMin} title={`${r.text}, ₹${(b.ratePaise / 100).toFixed(2)} per kWh`} className={cn("absolute top-0 h-full overflow-hidden whitespace-nowrap", r.cls, w > 14 && "pl-2")} style={{ left: `${x(b.startMin)}%`, width: `${w}%` }}>
                {w > 14 ? r.text : <span className="sr-only">{r.text}</span>}
              </span>
            );
          })}
      </div>
      <div className="relative mt-0.5 h-5 text-[14px] text-ink-2" aria-hidden>
        {hours.map((m) => (
          <span key={m} className={cn("absolute", x(m) > 95 ? "-translate-x-full" : x(m) < 3 ? "" : "-translate-x-1/2")} style={{ left: `${x(m)}%` }}>
            {hhmm(m)}
          </span>
        ))}
      </div>
    </>
  );
});
