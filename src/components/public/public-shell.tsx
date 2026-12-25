import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Logo } from "./logo";

const NAV = [
  { href: "/how-it-works", label: "How it works" },
  { href: "/platform", label: "Platform" },
  { href: "/architecture", label: "Architecture & API" },
];

/** Header and footer shared by the public pages. */
export function PublicShell({ children, signedIn }: { children: React.ReactNode; signedIn: boolean }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center gap-x-6 px-4 py-2 sm:px-6">
          <Logo className="py-2.5" />
          <nav aria-label="Main" className="order-last flex basis-full gap-5 overflow-x-auto text-ink-2 md:order-none md:ml-auto md:basis-auto">
            {NAV.map((n) => (
              <Link key={n.href} href={n.href} className="whitespace-nowrap py-2.5 underline-offset-4 hover:text-ink hover:underline">
                {n.label}
              </Link>
            ))}
          </nav>
          <div className="ml-auto flex items-center gap-4 md:ml-0">
            {signedIn ? (
              <Button asChild>
                <Link href="/dashboard">Open dashboard</Link>
              </Button>
            ) : (
              <>
                <Link href="/login" className="py-2.5 underline-offset-4 hover:underline">
                  Sign in
                </Link>
                <Button asChild className="max-sm:hidden">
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
      <footer className="mx-auto w-full max-w-6xl px-4 py-8 text-[15px] text-ink-3 sm:px-6">
        <p>No command is sent to plant equipment. People run the furnace.</p>
        <p>Built for Yuva Yodha Energy Tech Hackathon 2026, Challenge 04, Smart Manufacturing.</p>
      </footer>
    </div>
  );
}
