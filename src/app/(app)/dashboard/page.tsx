import type { Metadata } from "next";
import Link from "next/link";
import { DashboardNav } from "@/components/dashboard/dashboard-header";
import { Figures } from "@/components/dashboard/figures";
import { FurnaceStrip } from "@/components/dashboard/furnace-strip";
import { HeatTable } from "@/components/dashboard/heat-table";
import { NoData } from "@/components/dashboard/no-data";
import { Button } from "@/components/ui/button";
import { summarise } from "@/domain/day-summary";
import { planStatus } from "@/domain/plan-status";
import { dayLong, dayShort, heatName, localTime } from "@/lib/format";
import { dashboardContext, RANGES } from "@/server/dashboard";
import { dayTrace } from "@/server/services/analytics";
import { latestPlanRecords } from "@/server/services/plan-records";

export const metadata: Metadata = { title: "Dashboard" };

const LIST_LIMIT = 20;

export default async function DashboardPage(props: PageProps<"/dashboard">) {
  const ctx = await dashboardContext(await props.searchParams);
  const { actor, range } = ctx;
  if (!ctx.day) return <NoData factoryName={actor.factory.name} title="Dashboard" />;
  const { sum, day, fromDay, db } = ctx;
  const f = actor.factory;
  const oneDay = range === "day";
  const [trace, { planDate, records }] = await Promise.all([dayTrace(db, actor, day), latestPlanRecords(db, actor)]);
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
      readyAt: h.meltEndAt,
      tapAt: h.tapAt,
      mouldReadyAt: h.mouldReadyAt,
      mouldSet: h.mouldSet,
    })),
  });
  const plan = planStatus(records);
  const listed = oneDay ? sum.heats : sum.heats.filter((h) => h.anomalySeverity).sort((a, b) => (b.varianceKwh ?? 0) - (a.varianceKwh ?? 0));

  return (
    <>
      <DashboardNav tab="overview" range={range} />

      <section className="mb-8 max-w-[760px]">
        <p className="mb-1 text-ink-2">{oneDay ? dayLong(day) : `${dayShort(fromDay)} to ${dayShort(day)}`}</p>
        <h1 className="text-[28px] font-semibold leading-[1.14] tracking-[-0.012em] sm:text-[36px]" data-testid="day-headline">
          {story.headline}
        </h1>
        {story.explanation.length || story.focus ? (
          <p className="mt-3 max-w-[62ch] text-[17px] text-ink-2 sm:text-[18px]">
            {story.explanation.join(" ")}{" "}
            {story.focus ? (
              <Link href={`/heats/${story.focus.id}`} className="font-semibold text-amber underline underline-offset-4">
                Look at {story.focus.name.replace(/^Heat/, "heat")}
              </Link>
            ) : null}
          </p>
        ) : null}
      </section>

      <FurnaceStrip trace={trace} title={oneDay ? "The furnace" : `The furnace on ${dayShort(day)}`} />

      <div className="grid gap-9 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Figures sum={sum} title={oneDay ? "The day in figures" : `The ${RANGES[range].days} days in figures`} minCompleteness={f.minCompleteness} emissionFactor={f.emissionFactor} emissionFactorSource={f.emissionFactorSource} />
        <section aria-labelledby="plan-h">
          <h2 id="plan-h" className="mb-1.5 text-[18px] font-semibold">
            {planDate ? `Plan for ${dayLong(planDate)}` : "Next plan"}
          </h2>
          <p className="text-ink-2">{plan.text}</p>
          <Button asChild variant={plan.action.primary ? "primary" : "secondary"} size="lg" className="mb-5 mt-3.5">
            <Link href={plan.action.href}>{plan.action.label}</Link>
          </Button>
          <dl className="border-t border-line">
            <PlanRow term="Supervisor's decision" {...plan.decision} />
            <PlanRow term="Result after the shift" {...plan.result} />
          </dl>
        </section>
      </div>

      {listed.length ? (
        <section aria-labelledby="heats-h" className="mt-10">
          <h2 id="heats-h" className="mb-1.5 text-[18px] font-semibold">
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
