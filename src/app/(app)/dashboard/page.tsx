import Link from "next/link";
import { ArrowRight, BarChart3, Gauge, IndianRupee } from "lucide-react";
import { dashboardContext, latestRun } from "@/server/dashboard";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Badge, Evidence } from "@/components/ui/badge";
import { EnergyFlow } from "@/components/graphics/energy-flow";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { NoData } from "@/components/dashboard/no-data";
import { DecisionLoop } from "@/components/dashboard/decision-loop";
import { KpiGrid } from "@/components/dashboard/kpi-grid";
import { decisionLoop } from "@/server/services/loop";
import { fmt, inr, pct } from "@/lib/format";
import type { Metadata } from "next";

export const metadata: Metadata = { title: "Dashboard" };

export default async function DashboardPage(props: PageProps<"/dashboard">) {
  const ctx = await dashboardContext(await props.searchParams);
  const { actor, range } = ctx;
  if (!ctx.day) return <NoData factoryName={actor.factory.name} title="Operations dashboard" />;
  const { sum, daySum, period, db } = ctx;
  const [loop, { runResult }] = await Promise.all([decisionLoop(db, actor, daySum ?? sum), latestRun(actor.factory.id)]);
  const flaggedHeats = sum.heats.filter((h) => h.anomalySeverity);
  const q = range === "day" ? "" : `?range=${range}`;
  const rec = runResult?.recommended.totals;
  const cur = runResult?.current.totals;
  const cptChange = rec && cur && cur.tonnesPoured && rec.tonnesPoured ? (100 * (rec.costPaise / rec.tonnesPoured - cur.costPaise / cur.tonnesPoured)) / (cur.costPaise / cur.tonnesPoured) : null;

  return (
    <>
      <DashboardHeader
        tab="overview"
        range={range}
        factoryName={actor.factory.name}
        description={
          <>
            A monthly bill and a monthly tonnage cannot show which heat, which wait or which hour made a tonne expensive. Every figure here is computed from stored meter readings and heat records for <span className="font-medium text-ink">{period}</span>.
          </>
        }
      />

      <Panel className="mb-5 overflow-hidden">
        <PanelHeader
          title="Energy path"
          subtitle={`Where the energy for ${period} went. The figures are from stored records; the animation is an illustration, not a live feed.`}
          actions={<Evidence label={sum.evidence} />}
        />
        <div className="bg-blueprint px-3 pb-2 pt-3 sm:px-6">
          <EnergyFlow
            tone="dark"
            idPrefix="dash"
            className="mx-auto max-w-3xl"
            figures={{
              meter: `${fmt(sum.energyKwh, 0)} kWh`,
              furnace: `${sum.heatsTapped} heats · ${fmt(sum.holdingMinutes, 0)} min holding`,
              moulds: `${fmt(sum.tonnesPoured, 2)} t poured`,
            }}
          />
        </div>
      </Panel>

      <Panel className="mb-5">
        <PanelHeader title="Decision loop" subtitle="From meter reading to verified outcome. Each step reads stored records; click a step to open it." />
        <PanelBody>
          <DecisionLoop stages={loop} />
        </PanelBody>
      </Panel>

      <KpiGrid sum={sum} period={period} minCompleteness={actor.factory.minCompleteness} emissionFactor={actor.factory.emissionFactor} emissionFactorSource={actor.factory.emissionFactorSource} />

      <div className="grid gap-5 lg:grid-cols-3">
        <Panel className="lg:col-span-1">
          <PanelHeader title="Needs attention" subtitle={flaggedHeats.length ? `${flaggedHeats.length} heat${flaggedHeats.length === 1 ? "" : "s"} above expected energy` : "No flagged heats in this period"} />
          <PanelBody>
            {flaggedHeats.length ? (
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-amber-mark/25 bg-amber-mark/[0.03]">
                {flaggedHeats.slice(0, 4).map((h) => (
                  <li key={h.id}>
                    <Link href={`/heats/${h.id}`} className="group flex items-center gap-3 px-3 py-2 text-[13px] transition-colors hover:bg-amber-mark/[0.08]">
                      <Badge tone={h.anomalySeverity === "HIGH" ? "amber" : "neutral"}>{h.anomalySeverity}</Badge>
                      <span className="font-medium">{h.heatNo}</span>
                      <span className="num ml-auto text-ink-2">{pct(h.variancePct)}</span>
                      <ArrowRight className="size-4 text-ink-3 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-amber" />
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-[13px] text-ink-3">Every tapped heat is within its expected-energy band.</p>
            )}
          </PanelBody>
        </Panel>
        <SectionCard
          href={`/dashboard/energy${q}`}
          icon={BarChart3}
          title="Energy & heats"
          metric={`${fmt(sum.sec, 1)} kWh/t`}
          detail={`Furnace power trace, kWh per tonne for each heat and the 30-day SEC trend. ${fmt(sum.holdingMinutes, 0)} min of holding in this period.`}
        />
        <SectionCard
          href={`/dashboard/cost${q}`}
          icon={IndianRupee}
          title="Cost & savings"
          metric={`${inr(sum.costPerTonnePaise)}/t`}
          detail={cptChange !== null ? `Latest optimiser run predicts ${pct(cptChange)} cost per tonne (modelled). Tariff split and baseline vs recommended.` : "Cost by tariff window, and baseline vs recommended once the optimiser has run."}
        />
      </div>
    </>
  );
}

function SectionCard({ href, icon: Icon, title, metric, detail }: { href: string; icon: typeof Gauge; title: string; metric: string; detail: string }) {
  return (
    <Link href={href} className="glass tile group flex flex-col gap-3 rounded-xl border border-line p-5">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl border border-accent/30 bg-accent/10 text-accent shadow-[0_0_20px_-6px_rgba(34,197,94,0.7)]">
          <Icon className="size-5" aria-hidden />
        </span>
        <div>
          <p className="text-[12px] font-semibold uppercase tracking-[0.1em] text-ink-3">{title}</p>
          <p className="num font-mono text-[22px] font-semibold text-ink">{metric}</p>
        </div>
        <ArrowRight className="ml-auto size-5 text-ink-3 transition-transform duration-200 group-hover:translate-x-1 group-hover:text-accent" aria-hidden />
      </div>
      <p className="text-[13px] leading-relaxed text-ink-2">{detail}</p>
      <span className="mt-auto text-[13px] font-medium text-accent-2">Open {title.toLowerCase()} →</span>
    </Link>
  );
}
