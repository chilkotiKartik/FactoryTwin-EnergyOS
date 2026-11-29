import { Info } from "lucide-react";
import { cn } from "@/lib/cn";
import { Evidence } from "./badge";
import { Tip } from "./tip";
import { CountUp } from "@/components/motion/count-up";

export interface StatProps {
  label: string;
  value: string;
  unit?: string;
  /** Exact calculation, period and source shown on hover. */
  definition: string;
  evidence?: string;
  delta?: { text: string; tone: "good" | "bad" | "neutral" } | null;
  emphasis?: "amber" | "teal" | "red" | null;
  className?: string;
}

const EMPH = {
  amber: { dot: "bg-amber-mark text-amber-mark", bar: "from-amber-mark/80", glow: "shadow-[inset_0_-1px_0_rgba(245,158,11,0.25)]" },
  teal: { dot: "bg-teal-mark text-teal-mark", bar: "from-teal-mark/80", glow: "shadow-[inset_0_-1px_0_rgba(45,212,191,0.25)]" },
  red: { dot: "bg-red-mark text-red-mark", bar: "from-red-mark/80", glow: "shadow-[inset_0_-1px_0_rgba(239,68,68,0.25)]" },
} as const;

/** A KPI with a defined unit, time range, source and calculation. */
export function Stat({ label, value, unit, definition, evidence, delta, emphasis, className }: StatProps) {
  const e = emphasis ? EMPH[emphasis] : null;
  return (
    <div className={cn("group relative flex min-w-0 flex-col gap-1.5 overflow-hidden px-4 py-3.5 transition-colors duration-300 hover:bg-white/[0.025]", e?.glow, className)}>
      {e ? <span aria-hidden className={cn("pointer-events-none absolute inset-x-0 top-0 h-px bg-gradient-to-r to-transparent", e.bar)} /> : null}
      <div className="flex items-center gap-1.5 text-[12px] font-medium text-ink-3">
        {e ? <span aria-hidden className={cn("live-dot !size-1.5", e.dot)} /> : null}
        <span className="truncate">{label}</span>
        <Tip content={definition}>
          <button type="button" aria-label={`How ${label} is calculated`} className="cursor-help text-ink-3 opacity-60 transition-opacity hover:text-ink group-hover:opacity-100">
            <Info className="size-3.5" />
          </button>
        </Tip>
      </div>
      <div className="flex items-baseline gap-1.5">
        <CountUp value={value} className="num font-mono text-[27px] font-semibold leading-none tracking-tight text-ink transition-[text-shadow] duration-300 group-hover:[text-shadow:0_0_18px_rgba(34,211,238,0.35)]" />
        {unit ? <span className="text-[12.5px] text-ink-3">{unit}</span> : null}
      </div>
      <div className="flex min-h-5 flex-wrap items-center gap-1.5">
        {delta ? <span className={cn("num text-[12px] font-medium", delta.tone === "good" ? "text-teal" : delta.tone === "bad" ? "text-amber" : "text-ink-3")}>{delta.text}</span> : null}
        {evidence ? <Evidence label={evidence} /> : null}
      </div>
    </div>
  );
}
