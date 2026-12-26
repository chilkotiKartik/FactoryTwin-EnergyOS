"use client";

import { useRef, type ReactNode } from "react";
import type { LiveDay, LiveHeatState, LivePlan } from "@/domain/live-shift";
import { heatNumber } from "@/domain/live-shift";
import type { Live, LiveActions } from "@/lib/live-client";
import type { Screen } from "@/lib/live-state";
import { dayShort, hhmm, inr } from "@/lib/format";
import type { Words } from "./words";

export interface ScreenProps {
  live: Live;
  actions: LiveActions;
  plan: LivePlan;
  day: LiveDay;
  words: Words;
}

export const no = (h: LiveHeatState) => heatNumber(h.heat.heatNo);
/** The number painted on the mould. */
export const mould = (h: LiveHeatState) => h.heat.mouldSet ?? heatNumber(h.heat.heatNo);
export const isLate = (h: LiveHeatState) => h.lateByMin !== null && h.mouldReadyMin === null;
/** When a late mould should be ready, while that is still ahead. */
export const etaAhead = (h: LiveHeatState, now: number) => (isLate(h) && h.mouldDueMin! > now ? h.mouldDueMin : null);
/** A promised time that has passed without the mould being marked ready. */
export const overdue = (h: LiveHeatState, now: number) => (isLate(h) && h.mouldDueMin! <= now ? h.mouldDueMin : null);
export const join = (...p: (string | false | null | undefined)[]) => p.filter(Boolean).join(" ");
export const kwhOf = (day: LiveDay, minutes: number) => Math.round((minutes * day.holdingKw) / 60);
/** Empty without a tariff, so no rupee figure is ever made up. */
export const money = (paise: number | null) => (paise === null ? "" : inr(paise));
export { hhmm };

// Each phone keeps its own colour and object, so they can be told apart from across the room.
const OBJECT: Record<Screen, ReactNode> = {
  FURNACE: (
    <>
      <path d="M4 4h32v24q0 12-16 12T4 28z" fill="none" stroke="currentColor" strokeWidth="4" />
      <path d="M4 17q8-5 16 0t16 0v11q0 12-16 12T4 28z" fill="currentColor" />
    </>
  ),
  MOULDING: (
    <>
      <path d="M3 5h34v13H3zM3 24h34v13H3z" fill="none" stroke="currentColor" strokeWidth="4" />
      <path d="M13 18v-5h14v5zM13 24h14v6H13z" fill="currentColor" />
    </>
  ),
  SUPERVISOR: (
    <>
      <path d="M5 6h30v32H5z" fill="none" stroke="currentColor" strokeWidth="4" />
      <path d="M13 2h14v8H13z" fill="currentColor" />
      <path d="M12 19h16M12 28h10" stroke="currentColor" strokeWidth="4" />
    </>
  ),
};

export function Head({ screen, k, big, why, hot }: { screen: Screen; k: string; big: string; why?: string; hot?: boolean }) {
  return (
    <div className={hot ? "head hot" : "head"}>
      <svg className="obj" viewBox="0 0 40 42" aria-hidden="true">
        {OBJECT[screen]}
      </svg>
      <p className="k">{k}</p>
      <h2 className="big" aria-live="polite">
        {big}
      </h2>
      {why ? <p className="why">{why}</p> : null}
    </div>
  );
}

/**
 * A button whose place may hold a different button a moment later. A second tap within
 * half a second belongs to the first one, so it must not press what came after it.
 */
export function useOnce() {
  const last = useRef(-1000);
  return (fn: () => void) => (e: { timeStamp: number }) => {
    if (e.timeStamp - last.current < 500) return;
    last.current = e.timeStamp;
    fn();
  };
}

/** The minutes list used for "how late" and "how long ago". */
export function PickList({ options, onPick }: { options: { key: number; main: string; side: string }[]; onPick: (key: number) => void }) {
  const once = useOnce();
  return (
    <div className="late" style={{ gridTemplateRows: `repeat(${options.length},1fr)` }}>
      {options.map((o) => (
        <button key={o.key} type="button" onClick={once(() => onPick(o.key))}>
          <b>{o.main}</b>
          <span>{o.side}</span>
        </button>
      ))}
    </div>
  );
}

const phoneName = (w: Words, s: Screen) => ({ FURNACE: w.pFurnace, MOULDING: w.pMoulding, SUPERVISOR: w.pSup })[s]();

/** What people must know about signal, sign-in and this phone. */
export function Notices({ live, actions, words: w, watch, screen }: { live: Live; actions: LiveActions; words: Words; watch: Screen[]; screen: Screen }) {
  const silent = live.silent.filter((s) => watch.includes(s.screen));
  // Past midnight, or a day this phone kept: say which day the times belong to.
  const otherDay = live.state?.plan && live.nowMin >= 1440 ? live.state.plan.date : null;
  const here = `/live/${screen.toLowerCase()}`;
  return (
    <>
      {live.refused ? (
        <div className="nosig refused" role="alert">
          <span>{live.refused}</span>
          <button type="button" onClick={() => actions.dismissRefused()}>
            {w.ok()}
          </button>
        </div>
      ) : null}
      {live.signal === "SIGNED_OUT" ? (
        <div className="nosig" role="status">
          {w.signedOut(live.unsent)} <a href={`/login?next=${here}`}>{w.signIn()}</a>
        </div>
      ) : live.signal === "LOST" ? (
        <div className="nosig" role="status">
          {w.nosig()}
        </div>
      ) : null}
      {otherDay ? <div className="notplan">{w.shiftOf(dayShort(otherDay))}</div> : null}
      {live.elsewhere ? <div className="nosig">{w.elsewhere(live.elsewhere.count, live.elsewhere.name)}</div> : null}
      {live.othersUnsent ? <div className="nosig">{w.others(live.othersUnsent.count, live.othersUnsent.name)}</div> : null}
      {screen === "SUPERVISOR" && live.state?.notClosed ? (
        <div className="nosig">
          {w.old(dayShort(live.state.notClosed.date))} <a href={`/optimizer?plan=${live.state.notClosed.id}`}>{w.oldLink()}</a>
        </div>
      ) : null}
      {!live.canStore ? <div className="nosig">{w.noStore()}</div> : null}
      {silent.map((s) => (
        <div key={s.screen} className="nosig" role="status">
          {w.sNo(phoneName(w, s.screen), hhmm(s.sinceMin))}
        </div>
      ))}
      {live.state?.plan && !live.state.plan.approved && !live.state.plan.closedAt ? <div className="notplan">{w.notPlan()}</div> : null}
    </>
  );
}

export { phoneName };
