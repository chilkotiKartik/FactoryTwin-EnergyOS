import type { Metadata } from "next";
import Link from "next/link";
import { currentActor } from "@/server/auth/session-next";
import { registrationEnabled } from "@/server/services/registration";
import { PublicShell } from "@/components/public/public-shell";
import { ShiftSimulator } from "@/components/public/shift-simulator";
import { HeroDay, type HeroRun } from "@/components/recorder/hero-day";
import { Meter } from "@/components/cartoon/cast";
import { Drawing } from "@/components/cartoon/ink";
import { Poster } from "@/components/cartoon/posters";
import { CrewScene, Panel, WaitingScene } from "@/components/cartoon/scenes";
import { CtaLink, Screenshot } from "@/components/site/site-ui";
import { Button } from "@/components/ui/button";
import type { ScheduleEvaluation } from "@/domain/optimizer";
import { sampleDay } from "@/domain/sample-day";
import { SCENARIOS } from "@/domain/scenarios";
import { fmt, hhmm, inr } from "@/lib/format";

export const metadata: Metadata = {
  title: {
    absolute: "FactoryTwin EnergyOS · energy optimisation for induction-furnace foundries",
  },
};

const SHIFT = [
  { who: "Furnace meter", title: "Measures every heat", body: "Readings are matched to each heat, so you know the energy per tonne heat by heat, not just per month." },
  { who: "FactoryTwin", title: "Explains the overrun", body: "When a heat uses more than it should, the power trace shows why: a late mould, a cold start, or missing data." },
  { who: "FactoryTwin", title: "Plans the next shift", body: "Start times move into cheaper hours and away from holding, inside every furnace and dispatch limit." },
  { who: "Supervisor", title: "Decides", body: "Nothing changes on the shop floor until a supervisor approves. Each decision is kept with its reason." },
  { who: "Operator", title: "Records what ran", body: "The heats that actually ran are logged against the plan, including where they differed." },
  { who: "FactoryTwin", title: "Checks the saving", body: "The saving is worked out against a stated day, with the method and data quality next to the number." },
];

const RULES = [
  { title: "Simulated is never called measured", body: "Every figure says where it comes from. “Live” only appears when readings from a real meter are arriving." },
  { title: "It advises, people act", body: "The app never sends commands to plant equipment." },
  { title: "It says no when it should", body: "Poor data pauses the advice. If no schedule fits, it says which limit is in the way instead of bending it." },
];

const NEEDS = [
  { title: "Furnace meter readings", body: "One reading a minute, uploaded as a CSV file or sent through the API." },
  { title: "The heat log", body: "When each heat started, was ready and was tapped, and how much metal was poured." },
  { title: "Your electricity rates", body: "The normal, solar-hours and peak prices, with the dates they apply from." },
];

const toRun = (e: ScheduleEvaluation): HeroRun => ({
  heats: e.items.map((h) => ({ key: h.key, startMin: h.startMin, meltEndMin: h.meltEndMin, tapMin: h.tapMin, meltKwh: h.meltKwh })),
  kwhPerTonne: e.totals.kwh / e.totals.tonnesPoured,
  paisePerTonne: e.totals.costPaise / e.totals.tonnesPoured,
  holdMinutes: e.totals.holdMinutes,
});

export default async function Landing() {
  const signedIn = Boolean(await currentActor());
  const canRegister = registrationEnabled();
  const start = signedIn ? { href: "/dashboard", label: "Open dashboard" } : canRegister ? { href: "/register", label: "Create a free sandbox" } : { href: "/login", label: "Sign in" };
  const { input, current, recommended, late, lateNo, holdPaise, savedPaise, windows } = sampleDay();
  const middle = Math.round((late.meltEndMin + late.tapMin) / 2);
  const wrap = "mx-auto max-w-6xl px-4 sm:px-6";
  const h2 = "poster text-[42px] leading-[0.94] sm:text-[60px]";

  return (
    <PublicShell signedIn={signedIn} bleed>
      <HeroDay
        ran={toRun(current)}
        planned={toRun(recommended)}
        bands={windows}
        holdingKw={input.process.holdingKw}
        from={345}
        to={1080}
        startAt={middle}
        intro={
          <>
            <h1 className="poster text-[62px] leading-[0.88] sm:text-[92px] xl:text-[106px]">Don&apos;t keep hot metal waiting</h1>
            <p className="mt-5 max-w-[36ch] text-[19px] leading-snug">For foundries with induction furnaces. FactoryTwin shows which heats cost too much and why, then plans a cheaper shift.</p>
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              <Button asChild size="lg">
                <Link href={start.href}>{start.label}</Link>
              </Button>
              {signedIn || start.href === "/login" ? null : (
                <Link href="/login" className="py-2.5 font-semibold underline underline-offset-4">
                  Use a demo login
                </Link>
              )}
            </div>
          </>
        }
        drawing={<WaitingScene at={middle} className="block w-full px-4 pt-[12%]" />}
      />

      <section className={`${wrap} py-14 sm:py-20`} aria-labelledby="late-h">
        <div className="grid items-end gap-x-14 gap-y-5 lg:grid-cols-[auto_minmax(0,1fr)]">
          <h2 id="late-h" className="poster leading-[0.86] text-amber">
            <span className="block text-[104px] sm:text-[190px]">{late.holdMin} min</span>
            <span className="mt-2 block text-[32px] leading-none text-ink sm:text-[42px]">waiting for one mould</span>
          </h2>
          <p className="max-w-[50ch] pb-1 text-[18px] text-ink-2">
            Heat {lateNo} was ready to pour, but its mould wasn&apos;t. The furnace kept 500 kg of metal hot until it was. That used {fmt(late.holdKwh, 0)} kWh, about {inr(holdPaise)}, and made
            nothing.
          </p>
        </div>
        <ol className="mt-9 grid gap-4 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1.58fr]">
          {(
            [
              { id: "ready", time: late.meltEndMin, text: "The metal is ready." },
              { id: "gap", time: late.meltEndMin + 1, text: `Mould ${lateNo} is not.`, note: `Where's mould ${lateNo}?` },
              { id: "wait", time: middle, text: "The furnace can't be switched off, so it waits.", wide: true },
            ] as const
          ).map((p) => (
            <li key={p.id} className={`flex flex-col border-[3px] border-[var(--poster-ink)] bg-paper ${"wide" in p ? "sm:max-lg:col-span-2" : ""}`}>
              <p className="border-b-[3px] border-[var(--poster-ink)] px-3.5 py-2 text-[17px]">
                <b className="poster mr-1.5 text-[21px] leading-none">{hhmm(p.time)}</b> {p.text}
              </p>
              <Panel id={p.id} at={p.time} note={"note" in p ? p.note : undefined} wide={"wide" in p} className="block w-full flex-1" />
            </li>
          ))}
        </ol>
        <Link href="/comic" className="mt-4 inline-block py-2 text-[18px] font-semibold underline underline-offset-4">
          Read the whole comic
        </Link>
      </section>

      <section id="simulator" className="scroll-mt-6 bg-surface py-14 sm:py-16" aria-labelledby="sim-h">
        <div className={wrap}>
          <h2 id="sim-h" className={h2}>
            Try a shift
          </h2>
          <p className="mb-6 mt-2 max-w-[60ch] text-[17px] text-ink-2">Delay the moulds, move the dispatch time or change the rates. The schedule is worked out again as you drag.</p>
          <ShiftSimulator />
        </div>
      </section>

      <section className={`${wrap} py-14 sm:py-20`} aria-labelledby="app-h">
        <h2 id="app-h" className={h2}>
          The evidence is one click away
        </h2>
        <div className="mt-7 grid gap-x-8 gap-y-9 lg:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)]">
          <figure>
            <Screenshot src="/screens/heat-07-anomaly.webp" alt="The page for heat 7: how much it used against expected, and its power trace with the 45-minute hold marked." />
            <figcaption className="mt-3 max-w-[60ch] text-ink-2">
              <b className="font-semibold text-ink">Why a heat ran over.</b> The page shows what it used, what it should have used, and the minutes that made the difference.
            </figcaption>
          </figure>
          <div className="grid content-between gap-9 sm:grid-cols-2 lg:grid-cols-1">
            <figure>
              <Screenshot src="/screens/approval.webp" alt="A schedule recommendation waiting for a supervisor to approve or reject it." />
              <figcaption className="mt-3 text-ink-2">
                <b className="font-semibold text-ink">What the supervisor signs.</b> The new start times beside the old ones.
              </figcaption>
            </figure>
            <figure>
              <Screenshot src="/screens/verification.webp" alt="A saving compared with a baseline day, with the method written out." />
              <figcaption className="mt-3 text-ink-2">
                <b className="font-semibold text-ink">What was saved.</b> Checked against a stated day.
              </figcaption>
            </figure>
          </div>
        </div>
      </section>

      <section className="bg-[var(--poster-sky)] pt-14 text-[var(--poster-ink)] sm:pt-20" aria-labelledby="loop-h">
        <div className={wrap}>
          <h2 id="loop-h" className={h2}>
            Who does what in a shift
          </h2>
          <ol className="mt-7 grid gap-x-14 lg:grid-cols-2">
            {SHIFT.map((s) => (
              <li key={s.title} className="border-t-[3px] border-[var(--poster-ink)] py-4">
                <h3 className="text-[21px] font-semibold leading-snug">
                  <span className="font-normal">{s.who}:</span> {s.title.replace(/^./, (x) => x.toLowerCase())}
                </h3>
                <p className="mt-1 max-w-[58ch] text-[17px]">{s.body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-2 flex flex-wrap gap-x-7 text-[18px] font-semibold">
            <Link href="/people" className="py-2 underline underline-offset-4">
              Meet the crew
            </Link>
            <Link href="/how-it-works" className="py-2 underline underline-offset-4">
              How each step works
            </Link>
          </div>
          <CrewScene className="mx-auto mt-6 block w-full max-w-[860px]" />
        </div>
      </section>

      <section className={`${wrap} grid gap-x-14 gap-y-7 py-14 sm:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)]`} aria-labelledby="limits-h">
        <div>
          <h2 id="limits-h" className={h2}>
            {recommended.checks.length} limits it won&apos;t break
          </h2>
          <p className="mt-3 max-w-[44ch] text-[17px] text-ink-2">
            Every plan is checked again after it is made. These are the results for the planned day above, which costs {inr(savedPaise)} less.
          </p>
        </div>
        <dl className="border-b border-line">
          {recommended.checks.map((c) => (
            <div key={c.id} className="grid gap-x-6 border-t border-line py-2.5 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.35fr)]">
              <dt className="font-semibold">{c.label}</dt>
              <dd className="text-ink-2">{c.detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="bg-surface py-14 sm:py-16" aria-labelledby="needs-h">
        <div className={wrap}>
          <h2 id="needs-h" className={h2}>
            What you need to start
          </h2>
          <ul className="mt-6 grid gap-x-10 md:grid-cols-2">
            {NEEDS.map((n) => (
              <li key={n.title} className="border-t border-line py-4">
                <h3 className="text-[18px] font-semibold">{n.title}</h3>
                <p className="mt-0.5 max-w-[50ch] text-ink-2">{n.body}</p>
              </li>
            ))}
            <li className="grid grid-cols-[minmax(0,1fr)_92px] grid-rows-[auto_1fr] gap-x-5 border-t border-line py-4">
              <h3 className="text-[18px] font-semibold">No meter yet?</h3>
              <Drawing viewBox="-4 0 212 252" className="col-start-2 row-span-2 row-start-1 block w-full">
                <Meter asleep />
              </Drawing>
              <p className="mt-0.5 max-w-[50ch] self-start text-ink-2">
                Look at the{" "}
                <a href="/samples/meter-sample-with-errors.csv" download className="underline underline-offset-4">
                  sample readings file
                </a>
                , or start with a sandbox that already has 31 days of simulated data.
              </p>
            </li>
          </ul>
        </div>
      </section>

      <section className={`${wrap} grid gap-x-16 gap-y-10 py-14 sm:py-20 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]`} aria-labelledby="rules-h">
        <div>
          <h2 id="rules-h" className={h2}>
            Rules it keeps
          </h2>
          <dl className="mt-6">
            {RULES.map((r) => (
              <div key={r.title} className="border-t border-line-strong py-5">
                <dt className="text-[22px] font-semibold leading-snug">{r.title}</dt>
                <dd className="mt-1 max-w-[56ch] text-[17px] text-ink-2">{r.body}</dd>
              </div>
            ))}
          </dl>
          <Link href="/posters" className="inline-block py-2 text-[18px] font-semibold underline underline-offset-4">
            Print the posters for your canteen
          </Link>
        </div>
        <div className="flex items-start gap-5">
          <Poster id="decide" className="w-full sm:w-[56%]" />
          <Poster id="gap" className="mt-16 w-[44%] max-sm:hidden" />
        </div>
      </section>

      <section className="on-steel bg-steel py-14 text-steel-ink sm:py-20" aria-labelledby="start-h">
        <div className={`${wrap} grid gap-x-16 gap-y-9 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]`}>
          <div>
            <h2 id="start-h" className={h2}>
              Try it with a foundry of your own
            </h2>
            <p className="mb-7 mt-3 max-w-[46ch] text-[17px] text-steel-ink-2">Your sandbox comes with {Object.keys(SCENARIOS).length} situations to work through. Only you can see it.</p>
            <CtaLink href={start.href} variant="paper">
              {start.label}
            </CtaLink>
          </div>
          <dl>
            {Object.values(SCENARIOS).map((s) => (
              <div key={s.key} className="border-t border-steel-line py-3">
                <dt className="font-semibold">{SITUATION[s.key].title}</dt>
                <dd className="text-steel-ink-2">{SITUATION[s.key].body}</dd>
              </div>
            ))}
          </dl>
        </div>
      </section>
    </PublicShell>
  );
}

const SITUATION: Record<keyof typeof SCENARIOS, { title: string; body: string }> = {
  "baseline-shift": { title: "A normal day", body: "The moulds keep up, so there is almost no holding." },
  "holding-anomaly": { title: "A late mould", body: "Metal waits 138 minutes in total, 45 of them for heat 7." },
  "tariff-optimization": { title: "Cheaper hours", body: "Nothing is wrong. The only thing to change is when you melt." },
  "missing-readings": { title: "A meter that drops out", body: "25 minutes of readings are missing, and the advice pauses." },
  infeasible: { title: "A day that can't work", body: "An early dispatch and a lining inspection leave no room, and it says so." },
};
