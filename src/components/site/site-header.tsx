"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, Factory, Menu, X } from "lucide-react";
import { cn } from "@/lib/cn";

const LINKS = [
  { href: "/", label: "Overview" },
  { href: "/platform", label: "Platform" },
  { href: "/architecture", label: "Architecture & API" },
];

export function SiteHeader({ signedIn }: { signedIn: boolean }) {
  const pathname = usePathname();
  const [openAt, setOpenAt] = useState<string | null>(null);
  const open = openAt === pathname;
  const cta = signedIn ? { href: "/dashboard", label: "Open app" } : { href: "/login", label: "Sign in" };
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-canvas/70 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-16 max-w-6xl items-center gap-6 px-5">
        <Link href="/" className="flex items-center gap-2.5" aria-label="FactoryTwin EnergyOS home">
          <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-accent via-emerald-500 to-accent-2 text-[#04130b] shadow-[0_0_24px_-4px_rgba(34,197,94,0.7)]">
            <Factory className="size-[18px]" aria-hidden />
          </span>
          <span className="text-[15px] font-semibold tracking-tight">
            FactoryTwin <span className="text-gradient">EnergyOS</span>
          </span>
        </Link>
        <nav aria-label="Site" className="hidden items-center gap-1 md:flex">
          {LINKS.map((l) => {
            const on = l.href === "/" ? pathname === "/" : pathname.startsWith(l.href);
            return (
              <Link key={l.href} href={l.href} aria-current={on ? "page" : undefined} className={cn("relative rounded-lg px-3 py-2 text-[14px] transition-colors", on ? "text-ink" : "text-ink-3 hover:text-ink")}>
                {on ? <motion.span layoutId="site-nav" className="absolute inset-0 rounded-lg bg-white/[0.06]" transition={{ type: "spring", stiffness: 500, damping: 40 }} /> : null}
                <span className="relative">{l.label}</span>
              </Link>
            );
          })}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <Link href={cta.href} className="btn-energy shine hidden items-center gap-2 rounded-lg px-4 py-2 text-[14px] font-semibold sm:inline-flex">
            {cta.label} <ArrowRight className="size-4" aria-hidden />
          </Link>
          <button type="button" className="grid size-10 place-items-center rounded-lg text-ink-2 hover:bg-surface-3 md:hidden" aria-label={open ? "Close menu" : "Open menu"} aria-expanded={open} onClick={() => setOpenAt(open ? null : pathname)}>
            {open ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>
      </div>
      <AnimatePresence>
        {open ? (
          <motion.nav aria-label="Site (mobile)" initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-t border-line md:hidden">
            <div className="flex flex-col gap-1 px-5 py-3">
              {[...LINKS, cta].map((l) => (
                <Link key={l.href} href={l.href} className="rounded-lg px-3 py-2.5 text-[15px] text-ink-2 hover:bg-surface-3 hover:text-ink">
                  {l.label}
                </Link>
              ))}
            </div>
          </motion.nav>
        ) : null}
      </AnimatePresence>
    </header>
  );
}
