"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { cn } from "@/lib/cn";
import { dayShort, fmt, hhmm, inrRupees } from "@/lib/format";
import type { FoundryHeat, FoundryMoment } from "@/domain/foundry";
import type { PlaceFacts } from "@/server/foundry";
import type { Spot } from "./views";

const Go = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="inline-flex min-h-11 items-center rounded-control bg-accent px-4 font-semibold text-white hover:bg-accent-strong">
    {children}
  </Link>
);
const Also = ({ href, children }: { href: string; children: ReactNode }) => (
  <Link href={href} className="inline-flex min-h-11 items-center underline underline-offset-4">
    {children}
  </Link>
);
const Links = ({ children }: { children: ReactNode }) => <p className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2">{children}</p>;
const Lead = ({ children }: { children: ReactNode }) => <p className="text-[18px] leading-snug">{children}</p>;

function Big({ term, value, unit }: { term: string; value: string; unit?: string }) {
  return (
    <div>
      <dt className="text-[15px] text-ink-2">{term}</dt>
      <dd className="condensed text-[42px] font-bold leading-none">
        {value}
        {unit ? <span className="text-[19px] font-semibold"> {unit}</span> : null}
      </dd>
    </div>
  );
}

/** A length measured against marks, as on a ruler. */
export function Ruler({ value, max, marks, label, tone }: { value: number; max: number; marks: { at: number; label: string }[]; label: string; tone: "clay" | "blue" }) {
  const x = (v: number) => `${Math.min(100, (100 * v) / max)}%`;
  return (
    <div role="img" aria-label={label} className="mb-7 mt-2">
      <div className="relative h-7 border-2 border-ink bg-surface-solid">
        <i className={cn("absolute inset-y-0 left-0 border-r-[3px] border-ink", tone === "clay" ? "bg-[#cdc3a8]" : "bg-[#7ba0c4]")} style={{ width: x(value) }} />
        {marks.map((m) => (
          <span key={m.label} className="absolute -bottom-2 -top-2 border-l-[3px] border-red" style={{ left: x(m.at) }}>
            <em className={cn("absolute top-full whitespace-nowrap pt-0.5 text-[14px] not-italic", marks.length > 1 && m === marks[0] ? "right-0" : m.at / max > 0.85 ? "left-0 -translate-x-1/3" : "-translate-x-1/2")}>{m.label}</em>
          </span>
        ))}
      </div>
    </div>
  );
}

export interface PanelData {
  m: FoundryMoment;
  minute: number;
  kw: number | null;
  heats: FoundryHeat[];
  facts: PlaceFacts | null;
  board: ReactNode;
}

export function PlacePanel({ spot, ...d }: PanelData & { spot: Spot }) {
  if (spot === "furnace") return <FurnacePanel {...d} />;
  if (spot === "moulding") return <MouldingPanel {...d} />;
  if (spot === "scrap") return <ScrapPanel {...d} />;
  if (spot === "meter") return <MeterPanel {...d} />;
  return <>{d.board}</>;
}

const Waiting = () => <p className="text-ink-2">Working this out…</p>;

function FurnacePanel({ m, kw, heats, facts }: PanelData) {
  const h = m.heat;
  const say =
    m.mode === "melting"
      ? `${h!.name} is melting. It went in at ${hhmm(h!.startMin)}.`
      : m.mode === "waiting"
        ? `${h!.name} has been ready since ${hhmm(h!.readyMin)}. It is still in the furnace${m.waited ? `, ${m.waited} ${m.waited === 1 ? "minute" : "minutes"} later` : ""}.`
        : m.mode === "running"
          ? `${h!.name} is in the furnace. The meter does not show when its metal was ready.`
          : m.next
            ? `Empty. ${m.next.name} starts at ${hhmm(m.next.startMin)}.`
            : heats.length
              ? "Empty. The last heat has been tapped."
              : "Empty. No heats are logged on this day.";
  const l = facts?.lining;
  return (
    <>
      <Lead>{say}</Lead>
      <dl className="mt-4 flex gap-9">
        <Big term="Power now" value={kw === null ? "—" : fmt(kw)} unit={kw === null ? undefined : "kW"} />
        <Big term="Heats tapped" value={String(m.tapped)} unit={`of ${heats.length}`} />
      </dl>
      <h3 className="mb-2 mt-6 font-bold">{l ? `${l.name}, today` : "Lining"}</h3>
      {!facts ? (
        <Waiting />
      ) : !l ? (
        <p className="text-ink-2">No lining is recorded for this furnace.</p>
      ) : l.leftMm === null ? (
        <p className="text-ink-2">{fmt(l.heats)} heats so far. Its thickness has not been measured yet.</p>
      ) : (
        <>
          <Ruler value={l.leftMm} max={l.newMm} marks={l.limitMm ? [{ at: l.limitMm, label: `limit ${fmt(l.limitMm)}` }] : []} label={`${fmt(l.leftMm, 1)} of ${fmt(l.newMm)} millimetres left`} tone="clay" />
          <p>
            <b>{fmt(l.leftMm, 1)} mm</b> left{l.where ? ` at the ${l.where.toLowerCase()}` : ""}, from {fmt(l.newMm)} when new.
            {l.heatsLeft !== null ? <span className={cn(l.alert && "font-semibold text-amber")}> About {fmt(l.heatsLeft)} heats remain.</span> : null}
          </p>
        </>
      )}
      <Links>
        <Go href="/lining">Open the furnace</Go>
        {h ? <Also href={`/heats/${h.id}`}>See {h.name.toLowerCase()}</Also> : <Also href="/heats">Heat log</Also>}
      </Links>
    </>
  );
}

function MouldingPanel({ heats, m, minute }: PanelData) {
  const late = heats.filter((h) => h.readyMin !== null && h.mouldReadyMin !== null && h.mouldReadyMin - h.readyMin >= 5).sort((a, b) => b.mouldReadyMin! - b.readyMin! - (a.mouldReadyMin! - a.readyMin!));
  const top = late[0];
  const w = (h: FoundryHeat) => (h.readyMin === null || h.tapMin === null ? null : Math.max(0, Math.round(h.tapMin - h.readyMin)));
  const most = Math.max(1, ...heats.map((h) => w(h) ?? 0));
  return (
    <>
      <Lead>
        {!heats.length
          ? "No heats are logged on this day."
          : top
            ? `${top.mouldSet !== null ? `Mould set ${top.mouldSet}` : `The mould for ${top.name.toLowerCase()}`} came ${Math.round(top.mouldReadyMin! - top.readyMin!)} minutes after its metal was ready.`
            : heats.some((h) => h.mouldReadyMin !== null)
              ? "Every recorded mould was there within 5 minutes of its metal."
              : "No mould times are recorded on this day."}
      </Lead>
      {heats.length ? (
        <table className="mt-4 w-full border-collapse text-[15px]">
          <thead>
            <tr className="border-b-2 border-ink text-right text-[14px] text-ink-2 [&>th]:pb-1 [&>th]:font-medium">
              <th scope="col" className="text-left">Set</th>
              <th scope="col">Metal</th>
              <th scope="col">Mould</th>
              <th scope="col">Waited</th>
            </tr>
          </thead>
          <tbody>
            {heats.map((h) => {
              const min = w(h);
              return (
                <tr key={h.id} className={cn("border-b border-line text-right [&>td]:py-1.5", m.heat?.id === h.id && "bg-surface-3", h.flagged && "font-bold", minute < h.startMin && "text-ink-3")}>
                  <td className="text-left">
                    <Link href={`/heats/${h.id}`} className="underline underline-offset-4" aria-label={`${h.name}, mould set ${h.mouldSet ?? "not recorded"}`}>
                      {h.mouldSet ?? h.name}
                    </Link>
                  </td>
                  <td>{hhmm(h.readyMin)}</td>
                  <td>{hhmm(h.mouldReadyMin)}</td>
                  <td className={cn("whitespace-nowrap", h.flagged && "text-amber")}>
                    {min ? <i className="mr-2 inline-block h-2.5 bg-[#d9764f] align-middle" style={{ width: `${(70 * min) / most}px` }} aria-hidden /> : null}
                    {min === null ? "—" : `${min} min`}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      <Links>
        <Go href="/shift">Open the shift log</Go>
        <Also href="/live">Live shift</Also>
      </Links>
    </>
  );
}

function ScrapPanel({ m, heats }: PanelData) {
  const done = heats.filter((h) => h.tapMin !== null);
  const h = m.heat ?? done.at(-1) ?? null;
  const grades = [...new Set(heats.map((x) => x.grade).filter(Boolean))];
  return (
    <>
      <Lead>{h ? `${h.name} ${m.heat ? "was charged with" : "was the last charge, with"} ${fmt(h.chargeKg)} kg of scrap and alloys.` : "Nothing was charged on this day."}</Lead>
      {heats.length ? (
        <dl className="mt-4 flex gap-9">
          <Big term="Charged on this day" value={fmt(heats.reduce((s, x) => s + x.chargeKg, 0) / 1000, 1)} unit="t" />
          <Big term={grades.length === 1 ? "Grade" : "Grades"} value={grades.length === 1 ? grades[0] : String(grades.length || "—")} />
        </dl>
      ) : null}
      {grades.length > 1 ? (
        <ul className="mt-4 border-t-2 border-ink">
          {grades.map((g) => (
            <li key={g} className="flex justify-between border-b border-line py-1.5">
              <span>{g}</span>
              <span>{heats.filter((x) => x.grade === g).length} heats</span>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="mt-4 text-ink-2">What went into each heat is not recorded. The charge mix page works out a mix before it is melted.</p>
      <Links>
        <Go href="/charge">Plan a charge mix</Go>
      </Links>
    </>
  );
}

function MeterPanel({ facts, kw }: PanelData) {
  const b = facts?.bill;
  if (!facts) return <Waiting />;
  if (!b)
    return (
      <>
        <Lead>There are no meter readings in this month.</Lead>
        <Links>
          <Go href="/meters">Import meter data</Go>
        </Links>
      </>
    );
  const month = new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long" }).format(new Date(`${b.month}-01T00:00:00Z`));
  const over = b.peakKva > b.contractKva;
  const max = Math.max(b.peakKva, b.contractKva) * 1.2;
  return (
    <>
      <Lead>{b.estimate ? `${month} looks like ${inrRupees(b.total)} if the rest of the month runs the same.` : `${month} comes to ${inrRupees(b.total)}.`}</Lead>
      <h3 className="mb-2 mt-6 font-bold">Highest demand in {month}</h3>
      <Ruler value={b.peakKva} max={max} marks={[{ at: b.floorKva, label: `least billed ${fmt(b.floorKva)}` }, { at: b.contractKva, label: `contract ${fmt(b.contractKva)}` }]} label={`${fmt(b.peakKva)} kVA, against a contract of ${fmt(b.contractKva)}`} tone="blue" />
      <p>
        <b className={cn(over && "text-amber")}>{fmt(b.peakKva)} kVA</b>
        {b.peakAt ? `, on ${dayShort(b.peakAt.day)} from ${hhmm(b.peakAt.startMin)}${b.peakAt.heats.length ? ` with ${b.peakAt.heats.join(" and ").toLowerCase()} running` : ""}` : ""}. {b.setBy === "peak" ? "This sets the demand charge." : "The bill uses the minimum instead."}
      </p>
      <p className="mt-2 text-ink-2">The furnace alone is drawing {kw === null ? "an unknown amount" : `${fmt(kw)} kW`} at this moment.</p>
      <Links>
        <Go href={`/bill?month=${b.month}`}>Open the bill</Go>
        <Also href="/meters">Meter data</Also>
      </Links>
    </>
  );
}
