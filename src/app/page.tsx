import type { Metadata } from "next";
import Link from "next/link";
import { currentActor } from "@/server/auth/session-next";
import { registrationEnabled } from "@/server/services/registration";
import { PublicShell } from "@/components/public/public-shell";
import { ShiftSimulator } from "@/components/public/shift-simulator";
import { CtaLink } from "@/components/site/site-ui";

export const metadata: Metadata = {
  title: {
    absolute: "FactoryTwin EnergyOS · energy optimisation for induction-furnace foundries",
  },
};

const STEPS = [
  { title: "Measure every heat", body: "Meter energy is matched to each heat, so you know the energy per tonne heat by heat, not just per month." },
  { title: "Explain the overrun", body: "When a heat uses more than it should, the power trace shows why: a late mould, a cold start, or missing data." },
  { title: "Plan the next shift", body: "Start times move into cheaper hours and away from holding, inside every furnace and dispatch limit." },
  { title: "A supervisor decides", body: "Nothing changes on the shop floor until a supervisor approves. Each decision is kept with its reason." },
  { title: "Record what ran", body: "The heats that actually ran are logged against the plan, including where they differed." },
  { title: "Check the saving", body: "The saving is worked out against a stated day, with the method and data quality next to the number." },
];

const RULES = [
  { title: "Simulated is never called measured", body: "Every figure says where it comes from. “Live” only appears when readings from a real meter are arriving." },
  { title: "It advises, people act", body: "The app never sends commands to plant equipment." },
  { title: "It says no when it should", body: "Poor data pauses the advice. If no schedule fits, it says which limit is in the way instead of bending it." },
];

const DECK = [
  ["Energy per tonne", "−3.4%"],
  ["Cost per tonne", "−7.4%"],
  ["Time spent holding", "138 → 0 min"],
];

export default async function Landing() {
  const signedIn = Boolean(await currentActor());
  const canRegister = registrationEnabled();
  const start = signedIn ? { href: "/dashboard", label: "Open dashboard" } : canRegister ? { href: "/register", label: "Create a free sandbox" } : { href: "/login", label: "Sign in" };
  const wrap = "mx-auto max-w-6xl px-4 sm:px-6";
  return (
    <PublicShell signedIn={signedIn}>
      <section className={`${wrap} grid gap-10 pb-12 pt-10 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-end lg:pt-16`}>
        <div>
          <h1 className="max-w-[16ch] text-[34px] font-semibold leading-[1.1] tracking-[-0.015em] sm:text-[52px]">Every heat, the energy it should have used.</h1>
          <p className="mt-5 max-w-[58ch] text-[18px] text-ink-2">
            For foundries with induction furnaces. FactoryTwin matches meter readings to each heat, shows which ones cost too much and why, and plans the next shift around tariffs and the
            moulding line.
          </p>
          <div className="mt-7 flex flex-wrap items-center gap-x-6 gap-y-3">
            <CtaLink href={start.href}>{start.label}</CtaLink>
            {signedIn || start.href === "/login" ? null : (
              <Link href="/login" className="py-2.5 underline underline-offset-4">
                Use a demo login
              </Link>
            )}
          </div>
        </div>
        <div>
          <dl className="border-t border-line text-[17px]">
            {DECK.map(([label, value]) => (
              <div key={label} className="flex items-baseline justify-between gap-4 border-b border-line py-3">
                <dt className="text-ink-2">{label}</dt>
                <dd className="text-[22px] font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-[15px] text-ink-3">From one simulated day of 12 heats. Not a field result.</p>
        </div>
      </section>

      <section id="simulator" className={`${wrap} scroll-mt-6 pb-14`} aria-labelledby="sim-h">
        <h2 id="sim-h" className="text-title font-semibold">
          Try a shift
        </h2>
        <p className="mb-4 mt-1 text-ink-2">Change the conditions and the schedule is worked out again.</p>
        <ShiftSimulator />
      </section>

      <section className={`${wrap} pb-14`} aria-labelledby="loop-h">
        <h2 id="loop-h" className="text-headline font-semibold">
          From the meter to a checked saving
        </h2>
        <ol className="mt-5 grid gap-x-12 md:grid-cols-2">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4 border-t border-line py-4">
              <span className="w-5 shrink-0 text-[18px] text-ink-3" aria-hidden>
                {i + 1}
              </span>
              <div>
                <h3 className="text-[18px] font-semibold">{s.title}</h3>
                <p className="mt-0.5 max-w-[52ch] text-ink-2">{s.body}</p>
              </div>
            </li>
          ))}
        </ol>
        <Link href="/how-it-works" className="mt-3 inline-block py-2 underline underline-offset-4">
          How each step works
        </Link>
      </section>

      <section className="bg-surface" aria-labelledby="rules-h">
        <div className={`${wrap} py-12`}>
          <h2 id="rules-h" className="text-headline font-semibold">
            Rules it keeps
          </h2>
          <div className="mt-6 grid gap-8 md:grid-cols-3">
            {RULES.map((r) => (
              <div key={r.title}>
                <h3 className="text-[18px] font-semibold">{r.title}</h3>
                <p className="mt-1 max-w-[46ch] text-ink-2">{r.body}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className={`${wrap} pt-12`}>
        <h2 className="text-headline font-semibold">Try it with a foundry of your own</h2>
        <p className="mb-6 mt-2 max-w-[58ch] text-[17px] text-ink-2">A sandbox comes with 31 days of simulated furnace data and five situations to work through. Only you can see it.</p>
        <CtaLink href={start.href}>{start.label}</CtaLink>
      </section>
    </PublicShell>
  );
}
