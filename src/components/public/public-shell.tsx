import Link from "next/link";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/cn";
import { Logo } from "./logo";

const NAV = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/comic", label: "The comic" },
  { href: "/people", label: "Who uses it" },
  { href: "/posters", label: "Posters" },
  { href: "/questions", label: "Questions" },
];

const MORE = [
  { href: "/platform", label: "Every part of the app" },
  { href: "/words", label: "Foundry words" },
  { href: "/architecture", label: "Architecture & API" },
];

/** Header and footer shared by the public pages. `bleed` lets the last section run into the footer. */
export function PublicShell({ children, signedIn, bleed }: { children: React.ReactNode; signedIn: boolean; bleed?: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="no-print on-steel bg-steel text-steel-ink">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 py-2 sm:px-6">
          <Logo className="py-2.5" />
          <nav aria-label="Main" className="order-last flex basis-full gap-5 overflow-x-auto text-steel-ink-2 md:order-none md:ml-auto md:basis-auto">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="whitespace-nowrap py-2.5 underline-offset-4 hover:text-steel-ink hover:underline">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4 md:ml-0">
            {signedIn ? (
              <Button asChild variant="paper">
                <Link href="/dashboard">Open dashboard</Link>
              </Button>
            ) : (
              <>
                <Link href="/login" className="py-2.5 underline-offset-4 hover:underline">
                  Sign in
                </Link>
                <Button asChild variant="paper" className="max-sm:hidden">
                  <Link href="/register">Try it free</Link>
                </Button>
              </>
            )}
          </div>
        </div>
      </header>
      <main id="main" className="flex-1">
        {children}
      </main>
      <footer className={cn("no-print on-steel bg-steel text-[15px] text-steel-ink-2", bleed ? "" : "mt-14")}>
        <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
          <nav aria-label="All pages" className="mb-5 flex flex-wrap gap-x-6 text-[16px] text-steel-ink">
            {[...NAV, ...MORE].map((n) => (
              <Link key={n.href} href={n.href} className="py-2.5 underline-offset-4 hover:underline">
                {n.label}
              </Link>
            ))}
          </nav>
          <p>No command is sent to plant equipment. People run the furnace.</p>
          <p>Built for Yuva Yodha Energy Tech Hackathon 2026, Challenge 04, Smart Manufacturing.</p>
        </div>
      </footer>
    </div>
  );
}
