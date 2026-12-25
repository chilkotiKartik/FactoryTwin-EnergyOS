import Link from "next/link";
import { cn } from "@/lib/cn";
import { RANGES, type RangeKey } from "@/server/dashboard";

export type DashTab = "overview" | "energy" | "cost";

const TABS: { key: DashTab; href: string; label: string }[] = [
  { key: "overview", href: "/dashboard", label: "Summary" },
  { key: "energy", href: "/dashboard/energy", label: "Energy & heats" },
  { key: "cost", href: "/dashboard/cost", label: "Cost & savings" },
];

const link = (on: boolean) => cn("-mb-px whitespace-nowrap border-b-2 py-2.5", on ? "border-ink font-semibold text-ink" : "border-transparent text-ink-3 hover:text-ink");

/** The three dashboard pages and the period they cover. */
export function DashboardNav({ tab, range }: { tab: DashTab; range: RangeKey }) {
  const active = TABS.find((t) => t.key === tab)!;
  const q = range === "day" ? "" : `?range=${range}`;
  return (
    <div className="no-print mb-6 flex flex-wrap items-center gap-x-8 border-b border-line">
      <nav aria-label="Dashboard sections" className="flex gap-5">
        {TABS.map((t) => (
          <Link key={t.key} href={t.href + q} aria-current={t.key === tab ? "page" : undefined} className={link(t.key === tab)}>
            {t.label}
          </Link>
        ))}
      </nav>
      <nav aria-label="Period" className="flex gap-5 sm:ml-auto">
        {(Object.keys(RANGES) as RangeKey[]).map((k) => (
          <Link key={k} href={k === "day" ? active.href : `${active.href}?range=${k}`} aria-current={range === k ? "true" : undefined} className={link(range === k)}>
            {RANGES[k].label}
          </Link>
        ))}
      </nav>
    </div>
  );
}

/** Tabs plus a plain title, for the energy and cost pages. */
export function DashboardHeader({ tab, range, description }: { tab: DashTab; range: RangeKey; description?: React.ReactNode }) {
  return (
    <>
      <DashboardNav tab={tab} range={range} />
      <h1 className="wide text-[30px] font-semibold leading-tight">{TABS.find((t) => t.key === tab)!.label}</h1>
      {description ? <p className="mb-6 mt-1 max-w-[68ch] text-[17px] text-ink-2">{description}</p> : null}
    </>
  );
}
