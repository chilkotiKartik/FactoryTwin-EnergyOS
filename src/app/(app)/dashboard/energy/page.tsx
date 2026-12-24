import type { Metadata } from "next";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { dashboardContext } from "@/server/dashboard";
import { dailySeries, dayTrace } from "@/server/services/analytics";
import { addDays } from "@/domain/time";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Badge, Evidence } from "@/components/ui/badge";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { NoData } from "@/components/dashboard/no-data";
import { EnergyTimeline } from "@/components/charts/energy-timeline";
import { SecByHeat } from "@/components/charts/sec-by-heat";
import { DailyTrend } from "@/components/charts/daily-trend";
import { dayLabel, fmt, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Energy & heats" };

export default async function EnergyPage(props: PageProps<"/dashboard/energy">) {
  const ctx = await dashboardContext(await props.searchParams);
  const { actor, range } = ctx;
  if (!ctx.day) return <NoData factoryName={actor.factory.name} title="Energy & heats" />;
  const { sum, daySum, day, db } = ctx;
  const [trace, series] = await Promise.all([dayTrace(db, actor, day), dailySeries(db, actor, addDays(day, -29), day)]);
  const flaggedHeats = (daySum ?? sum).heats.filter((h) => h.anomalySeverity);

  return (
    <>
      <DashboardHeader tab="energy" range={range} factoryName={actor.factory.name} description={<>Where the kilowatt-hours went on <span className="font-medium text-ink">{dayLabel(day)}</span>: minute by minute, heat by heat, and against the last 30 days.</>} />

      <Panel className="mb-5">
        <PanelHeader title="Furnace power and heats" subtitle={`${dayLabel(day)} · 1-minute readings. Hover for values; click a heat to investigate.`} actions={<Evidence label={sum.evidence} />} />
        <PanelBody>
          <EnergyTimeline points={trace.points} heats={trace.heats} tariffBands={trace.tariffBands} ariaLabel={`Furnace power on ${day}, with heat intervals and tariff windows`} />
        </PanelBody>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-2">
        <Panel>
          <PanelHeader title="kWh per tonne, per heat" subtitle={range === "day" ? "Amber = flagged against expected energy." : `Showing ${day} only.`} />
          <PanelBody>
            <SecByHeat
              baselineSec={(daySum ?? sum).sec}
              data={(daySum ?? sum).heats
                .filter((h) => h.tapAt)
                .map((h) => ({
                  heatNo: h.heatNo,
                  sec: h.secKwhPerT,
                  expectedSec: h.expectedKwh && h.pouredKg ? h.expectedKwh / (h.pouredKg / 1000) : null,
                  flagged: Boolean(h.anomalySeverity),
                  holding: h.holdingMinutes,
                }))}
            />
            {flaggedHeats.length ? (
              <ul className="mt-3 divide-y divide-line overflow-hidden rounded-xl border border-amber-mark/25 bg-amber-mark/[0.03]">
                {flaggedHeats.slice(0, 4).map((h) => (
                  <li key={h.id}>
                    <Link href={`/heats/${h.id}`} className="group flex items-center gap-3 px-3 py-2 text-[13px] transition-colors hover:bg-amber-mark/[0.08]">
                      <Badge tone={h.anomalySeverity === "HIGH" ? "amber" : "neutral"}>{h.anomalySeverity}</Badge>
                      <span className="font-medium">
                        {h.heatNo} <span className="font-normal text-ink-3">{h.dayDate}</span>
                      </span>
                      <span className="num ml-auto text-ink-2">
                        {fmt(h.meterKwh, 0)} vs {fmt(h.expectedKwh, 0)} kWh · {pct(h.variancePct)}
                      </span>
                      <ArrowRight className="size-4 text-ink-3 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-amber" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : null}
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Daily SEC, last 30 days" subtitle="Per-day kWh ÷ tonnes. Amber dot = selected day." actions={<Evidence label={sum.evidence} />} />
          <PanelBody>
            <DailyTrend data={series} highlight={day} />
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}
