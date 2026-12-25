import { Info } from "lucide-react";
import { cn } from "@/lib/cn";
import { Evidence } from "./badge";
import { Tip } from "./tip";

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

const EMPH = { amber: "text-amber", teal: "text-ink", red: "text-red" } as const;

/** A figure with a defined unit, time range, source and calculation. */
export function Stat({ label, value, unit, definition, evidence, delta, emphasis, className }: StatProps) {
  return (
    <div className={cn("flex min-w-0 flex-col gap-1 px-5 py-4", className)}>
      <div className="flex items-center gap-1.5 text-[15px] text-ink-2">
        <span>{label}</span>
        <Tip content={definition}>
          <button type="button" aria-label={`How ${label} is calculated`} className="-m-1.5 cursor-help rounded p-1.5 text-ink-3 hover:text-ink">
            <Info className="size-3.5" />
          </button>
        </Tip>
      </div>
      <div className="flex flex-wrap items-baseline gap-x-1.5">
        <span className={cn("num text-[24px] font-semibold leading-tight", emphasis ? EMPH[emphasis] : "text-ink")}>{value}</span>
        {unit ? <span className="text-[15px] text-ink-3">{unit}</span> : null}
      </div>
      {delta || evidence ? (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {delta ? <span className={cn("num text-[14px]", delta.tone === "good" ? "text-teal" : delta.tone === "bad" ? "text-amber" : "text-ink-3")}>{delta.text}</span> : null}
          {evidence ? <Evidence label={evidence} /> : null}
        </div>
      ) : null}
    </div>
  );
}
