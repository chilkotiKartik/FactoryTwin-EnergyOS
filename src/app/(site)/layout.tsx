import Link from "next/link";
import { currentActor } from "@/server/auth/session-next";
import { SiteHeader } from "@/components/site/site-header";

export default async function SiteLayout({ children }: { children: React.ReactNode }) {
  const signedIn = Boolean(await currentActor());
  return (
    <div className="flex min-h-dvh flex-col">
      <SiteHeader signedIn={signedIn} />
      <main id="main" className="flex-1">
        {children}
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-6 px-5 py-10 text-[13px] text-ink-3 md:flex-row md:items-start md:justify-between">
          <div className="max-w-md">
            <p className="font-semibold text-ink">FactoryTwin EnergyOS</p>
            <p className="mt-2">Production-aware energy optimisation for induction-furnace foundries. Advisory only: nothing here sends commands to plant equipment. The demonstration factory runs on synthetic data.</p>
          </div>
          <nav aria-label="Footer" className="grid grid-cols-2 gap-x-10 gap-y-2">
            <Link className="hover:text-ink" href="/">Overview</Link>
            <Link className="hover:text-ink" href="/platform">Platform</Link>
            <Link className="hover:text-ink" href="/architecture">Architecture</Link>
            <Link className="hover:text-ink" href="/architecture#api">REST API</Link>
            <Link className="hover:text-ink" href="/login">Sign in</Link>
            <Link className="hover:text-ink" href="/api/health">Status</Link>
          </nav>
        </div>
      </footer>
    </div>
  );
}
