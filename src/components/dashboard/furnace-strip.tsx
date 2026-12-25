"use client";

import { useMemo } from "react";
import { fmt, heatName, hhmm, inr } from "@/lib/format";
import { readingsPath, runningTotals } from "@/domain/day-trace";
import { ChartPaper, furnaceAt } from "@/components/recorder/chart-paper";
import { usePen } from "@/components/recorder/use-pen";
import type { TraceData } from "@/server/services/analytics";

/** The day's meter readings on chart paper, with each heat below: solid while melting, hatched while hot metal waits. */
export function FurnaceStrip({ trace, title }: { trace: TraceData; title: string }) {
  const heats = trace.heats.map((h) => {
    const end = h.tapMin ?? h.meltEndMin ?? h.startMin + 5;
    const held = Math.round(h.holdingMinutes ?? 0);
    return {
      key: h.id,
      no: heatName(h.heatNo).replace(/^Heat /, ""),
      startMin: h.startMin,
      meltEndMin: Math.min(h.meltEndMin ?? end, end),
      tapMin: end,
      flagged: h.flagged,
      href: `/heats/${h.id}`,
      said: `${heatName(h.heatNo)}, ${hhmm(h.startMin)} to ${h.tapMin === null ? "not tapped yet" : hhmm(h.tapMin)}, held ${held} ${held === 1 ? "minute" : "minutes"}`,
    };
  });
  const first = heats.length ? Math.min(...heats.map((h) => h.startMin)) : 0;
  const last = heats.length ? Math.max(...heats.map((h) => h.tapMin)) : 1;
  // A little blank paper before the first heat and after the last.
  const from = Math.max(0, first - 15);
  const to = Math.min(1440, last + 15);
  const worst = heats.filter((h) => h.flagged).sort((a, b) => b.tapMin - b.meltEndMin - (a.tapMin - a.meltEndMin))[0];
  const pen = usePen(from, to, worst ? Math.round((worst.meltEndMin + worst.tapMin) / 2) : last);
  const path = useMemo(() => readingsPath(trace.points, from, to), [trace.points, from, to]);
  if (!heats.length) return null;

  const now = furnaceAt(heats, pen.minute);
  const kw = trace.points[Math.min(1439, Math.floor(pen.minute))]?.kw ?? null;
  const reading = kw === null ? "no meter reading" : `${fmt(kw, 0)} kW`;
  const soFar = runningTotals(trace.points, trace.tariffBands, pen.minute);

  return (
    <section aria-labelledby="furnace-h" className="-mx-4 mb-9 sm:mx-0" data-testid="furnace-strip">
      <div className="mb-2.5 flex flex-wrap items-baseline gap-x-5 gap-y-1 px-4 sm:px-0">
        <h2 id="furnace-h" className="mr-auto text-[18px] font-semibold">
          {title}, {hhmm(first)} to {hhmm(last)}
        </h2>
        <span className="inline-flex items-center gap-2 text-[14px] text-ink-2">
          <i className="h-3 w-3.5 rounded-xs bg-melt" aria-hidden /> Melting
        </span>
        <span className="inline-flex items-center gap-2 text-[14px] text-ink-2">
          <i className="hatch-amber h-3 w-3.5 rounded-xs" aria-hidden /> Holding hot metal
        </span>
      </div>
      <ChartPaper
        path={path}
        heats={heats}
        bands={trace.tariffBands}
        from={from}
        to={to}
        minute={pen.minute}
        kw={kw}
        onMinute={pen.moveTo}
        drawnTo={pen.playing ? pen.minute : undefined}
        sliderLabel="Time of day"
        valueText={`${hhmm(pen.minute)}, ${now.text}, ${reading}`}
        heightClass="h-[150px] sm:h-[180px]"
      />
      <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 px-4 sm:px-0">
        <button type="button" onClick={pen.playing ? pen.pause : pen.play} className="h-10 min-w-30 cursor-pointer rounded-control border border-line-strong bg-surface-2 px-3.5 text-[15px] font-semibold hover:bg-surface-3">
          {pen.playing ? "Pause" : "Play the day"}
        </button>
        <p>
          <b className="inline-block min-w-12 font-semibold">{hhmm(pen.minute)}</b> <span className={now.holding ? "font-semibold text-amber" : undefined}>{now.text}, {reading}</span>
        </p>
        <p className="text-ink-2">
          {fmt(soFar.kwh, 0)} kWh and {inr(soFar.costPaise)} so far
        </p>
      </div>
    </section>
  );
}
