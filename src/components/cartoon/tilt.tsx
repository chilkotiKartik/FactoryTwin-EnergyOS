"use client";

import type { PointerEvent, ReactNode } from "react";
import { cn } from "@/lib/cn";

/** A printed sheet that lifts and leans towards the mouse. Stays flat on touch, on paper and with reduced motion. */
export function Tilt({ children, className }: { children: ReactNode; className?: string }) {
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    const r = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--tx", String((e.clientX - r.left) / r.width - 0.5));
    e.currentTarget.style.setProperty("--ty", String((e.clientY - r.top) / r.height - 0.5));
  };
  const leave = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.style.removeProperty("--tx");
    e.currentTarget.style.removeProperty("--ty");
  };
  return (
    <div className={cn("tilt", className)} onPointerMove={move} onPointerLeave={leave}>
      <div className="tilt-sheet">{children}</div>
    </div>
  );
}
