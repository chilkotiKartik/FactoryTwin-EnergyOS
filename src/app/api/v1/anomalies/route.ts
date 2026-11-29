import { and, desc, eq, isNotNull } from "drizzle-orm";
import { getDb } from "@/db/client";
import { anomalies, heats } from "@/db/schema";
import { v1 } from "@/server/api/v1";
import { requirePerm } from "@/server/context";

const STATUSES = ["OPEN", "ACKNOWLEDGED", "RESOLVED"] as const;

export function GET(req: Request) {
  return v1(async (actor, url) => {
    requirePerm(actor, "view");
    const s = url.searchParams.get("status");
    const status = s && (STATUSES as readonly string[]).includes(s) ? (s as (typeof STATUSES)[number]) : null;
    const rows = await getDb()
      .select({ a: anomalies, heatNo: heats.heatNo, dayDate: heats.dayDate })
      .from(anomalies)
      .innerJoin(heats, eq(heats.id, anomalies.heatId))
      .where(and(eq(anomalies.factoryId, actor.factory.id), isNotNull(anomalies.severity), status ? eq(anomalies.status, status) : undefined))
      .orderBy(desc(heats.dayDate), desc(anomalies.variancePct))
      .limit(200);
    return rows.map(({ a, heatNo, dayDate }) => ({
      id: a.id,
      heatId: a.heatId,
      heatNo,
      day: dayDate,
      severity: a.severity,
      status: a.status,
      evidenceLevel: a.evidenceLevel,
      expectedKwh: a.expectedKwh,
      actualKwh: a.actualKwh,
      varianceKwh: a.varianceKwh,
      variancePct: a.variancePct,
      thresholdKwh: a.thresholdKwh,
      rule: a.rule,
      modelVersion: a.modelVersion,
      explanation: a.explanation,
      findings: a.findings,
      investigation: a.investigation,
    }));
  }, req);
}
