"use client";

import { useEffect, useRef } from "react";

const NUM = /-?[\d,]*\.?\d+/;

/**
 * Animates the numeric part of an already formatted value ("₹25,590",
 * "3,895", "649.2") from 0 to its final value, keeping prefix, suffix,
 * decimals and Indian digit grouping. Frames are written straight to the DOM
 * (no React re-render per frame). The server-rendered text and the last frame
 * are the exact formatted value, and screen readers only ever read that.
 */
export function CountUp({ value, duration = 1100, className }: { value: string; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const el = ref.current;
    const m = value.match(NUM);
    if (!el || !m || m.index === undefined) return;
    const raw = m[0];
    const target = Number(raw.replace(/,/g, ""));
    if (!Number.isFinite(target) || target === 0) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const decimals = raw.includes(".") ? raw.split(".")[1].length : 0;
    const nf = new Intl.NumberFormat("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals, useGrouping: raw.includes(",") });
    const pre = value.slice(0, m.index);
    const post = value.slice(m.index + raw.length);
    let raf = 0;
    let start = 0;
    const tick = (t: number) => {
      if (!start) start = t;
      const p = Math.min(1, (t - start) / duration);
      if (p >= 1) {
        el.textContent = value;
        return;
      }
      const eased = 1 - Math.pow(2, -10 * p); // easeOutExpo
      el.textContent = pre + nf.format(target * eased) + post;
      raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          io.disconnect();
          raf = requestAnimationFrame(tick);
        }
      },
      { threshold: 0.2 },
    );
    io.observe(el);
    return () => {
      io.disconnect();
      cancelAnimationFrame(raf);
      el.textContent = value;
    };
  }, [value, duration]);

  return (
    <span className={className}>
      <span className="sr-only">{value}</span>
      <span ref={ref} aria-hidden>
        {value}
      </span>
    </span>
  );
}
