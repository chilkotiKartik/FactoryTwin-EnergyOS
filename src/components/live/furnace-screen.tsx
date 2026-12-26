"use client";

import { useEffect, useState } from "react";
import { holdCostPaise, type LiveHeatState } from "@/domain/live-shift";
import { etaAhead, Head, hhmm, isLate, join, kwhOf, money, mould, no, Notices, overdue, PickList, useOnce, type ScreenProps } from "./parts";
import { PaperRoll } from "./paper-roll";

/** The pour fills the operator's whole screen for three seconds. A tap closes it. */
function PourMoment({ heat: h, day, words: w, onDone }: Pick<ScreenProps, "day" | "words"> & { heat: LiveHeatState; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 3300);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <button type="button" className="moment" onClick={onDone}>
      <svg className="flood" viewBox="0 0 400 900" preserveAspectRatio="none" aria-hidden="true">
        <path d="M0 34Q50 6 100 34T200 34T300 34T400 34V900H0z" fill="#ee7a48" />
        <path d="M0 62Q50 88 100 62T200 62T300 62T400 62V900H0z" fill="#c8420c" />
      </svg>
      <i className="stream" />
      <span className="mt" role="status">
        <b>{w.heat(no(h))}</b>
        <strong>
          {w.mPoured()} {hhmm(h.pourMin)}
        </strong>
        <span>{h.waitMin ? w.fxW(h.waitMin, money(holdCostPaise(day, h.metalReadyMin, h.pourMin))) : w.fxNo()}</span>
      </span>
    </button>
  );
}

const AGO = [5, 10, 15, 20];

export function FurnaceScreen({ live, actions, plan, day, words: w }: ScreenProps) {
  const [pouring, setPouring] = useState<string | null>(null);
  const [earlier, setEarlier] = useState<string | null>(null);
  const [notRight, setNotRight] = useState<string[]>([]);
  const once = useOnce();
  const T = live.nowMin;
  const c = plan.heats.find((h) => h.heat.id === plan.currentId) ?? null;
  const poured = plan.heats.find((h) => h.heat.id === pouring && h.poured);
  const done = () => setPouring(null);

  const start = (h: LiveHeatState, atMin?: number, source?: "LATER" | "METER") => {
    setEarlier(null);
    void actions.tap("START", h.heat.id, { atMin, source });
  };
  const pour = (h: LiveHeatState, atMin?: number, source?: "LATER" | "METER") => {
    setEarlier(null);
    setPouring(h.heat.id);
    void actions.tap("POUR", h.heat.id, { atMin, source });
  };

  const undo = live.undoable ? (
    <button type="button" className="quiet" onClick={once(() => void actions.undo())}>
      {w.undo()}
    </button>
  ) : null;

  const hint = c && live.state?.hints.find((x) => x.heatId === c.heat.id && (x.kind === "START") === !c.started);
  const hintKey = hint ? `${hint.kind}:${hint.heatId}:${hint.atMin}` : "";
  const ask =
    c && hint && !notRight.includes(hintKey) ? (
      <div className="meter" role="status">
        <p>{hint.kind === "START" ? w.hintS(no(c), hhmm(hint.atMin)) : w.hintP(no(c), hhmm(hint.atMin))}</p>
        <button type="button" onClick={once(() => (hint.kind === "START" ? start : pour)(c, hint.atMin, "METER"))}>
          {w.yesAt(hhmm(hint.atMin))}
        </button>
        <button type="button" onClick={() => setNotRight((l) => [...l, hintKey])}>
          {w.no()}
        </button>
      </div>
    ) : null;

  let head;
  let foot;
  // Times before the last pour, or before this heat's own start, cannot be right.
  const floor = c ? (c.started ? c.startMin + 1 : Math.max(0, ...plan.heats.filter((h) => h.poured).map((h) => h.pourMin))) : 0;
  const choices = AGO.filter((n) => T - n >= floor);
  const earlierLink = (label: string) =>
    choices.length ? (
      <button type="button" className="quiet" onClick={once(() => setEarlier(c!.heat.id))}>
        {label}
      </button>
    ) : null;

  if (c && earlier === c.heat.id) {
    return (
      <>
        <Head screen="FURNACE" k={w.heat(no(c))} big={c.started ? w.whenP() : w.whenS()} why={w.whenWhy()} />
        <div className="mid">
          <PickList options={choices.map((n) => ({ key: n, main: w.ago(n), side: hhmm(T - n) }))} onPick={(n) => (c.started ? pour : start)(c, T - n, "LATER")} />
        </div>
        <div className="foot">
          <button type="button" className="push alt" onClick={once(() => setEarlier(null))}>
            {w.back()}
          </button>
        </div>
      </>
    );
  }

  if (!c) {
    head = <Head screen="FURNACE" k={w.all12(plan.heats.filter((h) => h.poured).length)} big={w.fdone()} why={plan.dayEndMin === null ? undefined : w.lastPour(hhmm(plan.dayEndMin))} />;
    foot = (
      <>
        <div className="idle">{w.noStart()}</div>
        {undo}
      </>
    );
  } else if (!c.started) {
    const m = mould(c);
    const soon = c.startMin - T;
    const eta = etaAhead(c, T);
    const asked = plan.ask?.heatId === c.heat.id;
    const main = (
      <button key="start" type="button" className="push" onClick={once(() => start(c))}>
        {w.bStart(no(c))}
      </button>
    );
    const anyway = (
      <button type="button" className="quiet" onClick={once(() => start(c))}>
        {w.bAny()}
      </button>
    );
    const k = w.heat(no(c));
    if (asked) {
      head = <Head screen="FURNACE" k={k} big={w.hold()} why={w.holdWhy(m, hhmm(c.mouldDueMin!))} />;
      foot = (
        <>
          <div className="idle">{w.waitSup()}</div>
          <div className="quiets">
            {anyway}
            {undo}
          </div>
        </>
      );
    } else if (soon > 0 && c.moved) {
      head = <Head screen="FURNACE" k={k} big={w.waitStart(hhmm(c.startMin))} why={join(w.inMin(soon), c.mouldReadyMin !== null ? w.isReady(m) : eta !== null ? w.willReady(m, hhmm(eta)) : isLate(c) && w.notMarked(m))} />;
      foot = (
        <>
          <div className="idle">{w.opens(hhmm(c.startMin))}</div>
          <div className="quiets">
            {anyway}
            {undo}
          </div>
        </>
      );
    } else {
      const ready = c.mouldReadyMin !== null;
      const missed = overdue(c, T);
      head =
        soon > 0 ? (
          <Head screen="FURNACE" k={k} big={w.startAt(hhmm(c.startMin))} why={c.kept && c.waitMin > 0 ? w.kept(c.waitMin, m) : join(w.inMin(soon), ready ? w.isReady(m) : eta !== null ? w.due(m, hhmm(eta)) : isLate(c) ? w.notMarked(m) : w.onTime(m))} />
        ) : missed !== null ? (
          <Head screen="FURNACE" k={k} big={w.checkM(m)} why={w.checkS(hhmm(missed))} />
        ) : (
          <Head screen="FURNACE" k={k} big={w.startNow()} why={c.waitMin > 0 ? w.willWait(c.waitMin, m) : ready ? w.isReady(m) : eta !== null ? w.due(m, hhmm(eta)) : w.onTime(m)} />
        );
      foot = (
        <>
          {main}
          <div className="quiets">
            {earlierLink(w.early())}
            {undo}
          </div>
        </>
      );
    }
  } else if (T < c.metalReadyMin) {
    const m = mould(c);
    const eta = etaAhead(c, T);
    head = (
      <Head
        screen="FURNACE"
        k={w.melting(no(c))}
        big={w.readyAt(hhmm(c.metalReadyMin))}
        why={join(w.inMin(c.metalReadyMin - T), c.mouldReadyMin !== null ? w.isReady(m) : eta !== null ? w.due(m, hhmm(eta)) : isLate(c) ? w.notMarked(m) : w.onTime(m))}
      />
    );
    // The metal can be ready before the usual time, so the pour is never locked.
    foot = (
      <>
        <button key="pour" type="button" className="push alt" onClick={once(() => pour(c))}>
          {w.bPour(no(c))}
        </button>
        {undo}
      </>
    );
  } else {
    const m = mould(c);
    const waited = T - c.metalReadyMin;
    const eta = etaAhead(c, T);
    const over = waited > day.maxHoldMin && w.over(day.maxHoldMin);
    if (c.mouldReadyMin !== null) head = <Head screen="FURNACE" k={w.heat(no(c))} big={w.pourNow()} why={join(w.isReady(m), waited > 0 && w.hasWaited(waited), over)} />;
    else if (waited === 0) head = <Head screen="FURNACE" k={w.heat(no(c))} big={w.metalReady()} why={w.check(m)} />;
    else
      head = (
        <Head
          screen="FURNACE"
          hot
          k={w.hotK(no(c))}
          big={w.waiting(waited)}
          why={join(w.soFar(kwhOf(day, waited), money(holdCostPaise(day, c.metalReadyMin, T))), eta !== null ? w.due(m, hhmm(eta)) : w.notMarked(m), over)}
        />
      );
    foot = (
      <>
        <button key="pour" type="button" className="push pour" onClick={once(() => pour(c))}>
          {w.bPour(no(c))}
        </button>
        <div className="quiets">
          {earlierLink(w.earlyP())}
          {undo}
        </div>
      </>
    );
  }

  return (
    <>
      {head}
      <Notices live={live} actions={actions} words={w} watch={[]} screen="FURNACE" />
      <PaperRoll plan={plan} now={T} words={w} title="Furnace power through the day, with waiting time marked" />
      {ask}
      <div className="foot">{foot}</div>
      {poured ? <PourMoment key={poured.heat.id} heat={poured} day={day} words={w} onDone={done} /> : null}
    </>
  );
}
