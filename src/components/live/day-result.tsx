import type { DayOutcome } from "@/lib/live-state";
import { fmt, hhmm, inr } from "@/lib/format";

/** Planned against actual for a closed day. Used on the phone and on the office pages. */
export function DayResult({ outcome: o }: { outcome: DayOutcome }) {
  const rows: [string, string][] = [
    ["Heats", `${o.heatsPoured} of ${o.heatsPlanned} poured${o.heatsLeftOut ? `, ${o.heatsLeftOut} left out` : ""}`],
    ["Last pour", o.actualEndMin === null ? "No heat was poured" : `${hhmm(o.actualEndMin)}${o.plannedEndMin === null ? "" : `, planned ${hhmm(o.plannedEndMin)}`}`],
    ["Metal waited", `${fmt(o.waitMinutes)} min, about ${fmt(o.waitKwh)} kWh${o.waitPaise === null ? "" : ` or ${inr(o.waitPaise)}`}`],
    ["Starts moved", o.moves ? String(o.moves) : "None"],
    ["Metal poured", `${fmt(o.tonnes, 1)} t, ${o.weights === "PLANNED" ? "planned weights" : "some weights corrected in the heat log"}`],
    ["Electricity", o.kwh === null ? "Not measured for every heat" : `${fmt(o.kwh)} kWh for these heats`],
  ];
  return (
    <>
      <dl className="text-[17px]">
        {rows.map(([k, v]) => (
          <div key={k} className="grid grid-cols-[112px_1fr] gap-2.5 border-b border-line py-2.5">
            <dt className="text-ink-2">{k}</dt>
            <dd className="font-semibold">{v}</dd>
          </div>
        ))}
      </dl>
      <p className="pb-4 pt-3 text-[16px] text-ink-2">
        {o.evidence === "SIMULATED" ? "Sample data, not a real result." : o.waitFrom === "METER" ? "Waiting time comes from the meter." : "Waiting time is an estimate: the time tapped, less the usual melting time."}
      </p>
    </>
  );
}
