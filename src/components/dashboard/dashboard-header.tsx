import Link from "next/link";
import { cn } from "@/lib/cn";
import { RANGES, type RangeKey } from "@/server/dashboard";

/** The period a page covers: the chosen day, or the 7 or 30 days up to it. */
export function PeriodNav({ href, range, className }: { href: string; range: RangeKey; className?: string }) {
  return (
    <nav aria-label="Period" className={cn("no-print flex gap-4", className)}>
      {(Object.keys(RANGES) as RangeKey[]).map((k) => (
        <Link key={k} href={k === "day" ? href : `${href}?range=${k}`} aria-current={range === k ? "true" : undefined} className={cn("border-b-[3px] py-2 leading-tight", range === k ? "border-ink font-semibold" : "border-transparent text-ink-2 hover:border-line-strong hover:text-ink")}>
          {RANGES[k].label}
        </Link>
      ))}
    </nav>
  );
}

/** Heading of the energy and cost pages, with the period they cover. */
export function DashboardHeader({ href, title, range, description }: { href: string; title: string; range: RangeKey; description?: React.ReactNode }) {
  return (
    <div className="mb-7 flex flex-wrap items-end justify-between gap-x-8 gap-y-3">
      <div>
        <h1 className="condensed text-[34px] font-bold leading-[1.06] sm:text-[44px]">{title}</h1>
        {description ? <p className="mt-2 max-w-[64ch] text-[17px] text-ink-2">{description}</p> : null}
      </div>
      <PeriodNav href={href} range={range} />
    </div>
  );
}
