import type { Metadata } from "next";
import Link from "next/link";
import { asc, and, eq } from "drizzle-orm";
import { requestNow } from "@/lib/clock";
import { getDb } from "@/db/client";
import { heats as heatsT } from "@/db/schema";
import { requireActor } from "@/server/auth/session-next";
import { can } from "@/server/permissions";
import { availableDays } from "@/server/services/analytics";
import { listDelays, listHandovers, shiftOf, shiftSnapshot, unexplainedTime, type ShiftSnapshot } from "@/server/services/shifts";
import { DELAY_CODES, DELAY_PHASES, delayPareto, HANDOVER_ITEMS, SHIFTS, type DelayCode, type ShiftId } from "@/domain/delays";
import { addDays, isIsoDate } from "@/domain/time";
import { AcceptHandover, AddDelay, ExplainWait, HandoverForm, RemoveDelay } from "@/components/shift/shift-forms";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Badge, Evidence } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input, Select } from "@/components/ui/field";
import { Table, Td, Th } from "@/components/ui/table";
import { dayLong, dayShort, fmt, heatName, inr, localTime, plain } from "@/lib/format";

export const metadata: Metadata = { title: "Shift log" };

const RANGES = [7, 30, 90];

export default async function ShiftPage(props: PageProps<"/shift">) {
  const sp = await props.searchParams;
  const actor = await requireActor();
  const db = getDb();
  const tz = actor.factory.timeZone;
  const days = await availableDays(db, actor);
  const now = shiftOf(requestNow(), tz);
  const day = typeof sp.day === "string" && isIsoDate(sp.day) ? sp.day : actor.factory.isSimulation && days[0] ? days[0] : now.day;
  const shift: ShiftId = SHIFTS.some((s) => s.id === sp.shift) ? (sp.shift as ShiftId) : actor.factory.isSimulation ? "A" : now.shift;
  const range = RANGES.includes(Number(sp.range)) ? Number(sp.range) : 30;
  const from = addDays(day, -(range - 1));
  const canWrite = can(actor.role, "heat.write");
  const [lost, period, handovers, snap, hs] = await Promise.all([
    unexplainedTime(db, actor, day),
    listDelays(db, actor, from, day),
    listHandovers(db, actor),
    shiftSnapshot(db, actor, day, shift),
    db.select({ id: heatsT.id, heatNo: heatsT.heatNo, startAt: heatsT.startAt }).from(heatsT).where(and(eq(heatsT.factoryId, actor.factory.id), eq(heatsT.dayDate, day))).orderBy(asc(heatsT.startAt)),
  ]);
  const today = period.filter((d) => d.d.dayDate === day);
  const pareto = delayPareto(period.map(({ d }) => ({ code: d.code as DelayCode, minutes: d.minutes, kwh: d.kwh })));
  const cost = new Map<string, number>();
  for (const { d } of period) cost.set(d.code, (cost.get(d.code) ?? 0) + d.costPaise);
  const totalMin = pareto.reduce((s, r) => s + r.minutes, 0);
  const totalCost = [...cost.values()].reduce((a, b) => a + b, 0);
  const vital = pareto.filter((r) => r.vital);
  const name = SHIFTS.find((s) => s.id === shift)!.name;
  const signed = handovers.find((h) => h.dayDate === day && h.shift === shift);
  const waiting = handovers.filter((h) => !h.acceptedAt && h !== signed);
  const notes = {
    metal: snap.heatRunning ? `${heatName(snap.heatRunning)} runs past the end of this shift.` : "",
    moulds: snap.unexplainedMinutes ? `${snap.unexplainedMinutes} minutes of waiting on this shift have no reason yet.` : "",
    lining: snap.liningState && snap.liningState !== "ON_TRACK" ? `The lining page says: ${snap.liningState === "PLAN_RELINE" ? "plan the reline" : snap.liningState === "STOP_AND_INSPECT" ? "stop and inspect" : "no estimate available"}.` : "",
  };

  // The day down the page: every wait at the hour it began, with its reason or a place to give one.
  const entries = [
    ...lost.map((w) => {
      const t = `${heatName(w.heatNo)}, ${localTime(w.startAt, tz)}`;
      return {
        at: w.startAt,
        node: (
          <div key={`${w.heatId}-${w.phase}`} data-open className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line py-2.5 pl-4 last:border-0">
            <span className="min-w-0">
              <span className="block font-semibold">
                {w.minutes} min, {t}
              </span>
              <span className="block text-[15px] text-ink-2">
                {w.phase === "LIQUID_WAITING" ? `Liquid metal waiting, ${fmt(w.kwh)} kWh` : "Furnace empty, no holding energy"}
                {w.suggested ? ". The mould was ready late." : ""}
              </span>
            </span>
            {canWrite ? <ExplainWait wait={w} title={t} /> : <span className="text-[15px] text-amber">No reason yet</span>}
          </div>
        ),
      };
    }),
    ...today.map(({ d, heatNo, by }) => ({
      at: d.startAt,
      node: (
        <div key={d.id} className="flex items-center justify-between gap-3 border-b border-line py-2.5 pl-4 last:border-0">
          <span className="min-w-0">
            <span className="block font-semibold">
              {d.minutes} min, {DELAY_CODES[d.code as DelayCode].label}
            </span>
            <span className="block text-[15px] text-ink-2">{[localTime(d.startAt, tz), heatNo ? heatName(heatNo) : null, DELAY_PHASES[d.phase], by, d.note].filter(Boolean).join(". ")}</span>
          </span>
          {canWrite && (actor.role !== "OPERATOR" || d.createdBy === actor.userId) ? <RemoveDelay id={d.id} label={`${DELAY_CODES[d.code as DelayCode].label} at ${localTime(d.startAt, tz)}`} /> : null}
        </div>
      ),
    })),
  ].sort((a, b) => a.at - b.at);
  const hours: { hour: number; items: typeof entries }[] = [];
  for (const e of entries) {
    const hour = Number(localTime(e.at, tz).slice(0, 2));
    if (hours.at(-1)?.hour === hour) hours.at(-1)!.items.push(e);
    else hours.push({ hour, items: [e] });
  }

  return (
    <>
      <PageHeader title="Shift log" crumbs={[{ label: actor.factory.name }, { label: "Shift log" }]} description="Why the furnace waited, and what the next shift needs to know." actions={canWrite ? <AddDelay key={day} defaultStart={`${day}T08:00`} heats={hs.map((h) => ({ id: h.id, label: `${heatName(h.heatNo)}, ${localTime(h.startAt, tz)}` }))} /> : null} />
      <p className="no-print mb-4 text-[15px] text-ink-2">
        Running a shift now?{" "}
        <Link href="/live" className="font-medium text-blue underline underline-offset-4">
          Open the live shift
        </Link>
      </p>
      <form method="get" className="no-print mb-4 flex flex-wrap items-end gap-3">
        <label className="flex flex-col gap-1 text-[14px] text-ink-2">
          Day
          <Input type="date" name="day" defaultValue={day} className="w-44" />
        </label>
        <label className="flex flex-col gap-1 text-[14px] text-ink-2">
          Shift
          <Select name="shift" defaultValue={shift} className="w-52">
            {SHIFTS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}, {s.id === "A" ? "06:00–14:00" : s.id === "B" ? "14:00–22:00" : "22:00–06:00"}
              </option>
            ))}
          </Select>
        </label>
        <label className="flex flex-col gap-1 text-[14px] text-ink-2">
          Reasons over
          <Select name="range" defaultValue={String(range)} className="w-32">
            {RANGES.map((r) => (
              <option key={r} value={r}>
                {r} days
              </option>
            ))}
          </Select>
        </label>
        <Button type="submit" variant="secondary">
          Show
        </Button>
      </form>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel>
          <PanelHeader title={lost.length ? `${lost.length} wait${lost.length === 1 ? "" : "s"} with no reason yet` : "Every wait has a reason"} subtitle={`${dayLong(day)}. Found from the heat log: metal held 5 minutes or more, and long gaps between heats.`} />
          <PanelBody>
            {hours.length ? (
              <ol data-testid="unexplained">
                {hours.map(({ hour, items }) => (
                  <li key={hour} className="grid grid-cols-[62px_minmax(0,1fr)] border-b border-line-strong">
                    <span className="condensed border-r-2 border-ink pt-2 text-[22px] font-bold leading-none">{String(hour).padStart(2, "0")}:00</span>
                    <div className="min-w-0">{items.map((x) => x.node)}</div>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-[15px] text-ink-3">{hs.length ? "Nothing waited on this day." : "No heats were logged on this day."}</p>
            )}
          </PanelBody>
        </Panel>

        <Panel>
          <PanelHeader title="Where the time goes" subtitle={`${dayShort(from)} to ${dayShort(day)}. Largest first.`} actions={period.length ? <Evidence label={actor.factory.isSimulation ? "SIMULATED" : "MANUAL"} /> : null} />
          <PanelBody>
            {pareto.length ? (
              <>
                <p className="mb-4 text-[15.5px]">
                  {fmt(totalMin)} minutes lost, and {inr(totalCost)} of electricity spent holding metal. {vital.length === 1 ? `“${vital[0].label}” alone makes up ${fmt(vital[0].cumulativePct)}%.` : `The first ${vital.length} reasons make up ${fmt(vital.at(-1)!.cumulativePct)}%.`}
                </p>
                <ol className="flex flex-col gap-3" data-testid="pareto">
                  {pareto.map((r) => (
                    <li key={r.code}>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 text-[15px]">
                        <span className={r.vital ? "font-semibold" : ""}>{r.label}</span>
                        <span className="num text-ink-2">
                          {fmt(r.minutes)} min in {r.times}, {inr(cost.get(r.code) ?? 0)}
                        </span>
                      </div>
                      <div className="mt-1 h-2.5 rounded-sm bg-surface-3">
                        <div className="h-full rounded-sm" style={{ width: `${(100 * r.minutes) / pareto[0].minutes}%`, background: r.vital ? "var(--hold)" : "var(--line-strong)" }} />
                      </div>
                      <p className="mt-0.5 text-[14px] text-ink-3">
                        {r.group}. Running total {fmt(r.cumulativePct)}%.
                      </p>
                    </li>
                  ))}
                </ol>
                <p className="mt-4 text-[14px] text-ink-3">
                  Rupees cover holding energy only, at {fmt(actor.factory.holdingKw)} kW. Lost output is not priced.{" "}
                  {can(actor.role, "export") ? (
                    <Link href={`/api/export/delays?from=${from}&to=${day}`} prefetch={false} className="underline underline-offset-4">
                      Download as CSV
                    </Link>
                  ) : null}
                </p>
              </>
            ) : (
              <p className="text-[15px] text-ink-3">No reasons recorded in this period.</p>
            )}
          </PanelBody>
        </Panel>

        <Panel className="xl:col-span-2">
          <PanelHeader title={`${name} shift handover, ${dayLong(day)}`} subtitle={signed ? undefined : "Answer every line. “Normal” is an answer; a blank is not."} actions={signed ? <Badge tone={signed.acceptedAt ? "teal" : "amber"}>{signed.acceptedAt ? "Accepted" : "Waiting to be accepted"}</Badge> : null} />
          <PanelBody className="grid gap-8 lg:grid-cols-[260px_minmax(0,1fr)]">
            <Facts s={signed ? (signed.snapshot as unknown as ShiftSnapshot) : snap} signed={Boolean(signed)} />
            {signed ? <Signed h={signed} tz={tz} mine={signed.outgoingId === actor.userId} canAccept={canWrite} /> : canWrite ? <HandoverForm key={`${day}-${shift}`} day={day} shift={shift} notes={notes} /> : <p className="text-[15px] text-ink-3">Not signed yet. Operators and supervisors can sign a handover.</p>}
          </PanelBody>
        </Panel>

        {waiting.map((h) => (
          <Panel key={h.id} className="xl:col-span-2">
            <PanelHeader title={`${SHIFTS.find((s) => s.id === h.shift)!.name} shift, ${dayLong(h.dayDate)}`} actions={<Badge tone="amber">Waiting to be accepted</Badge>} />
            <PanelBody>
              <Signed h={h} tz={tz} mine={h.outgoingId === actor.userId} canAccept={canWrite} />
            </PanelBody>
          </Panel>
        ))}

        {handovers.some((h) => h.acceptedAt && h !== signed) ? (
          <Panel className="xl:col-span-2">
            <PanelHeader title="Earlier handovers" />
            <PanelBody>
              <Table flush>
                <thead>
                  <tr>
                    <Th>Shift</Th>
                    <Th>From</Th>
                    <Th>To</Th>
                    <Th>Needed attention</Th>
                  </tr>
                </thead>
                <tbody>
                  {handovers
                    .filter((h) => h.acceptedAt && h !== signed)
                    .map((h) => (
                      <tr key={h.id}>
                        <Td>
                          <Link className="underline underline-offset-4" href={`/shift?day=${h.dayDate}&shift=${h.shift}`}>
                            {SHIFTS.find((s) => s.id === h.shift)!.name}, {dayShort(h.dayDate)}
                          </Link>
                        </Td>
                        <Td>{h.outgoingName}</Td>
                        <Td>{h.incomingName}</Td>
                        <Td className="whitespace-normal">
                          {HANDOVER_ITEMS.filter((i) => h.items[i.id]?.state === "ATTENTION")
                            .map((i) => i.label)
                            .join(", ") || "Nothing"}
                        </Td>
                      </tr>
                    ))}
                </tbody>
              </Table>
            </PanelBody>
          </Panel>
        ) : null}
      </div>
    </>
  );
}

function Facts({ s, signed }: { s: Partial<ShiftSnapshot>; signed: boolean }) {
  const rows: [string, string][] = [];
  if (s.heatsTapped !== undefined) rows.push(["Heats tapped", fmt(s.heatsTapped)]);
  if (s.tonnes !== undefined) rows.push(["Metal poured", `${fmt(s.tonnes, 2)} t`]);
  if (s.kwh !== undefined) rows.push(["Furnace energy", `${fmt(s.kwh)} kWh`]);
  if (s.delayMinutes !== undefined) rows.push(["Delays recorded", `${fmt(s.delayMinutes)} min`]);
  if (s.unexplainedMinutes !== undefined) rows.push(["No reason yet", `${fmt(s.unexplainedMinutes)} min`]);
  if (s.liningHeats !== undefined && s.liningHeats !== null) rows.push(["Heats on lining", fmt(s.liningHeats)]);
  return (
    <div>
      <h3 className="text-[16px] font-semibold">{signed ? "Figures when signed" : "Filled in for you"}</h3>
      {rows.length ? (
        <dl className="mt-2 text-[15px]">
          {rows.map(([k, v]) => (
            <div key={k} className="flex justify-between gap-4 border-b border-line py-1.5">
              <dt className="text-ink-2">{k}</dt>
              <dd className="num font-medium">{v}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-2 text-[15px] text-ink-3">None were kept.</p>
      )}
    </div>
  );
}

function Signed({ h, tz, mine, canAccept }: { h: Awaited<ReturnType<typeof listHandovers>>[number]; tz: string; mine: boolean; canAccept: boolean }) {
  return (
    <div className="flex min-w-0 flex-col gap-5">
      <ul>
        {HANDOVER_ITEMS.map((i) => {
          const a = h.items[i.id];
          return (
            <li key={i.id} className="grid gap-x-6 border-b border-line py-2 text-[15px] sm:grid-cols-[180px_minmax(0,1fr)]">
              <span className="font-medium">{i.label}</span>
              <span className={a?.state === "ATTENTION" ? "font-medium text-amber" : "text-ink-2"}>
                {a?.state === "ATTENTION" ? "Needs attention. " : ""}
                {a?.note || (a?.state === "ATTENTION" ? "" : plain("Normal"))}
              </span>
            </li>
          );
        })}
      </ul>
      {h.message ? <p className="text-[15px]">{h.message}</p> : null}
      <p className="text-[14.5px] text-ink-3">
        Signed by {h.outgoingName}, {localTime(h.signedAt, tz, true)}.{h.acceptedAt ? ` Accepted by ${h.incomingName}, ${localTime(h.acceptedAt, tz, true)}.` : ""}
        {h.question ? ` Note at handover: ${h.question}` : ""}
      </p>
      {!h.acceptedAt && canAccept ? <AcceptHandover id={h.id} mine={mine} /> : null}
    </div>
  );
}
