import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { requireActor } from "@/server/auth/session-next";
import { can } from "@/server/permissions";
import { billMonths, contractAdvice, getBillConfig, monthBill } from "@/server/services/bills";
import { ActualBillForm, BillSettings, BillWhatIf } from "@/components/bill/bill-forms";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Evidence } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { Table, Td, Th } from "@/components/ui/table";
import { PrintButton } from "@/components/verification/actions";
import { dayShort, fmt, heatName, hhmm, inrRupees, pct } from "@/lib/format";

export const metadata: Metadata = { title: "Electricity bill" };

const monthLabel = (m: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${m}-01T00:00:00Z`));

export default async function BillPage(props: PageProps<"/bill">) {
  const sp = await props.searchParams;
  const actor = await requireActor();
  const db = getDb();
  const [months, { value: config, revision }] = await Promise.all([billMonths(db, actor), getBillConfig(db, actor)]);
  const month = typeof sp.month === "string" && months.includes(sp.month) ? sp.month : months[0];
  const b = month ? await monthBill(db, actor, month, config) : null;
  const canEdit = can(actor.role, "tariff.write");
  const header = (
    <PageHeader
      title="Electricity bill"
      crumbs={[{ label: actor.factory.name }, { label: "Electricity bill" }]}
      description="The month's bill rebuilt from the furnace meter, line by line, with the moments that set your demand charge."
      actions={
        <>
          {canEdit ? <BillSettings config={config} revision={revision} /> : null}
          <PrintButton />
        </>
      }
    />
  );
  if (!b)
    return (
      <>
        {header}
        <Panel>
          <EmptyState
            title="No meter readings yet"
            action={
              <Link href="/meters" className="text-[15px] font-medium underline underline-offset-4">
                Import meter data
              </Link>
            }
          >
            The bill is worked out from meter readings. Import a month to see it.
          </EmptyState>
        </Panel>
      </>
    );

  const advice = await contractAdvice(db, actor, months, b);
  const full = b.fullMonth ?? b.bill;
  const usage = b.fullMonth ? { ...b.usage, kwh: (b.usage.kwh * b.daysInMonth) / b.coveredDays, kvah: (b.usage.kvah * b.daysInMonth) / b.coveredDays, zoneKvah: b.usage.zoneKvah.map((z) => (z * b.daysInMonth) / b.coveredDays) } : b.usage;
  const c = b.config;
  const md = b.usage.mdKva;
  const level = b.dailyPeaks.length > 2 && Math.min(...b.dailyPeaks.map((d) => d.kva)) > 0.98 * md;
  const top = Math.max(c.contractKva, md) * 1.08;
  const actual = b.actual ? b.actual.totalPaise / 100 : null;
  const over = md > c.contractKva;
  const belowFloor = md < full.floorKva;
  const name = monthLabel(b.month);

  return (
    <>
      {header}
      <nav aria-label="Month" className="no-print mb-4 flex flex-wrap gap-2">
        {months.slice(0, 13).map((m) => (
          <Link key={m} href={`/bill?month=${m}`} aria-current={m === b.month ? "page" : undefined} className={`rounded-control border px-3 py-2 text-[15px] ${m === b.month ? "border-ink bg-ink font-semibold text-surface-solid" : "border-line-strong bg-surface-2 text-ink-2 hover:bg-surface-3"}`}>
            {monthLabel(m)}
          </Link>
        ))}
      </nav>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
        <Panel>
          <PanelHeader
            title={b.fullMonth ? `${name}, if the rest of the month runs the same` : name}
            subtitle={b.fullMonth ? `Meter readings cover ${b.coveredDays} of ${b.daysInMonth} days. The estimate stretches them to the whole month.` : `${b.workingDays} production days.`}
            actions={<Evidence label={b.evidence === "SIMULATED" ? "SIMULATED" : "MODELLED"} />}
          />
          <PanelBody>
            <p className="num text-[40px] font-semibold leading-tight" data-testid="bill-total">
              {inrRupees(full.total)}
            </p>
            <p className="num text-[15px] text-ink-2">
              {fmt(usage.kwh)} kWh at {inrRupees(full.perKwh, 2)} each, all charges included. Load factor {fmt(full.loadFactorPct, 1)}%.
            </p>
            <Table flush className="mt-5">
              <thead>
                <tr>
                  <Th>Line</Th>
                  {b.fullMonth ? <Th align="right">So far</Th> : null}
                  <Th align="right">{b.fullMonth ? "Full month" : "Amount"}</Th>
                </tr>
              </thead>
              <tbody>
                {full.lines.map((l) => (
                  <tr key={l.id} className={l.id === "demand" ? "bg-surface-3" : undefined}>
                    <Td className={l.id === "demand" ? "whitespace-normal border-l-[4px] border-l-pen !pl-3" : "whitespace-normal"}>
                      <span className="font-medium">{l.label}</span>
                      <span className="block text-[14px] text-ink-3">{l.how}</span>
                    </Td>
                    {b.fullMonth ? <Td align="right">{inrRupees(b.bill.lines.find((x) => x.id === l.id)?.amount ?? 0)}</Td> : null}
                    <Td align="right">{inrRupees(l.amount)}</Td>
                  </tr>
                ))}
                <tr>
                  <Td className="font-semibold">Total</Td>
                  {b.fullMonth ? (
                    <Td align="right" className="font-semibold">
                      {inrRupees(b.bill.total)}
                    </Td>
                  ) : null}
                  <Td align="right" className="font-semibold">
                    {inrRupees(full.total)}
                  </Td>
                </tr>
              </tbody>
            </Table>
            <p className="mt-4 text-[14px] text-ink-3">Rates: {c.source}</p>
            <p className="mt-1 text-[14px] text-ink-3">
              The furnace is metered. The rest of the plant is an assumption: {fmt(c.otherKva)} kVA from {hhmm(c.otherFromMin)} to {hhmm(c.otherToMin)} on production days. Kilovolt-amperes are worked out at a power factor of {c.powerFactor}.
            </p>
          </PanelBody>
        </Panel>

        <div className="flex min-w-0 flex-col gap-4">
          <Panel>
            <PanelHeader title="Highest demand" subtitle={`The highest ${c.windowMin}-minute average of the month sets the demand charge.`} />
            <PanelBody>
              <p className="num text-[30px] font-semibold leading-tight">
                {fmt(md)} kVA
                <span className="ml-2 text-[16px] font-normal text-ink-3">of {fmt(c.contractKva)} contracted</span>
              </p>
              <div className="relative mt-4 h-4 rounded-sm bg-surface-3" role="img" aria-label={`Highest demand ${fmt(md)} kVA, lowest billed demand ${fmt(full.floorKva)} kVA, contract ${fmt(c.contractKva)} kVA`}>
                <span className="absolute inset-y-0 left-0 rounded-sm" style={{ width: `${(100 * md) / top}%`, background: over ? "var(--red)" : "var(--blue)" }} />
                <span className="absolute -inset-y-1 border-l-2 border-ink" style={{ left: `${(100 * full.floorKva) / top}%` }} />
                <span className="absolute -inset-y-1 border-l-2 border-ink" style={{ left: `${(100 * c.contractKva) / top}%` }} />
              </div>
              <p className="num mt-2 text-[14px] text-ink-3">
                Marks: lowest billed demand {fmt(full.floorKva)} kVA, contract {fmt(c.contractKva)} kVA.
              </p>
              <p className="mt-4 text-[15px]">
                {over
                  ? `You went ${fmt(md - c.contractKva)} kVA over contract. Every kVA above it costs ${inrRupees(full.nextKva)} this month.`
                  : belowFloor
                    ? `Your peak is under the minimum of ${fmt(full.floorKva)} kVA that you pay for anyway. Cutting it further saves nothing at this contract.`
                    : `One kVA less at the peak would save ${inrRupees(full.nextKva)} this month, down to ${fmt(full.floorKva)} kVA. Below that you pay the minimum.`}
              </p>
              {advice ? (
                <p className="mt-3 text-[15px]" data-testid="contract-advice">
                  {advice.yearlySaving < 1000
                    ? `Your contract of ${fmt(c.contractKva)} kVA suits the ${advice.months} month${advice.months === 1 ? "" : "s"} on record.`
                    : `On the ${advice.months} month${advice.months === 1 ? "" : "s"} on record, a contract of ${fmt(advice.contractKva)} kVA would have cost least: about ${inrRupees(advice.yearlySaving)} less a year.`}
                  {advice.months < 12 ? " Look at a full year before asking the utility to change it." : ""}
                </p>
              ) : null}
            </PanelBody>
          </Panel>
          <Panel className="no-print">
            <PanelHeader title="The bill that arrived" subtitle={actual === null ? "Enter it to see how close this calculation is." : undefined} />
            <PanelBody className="flex flex-col gap-4">
              {actual !== null && b.actual ? (
                <dl className="grid grid-cols-2 gap-x-6 gap-y-2 text-[15px]">
                  <dt className="text-ink-3">Received</dt>
                  <dd className="num text-right font-semibold">{inrRupees(actual)}</dd>
                  <dt className="text-ink-3">Calculated</dt>
                  <dd className="num text-right">{inrRupees(full.total)}</dd>
                  <dt className="text-ink-3">Difference</dt>
                  <dd className="num text-right" data-testid="bill-variance">
                    {inrRupees(actual - full.total)} ({pct((100 * (actual - full.total)) / full.total)})
                  </dd>
                  {b.actual.maxDemandKva !== null ? (
                    <>
                      <dt className="text-ink-3">Demand on the bill</dt>
                      <dd className="num text-right">
                        {fmt(b.actual.maxDemandKva)} kVA against {fmt(md)}
                      </dd>
                    </>
                  ) : null}
                </dl>
              ) : null}
              {actual !== null && Math.abs(actual - full.total) / full.total > 0.05 ? <p className="text-[14.5px] text-ink-2">More than 5% apart. Check the other plant load first, then the power factor and fuel charge.</p> : null}
              {canEdit ? <ActualBillForm key={`${b.month}-${b.actual?.updatedAt ?? 0}`} month={b.month} initial={b.actual ? { total: b.actual.totalPaise / 100, kwh: b.actual.kwh, maxDemandKva: b.actual.maxDemandKva, note: b.actual.note } : null} /> : <p className="text-[14.5px] text-ink-3">Owners and analysts can enter bills.</p>}
            </PanelBody>
          </Panel>
        </div>

        <Panel className="no-print xl:col-span-2">
          <PanelHeader title="What would change it?" subtitle="Move a slider. Production stays the same." />
          <PanelBody>
            <BillWhatIf key={`${b.month}-${revision}`} config={c} usage={usage} monthName={name} />
          </PanelBody>
        </Panel>

        <Panel className="xl:col-span-2">
          <PanelHeader title="When the peaks happened" subtitle="The ten highest separate windows, and the heats running in each." />
          <PanelBody className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
            <div>
              <div className="relative flex h-44 items-end gap-[3px] border-b border-line-strong" role="img" aria-label={`Highest demand on each production day, from ${fmt(Math.min(...b.dailyPeaks.map((d) => d.kva)))} to ${fmt(md)} kVA`}>
                {b.dailyPeaks.map((d) => (
                  <span key={d.day} title={`${dayShort(d.day)}: ${fmt(d.kva)} kVA`} className="min-w-0 flex-1 rounded-t-sm" style={{ height: `${(100 * d.kva) / top}%`, background: !level && d.kva >= md - 0.01 ? "var(--ink)" : "#7ba0c4" }} />
                ))}
                <span className="absolute inset-x-0 border-t border-dashed border-ink" style={{ bottom: `${(100 * c.contractKva) / top}%` }} />
              </div>
              {b.dailyPeaks.length ? (
                <p className="num mt-2 flex justify-between text-[13px] text-ink-3">
                  <span>{dayShort(b.dailyPeaks[0].day)}</span>
                  <span>{dayShort(b.dailyPeaks.at(-1)!.day)}</span>
                </p>
              ) : null}
              <p className="mt-1 text-[14px] text-ink-3">Highest demand each day. The dashed line is the contract. {level ? "" : "The highest day is darkest."}</p>
              {level ? <p className="mt-3 text-[15px]">Every day peaks at about the same level, because one furnace at full power sets it. Moving heats around will not lower this charge. Lower melting power or less other load at the same time would.</p> : null}
            </div>
            <Table flush>
              <thead>
                <tr>
                  <Th>Day</Th>
                  <Th>Window</Th>
                  <Th align="right">kVA</Th>
                  <Th>Heats</Th>
                </tr>
              </thead>
              <tbody>
                {b.peaks.map((p) => (
                  <tr key={`${p.day}-${p.startMin}`}>
                    <Td>{dayShort(p.day)}</Td>
                    <Td className="num">
                      {hhmm(p.startMin)}–{hhmm(p.startMin + c.windowMin)}
                    </Td>
                    <Td align="right">{fmt(p.kva)}</Td>
                    <Td>
                      {p.heats.length
                        ? p.heats.map((h, i) => (
                            <span key={h.id}>
                              {i ? ", " : ""}
                              <Link href={`/heats/${h.id}`} className="underline underline-offset-4">
                                {heatName(h.heatNo)}
                              </Link>
                            </span>
                          ))
                        : "None"}
                    </Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </PanelBody>
        </Panel>
      </div>
    </>
  );
}
