import type { Metadata } from "next";
import { requestNow } from "@/lib/clock";
import Link from "next/link";
import { Search } from "lucide-react";
import { getDb } from "@/db/client";
import { requireActor } from "@/server/auth/session-next";
import { listHeats } from "@/server/services/heats";
import { heatCurves } from "@/server/services/curves";
import { requireFurnace } from "@/server/services/common";
import { selectedDay } from "@/server/day";
import { can } from "@/server/permissions";
import { PageHeader } from "@/components/ui/page-header";
import { Panel } from "@/components/ui/panel";
import { Curve, Gauge } from "@/components/heats/curve";
import { Badge, Evidence } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { Input, Select } from "@/components/ui/field";
import { Button } from "@/components/ui/button";
import { NewHeatButton } from "@/components/heats/new-heat-button";
import { cn } from "@/lib/cn";
import { dayShort, fmt, localTime, plain, signed } from "@/lib/format";
import { localDate, formatLocalTime } from "@/domain/time";

export const metadata: Metadata = { title: "Heat log" };

const QUALITY_TONE: Record<string, "teal" | "amber" | "red" | "neutral"> = { COMPLETE: "teal", PARTIAL: "amber", NO_METER_DATA: "red", OPEN: "neutral", NOT_ANALYSED: "neutral" };

export default async function HeatsPage(props: PageProps<"/heats">) {
  const sp = await props.searchParams;
  const actor = await requireActor();
  const db = getDb();
  const { day, days } = await selectedDay(actor);
  const filterDay = typeof sp.day === "string" ? sp.day : sp.day === undefined ? (day ?? "") : "";
  const q = typeof sp.q === "string" ? sp.q : "";
  const quality = typeof sp.quality === "string" ? sp.quality : "";
  const flagged = sp.flagged === "1";
  const page = Math.max(1, Number(sp.page ?? 1) || 1);
  const [res, furnace] = await Promise.all([listHeats(db, actor, { day: filterDay || undefined, q, quality, flagged, page, pageSize: 25 }), requireFurnace(db, actor.factory.id)]);
  const tz = actor.factory.timeZone;
  const curves = await heatCurves(db, actor, res.rows);
  const longest = Math.max(60, ...[...curves.values()].map((c) => c.kw.length));
  const pages = Math.max(1, Math.ceil(res.total / res.pageSize));
  const qs = (over: Record<string, string | number>) => {
    const p = new URLSearchParams({ day: filterDay, q, quality, ...(flagged ? { flagged: "1" } : {}), page: String(page) });
    for (const [k, v] of Object.entries(over)) p.set(k, String(v));
    return `/heats?${p.toString()}`;
  };
  const now = requestNow();
  const nowDefault = `${localDate(now, tz)}T${formatLocalTime(now, tz)}`;

  return (
    <>
      <PageHeader
        title="Heat log"
        crumbs={[{ label: actor.factory.name }, { label: "Heat log" }]}
        description="Every heat with the power it drew. Shaded is metal waiting in the furnace."
        actions={
          <>
            {can(actor.role, "export") ? (
              <Button asChild variant="secondary">
                <a href={`/api/export/heats?from=${filterDay || days[days.length - 1] || ""}&to=${filterDay || days[0] || ""}`}>Export CSV</a>
              </Button>
            ) : null}
            <NewHeatButton
              disabled={!can(actor.role, "heat.write")}
              capacityKg={furnace.capacityKg}
              defaults={{ heatNo: "", grade: "", orderCode: "", chargeKg: furnace.capacityKg, pouredKg: null, startAt: nowDefault, tapAt: "", mouldSet: null, mouldReadyAt: "", manualKwh: null, operatorNotes: "" }}
            />
          </>
        }
      />
      <Panel>
        <form className="flex flex-wrap items-end gap-3 border-b border-line p-3" action="/heats">
          <div className="flex flex-col gap-1">
            <label htmlFor="f-day" className="text-[13.5px] font-medium text-ink-2">
              Day
            </label>
            <Select id="f-day" name="day" defaultValue={filterDay} className="w-44">
              <option value="">All days</option>
              {days.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="f-q" className="text-[13.5px] font-medium text-ink-2">
              Search
            </label>
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-ink-3" aria-hidden />
              <Input id="f-q" name="q" defaultValue={q} placeholder="Heat, grade, order, note" className="w-56 pl-8" />
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="f-quality" className="text-[13.5px] font-medium text-ink-2">
              Data quality
            </label>
            <Select id="f-quality" name="quality" defaultValue={quality} className="w-44">
              <option value="">Any</option>
              <option value="COMPLETE">Complete</option>
              <option value="PARTIAL">Partial</option>
              <option value="NO_METER_DATA">No meter data</option>
              <option value="OPEN">Open (not tapped)</option>
            </Select>
          </div>
          <label className="flex h-9 items-center gap-2 text-[14.5px]">
            <input type="checkbox" name="flagged" value="1" defaultChecked={flagged} className="size-4 accent-accent" /> Flagged only
          </label>
          <Button type="submit" variant="secondary">
            Apply
          </Button>
          <span className="num ml-auto text-[13.5px] text-ink-3">{res.total.toLocaleString("en-IN")} heats</span>
        </form>
        {res.rows.length === 0 ? (
          <EmptyState title="No heats match">
            Change the filters, or log a heat. Heats need a heat number, charge and start time.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto" role="region" aria-label="Heats" tabIndex={0}>
            <table className="register w-full border-collapse">
              <thead>
                <tr>
                  <th scope="col">Heat</th>
                  <th scope="col">In and out</th>
                  <th scope="col">Furnace power</th>
                  <th scope="col" className="r">Held</th>
                  <th scope="col">Energy against expected</th>
                  <th scope="col" className="r max-md:hidden">kWh per tonne</th>
                  <th scope="col" className="r max-md:hidden">Charged, poured</th>
                  <th scope="col" className="max-lg:hidden">Record</th>
                </tr>
              </thead>
              <tbody>
                {res.rows.map((h) => {
                  const kwh = h.meterKwh ?? h.manualKwh;
                  const v = kwh !== null && h.expectedKwh ? kwh - h.expectedKwh : null;
                  const over = Boolean(h.anomaly);
                  return (
                    <tr key={h.id} data-over={over || undefined}>
                      <th scope="row">
                        <Link href={`/heats/${h.id}`} className="condensed inline-flex min-h-11 items-center text-[24px] font-bold leading-none underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                          {h.heatNo}
                        </Link>
                        <span className="block text-[14px] font-normal text-ink-2">{h.grade || "Grade not recorded"}</span>
                      </th>
                      <td className="whitespace-nowrap">
                        {localTime(h.startAt, tz)} to {h.tapAt === null ? "not tapped" : localTime(h.tapAt, tz)}
                        <span className="block text-[14px] text-ink-2">{dayShort(h.dayDate)}</span>
                      </td>
                      <td>
                        <Curve curve={curves.get(h.id)} minutes={longest} name={h.heatNo} className="block h-11 w-[150px] lg:w-[250px]" />
                      </td>
                      <td className={cn("r whitespace-nowrap", over && "font-bold text-amber")}>{h.holdingMinutes === null ? "—" : `${fmt(h.holdingMinutes)} min`}</td>
                      <td className="whitespace-nowrap">
                        {v === null ? null : <Gauge pct={(100 * v) / h.expectedKwh!} alert={over} />}
                        <span className={cn("ml-3", over && "font-bold text-amber")}>{v === null ? "Not worked out" : `${signed(v, 0)} kWh`}</span>
                        <span className="block text-[14px] text-ink-2">
                          {fmt(kwh, 0)} used{h.meterKwh === null && h.manualKwh !== null ? ", typed in" : ""}, {fmt(h.expectedKwh, 0)} expected
                        </span>
                      </td>
                      <td className="r max-md:hidden">{kwh !== null && h.pouredKg ? fmt(kwh / (h.pouredKg / 1000), 0) : "—"}</td>
                      <td className="r whitespace-nowrap max-md:hidden">
                        {fmt(h.chargeKg)}, {fmt(h.pouredKg)} kg
                      </td>
                      <td className="max-lg:hidden">
                        {h.dataQuality === "COMPLETE" ? <span className="text-[14px] text-ink-2">Complete</span> : <Badge tone={QUALITY_TONE[h.dataQuality]}>{plain(h.dataQuality)}</Badge>}{" "}
                        <Evidence label={h.provenance} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <div className="flex items-center justify-between gap-2 p-3 text-[14.5px]">
          <span className="num text-ink-3">
            Page {res.page} of {pages}
          </span>
          <div className="flex gap-2">
            <Button asChild variant="secondary" size="sm" className={page <= 1 ? "pointer-events-none opacity-40" : ""}>
              <Link href={qs({ page: page - 1 })} aria-disabled={page <= 1}>
                Previous
              </Link>
            </Button>
            <Button asChild variant="secondary" size="sm" className={page >= pages ? "pointer-events-none opacity-40" : ""}>
              <Link href={qs({ page: page + 1 })} aria-disabled={page >= pages}>
                Next
              </Link>
            </Button>
          </div>
        </div>
      </Panel>
    </>
  );
}
