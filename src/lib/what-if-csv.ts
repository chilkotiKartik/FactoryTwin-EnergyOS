import type { ScheduleEvaluation } from "@/domain/optimizer";
import { toCsv } from "./csv";
import { hhmm } from "./format";

export const WHAT_IF_STATUS = "WHAT-IF DRAFT - NOT APPROVED";

/**
 * CSV of a sandbox schedule. A sandbox schedule never went through supervisor approval,
 * so the file name, header and every row say so. Infeasible schedules are not exported.
 */
export function buildWhatIfCsv(ev: ScheduleEvaluation, opts: { planDate: string; isSimulation: boolean }): { filename: string; csv: string } {
  if (!ev.feasible) throw new Error("This schedule breaks a hard constraint and cannot be exported.");
  const meta = {
    "FactoryTwin EnergyOS export": "what-if schedule",
    Status: `${WHAT_IF_STATUS}. Not for dispatch; a supervisor must approve a recommendation first.`,
    "Plan date": opts.planDate,
    "Data mode": opts.isSimulation ? "SIMULATION — SYNTHETIC DATA — NOT FIELD VALIDATION" : "Factory plan data",
    Calculation: "energy and cost are MODELLED, not measured",
    Units: "energy kWh; mass kg; money INR; times factory-local",
  };
  const header = ["status", "data_mode", "heat", "charge_kg", "mould_set", "mould_ready", "start", "melt_end", "tap", "holding_min", "energy_kwh", "cost_inr", "cold_start"];
  const rows = ev.items.map((it) => [
    WHAT_IF_STATUS,
    opts.isSimulation ? "SIMULATION" : "FACTORY",
    it.label,
    it.chargeKg,
    it.mouldSet,
    it.mouldReadyMin === null ? null : hhmm(it.mouldReadyMin),
    hhmm(it.startMin),
    hhmm(it.meltEndMin),
    hhmm(it.tapMin),
    it.holdMin,
    (it.meltKwh + it.holdKwh).toFixed(1),
    (it.costPaise / 100).toFixed(2),
    it.cold,
  ]);
  return { filename: `what-if-NOT-APPROVED-${opts.planDate}.csv`, csv: toCsv(meta, header, rows) };
}
