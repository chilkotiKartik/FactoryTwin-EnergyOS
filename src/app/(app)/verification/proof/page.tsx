import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { requireActor } from "@/server/auth/session-next";
import { AppError } from "@/server/errors";
import { can } from "@/server/permissions";
import { availableDays } from "@/server/services/analytics";
import { getStudy, listStudies, type StudyResult } from "@/server/services/studies";
import { DRIVER_LABEL } from "@/domain/savings-model";
import { addDays, isIsoDate } from "@/domain/time";
import { LineBox, niceTicks } from "@/components/charts/line-box";
import { AdjustmentForm, IssueStudyButton, RemoveAdjustment, SimulateTrialButton, StudyForm } from "@/components/verification/study-forms";
import { PrintButton } from "@/components/verification/actions";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Badge, Evidence } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { Table, Td, Th } from "@/components/ui/table";
import { dayShort, fmt, localTime, pct, signed } from "@/lib/format";

export const metadata: Metadata = { title: "Savings proof" };

const VERDICT = {
  PROVEN: { label: "Saving proven", tone: "teal" },
  NOT_PROVEN: { label: "Not proven", tone: "amber" },
  WORSE: { label: "Used more energy", tone: "red" },
} as const;

export default async function ProofPage(props: PageProps<"/verification/proof">) {
  const sp = await props.searchParams;
  const actor = await requireActor();
  const db = getDb();
  const [studies, days] = await Promise.all([listStudies(db, actor), availableDays(db, actor)]);
  const pickNew = typeof sp.from === "string" && isIsoDate(sp.from) && typeof sp.to === "string" && isIsoDate(sp.to) ? { from: sp.from, to: sp.to } : null;
  const id = typeof sp.study === "string" ? sp.study : pickNew ? null : (studies[0]?.id ?? null);
  let detail: Awaited<ReturnType<typeof getStudy>> | null = null;
  if (id)
    try {
      detail = await getStudy(db, actor, id);
    } catch (e) {
      if (!(e instanceof AppError)) throw e;
    }
  const canCreate = can(actor.role, "verification.create");
  const asc = [...days].reverse();
  const mid = asc[Math.max(0, Math.min(asc.length - 1, Math.floor((asc.length * 2) / 3) - 1))];
  const initial = asc.length
    ? pickNew
      ? { baselineFrom: asc[0], baselineTo: [...asc].reverse().find((d) => d < pickNew.from) ?? asc[0], reportingFrom: pickNew.from, reportingTo: pickNew.to }
      : { baselineFrom: asc[0], baselineTo: mid, reportingFrom: addDays(mid, 1), reportingTo: asc.at(-1)! }
    : null;

  return (
    <>
      <PageHeader
        title="Savings proof"
        crumbs={[{ label: actor.factory.name }, { label: "Verification", href: "/verification" }, { label: "Savings proof" }]}
        description="Did a change really save energy, or was it a lighter week? This compares many days, allows for output, and says when the answer is unclear."
        actions={detail ? <PrintButton /> : null}
      />
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
        <div className="flex min-w-0 flex-col gap-4">{detail ? <Study d={detail} actorId={actor.userId} canCreate={canCreate} canIssue={can(actor.role, "savings.issue")} tz={actor.factory.timeZone} latest={days[0] ?? ""} /> : <Panel>{<EmptyState title={pickNew ? "The new days are ready" : "No study open"}>{canCreate ? "Fill in the form to compare a period before a change with one after it." : "Owners, supervisors and analysts can start one."}</EmptyState>}</Panel>}</div>
        <div className="no-print flex min-w-0 flex-col gap-4">
          {studies.length ? (
            <Panel>
              <PanelHeader title="Studies" />
              <PanelBody>
                <ul>
                  {studies.map((s) => (
                    <li key={s.id} className="border-b border-line last:border-0">
                      <Link href={`/verification/proof?study=${s.id}`} aria-current={s.id === detail?.study.id ? "page" : undefined} className={`block py-2.5 text-[15px] hover:underline ${s.id === detail?.study.id ? "font-semibold" : ""}`}>
                        {s.title}
                        <span className="block text-[14px] font-normal text-ink-3">
                          {dayShort(s.reportingFrom)} to {dayShort(s.reportingTo)}. {s.issuedAt ? "Signed" : "Open"}
                        </span>
                      </Link>
                    </li>
                  ))}
                </ul>
              </PanelBody>
            </Panel>
          ) : null}
          {canCreate && initial ? (
            <Panel id="new">
              <PanelHeader title="New study" subtitle="Needs at least 10 production days before the change. Twenty is better." />
              <PanelBody>
                <StudyForm key={JSON.stringify(initial)} initial={initial} />
              </PanelBody>
            </Panel>
          ) : null}
          {actor.factory.isSimulation && can(actor.role, "outcome.record") && days.length ? (
            <Panel>
              <PanelHeader title="Try it with a change" />
              <PanelBody className="flex flex-col gap-3 text-[15px]">
                <p>Adds ten made-up production days after the plan, in which each heat starts just in time for its mould. Then create a study to see whether the saving can be proven.</p>
                <p className="text-[14px] text-ink-3">The dashboard will move to the new days. Loading a demo scenario removes them.</p>
                <div>
                  <SimulateTrialButton />
                </div>
              </PanelBody>
            </Panel>
          ) : null}
        </div>
      </div>
    </>
  );
}

function Study({ d, actorId, canCreate, canIssue, tz, latest }: { d: Awaited<ReturnType<typeof getStudy>>; actorId: string; canCreate: boolean; canIssue: boolean; tz: string; latest: string }) {
  const { study: s, adjustments, result, plannedAhead } = d;
  const open = !s.issuedAt;
  const head = (
    <PanelHeader
      title={s.title}
      subtitle={s.measure}
      actions={
        <>
          {!("error" in result) && result.savings ? <Badge tone={VERDICT[result.savings.verdict].tone}>{VERDICT[result.savings.verdict].label}</Badge> : null}
          {!("error" in result) ? <Evidence label={result.evidence} /> : null}
        </>
      }
    />
  );
  const periods = (
    <p className="num text-[14.5px] text-ink-3">
      Before: {dayShort(s.baselineFrom)} to {dayShort(s.baselineTo)}. After: {dayShort(s.reportingFrom)} to {dayShort(s.reportingTo)}. Created by {s.createdByName}, {localTime(s.createdAt, tz, true)}.
    </p>
  );
  if ("error" in result || !result.savings)
    return (
      <Panel>
        {head}
        <PanelBody className="flex flex-col gap-3">
          <p className="text-[15.5px]">{"error" in result ? result.error : "No production days in the results period yet. This page fills in as they are logged."}</p>
          {periods}
        </PanelBody>
      </Panel>
    );
  const r = result as StudyResult & { savings: NonNullable<StudyResult["savings"]> };
  const v = r.savings;
  const m = r.model;
  const ys = v.days.flatMap((x) => [x.kwh, x.predictedKwh]);
  const ticks = niceTicks(Math.min(...ys), Math.max(...ys));
  const n = v.days.length;
  const sentence =
    v.verdict === "PROVEN"
      ? `The plant used ${fmt(v.savingKwh)} kWh less than it would have, ${fmt(v.savingPct, 1)}% of its energy. All five checks pass.`
      : v.verdict === "WORSE"
        ? `The plant used ${fmt(-v.savingKwh)} kWh more than expected, and the whole range is a loss.`
        : v.savingKwh > 0
          ? `The best estimate is ${fmt(v.savingKwh)} kWh less, but at least one check fails. Do not report it as a saving.`
          : `The best estimate is ${fmt(-v.savingKwh)} kWh more, but it could be chance. There is no saving to report.`;
  const short = r.daysNeeded !== null && r.daysNeeded > n ? r.daysNeeded : null;
  return (
    <>
      <Panel>
        {head}
        <PanelBody className="flex flex-col gap-5">
          <div>
            <p className="num text-[36px] font-semibold leading-tight" data-testid="study-saving">
              {signed(v.savingKwh)} kWh
            </p>
            <p className="num text-[15px] text-ink-2">
              saved over {n} days. 90% range: {signed(v.low90Kwh)} to {signed(v.high90Kwh)} kWh.
            </p>
          </div>
          <p className="max-w-[65ch] text-[16px]" data-testid="study-sentence">
            {sentence}
            {short && v.verdict === "NOT_PROVEN" && v.savingKwh > 0 ? ` If the days keep running like this, about ${short} production days in total would settle it.` : ""}
          </p>
          <LineBox
            label={`Energy each day after the change: ${fmt(v.actualKwh)} kWh used against ${fmt(v.predictedKwh)} kWh expected`}
            unit="kWh a day"
            series={[
              { name: "Expected without the change", color: "var(--ink-3)", dashed: true, points: v.days.map((x, i) => ({ x: i, y: x.predictedKwh })) },
              { name: "Used", color: "var(--blue)", dots: true, points: v.days.map((x, i) => ({ x: i, y: x.kwh, title: `${dayShort(x.day)}: ${fmt(x.kwh)} kWh used, ${fmt(x.predictedKwh)} expected` })) },
            ]}
            x={{ min: 0, max: Math.max(1, n - 1), ticks: n > 1 ? [{ at: 0, label: dayShort(v.days[0].day) }, { at: n - 1, label: dayShort(v.days[n - 1].day) }] : [{ at: 0, label: dayShort(v.days[0].day) }] }}
            y={{ min: ticks[0], max: ticks.at(-1)!, ticks }}
          />
          {periods}
          {s.issuedAt ? (
            <p className="text-[15px] font-medium">
              Checked and signed by {s.issuedByName}, {localTime(s.issuedAt, tz, true)}. These figures are frozen.
            </p>
          ) : canIssue && s.createdBy !== actorId ? (
            latest >= s.reportingTo ? (
              <div>
                <IssueStudyButton id={s.id} />
              </div>
            ) : (
              <p className="text-[14.5px] text-ink-3">It can be signed once the results period has ended.</p>
            )
          ) : (
            <p className="text-[14.5px] text-ink-3">Not signed. An owner or supervisor other than {s.createdBy === actorId ? "you" : s.createdByName} has to check it.</p>
          )}
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="Can you trust it?" />
        <PanelBody>
          <ul data-testid="study-checks">
            {[...v.checks, { id: "ahead", label: "Method fixed before the results began", pass: plannedAhead, detail: plannedAhead ? "The dates and method were set before the first result day." : "This study was set up after the results were known. It is useful, but weaker evidence." }].map((c) => (
              <li key={c.id} className="grid gap-x-5 border-b border-line py-2.5 text-[15px] last:border-0 sm:grid-cols-[84px_260px_minmax(0,1fr)]">
                <span className={c.pass ? "font-semibold text-teal" : "font-semibold text-amber"}>{c.pass ? "Yes" : c.id === "ahead" ? "No, noted" : "No"}</span>
                <span className="font-medium">{c.label}</span>
                <span className="text-ink-2">{c.detail}</span>
              </li>
            ))}
          </ul>
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="Unusual events" subtitle="Energy used after the change for something unrelated to it. Each one is listed, never blended in." />
        <PanelBody className="flex flex-col gap-4">
          {adjustments.length ? (
            <ul>
              {adjustments.map((a) => (
                <li key={a.id} className="flex items-center justify-between gap-4 border-b border-line py-2 text-[15px]">
                  <span className="min-w-0">
                    <span className="num font-medium">
                      {dayShort(a.day)}, {signed(a.kwh)} kWh
                    </span>
                    <span className="block text-[14.5px] text-ink-2">
                      {a.reason} Added by {a.createdByName}.
                    </span>
                  </span>
                  {open && canCreate ? <RemoveAdjustment id={a.id} label={`adjustment on ${dayShort(a.day)}`} /> : null}
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-[15px] text-ink-3">None.</p>
          )}
          {open && canCreate ? (
            <div className="no-print">
              <AdjustmentForm studyId={s.id} min={s.reportingFrom} max={s.reportingTo} />
            </div>
          ) : null}
        </PanelBody>
      </Panel>
      <Panel>
        <PanelHeader title="How it was worked out" />
        <PanelBody className="flex flex-col gap-4">
          <p className="num text-[15px]" data-testid="study-equation">
            Expected kWh a day = {fmt(m.coefficients[0])}
            {m.drivers.map((k, i) => ` ${m.coefficients[i + 1] < 0 ? "−" : "+"} ${fmt(Math.abs(m.coefficients[i + 1]), 1)} × ${DRIVER_LABEL[k].toLowerCase()}`).join("")}
          </p>
          <p className="text-[14.5px] text-ink-3">
            Fitted on {m.n} production days{m.r2 !== null ? `, R² ${fmt(m.r2, 2)}` : ""}, typical error {fmt(m.cvRmsePct, 1)}% of a day.
            {m.dropped.length ? ` Left out because it never changed: ${m.dropped.map((k) => DRIVER_LABEL[k].toLowerCase()).join(", ")}.` : ""} The approach follows the idea of IPMVP Option B, metering the whole furnace. It is not a certified measurement.
          </p>
          <Table flush>
            <thead>
              <tr>
                <Th>Day</Th>
                <Th align="right">Poured</Th>
                <Th align="right">Expected</Th>
                <Th align="right">Used</Th>
                <Th align="right">Saved</Th>
                <Th align="right">Running total</Th>
              </tr>
            </thead>
            <tbody>
              {v.days.map((x) => (
                <tr key={x.day}>
                  <Td>{dayShort(x.day)}</Td>
                  <Td align="right">{fmt(x.tonnes, 2)} t</Td>
                  <Td align="right">{fmt(x.predictedKwh)}</Td>
                  <Td align="right">{fmt(x.kwh)}</Td>
                  <Td align="right">
                    {signed(x.savingKwh)} ({pct((100 * x.savingKwh) / x.predictedKwh, 1)})
                  </Td>
                  <Td align="right">{signed(x.cumulativeKwh)}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
        </PanelBody>
      </Panel>
    </>
  );
}
