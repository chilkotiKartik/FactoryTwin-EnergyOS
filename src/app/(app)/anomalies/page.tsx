import type { Metadata } from "next";
import Link from "next/link";
import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { anomalies, heats } from "@/db/schema";
import { requireActor } from "@/server/auth/session-next";
import { can } from "@/server/permissions";
import { requirePerm } from "@/server/context";
import { latestModel, requireFurnace } from "@/server/services/common";
import { secDrift } from "@/server/services/drift";
import { ANOMALY_RULE_TEXT } from "@/domain/anomaly";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody } from "@/components/ui/panel";
import { Badge, Evidence } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { RunAnalysisButton } from "@/components/anomalies/run-analysis";
import { AnomalyStatus } from "@/components/heats/anomaly-status";
import { Curve } from "@/components/heats/curve";
import { heatCurves } from "@/server/services/curves";
import { dayLong, fmt, heatName, pct, plain } from "@/lib/format";

export const metadata: Metadata = { title: "Anomalies" };

const STATUSES = ["OPEN", "ACKNOWLEDGED", "RESOLVED"] as const;
const STEP = 10;
const EVIDENCE = { CONFIRMED: "Seen directly in the records", STRONG: "The meter and the heat log agree", HYPOTHESIS: "Possible, but not proved by the records", INSUFFICIENT: "Not enough records to say why" } as const;

export default async function AnomaliesPage(props: PageProps<"/anomalies">) {
  const sp = await props.searchParams;
  const actor = await requireActor();
  requirePerm(actor, "view");
  const db = getDb();
  const status = typeof sp.status === "string" && (STATUSES as readonly string[]).includes(sp.status) ? (sp.status as (typeof STATUSES)[number]) : null;
  const rows = await db
    .select({ a: anomalies, h: heats })
    .from(anomalies)
    .innerJoin(heats, eq(heats.id, anomalies.heatId))
    .where(and(eq(anomalies.factoryId, actor.factory.id), isNotNull(anomalies.severity), status ? eq(anomalies.status, status) : undefined))
    .orderBy(desc(heats.dayDate), desc(anomalies.variancePct))
    .limit(200);
  const furnace = await requireFurnace(db, actor.factory.id);
  const [{ model }, drift] = await Promise.all([latestModel(db, actor.factory.id, furnace, actor.factory), secDrift(db, actor)]);
  const shown = rows.slice(0, Math.min(100, Math.max(STEP, Number(sp.show) || STEP)));
  const curves = await heatCurves(db, actor, shown.map((r) => r.h));
  const longest = Math.max(60, ...[...curves.values()].map((c) => c.kw.length));
  const canEdit = can(actor.role, "analysis.run");

  return (
    <>
      <PageHeader
        title="Anomalies"
        crumbs={[{ label: actor.factory.name }, { label: "Anomalies" }]}
        description="Heats that used more energy than they should have. A flag is a reason to look, not a verdict."
        actions={can(actor.role, "analysis.run") ? <RunAnalysisButton /> : null}
      />
      <div className="mb-3 flex flex-wrap gap-1 text-[13.5px]">
        {[null, ...STATUSES].map((s) => (
          <Link key={s ?? "all"} href={s ? `/anomalies?status=${s}` : "/anomalies"} className={`rounded-md border px-2.5 py-1 ${status === s ? "border-accent/60 bg-accent font-semibold text-on-accent" : "border-line bg-surface hover:bg-surface-3"}`}>
            {s ? s.charAt(0) + s.slice(1).toLowerCase() : "All"}
          </Link>
        ))}
      </div>
      <Panel>
        {rows.length === 0 ? (
          <EmptyState  title="No flagged heats">
            No heat exceeds its expected energy by more than the threshold{status ? ` with status ${status.toLowerCase()}` : ""}.
          </EmptyState>
        ) : (
          <ol className="border-t-2 border-ink">
            {shown.map(({ a, h }) => (
              <li key={a.id} data-testid={`case-${h.heatNo}`} className="grid gap-x-8 gap-y-3 border-b border-line-strong py-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                <div>
                  <p className="text-[15px] text-ink-2">
                    {dayLong(h.dayDate)}. {a.severity === "HIGH" ? "High" : plain(a.severity!)}: {pct(a.variancePct)} over.
                  </p>
                  <h2 className="condensed mt-1 text-[27px] font-bold leading-tight">
                    <Link href={`/heats/${h.id}`} className="underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                      {heatName(h.heatNo)}
                    </Link>{" "}
                    used {fmt(a.varianceKwh, 0)} kWh more than expected
                  </h2>
                  <p className="mt-1.5 max-w-[66ch]">{a.explanation}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-x-5 gap-y-2">
                    {canEdit ? <AnomalyStatus id={a.id} status={a.status} /> : <Badge>{plain(a.status)}</Badge>}
                    <span className="text-[15px] text-ink-2">{EVIDENCE[a.evidenceLevel]}</span>
                    <Evidence label={a.provenance} />
                  </div>
                </div>
                <div>
                  <Curve curve={curves.get(h.id)} minutes={longest} name={heatName(h.heatNo)} className="block h-24 w-full" />
                  <p className="mt-1 text-[15px] text-ink-2">
                    {fmt(a.actualKwh, 0)} kWh used, {fmt(a.expectedKwh, 0)} expected
                  </p>
                </div>
              </li>
            ))}
          </ol>
        )}
      </Panel>
      {rows.length > shown.length ? (
        <p className="mt-4">
          Showing the latest {shown.length} of {rows.length}.{" "}
          <Link href={`/anomalies?${new URLSearchParams({ ...(status ? { status } : {}), show: String(shown.length + STEP) })}`} className="font-semibold underline underline-offset-4">
            Show more
          </Link>
        </p>
      ) : null}
      <details className="mt-10 border-t-2 border-ink">
        <summary className="min-h-11 cursor-pointer py-3 text-[18px] font-bold">How this is worked out</summary>
      <div>
        <PanelBody className="grid gap-3 text-[14.5px] md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
          <div>
            <p className="font-semibold">Detection rule</p>
            <p className="text-ink-2">{ANOMALY_RULE_TEXT}</p>
          </div>
          <div>
            <p className="font-semibold">Model in use</p>
            <p className="text-ink-2">
              {model.version} · {model.kind === "OLS" ? `robust fit on ${model.n} clean heats, R² ${fmt(model.r2, 3)}, residual scale ${fmt(model.rmseKwh, 1)} kWh` : "physics prior (not enough clean history to fit)"}
            </p>
          </div>
          <div className="md:col-span-2">
            <p className="flex items-center gap-2 font-semibold">
              Gradual drift (CUSUM on daily residuals)
              <Badge tone={drift.status === "DRIFT_UP" ? "red" : drift.status === "DRIFT_DOWN" ? "amber" : drift.status === "STABLE" ? "teal" : "neutral"}>
                {drift.status === "DRIFT_UP" ? "rising" : drift.status === "DRIFT_DOWN" ? "falling" : drift.status === "STABLE" ? "stable" : "not enough data"}
              </Badge>
            </p>
            <p className="text-ink-2">{drift.message}</p>
          </div>
        </PanelBody>
      </div>
      </details>
    </>
  );
}
