import { cn } from "@/lib/cn";
import type { RangeSummary } from "@/server/services/analytics";
import { fmt, inr } from "@/lib/format";

function Row({ term, children, warn }: { term: string; children: React.ReactNode; warn?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-t border-line py-2">
      <dt className="text-ink-2">{term}</dt>
      <dd className={cn("whitespace-nowrap font-semibold", warn && "text-amber")}>{children}</dd>
    </div>
  );
}
/** The three numbers people ask for first. */
function Lead({ term, value, unit, warn }: { term: string; value: string; unit?: string; warn?: boolean }) {
  return (
    <div>
      <dt className="text-ink-2">{term}</dt>
      <dd className={cn("wide whitespace-nowrap text-[22px] font-semibold leading-tight sm:text-[32px]", warn && "text-amber")}>
        {value}
        {unit ? <span className="text-[16px] font-normal"> {unit}</span> : null}
      </dd>
    </div>
  );
}
const Aside = ({ children }: { children: React.ReactNode }) => <small className="text-[14px] font-normal text-ink-3"> {children}</small>;

/** The period's totals as a ledger, with how each is worked out one click away. */
export function Figures({ sum, title, minCompleteness, emissionFactor, emissionFactorSource }: { sum: RangeSummary; title: string; minCompleteness: number; emissionFactor: number; emissionFactorSource: string }) {
  const complete = sum.completenessOperating;
  const gaps = sum.gaps.length;
  return (
    <section aria-labelledby="figures-h">
      <h2 id="figures-h" className="mb-1.5 text-[18px] font-semibold">
        {title}
      </h2>
      <dl className="mb-5 mt-3 flex flex-wrap gap-x-5 gap-y-4 sm:gap-x-10">
        <Lead term="Energy per tonne" value={sum.sec === null ? "—" : fmt(sum.sec, 1)} unit={sum.sec === null ? undefined : "kWh"} />
        <Lead term="Cost per tonne" value={inr(sum.costPerTonnePaise)} />
        <Lead term="Metal waiting" value={fmt(sum.holdingMinutes, 0)} unit="min" warn={sum.holdingKwh >= 0.5} />
      </dl>
      <dl className="grid gap-x-8 sm:grid-cols-2">
        <Row term="Metal poured">
          {fmt(sum.tonnesPoured, 2)} t<Aside>{sum.heatsTapped} {sum.heatsTapped === 1 ? "heat" : "heats"}</Aside>
        </Row>
        <Row term="Energy used">{fmt(sum.energyKwh, 0)} kWh</Row>
        <Row term="Energy cost">{inr(sum.costPaise)}</Row>
        <Row term="Energy spent holding" warn={sum.holdingKwh >= 0.5}>
          {fmt(sum.holdingKwh, 0)} kWh
        </Row>
        <Row term="Meter readings" warn={complete !== null && complete < minCompleteness}>
          {complete === null ? "None" : `${fmt(Math.floor(complete * 1000) / 10, complete === 1 ? 0 : 1)}%`}
          {complete === null ? null : <Aside>{gaps === 0 ? "no gaps" : `${gaps} ${gaps === 1 ? "gap" : "gaps"}`}</Aside>}
        </Row>
        <Row term="Grid emissions">{sum.emissionsKg === null ? "—" : `${fmt(sum.emissionsKg / 1000, 2)} t CO₂`}</Row>
      </dl>
      {sum.tariffVerified ? null : <p className="mt-3 max-w-[60ch] text-[14px] text-ink-3">Costs use assumed tariff rates, not a checked electricity bill.</p>}
      {sum.unpricedKwh > 0.05 ? <p className="mt-1 text-[14px] text-amber">{fmt(sum.unpricedKwh, 1)} kWh has no tariff, so it is missing from the cost.</p> : null}
      <details className="mt-2 max-w-[68ch] text-[14px] text-ink-2">
        <summary className="cursor-pointer rounded py-2 underline underline-offset-4">How these are worked out</summary>
        <ul className="mt-1 flex list-disc flex-col gap-1.5 pl-5">
          <li>Energy is the sum of the furnace meter&apos;s one-minute readings. Readings marked invalid are left out.</li>
          <li>Metal poured comes from the heat log, counting tapped heats only. Energy and cost per tonne divide by it.</li>
          <li>Cost multiplies each minute&apos;s energy by the tariff rate at that minute.</li>
          <li>Holding is energy used at low power after melting ends and before tapping, for 3 minutes or more. It is already part of the total.</li>
          <li>A heat is flagged when it uses more than expected by 5%, or by three times the model&apos;s usual error, whichever is larger.</li>
          <li>Meter readings is the share received between the first start and the last tap. Advice needs at least {fmt(minCompleteness * 100, 0)}%.</li>
          <li>
            Emissions use {emissionFactor} kg CO₂ per kWh ({emissionFactorSource}).
          </li>
        </ul>
      </details>
    </section>
  );
}
