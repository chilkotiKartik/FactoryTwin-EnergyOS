"use client";

import { Area, CartesianGrid, ComposedChart, Line, ReferenceDot, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { fmt } from "@/lib/format";

export function DailyTrend({ data, highlight }: { data: { day: string; sec: number | null; holdingMinutes: number; tonnes: number }[]; highlight: string | null }) {
  const pts = data.filter((d) => d.sec !== null);
  const h = pts.find((d) => d.day === highlight);
  return (
    <div className="h-56 w-full" role="img" aria-label="Daily specific energy consumption, kWh per tonne">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={pts} margin={{ top: 10, right: 12, bottom: 0, left: -12 }}>
          <defs>
            <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#60a5fa" stopOpacity={0.35} />
              <stop offset="100%" stopColor="#60a5fa" stopOpacity={0} />
            </linearGradient>
            <linearGradient id="trendLine" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="#818cf8" />
              <stop offset="100%" stopColor="#22d3ee" />
            </linearGradient>
          </defs>
          <CartesianGrid vertical={false} stroke="var(--line)" strokeDasharray="2 3" />
          <XAxis dataKey="day" tickFormatter={(d: string) => d.slice(5)} tickLine={false} axisLine={{ stroke: "var(--line-strong)" }} tick={{ fontSize: 11, fill: "var(--ink-3)" }} minTickGap={24} />
          <YAxis domain={["dataMin - 10", "dataMax + 10"]} tickFormatter={(v: number) => fmt(v, 0)} tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "var(--ink-3)" }} width={48} />
          <Tooltip
            cursor={{ stroke: "#22d3ee", strokeOpacity: 0.6, strokeDasharray: "3 3" }}
            content={({ active, payload }) => {
              if (!active || !payload?.length) return null;
              const d = payload[0].payload as (typeof pts)[number];
              return (
                <div className="rounded-lg border border-accent-2/30 bg-surface-solid/90 px-3 py-2 text-[12px] shadow-[0_12px_32px_-8px_rgba(0,0,0,0.8)] backdrop-blur-md">
                  <p className="num font-semibold">{d.day}</p>
                  <p className="num">{fmt(d.sec, 1)} kWh/t</p>
                  <p className="num text-ink-3">
                    {fmt(d.tonnes, 1)} t · holding {fmt(d.holdingMinutes, 0)} min
                  </p>
                </div>
              );
            }}
          />
          <Area type="monotone" dataKey="sec" stroke="none" fill="url(#trendFill)" isAnimationActive animationDuration={1200} baseValue="dataMin" tooltipType="none" />
          <Line type="monotone" dataKey="sec" stroke="url(#trendLine)" strokeWidth={2.5} dot={false} activeDot={{ r: 5, fill: "#22d3ee", stroke: "var(--canvas)", strokeWidth: 2 }} isAnimationActive animationDuration={1400} style={{ filter: "drop-shadow(0 0 6px rgba(34,211,238,0.55))" }} />
          {h ? <ReferenceDot x={h.day} y={h.sec!} r={6} fill="var(--amber-mark)" stroke="var(--canvas)" strokeWidth={2} style={{ filter: "drop-shadow(0 0 8px rgba(245,158,11,0.9))" }} /> : null}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}
