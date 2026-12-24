"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";
import {
  BadgeCheck,
  BarChart3,
  Coins,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Factory,
  FileText,
  Flame,
  FlaskConical,
  Gauge,
  History,
  IndianRupee,
  LayoutDashboard,
  Menu,
  Settings,
  TriangleAlert,
  X,
} from "lucide-react";
import { cn } from "@/lib/cn";

type Item = { href: string; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number };

export function Sidebar({ factoryName, isSimulation, pendingApprovals, canSeeAudit }: { factoryName: string; isSimulation: boolean; pendingApprovals: number; canSeeAudit: boolean }) {
  const pathname = usePathname();
  // The drawer remembers the page it was opened on, so navigating closes it.
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const setOpen = (v: boolean) => setOpenAt(v ? pathname : null);

  const groups: { title: string; items: Item[] }[] = [
    {
      title: "Overview",
      items: [
        { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
        { href: "/dashboard/energy", label: "Energy & heats", icon: BarChart3 },
        { href: "/dashboard/cost", label: "Cost & savings", icon: Coins },
      ],
    },
    {
      title: "Operations",
      items: [
        { href: "/heats", label: "Heat log", icon: Flame },
        { href: "/meters", label: "Meter data", icon: Gauge },
        { href: "/anomalies", label: "Anomalies", icon: TriangleAlert },
      ],
    },
    {
      title: "Decisions",
      items: [
        { href: "/optimizer", label: "Schedule optimiser", icon: CalendarClock },
        { href: "/recommendations", label: "Approvals", icon: ClipboardCheck, badge: pendingApprovals },
        { href: "/verification", label: "Verification", icon: BadgeCheck },
      ],
    },
    {
      title: "Records",
      items: [
        { href: "/tariffs", label: "Tariffs", icon: IndianRupee },
        { href: "/reports", label: "Reports & exports", icon: FileText },
        ...(canSeeAudit ? [{ href: "/audit", label: "Audit log", icon: History }] : []),
        { href: "/evidence", label: "Evidence & assumptions", icon: BookOpen },
        { href: "/settings", label: "Factory settings", icon: Settings },
      ],
    },
    ...(isSimulation ? [{ title: "Demo", items: [{ href: "/demo", label: "Scenario control", icon: FlaskConical }] }] : []),
  ];

  const nav = (
    <nav aria-label="Main" className="flex flex-1 flex-col gap-5 overflow-y-auto px-3 pb-6">
      {groups.map((g) => (
        <div key={g.title}>
          <p className="px-2.5 pb-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-shell-muted/80">{g.title}</p>
          <ul className="flex flex-col gap-0.5">
            {g.items.map((it) => {
              const active = pathname === it.href || (it.href !== "/dashboard" && pathname.startsWith(`${it.href}/`));
              const Icon = it.icon;
              return (
                <li key={it.href} className="relative">
                  {active ? (
                    <motion.span layoutId="nav-active" className="absolute inset-0 rounded-lg border border-accent/20 bg-gradient-to-r from-accent/15 via-accent-2/[0.07] to-transparent shadow-[0_0_24px_-6px_rgba(34,197,94,0.45)]" transition={{ type: "spring", stiffness: 500, damping: 40 }} aria-hidden>
                      <span className="absolute inset-y-1.5 left-0 w-[3px] rounded-full bg-gradient-to-b from-accent to-accent-2 shadow-[0_0_10px_rgba(34,197,94,0.9)]" />
                    </motion.span>
                  ) : null}
                  <Link
                    href={it.href}
                    aria-current={active ? "page" : undefined}
                    className={cn(
                      "group relative flex items-center gap-2.5 rounded-lg px-2.5 py-[7px] text-[13.5px] transition-colors duration-200",
                      active ? "font-medium text-white" : "text-shell-ink hover:bg-shell-2 hover:text-white",
                    )}
                  >
                    <Icon className={cn("size-4 transition-[color,transform] duration-200 group-hover:scale-110", active ? "glow-cyan text-accent" : "text-shell-muted group-hover:text-accent-2")} />
                    <span className="flex-1">{it.label}</span>
                    {it.badge ? (
                      <span className="pulse-ring num rounded-full bg-amber-mark px-1.5 text-[11px] font-semibold text-[#1c1204] shadow-[0_0_12px_rgba(245,158,11,0.6)]" aria-label={`${it.badge} pending`}>
                        {it.badge}
                      </span>
                    ) : null}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </nav>
  );

  const brand = (
    <div className="flex items-center gap-2.5 px-5 pb-5 pt-5">
      <div className="relative grid size-9 shrink-0 place-items-center rounded-xl bg-gradient-to-br from-accent via-emerald-500 to-accent-2 text-[#04130b] shadow-[0_0_24px_-4px_rgba(34,197,94,0.7)]">
        <Factory className="size-[18px]" aria-hidden />
        <span aria-hidden className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-canvas bg-accent">
          <span className="live-dot !absolute !inset-0 !size-auto text-accent" />
        </span>
      </div>
      <div className="min-w-0">
        <p className="text-[14px] font-semibold leading-tight tracking-tight text-white">FactoryTwin <span className="text-gradient">EnergyOS</span></p>
        <p className="truncate text-[11px] text-shell-muted" title={factoryName}>
          {factoryName}
        </p>
      </div>
    </div>
  );

  const foot = (
    <div className="m-3 rounded-xl border border-line bg-white/[0.02] px-3.5 py-3 text-[11px] leading-snug text-shell-muted">
      <p className="mb-1 flex items-center gap-1.5 font-semibold uppercase tracking-[0.12em] text-teal">
        <span aria-hidden className="live-dot !size-1.5 text-teal" /> Advisory mode
      </p>
      No command is sent to plant equipment.
    </div>
  );

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="no-print fixed bottom-4 left-4 z-40 grid size-12 place-items-center rounded-full border border-line-strong bg-shell text-white shadow-[0_10px_30px_-6px_rgba(0,0,0,0.8)] backdrop-blur-xl lg:hidden"
        aria-label="Open navigation"
        aria-expanded={open}
      >
        <Menu className="size-5" />
      </button>
      <aside className="no-print fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-shell backdrop-blur-xl lg:flex">
        {brand}
        {nav}
        {foot}
      </aside>
      <AnimatePresence>
        {open ? (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside
              role="dialog"
              aria-modal="true"
              aria-label="Navigation"
              className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-line bg-surface-solid lg:hidden"
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", stiffness: 420, damping: 38 }}
            >
              <button type="button" onClick={() => setOpen(false)} className="absolute right-3 top-4 rounded p-1 text-shell-ink hover:bg-shell-2" aria-label="Close navigation">
                <X className="size-5" />
              </button>
              {brand}
              {nav}
              {foot}
            </motion.aside>
          </>
        ) : null}
      </AnimatePresence>
    </>
  );
}
