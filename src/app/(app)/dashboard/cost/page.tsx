import type { Metadata } from "next";
import Link from "next/link";
import { Gauge } from "lucide-react";
import { dashboardContext, latestRun } from "@/server/dashboard";
import { DECK_REFERENCE } from "@/domain/scenarios";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Evidence } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { Button } from "@/components/ui/button";
import { Stat } from "@/components/ui/stat";
import { DashboardHeader } from "@/components/dashboard/dashboard-header";
import { NoData } from "@/components/dashboard/no-data";
import { CompareTable, TariffSplit } from "@/components/dashboard/tables";
import { fmt, inr } from "@/lib/format";

export const metadata: Metadata = { title: "Cost & savings" };

export default async function CostPage(props: PageProps<"/dashboard/cost">) {
  const ctx = await dashboardContext(await props.searchParams);
  const { actor, range } = ctx;
  if (!ctx.day) return <NoData factoryName={actor.factory.name} title="Cost & savings" />;
  const { sum, period } = ctx;
  const { plan, run, runResult } = await latestRun(actor.factory.id);
  const solar = sum.costByKind.SOLAR;

  return (
    <>
      <DashboardHeader tab="cost" range={range} factoryName={actor.factory.name} description={<>What energy cost on <span className="font-medium text-ink">{period}</span>, which tariff windows it fell in, and what the latest optimiser run predicts.</>} />

      <Panel className="mb-5">
        <div className="grid grid-cols-2 lg:grid-cols-4 [&>*]:border-line max-lg:[&>*]:border-b">
          <Stat label="Energy cost" value={inr(sum.costPaise)} definition="Σ interval kWh × tariff rate in force at that minute. Rates are ASSUMPTIONS unless marked VERIFIED." delta={{ text: "tariff: assumption", tone: "neutral" }} />
          <Stat label="Cost per tonne" value={inr(sum.costPerTonnePaise)} unit="/t" definition="Energy cost ÷ tonnes poured." />
          <Stat label="Solar-window share" value={solar && sum.energyKwh ? fmt((100 * solar.kwh) / sum.energyKwh, 1) : "0"} unit="% of kWh" emphasis="teal" definition="kWh drawn during the discounted solar window ÷ total kWh." />
          <Stat label="Emissions (grid)" value={fmt(sum.emissionsKg !== null ? sum.emissionsKg / 1000 : null, 2)} unit="t CO₂" definition={`kWh × ${actor.factory.emissionFactor} kg CO₂/kWh (${actor.factory.emissionFactorSource}).`} />
        </div>
      </Panel>

      <div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]">
        <Panel>
          <PanelHeader title="Baseline vs recommended" subtitle={plan ? `Plan ${plan.planDate}: current practice vs latest optimiser run` : "No plan"} actions={runResult ? <Evidence label="MODELLED" /> : null} />
          <PanelBody>
            {runResult ? (
              <CompareTable cur={runResult.current.totals} rec={runResult.recommended.totals} />
            ) : (
              <EmptyState icon={Gauge} title={run ? `Latest run: ${run.status.replace(/_/g, " ").toLowerCase()}` : "Optimiser not run yet"} action={<Button asChild variant="secondary"><Link href="/optimizer">Open optimiser</Link></Button>}>
                Predicted figures appear here after a feasible run. They are model predictions, not achieved savings.
              </EmptyState>
            )}
            {actor.factory.isSimulation ? (
              <p className="mt-3 rounded-lg border border-line bg-surface-2 px-3 py-2 text-[12px] text-ink-3">
                Deck reference (synthetic script): {fmt(DECK_REFERENCE.baselineSec, 1)} → {fmt(DECK_REFERENCE.optimisedSec, 1)} kWh/t ({DECK_REFERENCE.secChangePct}%), ₹{fmt(DECK_REFERENCE.baselineCostPerTonne)} → ₹{fmt(DECK_REFERENCE.optimisedCostPerTonne)}/t ({DECK_REFERENCE.costPerTonneChangePct}%). Figures above are recomputed from this app&apos;s own dataset, so they differ slightly. See Evidence.
              </p>
            ) : null}
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Cost by tariff window" subtitle={period} />
          <PanelBody>
            <TariffSplit byKind={sum.costByKind} />
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}
