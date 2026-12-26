"use client";

import { useEffect, useRef, useState } from "react";
import { type LiveHeatState, type MoveChoice } from "@/domain/live-shift";
import { DayResult } from "./day-result";
import { etaAhead, Head, hhmm, join, kwhOf, money, mould, no, Notices, phoneName, useOnce, type ScreenProps } from "./parts";
import { HotStripes } from "./paper-roll";
import type { Words } from "./words";

/** Both starts on one time axis, so the wait is seen before it is read. */
function Compare({ ask: a, heat: h, words: w }: { ask: MoveChoice; heat: LiveHeatState; words: Words }) {
  const eta = h.mouldDueMin!;
  const pourKeep = a.keepWaitMin + h.metalReadyMin;
  const from = Math.floor((Math.min(a.keepStartMin, a.moveStartMin) - 4) / 30) * 30;
  const to = Math.ceil((Math.max(eta, pourKeep) + 4) / 30) * 30;
  const step = to - from > 180 ? 60 : 30;
  const x = (t: number) => 18 + ((t - from) / (to - from)) * 324;
  const ticks = Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);
  const lane = (y: number, name: string, start: number, metal: number, pour: number) => (
    <g>
      <text x="18" y={y} className="lane">
        {name}
      </text>
      <path d={`M18 ${y + 46}H342`} stroke="#17262b" strokeWidth="2" />
      <rect x={x(start)} y={y + 12} width={x(metal) - x(start)} height="34" fill="var(--melt)" />
      {x(metal) - x(start) > 44 ? (
        <text x={(x(start) + x(metal)) / 2} y={y + 35} textAnchor="middle" className="melt">
          {w.melt()}
        </text>
      ) : null}
      {pour > metal ? <rect x={x(metal)} y={y + 12} width={x(pour) - x(metal)} height="34" fill="url(#hot2)" /> : null}
      {x(pour) - x(metal) > 92 ? (
        <>
          <rect x={(x(metal) + x(pour)) / 2 - 43} y={y + 18} width="86" height="22" fill="var(--paper)" />
          <text x={(x(metal) + x(pour)) / 2} y={y + 35} textAnchor="middle" className="hotword">
            {w.hotN(pour - metal)}
          </text>
        </>
      ) : null}
    </g>
  );
  return (
    <div className="cmp">
      <svg viewBox="0 0 360 242" role="img" aria-label={`Keep ${hhmm(a.keepStartMin)}: the metal waits ${a.keepWaitMin} minutes. Move to ${hhmm(a.moveStartMin)}: it waits ${a.moveWaitMin} minutes.`}>
        <defs>
          <HotStripes id="hot2" />
        </defs>
        {ticks.map((t) => (
          <g key={t}>
            <path d={`M${x(t)} 4V214`} stroke="var(--g2)" />
            <text x={Math.min(Math.max(x(t), 36), 324)} y="234" textAnchor="middle" className="hour">
              {hhmm(t)}
            </text>
          </g>
        ))}
        <rect x="16" y="6" width="190" height="24" fill="var(--paper)" />
        <rect x="16" y="106" width="190" height="24" fill="var(--paper)" />
        {lane(24, w.keepT(hhmm(a.keepStartMin)), a.keepStartMin, h.metalReadyMin, pourKeep)}
        {lane(124, w.moveT(hhmm(a.moveStartMin)), a.moveStartMin, eta - a.moveWaitMin, eta)}
        <path d={`M${x(eta)} 30V196`} stroke="var(--go)" strokeWidth="4" />
        <text x={Math.max(x(eta) - 6, 200)} y="212" textAnchor="end" className="duelabel">
          {w.mAt(mould(h), hhmm(eta))}
        </text>
      </svg>
    </div>
  );
}

function Rows({ plan, words: w }: Pick<ScreenProps, "plan" | "words">) {
  const box = useRef<HTMLDivElement>(null);
  // Keep the running heat in view, without moving the page itself.
  useEffect(() => {
    const b = box.current;
    if (!b) return;
    const show = () => {
      const cur = b.querySelector<HTMLElement>(".cur");
      if (cur) b.scrollTop = cur.offsetTop - b.clientHeight / 2 + cur.clientHeight / 2;
    };
    // Again when the list gets its size or a notice makes it shorter.
    const watch = new ResizeObserver(show);
    watch.observe(b);
    return () => watch.disconnect();
  }, [plan.currentId]);
  return (
    <div className="scroll" ref={box}>
      <ol className="rows">
        {plan.heats.map((h) => (
          <li key={h.heat.id} className={h.heat.id === plan.currentId ? "cur" : h.poured ? "" : "plan"} aria-current={h.heat.id === plan.currentId ? "step" : undefined}>
            <b>{no(h)}</b>
            {h.skipped ? (
              <span className="skipped">{w.out()}</span>
            ) : (
              <>
                <span>
                  {hhmm(h.startMin)} – {hhmm(h.pourMin)}
                </span>
                <span className="w">
                  {h.waitMin > 0 ? (
                    <>
                      <i style={{ width: Math.min(58, h.waitMin * 1.3) }} />
                      {w.rowHot(h.waitMin)}
                    </>
                  ) : h.poured ? (
                    w.noW()
                  ) : Math.abs(h.startMin - h.heat.plannedStartMin) >= 5 ? (
                    w.was(hhmm(h.heat.plannedStartMin))
                  ) : null}
                </span>
              </>
            )}
          </li>
        ))}
      </ol>
    </div>
  );
}

export function SupervisorScreen({ live, actions, plan, day, words: w, onClose }: ScreenProps & { onClose: () => void }) {
  const [sure, setSure] = useState<"LEAVE" | "CLOSE" | null>(null);
  const once = useOnce();
  const T = live.nowMin;
  const c = plan.heats.find((h) => h.heat.id === plan.currentId) ?? null;
  const notices = <Notices live={live} actions={actions} words={w} watch={["FURNACE", "MOULDING"]} screen="SUPERVISOR" />;
  const asked = plan.ask && plan.heats.find((h) => h.heat.id === plan.ask!.heatId);

  if (live.state?.outcome) {
    return (
      <>
        <Head screen="SUPERVISOR" k={w.closedDay()} big={w.waitedAll(live.state.outcome.waitMinutes)} />
        {notices}
        <div className="mid">
          <div className="scroll">
            <div className="px-5">
              <DayResult outcome={live.state.outcome} />
            </div>
          </div>
        </div>
      </>
    );
  }

  if (sure === "LEAVE" && c) {
    return (
      <>
        <Head screen="SUPERVISOR" k={w.heat(no(c))} big={w.leaveQ(no(c))} why={c.started ? w.leaveHot() : w.leaveWhy()} />
        {notices}
        <div className="mid">
          <Rows plan={plan} words={w} />
        </div>
        <div className="foot">
          <button
            key="leave"
            type="button"
            className="push"
            onClick={once(() => {
              setSure(null);
              void actions.tap("SKIP", c.heat.id);
            })}
          >
            {w.leaveYes()}
          </button>
          <button key="stay" type="button" className="push alt" onClick={once(() => setSure(null))}>
            {w.leaveNo()}
          </button>
        </div>
      </>
    );
  }

  if (sure === "CLOSE") {
    const left = plan.heats.filter((h) => !h.poured && !h.skipped).length;
    const melting = c?.started;
    return (
      <>
        <Head screen="SUPERVISOR" k={w.closeDay()} big={w.closeQ()} why={melting ? w.closeMelt(no(c)) : left ? w.closeLeft(left) : w.closeAll()} />
        {live.silent
          .filter((s) => s.screen !== "SUPERVISOR")
          .map((s) => (
            <div key={s.screen} className="nosig">
              {w.closeSilent(phoneName(w, s.screen))}
            </div>
          ))}
        <div className="mid">
          <Rows plan={plan} words={w} />
        </div>
        <div className="foot">
          {melting ? null : (
            <button
              key="close"
              type="button"
              className="push"
              onClick={once(() => {
                setSure(null);
                onClose();
              })}
            >
              {w.closeYes()}
            </button>
          )}
          <button key="open" type="button" className="push alt" onClick={once(() => setSure(null))}>
            {w.closeNo()}
          </button>
        </div>
      </>
    );
  }

  if (plan.ask && asked) {
    const a = plan.ask;
    const n = no(asked);
    return (
      <>
        <Head
          screen="SUPERVISOR"
          k={w.says()}
          big={w.isLate(mould(asked), a.lateByMin)}
          why={w.moveQ(n, hhmm(a.keepStartMin), hhmm(a.moveStartMin), a.savedPaise === null ? `${Math.round(a.savedKwh)} kWh` : money(a.savedPaise))}
        />
        {notices}
        <div className="mid">
          <div className="scroll">
            <Compare ask={a} heat={asked} words={w} />
            <div className="say">
              <p>
                {join(
                  a.dayEndKeepMin === a.dayEndMoveMin ? w.either(hhmm(a.dayEndKeepMin)) : w.endsAt(hhmm(a.dayEndMoveMin), hhmm(a.dayEndKeepMin)),
                  w.avoids(a.keepWaitMin - a.moveWaitMin, Math.round(a.savedKwh)),
                )}
              </p>
              <p>{w.est(day.holdingKw)}</p>
            </div>
          </div>
        </div>
        <div className="foot">
          <button key="move" type="button" className="push" onClick={once(() => void actions.tap("MOVE", a.heatId, { value: a.moveStartMin }))}>
            {w.moveT(hhmm(a.moveStartMin))}
          </button>
          <button key="keep" type="button" className="push alt" onClick={once(() => void actions.tap("KEEP", a.heatId))}>
            {w.keepT(hhmm(a.keepStartMin))}
          </button>
        </div>
      </>
    );
  }

  const poured = plan.heats.filter((h) => h.poured);
  let head;
  if (!c) {
    const late = poured.filter((h) => h.lateByMin !== null);
    const cost = late.reduce((a, h) => a + h.waitMin, 0);
    head = (
      <Head
        screen="SUPERVISOR"
        k={plan.dayEndMin === null ? w.closeAll() : w.dayDone(hhmm(plan.dayEndMin))}
        big={w.waitedAll(poured.reduce((a, h) => a + h.waitMin, 0))}
        why={late.length ? (cost ? w.lateCost(cost, kwhOf(day, cost)) : w.lateNone()) : w.noLate()}
      />
    );
  } else if (c.started && T > c.metalReadyMin) {
    const waited = T - c.metalReadyMin;
    const eta = etaAhead(c, T);
    head = (
      <Head
        screen="SUPERVISOR"
        hot
        k={w.heat(no(c))}
        big={w.sWait(waited)}
        why={join(c.mouldReadyMin !== null ? w.notYet() : eta !== null ? w.due(mould(c), hhmm(eta)) : w.notMarked(mould(c)), waited > day.maxHoldMin && w.over(day.maxHoldMin))}
      />
    );
  } else {
    const n = no(c);
    const at = hhmm(c.startMin);
    const big = c.started ? (T < c.metalReadyMin ? w.melting(n) : w.toPour(n)) : c.startMin <= T ? w.can(n) : c.moved ? w.moved(n, at) : c.kept ? w.stays(n, at) : w.nextAt(n, at);
    head = <Head screen="SUPERVISOR" k={w.n12(poured.length, plan.heats.length)} big={big} why={w.end(hhmm(plan.dayEndMin!))} />;
  }
  const undo = live.undoable ? (
    <button type="button" className="quiet" onClick={once(() => void actions.undo())}>
      {w.undo()}
    </button>
  ) : null;
  return (
    <>
      {head}
      {notices}
      <div className="mid">
        <Rows plan={plan} words={w} />
      </div>
      <div className="foot">
        {c ? (
          <div className="quiets">
            <button type="button" className="quiet" onClick={once(() => setSure("LEAVE"))}>
              {w.leave(no(c))}
            </button>
            <button type="button" className="quiet" onClick={once(() => setSure("CLOSE"))}>
              {w.closeDay()}
            </button>
          </div>
        ) : (
          <button key="toclose" type="button" className="push" onClick={once(() => setSure("CLOSE"))}>
            {w.closeDay()}
          </button>
        )}
        {undo}
      </div>
    </>
  );
}
