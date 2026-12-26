"use client";

import { useState, type CSSProperties } from "react";
import type { LiveHeatState } from "@/domain/live-shift";
import { etaAhead, Head, hhmm, isLate, join, mould, no, Notices, overdue, PickList, useOnce, type ScreenProps } from "./parts";

const DRAG = "M-46 78h92v14q0 14-14 14h-18v10h-28v-10h-18q-14 0-14-14z";
const COPE = "M-46 78v-10q0-10 12-10h68q12 0 12 10v10zM52 31h22l-5 12v15h-12v-15zM57 58h12v20h-12z";
const SAND = "#d8c69a";
const DARK = "#5c4f2e";
const FRAME = "#3a464b";
const Lugs = ({ y }: { y: number }) => <path d={`M-100 ${y}h16v14h-16zM84 ${y}h16v14h-16z`} fill={FRAME} />;

/** One mould on the line: open, closed and clamped, or full of metal. */
function Flask({ x, label, open, poured, filling, closing }: { x: number; label: string | number; open: boolean; poured: boolean; filling: boolean; closing: boolean }) {
  return (
    <g transform={`translate(${x} 0)`}>
      <path d="M-92 128h184v7h-184z" fill={FRAME} />
      <rect x="-84" y="78" width="168" height="50" fill={SAND} stroke={FRAME} strokeWidth="6" />
      <path d={DRAG} fill={DARK} />
      <Lugs y={90} />
      <g className="cope" style={{ transform: `translateY(${open ? -38 : 0}px)` }}>
        <rect x="-84" y="34" width="168" height="44" fill={SAND} stroke={FRAME} strokeWidth="6" />
        <path d={COPE} fill={DARK} />
        <Lugs y={42} />
        <text x="-76" y="70">
          {label}
        </text>
      </g>
      {poured ? (
        <g clipPath="url(#cav)">
          <rect className={filling ? "metal fill" : "metal"} x="-50" y="28" width="130" height="92" />
        </g>
      ) : null}
      {open ? null : (
        <g className={closing ? "clamp snap" : "clamp"}>
          <path d="M-104 36h22v8h-13v58h13v8h-22zM104 36h-22v8h13v58h-13v8h22z" fill="var(--go)" />
        </g>
      )}
      {filling ? (
        <g className="ladle">
          <rect className="run" x="59" y="-34" width="8" height="68" />
          <path d="M58 -40l70-34 26 52q-34 26-62 4z" fill={FRAME} />
          <path d="M58 -40l70-34 5 10-68 32z" fill="#ee7a48" />
        </g>
      ) : null}
      {[-60, 0, 60].map((c) => (
        <circle key={c} cx={c} cy="145" r="10" fill="#bda775" stroke={FRAME} strokeWidth="4" />
      ))}
    </g>
  );
}

function MouldLine({ heats, at, now }: { heats: LiveHeatState[]; at: number; now: number }) {
  const x = (i: number) => 150 + i * 250;
  const width = x(heats.length - 1) + 150;
  const shown = heats[at];
  return (
    <div className="belt">
      <svg viewBox={`0 -78 ${width} 246`} style={{ aspectRatio: `${width}/246`, transform: `translateX(${(-x(at) / width) * 100}%)` } as CSSProperties} role="img" aria-label={shown ? `Mould ${mould(shown)} is ${shown.poured ? "full" : shown.mouldReadyMin === null ? "open" : "closed"}` : "The mould line"}>
        <defs>
          <clipPath id="cav">
            <path d={DRAG} />
            <path d={COPE} />
          </clipPath>
        </defs>
        <path d={`M0 159H${width}`} stroke={FRAME} strokeWidth="6" />
        {heats.map((h, i) => (
          <Flask
            key={h.heat.id}
            x={x(i)}
            label={mould(h)}
            open={!h.poured && h.mouldReadyMin === null}
            poured={h.poured}
            filling={h.poured && h.pourMin === now}
            closing={!h.poured && h.mouldReadyMin === now}
          />
        ))}
      </svg>
    </div>
  );
}

const LATE = [10, 20, 30, 45];

export function MouldingScreen({ live, actions, plan, words: w }: ScreenProps) {
  const [picking, setPicking] = useState<string | null>(null);
  /** The heat whose closed or full mould was left to look at the next one. */
  const [passed, setPassed] = useState<string | null>(null);
  const once = useOnce();
  const T = live.nowMin;
  const line = plan.heats.filter((h) => !h.skipped);
  const open = line.filter((h) => h.mouldReadyMin === null && !h.poured);
  const x = open[0] ?? null;
  const c = plan.heats.find((h) => h.heat.id === plan.currentId) ?? null;
  const full = line.find((h) => h.poured && h.pourMin === T && passed !== h.heat.id) ?? null;
  const shut = c && c.mouldReadyMin !== null && passed !== c.heat.id ? c : null;
  const lead = full ?? shut ?? x ?? line.at(-1) ?? null;
  const at = Math.max(0, line.findIndex((h) => h === lead));

  const undo = live.undoable ? (
    <button type="button" className="quiet" onClick={once(() => void actions.undo())}>
      {w.undo()}
    </button>
  ) : null;
  const belt = <MouldLine heats={line} at={at} now={T} />;
  const after = (list: LiveHeatState[]) =>
    list[0] ? (
      <div className="next">
        <div>
          <b>{w.mould(mould(list[0]))}</b>
          <span>{w.needed(hhmm(list[0].metalReadyMin))}</span>
        </div>
      </div>
    ) : null;
  const goNext = (from: LiveHeatState) =>
    x ? (
      <button key="next" type="button" className="push alt" onClick={once(() => setPassed(from.heat.id))}>
        {w.bNext(mould(x))}
      </button>
    ) : (
      <div className="idle">{w.nothing()}</div>
    );

  let head;
  let main;
  let foot;
  if (full) {
    head = <Head screen="MOULDING" k={w.mould(mould(full))} big={w.mPoured()} why={w.cool()} />;
    main = after(open);
    foot = goNext(full);
  } else if (shut) {
    head = <Head screen="MOULDING" k={w.mould(mould(shut))} big={w.closed()} why={shut.started && T >= shut.metalReadyMin ? w.pourSoon() : w.comes(hhmm(shut.metalReadyMin))} />;
    main = after(open);
    foot = (
      <>
        {goNext(shut)}
        {undo}
      </>
    );
  } else if (!x) {
    head = <Head screen="MOULDING" k={w.moulding()} big={w.allM()} why={w.noMore()} />;
    foot = (
      <>
        <div className="idle">{w.nothing()}</div>
        {undo}
      </>
    );
  } else if (picking === x.heat.id) {
    const need = x.metalReadyMin;
    const from = Math.max(need, T);
    return (
      <>
        <Head screen="MOULDING" k={w.mould(mould(x))} big={w.howLate()} why={w.howWhy(hhmm(need))} />
        <div className="mid">
          <PickList
            options={LATE.map((n) => ({ key: n, main: w.sm(n), side: w.readyAt(hhmm(from + n)) }))}
            onPick={(n) => {
              setPicking(null);
              void actions.tap("LATE", x.heat.id, { value: from + n });
            }}
          />
        </div>
        <div className="foot">
          <button type="button" className="push alt" onClick={once(() => setPicking(null))}>
            {isLate(x) ? w.back() : w.notLate()}
          </button>
        </div>
      </>
    );
  } else {
    const need = x.metalReadyMin;
    const m = mould(x);
    const eta = etaAhead(x, T);
    if (x.started && T > need) head = <Head screen="MOULDING" hot k={w.mould(m)} big={w.mWaiting()} why={join(w.hotFor(no(x), T - need), eta !== null && w.due(m, hhmm(eta)))} />;
    else if (overdue(x, T) !== null) head = <Head screen="MOULDING" k={x.lateByMin ? w.lateK(m, x.lateByMin) : w.mould(m)} big={w.askReady(m)} why={w.saidT(hhmm(overdue(x, T)!))} />;
    else if (isLate(x))
      head = (
        <Head
          screen="MOULDING"
          k={x.lateByMin ? w.lateK(m, x.lateByMin) : w.mould(m)}
          big={w.readyBy(hhmm(x.mouldDueMin!))}
          why={plan.ask?.heatId === x.heat.id ? w.sent() : x.moved ? w.goWhy(hhmm(x.startMin)) : x.waitMin > 0 ? w.keepWhy(hhmm(need)) : w.knows()}
        />
      );
    else head = <Head screen="MOULDING" k={w.mould(m)} big={w.needed(hhmm(need))} why={need > T ? w.closeIt(need - T) : w.nowReady()} />;
    main = after(open.slice(1));
    foot = (
      <>
        <button
          key="ready"
          type="button"
          className="push"
          onClick={once(() => {
            setPassed(null);
            void actions.tap("READY", x.heat.id);
          })}
        >
          {w.bReady(m)}
        </button>
        <button key="late" type="button" className="push alt" onClick={once(() => setPicking(x.heat.id))}>
          {isLate(x) ? w.bChange() : w.bLate()}
        </button>
        {undo}
      </>
    );
  }
  return (
    <>
      {head}
      <Notices live={live} actions={actions} words={w} watch={["FURNACE"]} screen="MOULDING" />
      <div className="mid">
        <div className="floor">
          {belt}
          {main}
        </div>
      </div>
      <div className="foot">{foot}</div>
    </>
  );
}
