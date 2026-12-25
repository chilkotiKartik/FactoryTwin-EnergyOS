"use client";

import { useCallback, useEffect, useRef, useState } from "react";

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Runs `step` with progress 0 to 1 over `ms`. People who ask for reduced motion go straight to the end. */
export function useRun() {
  const frame = useRef(0);
  const stop = useCallback(() => cancelAnimationFrame(frame.current), []);
  const run = useCallback((ms: number, step: (p: number) => void) => {
    cancelAnimationFrame(frame.current);
    if (still()) return step(1);
    let t0 = 0;
    const tick = (t: number) => {
      t0 ||= t;
      const p = Math.min(1, (t - t0) / ms);
      step(p);
      if (p < 1) frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, []);
  useEffect(() => stop, [stop]);
  return { run, stop };
}

const DAY_MS = 14_000;

/** The minute under the pen, and playing the day from its start. `pace` can linger on some minutes. */
export function usePen(from: number, to: number, initial: number, pace?: { ms: number; at: (p: number) => number }) {
  const [minute, setMinute] = useState(initial);
  const [playing, setPlaying] = useState(false);
  const { run, stop } = useRun();
  const pause = useCallback(() => {
    stop();
    setPlaying(false);
  }, [stop]);
  const moveTo = useCallback(
    (m: number) => {
      pause();
      setMinute(Math.min(Math.max(m, from), to));
    },
    [pause, from, to],
  );
  const play = useCallback(() => {
    setPlaying(true);
    run(pace?.ms ?? DAY_MS, (p) => {
      setMinute(pace ? pace.at(p) : from + (to - from) * p);
      if (p === 1) setPlaying(false);
    });
  }, [run, from, to, pace]);
  return { minute, playing, play, pause, moveTo };
}
