"use client";

import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import type { FoundryMoment } from "@/domain/foundry";
import type { FoundryStage, StageOptions } from "./stage";
import type { ViewName } from "./views";

export interface SceneProps {
  moment: FoundryMoment | null;
  /** Share of the lining left at its thinnest point. */
  lining?: number;
  view: ViewName;
  /** Only the furnace, cut open this far (radians). */
  open?: number;
  /** Pixels to move the picture by, when a sheet covers one side of it. */
  aside?: [number, number];
  onDraw?: StageOptions["onDraw"];
  /** "live" once the first picture is drawn, "none" when this device cannot. */
  onState: (s: "live" | "none") => void;
  className?: string;
}

/**
 * The 3D canvas. Its code is fetched after the page, once the canvas is near the screen. It draws
 * only when something changes and rests in a hidden tab or when scrolled away. Everything it shows
 * is also written in words next to it, so it is hidden from screen readers.
 */
export function Scene({ moment, lining, view, open, aside, onDraw, onState, className }: SceneProps) {
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<FoundryStage | null>(null);
  // A phone may take the drawing away while the app is in the background. Build it again, twice at most.
  const [round, setRound] = useState(0);
  const props = useRef({ moment, lining, view, open, aside, onDraw, onState });

  const apply = (s: FoundryStage, first: boolean) => {
    const p = props.current;
    if (p.open !== undefined) s.cut(p.lining ?? 1, p.open);
    else s.show(p.moment, p.lining);
    s.aside(...(p.aside ?? [0, 0]));
    if (first) s.look(p.view, true);
  };

  useEffect(() => {
    props.current = { moment, lining, view, open, aside, onDraw, onState };
    if (stage.current) apply(stage.current, false);
  });
  useEffect(() => {
    stage.current?.look(view);
  }, [view]);

  useEffect(() => {
    const box = host.current;
    if (!box) return;
    // A fresh canvas each time: a drawing context that was given back cannot be used again.
    const cv = document.createElement("canvas");
    cv.className = "block size-full";
    box.append(cv);
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)");
    let gone = false;
    let context: WebGL2RenderingContext | null = null;
    let asked = false;
    let seen = false;
    const rest = () => stage.current?.sleep(document.hidden || !seen);
    const quiet = () => stage.current?.calm(calm.matches);
    const load = async () => {
      asked = true;
      // Asked for first, so a device that cannot run it downloads nothing. Drawing without a graphics chip is refused.
      const gl = cv.getContext("webgl2", { alpha: true, antialias: true, depth: true, powerPreference: "high-performance", failIfMajorPerformanceCaveat: true });
      if (!gl) return props.current.onState("none");
      context = gl;
      try {
        const { FoundryStage } = await import("./stage");
        if (gone) return;
        const s = new FoundryStage(cv, gl, { light: window.innerWidth < 768, alone: props.current.open !== undefined, onDraw: (at) => props.current.onDraw?.(at) });
        stage.current = s;
        quiet();
        apply(s, true);
        rest();
        requestAnimationFrame(() => gone || props.current.onState("live"));
      } catch {
        props.current.onState("none");
      }
    };
    const near = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      if (seen && !asked) void load();
      else rest();
    }, { rootMargin: "80px" });
    const size = new ResizeObserver(() => stage.current?.resize());
    const lost = (e: Event) => {
      e.preventDefault();
      stage.current?.sleep(true);
      stage.current = null;
      if (round < 2) setRound(round + 1);
      else props.current.onState("none");
    };
    near.observe(cv);
    size.observe(cv);
    cv.addEventListener("webglcontextlost", lost);
    calm.addEventListener("change", quiet);
    document.addEventListener("visibilitychange", rest);
    return () => {
      gone = true;
      near.disconnect();
      size.disconnect();
      cv.removeEventListener("webglcontextlost", lost);
      calm.removeEventListener("change", quiet);
      document.removeEventListener("visibilitychange", rest);
      // Left before the 3D code arrived: nothing else would give the context back.
      if (stage.current) stage.current.dispose();
      else context?.getExtension("WEBGL_lose_context")?.loseContext();
      stage.current = null;
      cv.remove();
    };
  }, [round]);

  // Turned by hand. Up and down still scrolls the page on a phone.
  const grab = useRef<{ x: number; y: number } | null>(null);
  return (
    <div
      ref={host}
      aria-hidden
      className={cn("size-full cursor-grab touch-pan-y select-none active:cursor-grabbing print:hidden", className)}
      onPointerDown={(e) => {
        grab.current = { x: e.clientX, y: e.clientY };
        e.currentTarget.setPointerCapture(e.pointerId);
      }}
      onPointerMove={(e) => {
        if (!grab.current) return;
        stage.current?.turn(e.clientX - grab.current.x, e.pointerType === "touch" ? 0 : e.clientY - grab.current.y);
        grab.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={() => (grab.current = null)}
      onPointerCancel={() => (grab.current = null)}
    />
  );
}
