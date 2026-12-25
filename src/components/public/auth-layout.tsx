import { Furnace } from "@/components/cartoon/cast";
import { Drawing } from "@/components/cartoon/ink";
import { Logo } from "./logo";

const STEPS = [
  "Furnace meter readings are matched to each heat.",
  "Heats that used more than they should are flagged, with the reason.",
  "The next shift is planned around tariffs and mould times.",
  "A supervisor approves or rejects the plan.",
  "What ran is recorded, and the saving is checked against a stated day.",
];

/** Sign in and register: the form first, and what the app does beside it. */
export function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh pb-12">
      <header className="on-steel bg-steel text-steel-ink">
        <div className="mx-auto max-w-6xl px-4 py-2 sm:px-6">
          <Logo className="inline-block py-2.5" />
        </div>
      </header>
      <div className="mx-auto mt-5 max-w-6xl px-4 sm:px-6 grid items-start gap-12 lg:mt-10 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:gap-20">
        <main id="main" className="rounded-md bg-surface p-5 sm:p-8">
          {children}
        </main>
        <aside className="max-w-md lg:pt-8">
          <Drawing viewBox="-10 -8 346 384" className="mb-5 hidden w-[190px] lg:block">
            <Furnace mood="pour" />
          </Drawing>
          <h2 className="poster text-[38px] leading-none">What you&apos;ll find inside</h2>
          <ul className="mt-5 border-t border-line text-[17px] text-ink-2">
            {STEPS.map((s) => (
              <li key={s} className="border-b border-line py-3">
                {s}
              </li>
            ))}
          </ul>
          <p className="mt-5 text-[15px] text-ink-3">The demo factories use simulated data, and say so on every page. No command is sent to plant equipment.</p>
        </aside>
      </div>
    </div>
  );
}
