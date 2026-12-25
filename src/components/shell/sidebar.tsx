"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { cn } from "@/lib/cn";

type Item = { href: string; label: string; count?: number; countLabel?: string };

/** The app's menu: a plain list beside the page, folded behind a Menu button on small screens. */
export function Sidebar({ isSimulation, pendingApprovals, openAnomalies, canSeeAudit }: { isSimulation: boolean; pendingApprovals: number; openAnomalies: number; canSeeAudit: boolean }) {
  const pathname = usePathname();
  // Remembers the page it was opened on, so following a link closes it.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;

  const groups: Item[][] = [
    [
      { href: "/dashboard", label: "Dashboard" },
      { href: "/heats", label: "Heat log" },
      { href: "/meters", label: "Meter data" },
      { href: "/anomalies", label: "Anomalies", count: openAnomalies, countLabel: "open" },
    ],
    [
      { href: "/optimizer", label: "Schedule" },
      { href: "/recommendations", label: "Approvals", count: pendingApprovals, countLabel: "waiting" },
      { href: "/verification", label: "Verification" },
    ],
    [
      { href: "/tariffs", label: "Tariffs" },
      { href: "/reports", label: "Reports" },
      { href: "/evidence", label: "Evidence" },
      ...(canSeeAudit ? [{ href: "/audit", label: "Audit log" }] : []),
      { href: "/settings", label: "Settings" },
      ...(isSimulation ? [{ href: "/demo", label: "Demo scenarios" }] : []),
    ],
  ];

  return (
    <div className="no-print flex flex-wrap items-center justify-between px-4 pt-3 lg:sticky lg:top-0 lg:block lg:max-h-dvh lg:overflow-y-auto lg:py-6 lg:pl-6 lg:pr-3">
      <Link href="/dashboard" className="rounded-control text-[17px] font-semibold leading-tight lg:mb-6 lg:block">
        FactoryTwin EnergyOS
      </Link>
      <button
        type="button"
        onClick={() => setOpenAt(open ? null : pathname)}
        className="h-11 rounded-control border border-line-strong px-4 font-semibold lg:hidden"
        aria-expanded={open}
        aria-controls="main-menu"
      >
        Menu
      </button>
      <nav id="main-menu" aria-label="Main" className={cn("basis-full pt-3 lg:block lg:pt-0", open ? "block" : "hidden")}>
        {groups.map((items) => (
          <ul key={items[0].href} className="mb-2 lg:mb-4">
            {items.map((it) => {
              const active = pathname === it.href || pathname.startsWith(`${it.href}/`);
              return (
                <li key={it.href}>
                  <Link
                    href={it.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "flex items-center justify-between gap-2 rounded-control px-2.5 py-2.5 lg:-ml-2.5 lg:py-1.5",
                      active ? "bg-surface font-semibold text-ink" : "text-ink-2 hover:bg-hover hover:text-ink",
                    )}
                  >
                    {it.label}
                    {it.count ? (
                      <span className="num font-semibold text-amber">
                        {it.count}
                        <span className="sr-only"> {it.countLabel}</span>
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        ))}
      </nav>
      <p className="mt-6 hidden pr-3 text-[14px] leading-snug text-ink-3 lg:block">No command is sent to plant equipment.</p>
    </div>
  );
}
