"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { cn } from "@/lib/cn";
import type { DayMoment, Stage } from "./stage";

/**
 * The 3D cartoon on top of its drawing. The drawing is in the page from the
 * start and stays there if 3D can't run: no graphics card, data saver, an
 * error, or on paper. The 3D code is only fetched once the scene is near the
 * screen, and it stops drawing when it is out of sight.
 */
export function LiveScene({ now, children, className, onLive, onPause }: { now: DayMoment; children: ReactNode; className?: string; onLive?: () => void; onPause?: () => void }) {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const latest = useRef(now);
  const live = useRef(onLive);
  const pausedNow = useRef(false);
  const sync = useRef<() => void>(() => {});
  const [state, setState] = useState<"drawing" | "live" | "still">("drawing");
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    latest.current = now;
    live.current = onLive;
    if (!stage.current) return;
    stage.current.now = now;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches || pausedNow.current) stage.current.still();
  }, [now, onLive]);

  useEffect(() => {
    const el = box.current;
    const cv = canvas.current;
    if (!el || !cv) return;
    if ((navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let gone = false;
    let seen = false;
    let asked = false;

    const update = () => {
      const s = stage.current;
      if (!s) return;
      if (calm.matches) {
        s.pause();
        s.still();
        setState("still");
        return;
      }
      setState("live");
      if (seen && !document.hidden && !pausedNow.current) s.play();
      else s.pause();
    };
    sync.current = update;

    const load = async () => {
      asked = true;
      // Asked for before the 3D code is fetched, so a machine that can't run it downloads nothing.
      // Software rendering is refused: the drawing looks better than a stuttering scene.
      const gl = cv.getContext("webgl2", { alpha: true, antialias: true, depth: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
      if (!gl) return;
      try {
        const { Stage } = await import("./stage");
        if (gone) return;
        const s = new Stage(cv, latest.current, gl);
        stage.current = s;
        update();
        if (!calm.matches) live.current?.();
      } catch {
        // No usable 3D here. The drawing is already showing.
      }
    };

    const near = new IntersectionObserver(
      ([e]) => {
        seen = e.isIntersecting;
        if (seen && !asked) void load();
        else update();
      },
      { rootMargin: "120px" },
    );
    const size = new ResizeObserver(() => {
      stage.current?.resize();
      if (calm.matches || pausedNow.current) stage.current?.redraw();
    });
    const lost = (e: Event) => {
      e.preventDefault();
      stage.current?.pause();
      stage.current = null;
      setState("drawing");
    };
    near.observe(el);
    size.observe(el);
    cv.addEventListener("webglcontextlost", lost);
    calm.addEventListener("change", update);
    document.addEventListener("visibilitychange", update);
    return () => {
      gone = true;
      near.disconnect();
      size.disconnect();
      cv.removeEventListener("webglcontextlost", lost);
      calm.removeEventListener("change", update);
      document.removeEventListener("visibilitychange", update);
      stage.current?.dispose();
      stage.current = null;
    };
  }, []);

  // The camera follows the pointer a little, and turns further when dragged.
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    let from: number | null = null;
    const move = (e: PointerEvent) => {
      const s = stage.current;
      if (!s) return;
      const r = el.getBoundingClientRect();
      if (from !== null) {
        s.turn((e.clientX - from) / r.width);
        from = e.clientX;
      } else if (e.pointerType === "mouse") {
        s.point(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
      }
    };
    const down = (e: PointerEvent) => {
      if ((e.target as Element).closest("button")) return;
      from = e.clientX;
    };
    const up = () => {
      from = null;
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move, { passive: true });
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", up);
    };
  }, []);

  const toggle = () => {
    pausedNow.current = !paused;
    if (!paused) onPause?.();
    setPaused(!paused);
    sync.current();
  };

  const on = state !== "drawing";
  return (
    <div ref={box} className={cn("relative touch-pan-y select-none", on && "cursor-grab active:cursor-grabbing", className)} data-testid="scene" data-scene={state}>
      <div className={cn("transition-opacity duration-500", on && "opacity-0 print:opacity-100")}>{children}</div>
      <canvas ref={canvas} aria-hidden="true" className={cn("absolute inset-0 h-full w-full transition-opacity duration-500 print:hidden", on ? "opacity-100" : "opacity-0")} />
      {state === "live" ? (
        <button type="button" onClick={toggle} className="absolute -bottom-10 right-0 h-11 sm:bottom-0 cursor-pointer px-2 text-[16px] font-semibold underline underline-offset-4 print:hidden">
          {paused ? "Play the cartoon" : "Pause the cartoon"}
        </button>
      ) : null}
    </div>
  );
}
