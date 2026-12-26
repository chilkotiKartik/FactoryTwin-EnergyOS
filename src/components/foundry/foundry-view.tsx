"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import { fmt, hhmm, inr } from "@/lib/format";
import { runningTotals } from "@/domain/day-trace";
import { foundryAt, furnaceLabel, mouldLabel, openingMinute, type FoundryHeat, type PlaceLabel } from "@/domain/foundry";
import { usePen } from "@/components/recorder/use-pen";
import type { TraceData } from "@/server/services/analytics";
import type { PlaceFacts } from "@/server/foundry";
import { DayStrip } from "./day-strip";
import { PlacePanel } from "./panels";
import { Scene } from "./scene";
import { isSpot, SPOTS, VIEW_COOKIE, type Spot } from "./views";
import "./foundry.css";

export interface FoundryViewProps {
  trace: TraceData;
  heats: FoundryHeat[];
  focusId: string | null;
  /** The day in one sentence, its explanation and the period links. */
  words: ReactNode;
  boardLabel: PlaceLabel;
  board: ReactNode;
  facts: Promise<PlaceFacts>;
  simulated: boolean;
  /** The choice remembered on this device. */
  saved: "3d" | "list" | null;
  /** Everything else the page has to say, for List view. */
  children: ReactNode;
}

const share = (l: PlaceFacts["lining"]) => (l?.leftMm ? Math.max(0.2, Math.min(1, l.leftMm / l.newMm)) : 1);

/** Null until the slower facts arrive. Not suspended: that would build the view, and its 3D, a second time. */
function useFacts(facts: Promise<PlaceFacts>): PlaceFacts | null {
  const [known, set] = useState<PlaceFacts | null>(null);
  useEffect(() => {
    let on = true;
    facts.then(
      (f) => on && set(f),
      () => on && set({ lining: null, bill: null }),
    );
    return () => {
      on = false;
    };
  }, [facts]);
  return known;
}

export function FoundryView({ trace, heats, focusId, words, boardLabel, board, facts, simulated, saved, children }: FoundryViewProps) {
  const known = useFacts(facts);
  const first = heats.length ? heats[0].startMin : 360;
  const last = heats.length ? Math.max(...heats.map((h) => h.tapMin ?? h.startMin + 5)) : 1080;
  const from = Math.max(0, first - 15);
  const to = Math.min(1440, last + 15);
  const pen = usePen(from, to, Math.min(to, openingMinute(heats, focusId)));
  const minute = Math.floor(pen.minute);
  const m = useMemo(() => foundryAt(heats, minute), [heats, minute]);
  const kw = trace.points[Math.min(1439, minute)]?.kw ?? null;
  const soFar = useMemo(() => runningTotals(trace.points, trace.tariffBands, minute), [trace, minute]);
  const furnace = furnaceLabel(m, kw);

  const [mode, setMode] = useState<"3d" | "list">(saved ?? "3d");
  const [live, setLive] = useState(false);
  const [cannot, setCannot] = useState(false);
  const wide = useWide();

  // Someone who asks for less motion or less data gets the list, unless they chose 3D here before.
  useEffect(() => {
    if (saved) return;
    const c = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    // Only the browser knows this, so the first paint cannot.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (c?.saveData || window.matchMedia("(prefers-reduced-motion: reduce)").matches) setMode("list");
  }, [saved]);
  const choose = (v: "3d" | "list") => {
    setMode(v);
    setCannot(false);
    setLive(false);
    document.cookie = `${VIEW_COOKIE}=${v}; path=/; max-age=31536000; samesite=lax`;
  };
  const onState = useCallback((s: "live" | "none") => {
    setLive(s === "live");
    if (s === "live") return;
    setCannot(true);
    setMode("list");
  }, []);

  const params = useSearchParams();
  const at = params.get("at");
  const spot: Spot | null = mode === "3d" && isSpot(at) ? at : null;
  const panel = useRef<HTMLElement>(null);
  const cameFrom = useRef<Spot | null>(null);
  const goTo = useCallback((s: Spot | null) => {
    const q = new URLSearchParams(window.location.search);
    if (s) q.set("at", s);
    else q.delete("at");
    window.history.pushState(null, "", `${window.location.pathname}${q.size ? `?${q}` : ""}`);
  }, []);
  const opened = useRef(spot);
  useEffect(() => {
    if (opened.current === spot) return;
    opened.current = spot;
    if (spot) {
      cameFrom.current = spot;
      panel.current?.focus({ preventScroll: wide });
    } else if (cameFrom.current) document.querySelector<HTMLElement>(`[data-look="${cameFrom.current}"]`)?.focus({ preventScroll: true });
  }, [spot, wide]);
  useEffect(() => {
    if (!spot) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && !document.querySelector("[role=dialog][data-state=open]") && goTo(null);
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [spot, goTo]);

  const pins = useRef(new Map<Spot, HTMLElement>());
  const onDraw = useCallback((project: (p: [number, number, number]) => { x: number; y: number; seen: boolean }) => {
    for (const s of SPOTS) {
      const el = pins.current.get(s.id);
      if (!el) continue;
      const v = project(s.pin);
      el.style.transform = `translate(${v.x.toFixed(1)}px,${v.y.toFixed(1)}px)`;
      el.style.visibility = v.seen ? "visible" : "hidden";
    }
  }, []);

  const labels: Record<Spot, PlaceLabel> = {
    furnace,
    moulding: mouldLabel(m),
    scrap: scrapLabel(m.heat ?? heats.filter((h) => h.tapMin !== null).at(-1) ?? null),
    meter: known?.bill ? { text: `${fmt(known.bill.peakKva)} kVA highest this month`, alert: known.bill.peakKva > known.bill.contractKva } : { text: known ? "No readings this month" : "Reading the month…", alert: false },
    board: boardLabel,
  };
  const list = mode === "list";
  const reading = kw === null ? "no meter reading" : `${fmt(kw)} kW`;
  const state = m.mode === "empty" ? "Furnace empty" : `${m.heat!.name}, ${m.mode === "waiting" ? "holding" : m.mode === "melting" ? "melting" : "in the furnace"}`;

  return (
    <div className="foundry" data-mode={mode} data-open={spot ?? undefined} data-testid="foundry">
      <div className="f-words">{words}</div>

      <div className="f-tools">
        {list ? null : (
          <nav aria-label="Look at" className="f-look">
            {SPOTS.map((s) => (
              <button key={s.id} type="button" data-look={s.id} aria-pressed={spot === s.id} onClick={() => goTo(spot === s.id ? null : s.id)}>
                {s.label}
              </button>
            ))}
          </nav>
        )}
        <button type="button" className="f-switch" onClick={() => choose(list ? "3d" : "list")}>
          {list ? "3D view" : "List view"}
        </button>
        {cannot ? <p className="text-[15px] text-ink-2">This device cannot show the 3D view.</p> : null}
      </div>

      {list ? null : (
        <div className="f-stage" data-live={live || undefined}>
          <Scene moment={m} lining={share(known?.lining ?? null)} view={spot ?? "home"} aside={!wide ? [0, spot ? 0 : -14] : spot ? [225, 55] : [-120, 70]} onDraw={onDraw} onState={onState} className="f-canvas" />
          {SPOTS.map((s) => (
            <span key={s.id} ref={(el) => void (el ? pins.current.set(s.id, el) : pins.current.delete(s.id))} className="f-pin" data-spot={s.id} data-alert={labels[s.id].alert || undefined}>
              {/* The same five places are buttons above, so the labels are for the hand and the eye only. */}
              <button type="button" tabIndex={-1} aria-hidden onClick={() => goTo(s.id)}>
                <b>{s.label}</b>
                {labels[s.id].text}
              </button>
            </span>
          ))}
          <p className="f-note">{simulated ? "Simulated data. " : ""}Metal level between start and ready is drawn, not measured.</p>
        </div>
      )}

      {list ? null : (
        <section ref={panel} className="f-panel" tabIndex={-1} aria-label={spot ? SPOTS.find((s) => s.id === spot)!.label : undefined} hidden={!spot}>
          {spot ? (
            <>
              <button type="button" onClick={() => goTo(null)} className="-mt-1 mb-1 min-h-11 underline underline-offset-4">
                Whole foundry
              </button>
              <h2 className="condensed mb-2 text-[32px] font-bold leading-none">{SPOTS.find((s) => s.id === spot)!.label}</h2>
              <PlacePanel spot={spot} m={m} minute={minute} kw={kw} heats={heats} facts={known} board={board} />
            </>
          ) : null}
        </section>
      )}

      {heats.length ? (
        <section className="f-day" aria-label="The day" data-testid="furnace-strip">
          <div className="f-clock">
            <b className="condensed text-[34px] font-bold leading-none">{hhmm(minute)}</b>
            <button type="button" onClick={pen.playing ? pen.pause : pen.play} className="min-h-11 text-left font-semibold underline underline-offset-4">
              {pen.playing ? "Pause" : "Play the day"}
            </button>
          </div>
          <div className="min-w-0">
            <p className="mb-1.5 flex flex-wrap gap-x-5 text-[15px]">
              <span className={cn("font-semibold", furnace.alert && "text-amber")}>
                {state}, {reading}
              </span>
              <span className="text-ink-2">
                {fmt(soFar.kwh)} kWh and {inr(soFar.costPaise)} so far
              </span>
              <span className="ml-auto hidden items-center gap-2 text-ink-2 sm:inline-flex">
                <i className="h-3 w-4 bg-[#f2a48a]" aria-hidden /> Metal waiting
              </span>
            </p>
            <DayStrip trace={trace} heats={heats} from={from} to={to} minute={minute} onMinute={pen.moveTo} valueText={`${hhmm(minute)}, ${state}, ${reading}`} />
          </div>
        </section>
      ) : (
        <p className="f-day f-idle">
          The foundry is idle on this day.{" "}
          <Link href="/heats" className="font-semibold underline underline-offset-4">
            Log a heat
          </Link>{" "}
          or{" "}
          <Link href="/meters" className="font-semibold underline underline-offset-4">
            import meter data
          </Link>
          .
        </p>
      )}

      <div className="f-list" data-off={!list || undefined}>
        {children}
      </div>
    </div>
  );
}

const scrapLabel = (h: FoundryHeat | null): PlaceLabel => ({ text: h ? `${fmt(h.chargeKg)} kg in ${h.name.toLowerCase()}` : "Nothing charged", alert: false });

function useWide() {
  const [wide, set] = useState(true);
  useEffect(() => {
    const q = window.matchMedia("(min-width: 1024px)");
    const on = () => set(q.matches);
    on();
    q.addEventListener("change", on);
    return () => q.removeEventListener("change", on);
  }, []);
  return wide;
}
