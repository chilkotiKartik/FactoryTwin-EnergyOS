import Link from "next/link";
import { Furnace } from "@/components/cartoon/cast";
import { Drawing } from "@/components/cartoon/ink";
import { Button } from "@/components/ui/button";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center bg-[var(--poster-yellow)] px-4 py-10 text-[var(--poster-ink)]">
      <div className="max-w-xl text-center">
        <Drawing viewBox="-20 -8 370 386" className="mx-auto block w-[240px]" label="Cartoon: an empty furnace, fast asleep.">
          <Furnace mood="empty" />
        </Drawing>
        <h1 className="poster mt-4 text-[52px] leading-[0.95] sm:text-[72px]">Nothing melting here</h1>
        <p className="mx-auto mt-4 max-w-[44ch] text-[18px]">Not found. The page or record does not exist, or it belongs to a factory you are not signed in to.</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link href="/dashboard">Back to the dashboard</Link>
          </Button>
          <Button asChild size="lg" variant="secondary">
            <Link href="/">Home page</Link>
          </Button>
        </div>
      </div>
    </main>
  );
}
