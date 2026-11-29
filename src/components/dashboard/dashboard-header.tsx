import Link from "next/link";
import { BarChart3, IndianRupee, LayoutDashboard } from "lucide-react";
import { PageHeader } from "@/components/ui/page-header";
import { cn } from "@/lib/cn";
import { RANGES, type RangeKey } from "@/server/dashboard";

export type DashTab = "overview" | "energy" | "cost";

const TABS: { key: DashTab; href: string; label: string; icon: typeof LayoutDashboard; title: string }[] = [
  { key: "overview", href: "/dashboard", label: "Overview", icon: LayoutDashboard, title: "Operations dashboard" },
  { key: "energy", href: "/dashboard/energy", label: "Energy & heats", icon: BarChart3, title: "Energy & heats" },
  { key: "cost", href: "/dashboard/cost", label: "Cost & savings", icon: IndianRupee, title: "Cost & savings" },
];

/** Header shared by the three dashboard pages: title, period switch and section tabs (each tab is its own route). */
export function DashboardHeader({ tab, range, factoryName, description }: { tab: DashTab; range: RangeKey; factoryName: string; description?: React.ReactNode }) {
  const active = TABS.find((t) => t.key === tab)!;
  const q = range === "day" ? "" : `?range=${range}`;
  return (
    <>
      <PageHeader
        title={active.title}
        crumbs={[{ label: factoryName }, { label: "Dashboard", href: tab === "overview" ? undefined : "/dashboard" + q }, ...(tab === "overview" ? [] : [{ label: active.label }])]}
        description={description}
        actions={
          <nav aria-label="Period" className="flex rounded-xl border border-line-strong bg-surface-2 p-1 backdrop-blur">
            {(Object.keys(RANGES) as RangeKey[]).map((k) => (
              <Link
                key={k}
                href={`${active.href}?range=${k}`}
                aria-current={range === k ? "true" : undefined}
                className={cn(
                  "rounded-lg px-3.5 py-1.5 text-[13px] font-medium transition-all duration-200",
                  range === k ? "bg-gradient-to-r from-accent to-accent-2 font-semibold text-on-accent shadow-[0_0_16px_-4px_rgba(34,197,94,0.6)]" : "text-ink-2 hover:bg-surface-3 hover:text-ink",
                )}
              >
                {RANGES[k].label}
              </Link>
            ))}
          </nav>
        }
      />
      <nav aria-label="Dashboard sections" className="no-print mb-5 flex gap-1 overflow-x-auto border-b border-line">
        {TABS.map((t) => {
          const on = t.key === tab;
          const Icon = t.icon;
          return (
            <Link
              key={t.key}
              href={t.href + q}
              aria-current={on ? "page" : undefined}
              className={cn(
                "relative -mb-px flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-[13.5px] font-medium transition-colors",
                on ? "border-accent text-ink" : "border-transparent text-ink-3 hover:border-line-strong hover:text-ink",
              )}
            >
              <Icon className={cn("size-4", on ? "glow-cyan text-accent" : "")} aria-hidden />
              {t.label}
              {on ? <span aria-hidden className="absolute inset-x-3 -bottom-px h-px bg-accent shadow-[0_0_12px_2px_rgba(34,197,94,0.7)]" /> : null}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
