"use client";

import { useState } from "react";
import { livePlan, outcomeOf, refuseTap, standing, type LiveDay, type LiveTap } from "@/domain/live-shift";
import type { Live, LiveActions } from "@/lib/live-client";
import type { LiveState, Screen } from "@/lib/live-state";
import { LiveScreen } from "./crew";
import { hhmm } from "./parts";
import { CHECKED_LANGUAGES, LANGS, type Lang } from "./words";

/** The sample day: heat, start, metal ready, poured. Heat 7 is next, and its mould will be late. */
const PAST = [
  [1, 360, 400, 408],
  [2, 418, 453, 470],
  [3, 480, 515, 530],
  [4, 540, 575, 585],
  [5, 595, 630, 640],
  [6, 650, 685, 698],
] as const;
const START = 700;
const MIN = 60_000;
const DAY: LiveDay = {
  heats: Array.from({ length: 12 }, (_, i) => ({
    id: `h${i + 1}`,
    heatNo: `H${String(i + 1).padStart(2, "0")}`,
    mouldSet: i + 1,
    plannedStartMin: PAST[i]?.[1] ?? 708 + (i - 6) * 45,
    meltMin: 35,
    plannedReadyMin: null,
    chargeKg: 500,
    pouredKg: 480,
  })),
  turnaroundMin: 10,
  coldGapMin: 60,
  coldExtraMin: 5,
  holdingKw: 60,
  ratedKw: 550,
  maxHoldMin: 45,
  deadlineMin: 1320,
  bands: [
    { fromMin: 0, toMin: 540, ratePaise: 800 },
    { fromMin: 540, toMin: 1020, ratePaise: 640 },
    { fromMin: 1020, toMin: 1080, ratePaise: 800 },
    { fromMin: 1080, toMin: 1320, ratePaise: 960 },
    { fromMin: 1320, toMin: 1440, ratePaise: 800 },
  ],
};

interface Tap extends LiveTap {
  by: Screen;
}
interface Practice {
  now: number;
  taps: Tap[];
  /** How many taps everybody had seen when the furnace phone lost its signal. */
  cut: { seen: number; at: number } | null;
  closed: boolean;
  refused: { screen: Screen; text: string } | null;
  serial: number;
}

const past = PAST.flatMap(([n, start, , pour]): Tap[] => [
  { id: `s${n}`, heatId: `h${n}`, kind: "START", atMin: start, value: null, undoes: null, source: "TAP", by: "FURNACE" },
  { id: `r${n}`, heatId: `h${n}`, kind: "READY", atMin: start, value: null, undoes: null, source: "TAP", by: "MOULDING" },
  { id: `p${n}`, heatId: `h${n}`, kind: "POUR", atMin: pour, value: null, undoes: null, source: "TAP", by: "FURNACE" },
]);
const fresh = (): Practice => ({ now: START, taps: past, cut: null, closed: false, refused: null, serial: 0 });

/** Without signal the furnace phone sees only its own new taps, and nobody else sees those. */
const seenBy = (p: Practice, screen: Screen): Tap[] => (p.cut ? p.taps.filter((t, i) => i < p.cut!.seen || (screen === "FURNACE") === (t.by === "FURNACE")) : p.taps);

const add = (p: Practice, by: Screen, t: Omit<LiveTap, "id" | "source"> & { source?: LiveTap["source"] }): Practice => ({
  ...p,
  serial: p.serial + 1,
  taps: [...p.taps, { source: "TAP", ...t, id: `t${p.serial}`, by }],
});

const HOUR_NOTE = "2026-12-25";
function phone(p: Practice, screen: Screen): Live {
  const taps = seenBy(p, screen);
  const own = standing(taps).filter((t) => (t as Tap).by === screen && !past.includes(t as Tap)).at(-1) ?? null;
  const lost = p.cut !== null && screen === "FURNACE";
  const state: LiveState = {
    me: { id: screen, name: screen, factory: { id: "practice", name: "Practice" }, furnace: true, moulding: true, decide: true, close: true, plan: false, sample: true },
    now: p.now * MIN,
    practiceOnly: false,
    plan: { id: "practice", date: HOUR_NOTE, dayStart: 0, closedAt: p.closed ? p.now * MIN : null, approved: true },
    notClosed: null,
    day: DAY,
    events: [],
    last: 0,
    seen: { FURNACE: null, MOULDING: null, SUPERVISOR: null },
    hints: [],
    outcome: p.closed ? { ...outcomeOf(DAY, taps, p.now), weights: "PLANNED", waitFrom: "EXPECTED_MELT", kwh: null, evidence: "SIMULATED" } : null,
  };
  return {
    state,
    taps,
    nowMin: p.now,
    signal: lost ? "LOST" : "OK",
    unsent: 0,
    othersUnsent: null,
    elsewhere: null,
    canStore: true,
    refused: p.refused?.screen === screen ? p.refused.text : null,
    undoable: own && p.now - own.atMin < 5 ? own : null,
    silent: p.cut && screen !== "FURNACE" ? [{ screen: "FURNACE", sinceMin: p.cut.at }] : [],
  };
}

const NAMES: Record<Screen, [string, string]> = {
  FURNACE: ["Furnace", "at the furnace"],
  MOULDING: ["Moulding", "at the mould line"],
  SUPERVISOR: ["Supervisor", "anywhere"],
};
const SCREENS: Screen[] = ["FURNACE", "MOULDING", "SUPERVISOR"];
const LANG_NAME: Record<Lang, string> = { en: "English", mr: "मराठी", hi: "हिन्दी" };

/** What to try next, and on which screen. */
function guide(p: Practice): { screen: Screen; text: string } {
  const plan = livePlan(DAY, p.taps, p.now);
  const c = plan.heats.find((h) => h.heat.id === plan.currentId);
  if (p.closed) return { screen: "SUPERVISOR", text: "Try it again with the other answer." };
  if (!c) return { screen: "SUPERVISOR", text: "Every heat is poured. Close the day." };
  if (c.heat.id !== "h7") return { screen: "SUPERVISOR", text: "Heat 7 is poured. Now finish the day." };
  if (c.started) {
    if (p.now < c.metalReadyMin) return { screen: "FURNACE", text: "Heat 7 is melting. Move on." };
    if (c.mouldReadyMin === null) return c.mouldDueMin !== null && c.mouldDueMin > p.now ? { screen: "FURNACE", text: "The metal waits for the mould. Move on." } : { screen: "MOULDING", text: "Say that mould 7 is ready." };
    return { screen: "FURNACE", text: "Pour heat 7." };
  }
  if (plan.ask) return { screen: "SUPERVISOR", text: "Choose a start time." };
  if (c.lateByMin === null && c.mouldReadyMin === null && p.now < c.startMin) return { screen: "MOULDING", text: "Say that mould 7 is 45 min late." };
  return p.now < c.startMin ? { screen: "FURNACE", text: "Everyone has the new time. Move on." } : { screen: "FURNACE", text: "Start heat 7." };
}

function nextMoment(p: Practice): number | null {
  const plan = livePlan(DAY, p.taps, p.now);
  const c = plan.heats.find((h) => h.heat.id === plan.currentId);
  if (!c) return null;
  if (!c.started) return p.now < c.startMin ? c.startMin : null;
  if (p.now < c.metalReadyMin) return c.metalReadyMin;
  return c.mouldReadyMin === null && c.mouldDueMin !== null && c.mouldDueMin > p.now ? c.mouldDueMin : null;
}

function finish(p: Practice): Practice {
  let q: Practice = { ...p, cut: null };
  for (let i = 0; i < 60; i++) {
    const plan = livePlan(DAY, q.taps, q.now);
    const c = plan.heats.find((h) => h.heat.id === plan.currentId);
    if (!c) break;
    const at = (now: number, by: Screen, kind: "START" | "READY" | "POUR") => add({ ...q, now }, by, { heatId: c.heat.id, kind, atMin: now, value: null, undoes: null });
    if (!c.started) q = at(Math.max(q.now, c.startMin), "FURNACE", "START");
    else if (c.mouldReadyMin === null) q = at(Math.max(q.now, c.metalReadyMin, c.mouldDueMin ?? 0), "MOULDING", "READY");
    else q = at(Math.max(q.now, c.metalReadyMin), "FURNACE", "POUR");
  }
  return q;
}

export function PracticeShift() {
  const [p, setP] = useState(fresh);
  const [tab, setTab] = useState<Screen>("MOULDING");
  const [more, setMore] = useState(false);
  const [lang, setLang] = useState<Lang>("en");

  const actionsFor = (screen: Screen): LiveActions => ({
    tap: async (kind, heatId, extra = {}) =>
      setP((old) => {
        const t = { heatId, kind, atMin: extra.atMin ?? old.now, value: extra.value ?? null, undoes: null, source: extra.source };
        const why = refuseTap(DAY, seenBy(old, screen), { ...t, id: "new", source: extra.source ?? "TAP" });
        if (why) return why === "ALREADY" ? old : { ...old, refused: { screen, text: why } };
        return add({ ...old, refused: null }, screen, { ...t, source: extra.source ?? "TAP" });
      }),
    undo: async () =>
      setP((old) => {
        const last = phone(old, screen).undoable;
        return last ? add({ ...old, refused: null }, screen, { heatId: last.heatId, kind: "UNDO", atMin: old.now, value: null, undoes: last.id }) : old;
      }),
    dismissRefused: () => setP((old) => ({ ...old, refused: null })),
    closeDay: async () => setP((old) => ({ ...old, cut: null, closed: true })),
  });

  const hint = guide(p);
  const next = nextMoment(p);
  const plan = livePlan(DAY, p.taps, p.now);
  const past7 = plan.currentId !== null && plan.currentId !== "h7";
  const restart = () => {
    setP(fresh());
    setTab("MOULDING");
  };
  const main = p.closed
    ? { label: "Start again", run: restart }
    : past7
      ? {
          label: "Finish the day",
          run: () => {
            setP(finish);
            setTab("SUPERVISOR");
          },
        }
      : next !== null
        ? { label: `Move on to ${hhmm(next)}`, run: () => setP((old) => ({ ...old, now: next, refused: null })) }
        : null;

  return (
    <div className={more ? "app more" : "app"}>
      <div className="top">
        <h1>Practice shift: one late mould</h1>
        <p className="sub">Three screens share one sample day. Press a button on one and watch the others change.</p>
        <div className="tabs" role="group" aria-label="Which phone to look at">
          {SCREENS.map((s) => (
            <button key={s} type="button" aria-pressed={tab === s} className={hint.screen === s && tab !== s ? "need" : ""} onClick={() => setTab(s)}>
              {NAMES[s][0]}
            </button>
          ))}
        </div>
        <div className="bar">
          <div className="clock">{hhmm(p.now)}</div>
          <button type="button" className="guide" onClick={() => setTab(hint.screen)}>
            {tab !== hint.screen ? <span className="where">{NAMES[hint.screen][0]}: </span> : null}
            {hint.text}
          </button>
          {main ? (
            <button type="button" className="ctl main" onClick={main.run}>
              {main.label}
            </button>
          ) : null}
          <button type="button" className="ctl moretoggle" aria-expanded={more} onClick={() => setMore(!more)}>
            {more ? "Less" : "More"}
          </button>
          <button type="button" className="ctl extra" disabled={p.closed} onClick={() => setP((old) => ({ ...old, now: old.now + 5 }))}>
            Add 5 min
          </button>
          <button type="button" className="ctl extra" aria-pressed={p.cut !== null} disabled={p.closed} onClick={() => setP((old) => ({ ...old, cut: old.cut ? null : { seen: old.taps.length, at: old.now } }))}>
            {p.cut ? "Bring the signal back" : "Cut the furnace signal"}
          </button>
          <button type="button" className="ctl extra" onClick={restart}>
            Start again
          </button>
          <div className="langs extra" role="group" aria-label="Language on the phones">
            {LANGS.map((l) => (
              <button key={l} type="button" lang={l} className="ctl" aria-pressed={lang === l} onClick={() => setLang(l)}>
                {LANG_NAME[l]}
              </button>
            ))}
          </div>
          <a className="ctl extra leave" href="/live">
            Leave practice
          </a>
        </div>
        <p className="saved">Practice. Nothing here is saved.</p>
        {CHECKED_LANGUAGES.includes(lang) ? null : <p className="draft">Draft wording. Not checked by a native speaker.</p>}
      </div>
      <div className="rig">
        {SCREENS.map((s) => (
          <section key={s} className={tab === s ? "who on" : "who"} aria-label={`${NAMES[s][0]} phone`}>
            <h2>
              {NAMES[s][0]} <span>{NAMES[s][1]}</span>
            </h2>
            <LiveScreen screen={s} live={phone(p, s)} actions={actionsFor(s)} lang={lang} />
          </section>
        ))}
      </div>
    </div>
  );
}
