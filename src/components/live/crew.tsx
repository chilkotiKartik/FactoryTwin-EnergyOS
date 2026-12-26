"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { livePlan } from "@/domain/live-shift";
import type { Live, LiveActions } from "@/lib/live-client";
import type { Screen } from "@/lib/live-state";
import { dayShort } from "@/lib/format";
import { FurnaceScreen } from "./furnace-screen";
import { MouldingScreen } from "./moulding-screen";
import { Head, Notices } from "./parts";
import { SupervisorScreen } from "./supervisor-screen";
import { useLive } from "./use-live";
import { wordsFor, type Lang } from "./words";

const CLASS: Record<Screen, string> = { FURNACE: "p-f", MOULDING: "p-m", SUPERVISOR: "p-s" };

/** The frame of one screen. Keeps the keyboard inside it when a pressed button makes way for another. */
export function Phone({ screen, lang = "en", children }: { screen: Screen; lang?: Lang; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const inside = useRef(false);
  useEffect(() => {
    const b = box.current;
    if (!b || !inside.current || b.contains(document.activeElement)) return;
    if (document.activeElement === document.body) b.querySelector<HTMLElement>(".late button,.foot button")?.focus({ preventScroll: true });
    else inside.current = false;
  });
  return (
    <div ref={box} className={`phone ${CLASS[screen]}`} lang={lang} onClickCapture={() => (inside.current = true)} onFocusCapture={() => (inside.current = true)}>
      {children}
    </div>
  );
}

/** One screen for a day that is known. */
export function LiveScreen({ screen, live, actions, lang = "en" }: { screen: Screen; live: Live; actions: LiveActions; lang?: Lang }) {
  const words = wordsFor(lang);
  const day = live.state!.day!;
  const plan = livePlan(day, live.taps, live.nowMin);
  const props = { live, actions, plan, day, words };
  let body;
  if (screen === "SUPERVISOR") body = <SupervisorScreen {...props} onClose={() => void actions.closeDay()} />;
  else if (live.state!.plan!.closedAt !== null)
    body = (
      <>
        <Head screen={screen} k={words.closedDay()} big={screen === "FURNACE" ? words.fdone() : words.allM()} why={words.closedWhy()} />
        <Notices live={live} actions={actions} words={words} watch={[]} screen={screen} />
        <div className="mid paper" />
      </>
    );
  else body = screen === "FURNACE" ? <FurnaceScreen {...props} /> : <MouldingScreen {...props} />;
  return (
    <Phone screen={screen} lang={lang}>
      {body}
    </Phone>
  );
}

function Plain({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="plain">
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/** A real phone: talks to the server, and says plainly when there is no day to show. */
export function CrewPhone({ screen }: { screen: Screen }) {
  const { actions, ...live } = useLive(screen);
  const s = live.state;
  const elsewhere = live.elsewhere ? <p>{wordsFor("en").elsewhere(live.elsewhere.count, live.elsewhere.name)}</p> : null;
  const practice = (
    <a className="go light" href="/live/practice">
      Try the practice shift
    </a>
  );
  if (!s) {
    if (live.signal === "SIGNED_OUT")
      return (
        <Plain title="You are signed out">
          <a className="go" href={`/login?next=/live/${screen.toLowerCase()}`}>
            Sign in again
          </a>
        </Plain>
      );
    return live.signal === "LOST" ? (
      <Plain title="No signal">
        <p>This phone has not seen today&rsquo;s plan yet. It keeps trying.</p>
      </Plain>
    ) : (
      <Plain title="Looking up today’s plan" />
    );
  }
  if (s.practiceOnly)
    return (
      <Plain title="This demo has no shared shift">
        <p>Phones cannot see each other&rsquo;s taps on the public demo. The practice shift shows all three screens on one page.</p>
        {practice}
      </Plain>
    );
  if (!s.plan || !s.day?.heats.length)
    return (
      <Plain title="There is no plan for today">
        {elsewhere}
        {s.notClosed ? (
          <p>
            The day of {dayShort(s.notClosed.date)} was never closed. <a href={`/optimizer?plan=${s.notClosed.id}`}>Open it</a>
          </p>
        ) : null}
        {s.me.plan ? (
          <a className="go" href="/optimizer?new=1">
            Make today&rsquo;s plan
          </a>
        ) : (
          <p>{s.me.sample ? "This is a sample factory. Its shift can be tried in the practice." : "The supervisor makes the plan. This page will show it by itself."}</p>
        )}
        {practice}
      </Plain>
    );
  return <LiveScreen screen={screen} live={live} actions={actions} />;
}
