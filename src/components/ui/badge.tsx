import { cn } from "@/lib/cn";
import { plain } from "@/lib/format";

export type Tone = "neutral" | "amber" | "teal" | "red" | "blue";

const tones: Record<Tone, string> = {
  neutral: "bg-surface-3 text-ink-2",
  amber: "bg-amber-soft text-amber",
  teal: "bg-teal-soft text-teal",
  red: "bg-red-soft text-red",
  blue: "bg-blue-soft text-blue",
};

/** A short status word. Stored codes such as HIGH or NO_METER_DATA are written as ordinary words. */
export function Badge({ tone = "neutral", className, children, title }: { tone?: Tone; className?: string; children: React.ReactNode; title?: string }) {
  return (
    <span title={title} className={cn("inline-flex items-center gap-1 whitespace-nowrap rounded px-1.5 py-0.5 text-[14px] font-medium leading-tight", tones[tone], className)}>
      {typeof children === "string" ? plain(children) : children}
    </span>
  );
}

const EVIDENCE_HELP: Record<string, string> = {
  VERIFIED: "Supported by an identified source.",
  ASSUMPTION: "A configuration or modelling choice.",
  SIMULATED: "Synthetic scenario data or a synthetic outcome.",
  MODELLED: "A projection or analytical estimate.",
  MEASURED: "Observed by a genuine meter or documented field dataset.",
  UNVERIFIED: "Entered or imported without a declared genuine source.",
  NO_DATA: "No records in this period.",
  MANUAL: "Entered by a person.",
  IMPORTED_UNVERIFIED: "Imported without a declared genuine source.",
};

/** Where a figure comes from: simulated, assumed, modelled or measured. Stated quietly next to it. */
export function Evidence({ label, className }: { label: string; className?: string }) {
  return (
    <span title={EVIDENCE_HELP[label]} className={cn("whitespace-nowrap text-[14px] text-ink-3", className)}>
      {plain(label)}
    </span>
  );
}
