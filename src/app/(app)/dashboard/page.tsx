import type { Metadata } from "next";
import Link from "next/link";
import { cookies } from "next/headers";
import { PeriodNav } from "@/components/dashboard/dashboard-header";
import { Figures } from "@/components/dashboard/figures";
import { HeatTable } from "@/components/dashboard/heat-table";
import { FoundryView } from "@/components/foundry/foundry-view";
import { VIEW_COOKIE } from "@/components/foundry/views";
import { Button } from "@/components/ui/button";
import { summarise } from "@/domain/day-summary";
import { planStatus } from "@/domain/plan-status";
import { dayLong, dayShort, heatName, localTime } from "@/lib/format";
import { dashboardContext, RANGES } from "@/server/dashboard";
import { foundryHeats, placeFacts } from "@/server/foundry";
import { dayTrace } from "@/server/services/analytics";
import { latestPlanRecords } from "@/server/services/plan-records";

export const metadata: Metadata = { title: "The foundry" };

const LIST_LIMIT = 20;

export default async function DashboardPage(props: PageProps<"/dashboard">) {
  const ctx = await dashboardContext(await props.searchParams);
  const { actor, range } = ctx;
  if (!ctx.day) return <Idle factoryName={actor.factory.name} />;
  const { sum, day, fromDay, db } = ctx;
  const f = actor.factory;
  const oneDay = range === "day";
  const [trace, { planDate, records }, jar] = await Promise.all([oneDay ? dayTrace(db, actor, day) : null, latestPlanRecords(db, actor), cookies()]);
  const saved = jar.get(VIEW_COOKIE)?.value;
  const story = summarise({
    days: RANGES[range].days,
    completeness: sum.completenessOperating,
    minCompleteness: f.minCompleteness,
    clock: (ts) => localTime(ts, f.timeZone),
    heats: sum.heats.map((h) => ({
      id: h.id,
      name: heatName(h.heatNo),
      dayText: oneDay ? undefined : dayShort(h.dayDate),
      tapped: h.tapAt !== null,
      flagged: h.anomalySeverity !== null,
      usedKwh: h.meterKwh,
      expectedKwh: h.expectedKwh,
      heldMin: h.holdingMinutes,
      readyAt: h.readyAt,
      tapAt: h.tapAt,
      mouldReadyAt: h.mouldReadyAt,
      mouldSet: h.mouldSet,
    })),
  });
  const plan = planStatus(records);
  const listed = oneDay ? sum.heats : sum.heats.filter((h) => h.anomalySeverity).sort((a, b) => (b.varianceKwh ?? 0) - (a.varianceKwh ?? 0));

  const words = (
    <>
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <span>{oneDay ? dayLong(day) : `${dayShort(fromDay)} to ${dayShort(day)}`}</span>
        <PeriodNav href="/dashboard" range={range} />
      </div>
      <h1 className="mt-1.5 text-balance text-[29px] font-bold leading-[1.08] sm:text-[33px]" data-testid="day-headline">
        {story.headline}
      </h1>
      {story.explanation.length || story.focus ? (
        <p className="mt-2.5 max-w-[62ch]">
          {story.explanation.join(" ")}{" "}
          {story.focus ? (
            <Link href={`/heats/${story.focus.id}`} className="font-semibold text-amber underline underline-offset-4">
              Look at {story.focus.name.replace(/^Heat/, "heat")}
            </Link>
          ) : null}
        </p>
      ) : null}
    </>
  );
  const planTitle = planDate ? `Plan for ${dayLong(planDate)}` : "Next plan";
  const planBody = (
    <>
      <p className="text-[18px] leading-snug">{plan.text}</p>
      <Button asChild variant={plan.action.primary ? "primary" : "secondary"} size="lg" className="mb-5 mt-4">
        <Link href={plan.action.href}>{plan.action.label}</Link>
      </Button>
      <dl className="border-t-2 border-ink">
        <PlanRow term="Supervisor's decision" {...plan.decision} />
        <PlanRow term="Result after the shift" {...plan.result} />
      </dl>
    </>
  );
  const rest = (
    <>
      <div className="grid gap-9 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Figures sum={sum} title={oneDay ? "The day in figures" : `The ${RANGES[range].days} days in figures`} minCompleteness={f.minCompleteness} emissionFactor={f.emissionFactor} emissionFactorSource={f.emissionFactorSource} />
        <section aria-labelledby="plan-h" className="border-t-2 border-ink pt-2.5">
          <h2 id="plan-h" className="mb-2 text-[18px] font-bold">
            {planTitle}
          </h2>
          {planBody}
        </section>
      </div>

      {listed.length ? (
        <section aria-labelledby="heats-h" className="mt-10 border-t-2 border-ink pt-2.5">
          <h2 id="heats-h" className="mb-1.5 text-[18px] font-bold">
            {oneDay ? "Every heat" : "Heats that used more than expected"}
          </h2>
          <HeatTable heats={oneDay ? listed : listed.slice(0, LIST_LIMIT)} timeZone={f.timeZone} showDay={!oneDay} label={oneDay ? `Every heat on ${dayLong(day)}` : "Heats that used more than expected"} />
          {!oneDay && listed.length > LIST_LIMIT ? (
            <p className="mt-3 text-[15px] text-ink-2">
              Showing the {LIST_LIMIT} furthest over, of {listed.length}.{" "}
              <Link href="/anomalies" className="underline underline-offset-4">
                See them all
              </Link>
            </p>
          ) : null}
        </section>
      ) : null}
    </>
  );
  // A week has no single moment to show, so longer periods stay flat.
  if (!trace)
    return (
      <>
        <div className="mb-9 max-w-[60rem]">{words}</div>
        {rest}
      </>
    );
  return (
    <FoundryView
      key={day}
      trace={trace}
      heats={foundryHeats(trace)}
      focusId={story.focus?.id ?? null}
      words={words}
      facts={placeFacts(actor, day)}
      simulated={f.isSimulation}
      saved={saved === "list" || saved === "3d" ? saved : null}
      boardLabel={{ text: planDate ? `${dayShort(planDate)}: ${records.plan!.heats} heats planned` : "No plan yet", alert: false }}
      board={
        <>
          <h3 className="mb-1.5 font-bold">{planTitle}</h3>
          {planBody}
        </>
      }
    >
      {rest}
    </FoundryView>
  );
}

function Idle({ factoryName }: { factoryName: string }) {
  return (
    <div className="max-w-[40rem]">
      <h1 className="condensed text-[34px] font-bold leading-[1.06] sm:text-[44px]">Nothing has been melted yet</h1>
      <p className="mt-2 text-[17px] text-ink-2">{factoryName} has no heats yet. Bring in a meter file, then log the heats. Factory settings explain how to connect a meter directly.</p>
      <p className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">
        <Button asChild size="lg">
          <Link href="/meters">Import meter data</Link>
        </Button>
        <Link href="/heats" className="underline underline-offset-4">
          Log a heat
        </Link>
        <Link href="/settings" className="underline underline-offset-4">
          Factory settings
        </Link>
      </p>
    </div>
  );
}

function PlanRow({ term, text, href }: { term: string; text: string; href: string | null }) {
  return (
    <div className="flex justify-between gap-4 border-b border-line py-2">
      <dt>{term}</dt>
      <dd className="text-right text-ink-2">
        {href ? (
          <Link href={href} className="underline underline-offset-4 hover:text-ink">
            {text}
          </Link>
        ) : (
          text
        )}
      </dd>
    </div>
  );
}
