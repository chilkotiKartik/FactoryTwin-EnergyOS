import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { requireActor } from "@/server/auth/session-next";
import { AppError } from "@/server/errors";
import { getBillConfig, monthBill } from "@/server/services/bills";
import { buildInput, latestRun } from "@/server/services/optimization";
import { getPlan } from "@/server/services/plans";
import { computeBill } from "@/domain/bill";
import { currentPracticeStarts, type OptimizerInput, type OptimizerResult } from "@/domain/optimizer";
import { bufferedStarts, replay, scheduleDemand, stressTest, type StressRow } from "@/domain/stress";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Badge, Evidence } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { Table, Td, Th } from "@/components/ui/table";
import { dayLabel, fmt, heatName, hhmm, inr, inrRupees } from "@/lib/format";

export const metadata: Metadata = { title: "Schedule stress test" };

const extra = (p: number) => (Math.abs(p) < 50 ? "No change" : `${p > 0 ? "+" : "−"}${inr(Math.abs(p))}`);

function Rows({ rows }: { rows: StressRow[] }) {
  return (
    <Table flush>
      <thead>
        <tr>
          <Th>If</Th>
          <Th align="right">Extra cost</Th>
          <Th>Rules</Th>
          <Th align="right">Holding</Th>
          <Th align="right">Longest wait</Th>
          <Th align="right">Last tap</Th>
        </tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <Td className="font-medium">{r.label}</Td>
            <Td align="right">{extra(r.extraPaise)}</Td>
            <Td className="whitespace-normal">{r.broken.length ? <span className="text-red">Breaks: {r.broken.join(", ")}</span> : "All kept"}</Td>
            <Td align="right">{fmt(r.holdMinutes)} min</Td>
            <Td align="right">{fmt(r.longestHold)} min</Td>
            <Td align="right">{hhmm(r.lastTapMin)}</Td>
          </tr>
        ))}
      </tbody>
    </Table>
  );
}

export default async function StressPage(props: PageProps<"/optimizer/stress">) {
  const sp = await props.searchParams;
  const actor = await requireActor();
  const db = getDb();
  const detail = await getPlan(db, actor, typeof sp.plan === "string" ? sp.plan : null);
  let input: OptimizerInput | null = null;
  let hash = "";
  let problem = detail ? "" : "Make a production plan first, then come back.";
  if (detail)
    try {
      const b = await buildInput(db, actor, detail.plan.id);
      input = b.input;
      hash = b.hash;
      if (!input.heats.length) problem = "This plan has no heats.";
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
      problem = e.message;
    }
  const crumbs = [{ label: actor.factory.name }, { label: "Schedule", href: detail ? `/optimizer?plan=${detail.plan.id}` : "/optimizer" }, { label: "Stress test" }];
  if (!detail || !input || problem)
    return (
      <>
        <PageHeader title="Schedule stress test" crumbs={crumbs} />
        <Panel>
          <EmptyState title="Nothing to test yet">{problem}</EmptyState>
        </Panel>
      </>
    );

  const run = await latestRun(db, actor, detail.plan.id);
  const rec = run && run.inputHash === hash ? (run.result as unknown as OptimizerResult).recommended?.items.map((i) => i.startMin) : undefined;
  const starts = rec ?? currentPracticeStarts(input);
  const s = stressTest(input, starts);
  const n = input.heats.length;
  const worst = [...s.oneLate].map((r) => ({ ...r, label: heatName(r.label) })).sort((a, b) => b.broken.length - a.broken.length || b.extraPaise - a.extraPaise).slice(0, 5);

  // Plans with slack: what the insurance costs if all goes well, and what it saves if moulds slip by 20 minutes.
  const LATE = 20;
  const late = Array<number>(n).fill(LATE);
  const zero = Array<number>(n).fill(0);
  const options = [
    { buffer: 0, starts },
    ...(rec ? [10, 20, 30].map((buffer) => ({ buffer, starts: bufferedStarts(input, buffer) })) : []),
  ].map((o) => ({ buffer: o.buffer, on: o.starts ? replay(input, o.starts, zero) : null, off: o.starts ? replay(input, o.starts, late) : null }));

  const { value: config } = await getBillConfig(db, actor);
  const month = await monthBill(db, actor, detail.plan.planDate.slice(0, 7), config);
  const demand = scheduleDemand(input, s.onTime, config, detail.plan.planDate)[0];
  const monthPeak = month?.usage.mdKva ?? 0;
  const base = month?.usage ?? { month: detail.plan.planDate.slice(0, 7), kwh: 0, kvah: 0, zoneKvah: config.zones.map(() => 0), mdKva: 0 };
  const peakCost = demand ? computeBill(config, { ...base, mdKva: Math.max(monthPeak, demand.kva) }).total - computeBill(config, base).total : 0;

  return (
    <>
      <PageHeader title="Schedule stress test" crumbs={crumbs} description={`${dayLabel(detail.plan.planDate)}. Moulds rarely come exactly on time. This replays the ${rec ? "recommended" : "current-practice"} schedule with late moulds before anyone approves it.`} actions={<Evidence label="MODELLED" />} />
      {!rec ? (
        <p className="mb-4 text-[15px] text-ink-2">
          {run ? "The plan has changed since the last run, so this tests current practice. " : "No recommended schedule yet, so this tests current practice. "}
          <Link href={`/optimizer?plan=${detail.plan.id}`} className="underline underline-offset-4">
            Run the optimiser
          </Link>{" "}
          to test its schedule.
        </p>
      ) : null}
      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1fr)]">
        <Panel>
          <PanelHeader title="If every mould is late" subtitle={`On time, this schedule costs ${inr(s.onTime.totals.costPaise)} and holds metal for ${fmt(s.onTime.totals.holdMinutes)} minutes.`} />
          <PanelBody>
            <p className="mb-5 text-[17px] font-medium" data-testid="tolerance">
              {!s.onTime.feasible ? "This schedule already breaks a rule with moulds on time." : s.tolerance >= 120 ? "Every mould can be two hours late and all rules still hold." : s.tolerance === 0 ? "There is no room for late moulds. One minute on every mould breaks a rule." : `Every mould can be ${s.tolerance} minutes late before a rule breaks.`}
            </p>
            <Rows rows={s.allLate} />
            <p className="mt-4 text-[14px] text-ink-3">Planned start times are kept. A heat starts later only when the furnace is still busy with the one before.</p>
          </PanelBody>
        </Panel>
        <Panel>
          <PanelHeader title="Demand this day" subtitle="The schedule's highest half-hour or quarter-hour, with the rest of the plant added." />
          <PanelBody>
            {demand ? (
              <>
                <p className="num text-[34px] font-semibold leading-tight">{fmt(demand.kva)} kVA</p>
                <p className="num text-[15px] text-ink-2">
                  {hhmm(demand.startMin)}–{hhmm(demand.startMin + config.windowMin)}
                </p>
                <p className="mt-4 text-[15.5px]">
                  {demand.kva > config.contractKva ? `That is ${fmt(demand.kva - config.contractKva)} kVA over your contract of ${fmt(config.contractKva)}. ` : `Your contract is ${fmt(config.contractKva)} kVA. `}
                  {!month ? "There is no metered month to compare with yet." : peakCost >= 1 ? `It would raise the month's peak from ${fmt(monthPeak)} kVA and add ${inrRupees(peakCost)} to the bill.` : `It adds nothing to the demand charge: the month has already reached ${fmt(monthPeak)} kVA.`}
                </p>
                <Link href={`/bill?month=${detail.plan.planDate.slice(0, 7)}`} className="mt-4 inline-block text-[15px] underline underline-offset-4">
                  See the bill
                </Link>
              </>
            ) : null}
          </PanelBody>
        </Panel>
        {rec ? (
          <Panel className="xl:col-span-2">
            <PanelHeader title="Would some slack help?" subtitle={`The same heats, planned as if moulds came later. Then both versions face moulds ${LATE} minutes late.`} />
            <PanelBody>
              <Table flush>
                <thead>
                  <tr>
                    <Th>Plan</Th>
                    <Th align="right">Cost, moulds on time</Th>
                    <Th align="right">Cost, {LATE} min late</Th>
                    <Th align="right">Holding when late</Th>
                    <Th>Rules when late</Th>
                  </tr>
                </thead>
                <tbody>
                  {options.map((o) => (
                    <tr key={o.buffer}>
                      <Td className="font-medium">{o.buffer ? `${o.buffer} min of slack` : "Recommended, no slack"}</Td>
                      {o.on && o.off ? (
                        <>
                          <Td align="right">{inr(o.on.totals.costPaise)}</Td>
                          <Td align="right">{inr(o.off.totals.costPaise)}</Td>
                          <Td align="right">{fmt(o.off.totals.holdMinutes)} min</Td>
                          <Td>{o.off.feasible ? <Badge tone="teal">All kept</Badge> : <Badge tone="red">{`Breaks ${o.off.checks.filter((c) => c.status === "FAIL").length}`}</Badge>}</Td>
                        </>
                      ) : (
                        <>
                          <Td align="right">No schedule fits</Td>
                          <Td />
                          <Td />
                          <Td />
                        </>
                      )}
                    </tr>
                  ))}
                </tbody>
              </Table>
              <p className="mt-4 text-[14px] text-ink-3">To use slack, move the mould-ready times in the plan by that much and run the optimiser again. A supervisor still has to approve the result.</p>
            </PanelBody>
          </Panel>
        ) : null}
        <Panel className="xl:col-span-2">
          <PanelHeader title="Moulds that matter most" subtitle="One mould 30 minutes late, the rest on time. Look after these first." />
          <PanelBody>{worst.length ? <Rows rows={worst} /> : <p className="text-[15px] text-ink-3">No heat in this plan has a mould-ready time.</p>}</PanelBody>
        </Panel>
      </div>
    </>
  );
}
