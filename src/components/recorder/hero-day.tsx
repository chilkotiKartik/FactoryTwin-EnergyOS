"use client";

import { useCallback, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { fmt, hhmm, inr } from "@/lib/format";
import { pointsFromRun, runningTotals, runPath, type RunHeat } from "@/domain/day-trace";
import { ChartPaper, furnaceAt, type PaperBand } from "./chart-paper";
import { Sun } from "@/components/cartoon/cast";
import { Drawing } from "@/components/cartoon/ink";
import { LiveScene } from "@/components/scene3d/live-scene";
import { skyAt } from "./sky";
import { usePen, useRun } from "./use-pen";

export interface HeroRun {
  heats: RunHeat[];
  kwhPerTonne: number;
  paisePerTonne: number;
  holdMinutes: number;
}

const PLANS = [
  { key: "ran", label: "As it ran" },
  { key: "planned", label: "Planned" },
] as const;

/** Minutes after the tap in which the metal is still running into the mould. */
const POUR_MIN = 9.5;
const PLAY_MS = 56_000;

const ease = (p: number) => 1 - (1 - p) ** 3;

/** Plays the day slower around each pour, because that is the part worth watching. */
function pourPace(taps: number[], from: number, to: number) {
  const steps: number[] = [0];
  for (let m = from; m < to; m++) steps.push(steps[steps.length - 1] + (taps.some((t) => m >= t - 6 && m < t + 10) ? 3 : 1));
  const total = steps[steps.length - 1];
  return {
    ms: PLAY_MS,
    at: (p: number) => {
      const goal = p * total;
      let i = steps.findIndex((s) => s >= goal);
      if (i < 1) i = 1;
      return from + i - 1 + (goal - steps[i - 1]) / (steps[i] - steps[i - 1]);
    },
  };
}

/**
 * The front page's opening. One control, the pen on the chart, moves the whole
 * picture: the sky, the sun, the shadows, the furnace and the pile of castings.
 */
export function HeroDay({
  ran,
  planned,
  bands,
  holdingKw,
  from,
  to,
  startAt,
  intro,
  drawing,
}: {
  ran: HeroRun;
  planned: HeroRun;
  bands: PaperBand[];
  holdingKw: number;
  from: number;
  to: number;
  startAt: number;
  /** The headline and buttons, standing in the sky. */
  intro: ReactNode;
  /** Shown where 3D can't run. */
  drawing: ReactNode;
}) {
  const [plan, setPlan] = useState<"ran" | "planned">("ran");
  // 0 is the day as it ran, 1 is the plan. In between, the heats are sliding.
  const [mix, setMix] = useState(0);
  const shown = plan === "ran" ? ran : planned;
  const pace = useMemo(() => pourPace(shown.heats.map((h) => h.tapMin), from, to), [shown, from, to]);
  const pen = usePen(from, to, startAt, pace);
  const { run } = useRun();
  const touched = useRef(false);

  const heats = useMemo(
    () =>
      ran.heats.map((a) => {
        const b = planned.heats.find((h) => h.key === a.key) ?? a;
        const at = (p: number, q: number) => p + (q - p) * mix;
        return { ...a, startMin: at(a.startMin, b.startMin), meltEndMin: at(a.meltEndMin, b.meltEndMin), tapMin: at(a.tapMin, b.tapMin), meltKwh: at(a.meltKwh, b.meltKwh) };
      }),
    [ran, planned, mix],
  );
  const points = useMemo(() => pointsFromRun(shown.heats, holdingKw, from, to), [shown, holdingKw, from, to]);
  const paper = heats.map((h, i) => ({
    ...h,
    no: String(i + 1),
    said: `Heat ${i + 1}, ${hhmm(h.startMin)} to ${hhmm(h.tapMin)}, held ${Math.round(h.tapMin - h.meltEndMin)} minutes`,
  }));

  // Words and figures describe the chosen schedule, not the heats part-way through sliding.
  const numbered = useMemo(() => shown.heats.map((h, i) => ({ ...h, no: String(i + 1) })), [shown]);
  const now = furnaceAt(numbered, pen.minute);
  const kw = points[Math.min(points.length - 1, Math.max(0, Math.floor(pen.minute - from)))]?.kw ?? 0;
  const soFar = runningTotals(points, bands, pen.minute);
  const mood = !now.heat ? "empty" : now.holding ? "hold" : "melt";

  const before = numbered.filter((h) => h.tapMin <= pen.minute);
  const last = before[before.length - 1];
  const next = numbered[before.length];
  const pouring = !now.heat && last && pen.minute - last.tapMin < POUR_MIN;
  const text = pouring ? `Heat ${last.no}, pouring` : now.text;
  // The scene shows the last pour until its mould has gone, then looks ahead to the next one.
  const pourAt = last && (!next || pen.minute - last.tapMin < 21) ? last.tapMin : (next ?? last).tapMin;
  const heat = now.heat ?? next ?? last;
  const moment = useMemo(
    () => ({ minute: pen.minute, mood, heat: { startMin: heat.startMin, meltEndMin: heat.meltEndMin }, pourAt, poured: before.length, kw }) as const,
    [pen.minute, mood, heat.startMin, heat.meltEndMin, pourAt, before.length, kw],
  );

  const choose = (to: "ran" | "planned") => {
    if (to === plan) return;
    touched.current = true;
    pen.pause();
    setPlan(to);
    const start = mix;
    const end = to === "planned" ? 1 : 0;
    run(900, (p) => setMix(start + (end - start) * ease(p)));
  };
  const { play } = pen;
  const begin = useCallback(() => {
    if (!touched.current) play();
  }, [play]);

  const sky = skyAt(pen.minute);
  const wrap = "mx-auto max-w-7xl px-4 sm:px-6";
  return (
    <div data-testid="hero-day" className="text-[var(--poster-ink)]">
      <div className="relative overflow-hidden" style={{ background: sky.background }}>
        <div className={cn(wrap, "relative grid items-center lg:min-h-[560px] lg:grid-cols-[minmax(0,0.68fr)_minmax(0,1fr)]")}>
          <div className="relative z-10 pb-2 pt-8 lg:py-12">{intro}</div>
          <div className="relative max-lg:-mx-4 lg:-ml-24 lg:-mr-16 xl:-mr-24" data-testid="furnace-mood" data-mood={mood}>
            <div className="pointer-events-none absolute w-[84px] -translate-x-1/2 -translate-y-1/2 sm:w-[136px]" style={{ left: `${sky.sun.x}%`, top: `${sky.sun.y}%` }} aria-hidden>
              <Drawing viewBox="-135 -135 270 270" className="block w-full">
                <Sun calm />
              </Drawing>
            </div>
            <LiveScene now={moment} onLive={begin} onPause={pen.pause} className="aspect-[1.12] w-full sm:aspect-[1.45] lg:aspect-[1.42]">
              {drawing}
            </LiveScene>
          </div>
        </div>
      </div>

      <div className="border-y-[3px] border-[var(--poster-ink)] bg-paper [--hole:var(--steel)]">
        <div className={cn(wrap, "flex flex-wrap items-center gap-x-7 gap-y-3 py-3")}>
          <button
            type="button"
            onClick={() => {
              touched.current = true;
              if (pen.playing) pen.pause();
              else pen.play();
            }}
            className="h-11 min-w-32 cursor-pointer rounded-control bg-steel px-4 font-semibold text-steel-ink hover:bg-steel-2"
          >
            {pen.playing ? "Pause" : "Play the day"}
          </button>
          <p className="min-w-[15rem] text-[17px]">
            <b className="poster inline-block min-w-[4.2rem] text-[27px] leading-none">{hhmm(pen.minute)}</b>{" "}
            <span className={now.holding ? "font-semibold text-amber" : undefined}>
              {text}
              {now.heat ? `, ${fmt(kw, 0)} kW` : ""}
            </span>
          </p>
          <div role="group" aria-label="Which schedule to draw" className="inline-flex rounded-control border border-line-strong p-1 lg:ml-auto">
            {PLANS.map((p) => (
              <button
                key={p.key}
                type="button"
                aria-pressed={plan === p.key}
                onClick={() => choose(p.key)}
                className={cn("h-9 cursor-pointer rounded-xs px-4 font-semibold transition-colors", plan === p.key ? "bg-steel text-steel-ink" : "text-ink-2 hover:text-ink")}
              >
                {p.label}
              </button>
            ))}
          </div>
          <dl className="grid grid-cols-3 gap-x-5 sm:gap-x-8" aria-live="polite">
            <Result term="Energy per tonne" value={`${fmt(shown.kwhPerTonne, 0)} kWh`} />
            <Result term="Cost per tonne" value={inr(shown.paisePerTonne)} />
            <Result term="Metal waiting" value={`${fmt(shown.holdMinutes, 0)} min`} hot={shown.holdMinutes > 0} />
          </dl>
        </div>
        <ChartPaper
          path={runPath(heats, holdingKw, from, to)}
          heats={paper}
          bands={bands}
          from={from}
          to={to}
          minute={pen.minute}
          kw={kw}
          onMinute={(m) => {
            touched.current = true;
            pen.moveTo(m);
          }}
          drawnTo={pen.playing ? pen.minute : undefined}
          sliderLabel="Time of day"
          valueText={`${hhmm(pen.minute)}, ${text}, ${fmt(kw, 0)} kilowatts`}
          heightClass="h-[130px] sm:h-[150px]"
        />
        <div className={cn(wrap, "flex flex-wrap justify-between gap-x-8 gap-y-1 py-2.5 text-[15px] text-ink-2")}>
          <p>
            {fmt(soFar.kwh, 0)} kWh and {inr(soFar.costPaise)} so far
          </p>
          <p>Move along the paper to change the time. Simulated day of 12 heats, not a field result.</p>
        </div>
      </div>
    </div>
  );
}

function Result({ term, value, hot }: { term: string; value: string; hot?: boolean }) {
  return (
    <div>
      <dt className="text-[14px] text-ink-2">{term}</dt>
      <dd className={cn("wide whitespace-nowrap text-[19px] font-semibold leading-tight sm:text-[23px]", hot && "text-amber")}>{value}</dd>
    </div>
  );
}
