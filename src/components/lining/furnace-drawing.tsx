"use client";

import { useCallback, useRef, useState } from "react";
import { cn } from "@/lib/cn";
import { dayShort, fmt } from "@/lib/format";
import type { LiningOutlook } from "@/domain/lining";
import { thinnestAt } from "@/domain/lining-shape";
import { wallShare } from "@/components/foundry/wall";
import { Scene } from "@/components/foundry/scene";
import "@/components/foundry/foundry.css";

interface Props {
  name: string;
  installedMm: number;
  limitMm: number | null;
  plannedHeats: number;
  heatsNow: number;
  checks: { heats: number; minMm: number; position: string; day: string }[];
  outlook: Pick<LiningOutlook, "averageWear" | "recentWear" | "heatsLeft">;
}

/** Parts pointed at in the drawing: distance from the middle, height, and which cut face they sit on. */
const PARTS: { name: string; text: string; at: [number, number, number]; css: React.CSSProperties; left: boolean }[] = [
  { name: "Lining", text: "Rammed lining between coil and metal", at: [0.53, 0.55, -1], css: { left: 20, top: "62%" }, left: true },
  { name: "Slag line", text: "Where linings often wear most", at: [0.48, 1.27, -1], css: { left: 20, top: "22%" }, left: true },
  { name: "Coil", text: "Water-cooled copper", at: [0.66, 0.9, 1], css: { right: 20, top: "34%" }, left: false },
  { name: "Yokes", text: "Steel packs that hold the coil", at: [0.86, 0.45, 1], css: { right: 20, top: "66%" }, left: false },
];

export function FurnaceDrawing(p: Props) {
  const measured = p.checks.length > 0;
  const end = Math.max(p.plannedHeats, p.heatsNow + (p.outlook.heatsLeft ?? 0) + 12, p.heatsNow);
  const [n, setN] = useState(p.heatsNow);
  const [open, setOpen] = useState(1.6);
  const [state, setState] = useState<"wait" | "live" | "none">("wait");
  const mm = thinnestAt(n, p.installedMm, p.checks, p.outlook);
  const under = mm !== null && p.limitMm !== null && mm <= p.limitMm;
  const share = mm === null ? 1 : Math.max(0.05, mm / p.installedMm);

  const box = useRef<HTMLDivElement>(null);
  const lines = useRef<SVGSVGElement>(null);
  const openNow = useRef(open);
  const onDraw = useCallback((project: (v: [number, number, number]) => { x: number; y: number; seen: boolean }) => {
    const host = box.current;
    if (!host || !lines.current) return;
    const o = host.getBoundingClientRect();
    host.querySelectorAll<HTMLElement>(".part").forEach((el, i) => {
      const { at, left } = PARTS[i];
      const phi = Math.PI / 4 + at[2] * (openNow.current / 2 + (at[0] > 0.8 ? 0.31 : 0));
      const v = project([Math.sin(phi) * at[0], at[1], Math.cos(phi) * at[0]]);
      const r = el.getBoundingClientRect();
      const x = left ? r.right - o.left + 4 : r.left - o.left - 8;
      const y = r.top - o.top + 11;
      const g = lines.current!.children[i];
      g.children[0].setAttribute("d", `M${x} ${y}H${x + (left ? 22 : -22)}L${v.x} ${v.y}`);
      g.children[1].setAttribute("cx", String(v.x));
      g.children[1].setAttribute("cy", String(v.y));
    });
  }, []);

  const lead =
    mm === null
      ? "The wall has not been measured yet"
      : n === p.heatsNow
        ? p.outlook.heatsLeft === null
          ? `${fmt(mm, 1)} mm is left at the thinnest point`
          : p.outlook.heatsLeft === 0
            ? "This lining has reached its limit"
            : `About ${fmt(p.outlook.heatsLeft)} heats are left in this lining`
        : n < p.heatsNow
          ? `After ${fmt(n)} heats, ${fmt(mm, 1)} mm was left`
          : under
            ? "Reline before this heat"
            : `At heat ${fmt(n)}, about ${fmt(mm, 1)} mm would be left`;
  const lastAt = p.checks.at(-1)?.heats ?? 0;

  return (
    <div className="grid gap-x-10 gap-y-7 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
      <div>
        <div ref={box} className="furnace-draw" data-live={state === "live" || undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/foundry/furnace-cut.webp" alt="The furnace cut open: metal inside, then the lining, the copper coil and the steel yokes" width={1200} height={760} className="still" />
          <div className="stage no-print">
            <Scene moment={null} view="cut" lining={share} open={open} onDraw={onDraw} onState={setState} />
          </div>
          {state === "live" ? (
            <>
              <svg className="leaders" ref={lines} aria-hidden>
                {PARTS.map((x) => (
                  <g key={x.name}>
                    <path />
                    <circle r="3.4" fill="var(--ink)" stroke="none" />
                  </g>
                ))}
              </svg>
              {PARTS.map((x) => (
                <p key={x.name} className="part" style={x.css}>
                  <b>{x.name}</b>
                  {x.text}
                </p>
              ))}
            </>
          ) : null}
        </div>
        <div className="no-print mt-4 grid gap-x-8 gap-y-3 sm:grid-cols-2">
          <label className="block font-semibold">
            Heat number <span className="float-right font-normal">{fmt(n)}{n === p.heatsNow ? ", now" : ""}</span>
            <input type="range" min={0} max={end} value={n} disabled={!measured} onChange={(e) => setN(Number(e.target.value))} className="mt-1 block h-11 w-full accent-[var(--color-pen)]" />
          </label>
          <label className={cn("block font-semibold", state !== "live" && "opacity-50")}>
            How far it is cut open
            <input type="range" min={0.5} max={3.1} step={0.05} value={open} disabled={state !== "live"} onChange={(e) => {
                openNow.current = Number(e.target.value);
                setOpen(openNow.current);
              }} className="mt-1 block h-11 w-full accent-[var(--color-pen)]" />
          </label>
        </div>
      </div>
      <div className="flex min-w-0 flex-col">
        <p aria-live="polite" className={cn("condensed text-[32px] font-bold leading-[1.08]", under && "text-amber")}>
          {lead}
        </p>
        <p className="mt-1 text-ink-2">{mm === null ? "Add a thickness check below." : n > lastAt ? "Forecast from the measured wear." : "From the thickness checks."}</p>
        <Section installed={p.installedMm} limit={p.limitMm} mm={mm} under={under} />
        {measured ? <Life {...p} n={n} end={end} lastAt={lastAt} /> : null}
      </div>
    </div>
  );
}

/** The wall from the coil side to the metal side, floor at the bottom. Widths are to scale. */
function Section({ installed, limit, mm, under }: { installed: number; limit: number | null; mm: number | null; under: boolean }) {
  const W = 300;
  const H = 210;
  const x = (v: number) => (v / installed) * (W - 40);
  const y = (v: number) => H - v * H;
  const at = 0.74;
  const share = mm === null ? 1 : mm / installed;
  const face = Array.from({ length: 41 }, (_, i) => `${i ? "L" : "M"}${x(wallShare(i / 40, share) * installed).toFixed(1)} ${y(i / 40).toFixed(1)}`).join("");
  return (
    <figure className="mt-5">
      <svg viewBox={`-2 -14 ${W + 4} ${H + 40}`} className="block w-full max-w-[400px] text-[15px]" role="img" aria-label={mm === null ? `Wall section, ${fmt(installed)} mm when new` : `Wall section: ${fmt(mm, 1)} mm left at the thinnest point, ${fmt(installed)} mm when new${limit ? `, limit ${fmt(limit)} mm` : ""}`}>
        <path d={`${face}L0 0V${H}Z`} fill="#cdc3a8" />
        <path d={`M${x(installed)} ${H}V0`} stroke="var(--ink)" strokeDasharray="6 5" fill="none" />
        {limit ? <path d={`M${x(limit)} ${H}V0`} stroke="var(--red)" strokeWidth="2.5" fill="none" /> : null}
        <path d={face} stroke="var(--ink)" strokeWidth="3" fill="none" />
        <path d={`M0 0V${H}`} stroke="var(--ink)" strokeWidth="3" />
        {mm !== null ? (
          <g>
            <path d={`M4 ${y(at)}H${x(mm) - 4}`} stroke="var(--ink)" />
            <text x={x(Math.min(limit ?? mm, mm)) / 2} y={y(at) - 7} textAnchor="middle" fontWeight="700" fill={under ? "var(--amber)" : "var(--ink)"}>
              {fmt(mm, 1)} mm
            </text>
          </g>
        ) : null}
        <text x="0" y={H + 20}>coil</text>
        {limit ? <text x={x(limit)} y={H + 20} textAnchor="middle" fill="var(--red)">limit {fmt(limit)}</text> : null}
        <text x={x(installed)} y={H + 20} textAnchor="middle">new {fmt(installed)}</text>
      </svg>
      <figcaption className="text-[14px] text-ink-2">Wall section. Checks give the thinnest point; the shape above and below it is an illustration.</figcaption>
    </figure>
  );
}

function Life({ installedMm, limitMm, checks, outlook, heatsNow, n, end, lastAt }: Props & { n: number; end: number; lastAt: number }) {
  const W = 520;
  const H = 130;
  const low = Math.min(limitMm ?? installedMm * 0.5, ...checks.map((c) => c.minMm)) - 6;
  const x = (h: number) => (h / end) * W;
  const y = (v: number) => H - ((v - low) / (installedMm + 3 - low)) * H;
  const stop = limitMm !== null && outlook.heatsLeft ? Math.min(end, heatsNow + outlook.heatsLeft) : heatsNow;
  const v = (h: number) => thinnestAt(h, installedMm, checks, outlook)!;
  return (
    <figure className="mt-6">
      <svg viewBox={`-2 -20 ${W + 4} ${H + 44}`} className="block w-full text-[15px]" role="img" aria-label={`Thinnest point from ${fmt(installedMm)} mm when new to ${fmt(checks.at(-1)!.minMm, 1)} mm after ${lastAt} heats`}>
        {limitMm !== null ? (
          <>
            <path d={`M0 ${y(limitMm)}H${W}`} stroke="var(--red)" strokeWidth="2.5" />
            <text x="0" y={y(limitMm) - 7} fill="var(--red)">limit {fmt(limitMm)} mm</text>
          </>
        ) : null}
        <path d={[0, ...checks.map((c) => c.heats)].map((h, i) => `${i ? "L" : "M"}${x(h)} ${y(v(h))}`).join("")} stroke="var(--ink)" strokeWidth="3" fill="none" />
        {stop > lastAt ? <path d={`M${x(lastAt)} ${y(v(lastAt))}L${x(stop)} ${y(v(stop))}`} stroke="var(--ink)" strokeWidth="2" strokeDasharray="7 6" /> : null}
        {checks.map((c) => (
          <g key={c.heats + c.day}>
            <circle cx={x(c.heats)} cy={y(c.minMm)} r="4.5" fill="var(--ink)" />
            <text x={x(c.heats)} y={y(c.minMm) - 10} textAnchor="middle">
              {fmt(c.minMm, 1)}
              <title>{`${dayShort(c.day)}, ${c.position}`}</title>
            </text>
          </g>
        ))}
        <path d={`M${x(n)} -6V${H}`} stroke="var(--color-pen)" strokeWidth="3" />
        <text x="0" y={H + 20}>new</text>
        <text x={x(heatsNow)} y={H + 20} textAnchor="middle">now, {fmt(heatsNow)}</text>
        {stop > heatsNow + end * 0.12 ? <text x={Math.min(W, x(stop))} y={H + 20} textAnchor={x(stop) > W - 50 ? "end" : "middle"}>heat {fmt(stop)}</text> : null}
      </svg>
      <figcaption className="text-[14px] text-ink-2">Millimetres at the thinnest point, over the life of the lining. Dashed is forecast.</figcaption>
    </figure>
  );
}
