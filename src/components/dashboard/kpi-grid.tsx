import type { RangeSummary } from "@/server/services/analytics";
import { Panel } from "@/components/ui/panel";
import { Stat } from "@/components/ui/stat";
import { fmt, inr, pct } from "@/lib/format";

/** The ten headline KPIs for a period, each with its calculation on hover. */
export function KpiGrid({ sum, period, minCompleteness, emissionFactor, emissionFactorSource }: { sum: RangeSummary; period: string; minCompleteness: number; emissionFactor: number; emissionFactorSource: string }) {
  const src = "Meter: F1 incomer, 1-min readings (invalid readings excluded). Production: heat log, tapped heats.";
  const holdingPct = sum.energyKwh > 0 ? (100 * sum.holdingKwh) / sum.energyKwh : null;
  const flaggedHeats = sum.heats.filter((h) => h.anomalySeverity);
  return (
    <Panel className="mb-5">
        <div className="grid grid-cols-2 divide-line sm:grid-cols-3 lg:grid-cols-5 [&>*]:border-b [&>*]:border-line lg:[&>*:nth-child(n+6)]:border-b-0">
          <Stat label="Energy consumed" value={fmt(sum.energyKwh, 0)} unit="kWh" evidence={sum.evidence} definition={`Σ interval kWh from the furnace meter, ${period}. ${src}`} />
          <Stat label="Tonnes poured" value={fmt(sum.tonnesPoured, 2)} unit="t" definition={`Σ poured kg of tapped heats ÷ 1000, ${period}. Source: heat log.`} delta={{ text: `${sum.heatsTapped} heats`, tone: "neutral" }} />
          <Stat label="Specific energy (SEC)" value={fmt(sum.sec, 1)} unit="kWh/t" emphasis={sum.sec && sum.sec > 650 ? "amber" : null} definition="SEC = total meter kWh ÷ tonnes poured. Kolhapur cluster profile reports 600–700 kWh/t (VERIFIED context, TERI)." />
          <Stat label="Energy cost" value={inr(sum.costPaise)} definition={`Σ interval kWh × tariff rate in force at that minute (tariff versions on the Tariffs page). Rates are ASSUMPTIONS unless marked VERIFIED. ${sum.unpricedKwh > 0 ? `${fmt(sum.unpricedKwh, 1)} kWh unpriced.` : ""}`} delta={{ text: "tariff: assumption", tone: "neutral" }} />
          <Stat label="Cost per tonne" value={inr(sum.costPerTonnePaise)} unit="/t" definition="Energy cost ÷ tonnes poured." />
          <Stat
            label="Holding energy"
            value={fmt(sum.holdingKwh, 0)}
            unit="kWh"
            emphasis={sum.holdingKwh > 0 ? "amber" : null}
            delta={{ text: `${fmt(sum.holdingMinutes, 0)} min · ${pct(holdingPct, 1, false)} of kWh`, tone: sum.holdingMinutes > 0 ? "bad" : "neutral" }}
            definition="Measured from the trace: kWh during low-power plateaus after melting and before tap (≥ 3 min). Already inside the meter total; not added again."
          />
          <Stat label="Anomalies" value={String(flaggedHeats.length)} emphasis={flaggedHeats.length ? "amber" : null} definition="Heats where actual − expected kWh exceeds max(5% of expected, 3 × model RMSE). Rule EXPECTED_VS_ACTUAL_V1." delta={{ text: `${sum.openAnomalies} open`, tone: "neutral" }} />
          <Stat label="Pending approvals" value={String(sum.pendingApprovals)} emphasis={sum.pendingApprovals ? "amber" : null} definition="Recommendations awaiting a supervisor decision (all plans)." />
          <Stat
            label="Meter data quality"
            value={sum.completenessOperating === null ? "—" : fmt(sum.completenessOperating * 100, 1)}
            unit="%"
            emphasis={sum.completenessOperating !== null && sum.completenessOperating < minCompleteness ? "red" : sum.completenessOperating !== null ? "teal" : null}
            delta={{ text: `${sum.gaps.length} gap${sum.gaps.length === 1 ? "" : "s"} · ${sum.invalidReadings} invalid`, tone: sum.gaps.length ? "bad" : "neutral" }}
            definition={`Readings received ÷ expected (1 per minute) between first heat start and last tap. Minimum for advice: ${(minCompleteness * 100).toFixed(0)}%.`}
          />
          <Stat label="Emissions (grid)" value={fmt(sum.emissionsKg !== null ? sum.emissionsKg / 1000 : null, 2)} unit="t CO₂" definition={`kWh × ${emissionFactor} kg CO₂/kWh (${emissionFactorSource}). Indirect grid emissions only.`} />
        </div>
      </Panel>

  );
}
