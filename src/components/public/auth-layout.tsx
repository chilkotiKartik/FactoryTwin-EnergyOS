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
    <div className="mx-auto min-h-dvh max-w-6xl px-4 pb-12 pt-4 sm:px-6">
      <header>
        <Logo className="inline-block py-2.5" />
      </header>
      <div className="mt-4 grid items-start gap-12 lg:mt-10 lg:grid-cols-[minmax(0,520px)_minmax(0,1fr)] lg:gap-20">
        <main id="main" className="rounded-md bg-surface p-5 sm:p-8">
          {children}
        </main>
        <aside className="max-w-md lg:pt-8">
          <h2 className="text-headline font-semibold">What you&apos;ll find inside</h2>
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
