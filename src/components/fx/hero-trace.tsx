/**
 * Decorative login-page graphic: an induction furnace's day drawn as a glowing
 * step trace over a solar window, with heat blocks beneath. Pure SVG + CSS
 * (draw-in, drifting scan line); aria-hidden, so it carries no data claims.
 */
export function HeroTrace() {
  // 9 synthetic heats: ramp to ~560 kW, melt, short hold, tap.
  const heats = Array.from({ length: 9 }, (_, i) => ({ x: 30 + i * 62, w: 46, hold: i === 4 ? 14 : 3 }));
  let d = "M0,170";
  for (const h of heats) {
    d += `L${h.x},170L${h.x + 2},40`;
    for (let k = 6; k < h.w; k += 6) d += `L${h.x + k},${40 + ((k * 7) % 9) - 4}`;
    d += `L${h.x + h.w},40L${h.x + h.w + 1},128L${h.x + h.w + h.hold},128L${h.x + h.w + h.hold + 1},170`;
  }
  d += "L600,170";
  return (
    <svg viewBox="0 0 600 230" className="w-full" aria-hidden>
      <defs>
        <linearGradient id="ht-line" x1="0" x2="1">
          <stop offset="0%" stopColor="#4ade80" />
          <stop offset="55%" stopColor="#22d3ee" />
          <stop offset="100%" stopColor="#a78bfa" />
        </linearGradient>
        <linearGradient id="ht-area" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0.28" />
          <stop offset="100%" stopColor="#22c55e" stopOpacity="0" />
        </linearGradient>
        <linearGradient id="ht-scan" x1="0" x2="1">
          <stop offset="0%" stopColor="#22d3ee" stopOpacity="0" />
          <stop offset="100%" stopColor="#22d3ee" stopOpacity="0.35" />
        </linearGradient>
        <filter id="ht-glow" x="-5%" y="-30%" width="110%" height="160%">
          <feGaussianBlur stdDeviation="3" result="b" />
          <feMerge>
            <feMergeNode in="b" />
            <feMergeNode in="SourceGraphic" />
          </feMerge>
        </filter>
      </defs>
      <rect x="150" y="20" width="330" height="150" rx="4" fill="rgba(250,204,21,0.07)" />
      <text x="156" y="14" className="fill-amber/80 font-mono text-[9px] uppercase tracking-widest">solar window</text>
      {[40, 85, 128, 170].map((y) => (
        <line key={y} x1="0" x2="600" y1={y} y2={y} stroke="rgba(148,163,184,0.12)" strokeDasharray={y === 170 ? undefined : "2 4"} />
      ))}
      <path d={`${d}L600,170L0,170Z`} fill="url(#ht-area)" className="fade-in-late" />
      <path d={d} pathLength={1} fill="none" stroke="url(#ht-line)" strokeWidth="2" strokeLinejoin="round" filter="url(#ht-glow)" className="draw" style={{ animationDuration: "2600ms" }} />
      {heats.map((h, i) => (
        <g key={i}>
          <rect x={h.x} y={188} width={h.w} height={12} rx={3} fill="#334155" className="grow-x" style={{ animationDelay: `${600 + i * 90}ms` }} />
          <rect x={h.x + h.w} y={188} width={h.hold} height={12} rx={2} fill={i === 4 ? "#f59e0b" : "#475569"} className="grow-x" style={{ animationDelay: `${700 + i * 90}ms`, filter: i === 4 ? "drop-shadow(0 0 6px rgba(245,158,11,0.9))" : undefined }} />
          <text x={h.x + 2} y={216} className={`font-mono text-[8.5px] ${i === 4 ? "fill-amber" : "fill-slate-500"}`}>
            H{String(i + 1).padStart(2, "0")}
          </text>
        </g>
      ))}
      <rect x="0" y="20" width="60" height="150" fill="url(#ht-scan)" className="hero-scan" />
    </svg>
  );
}
