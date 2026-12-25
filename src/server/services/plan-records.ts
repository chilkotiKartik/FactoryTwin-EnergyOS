import { asc, desc, eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import { approvals, executionRecords, optimizationRuns, plannedHeats, productionPlans, recommendations, users, verificationReports } from "@/db/schema";
import type { PlanRecords } from "@/domain/plan-status";
import type { Actor } from "../context";

interface RunTotals {
  totals: { costPaise: number; tonnesPoured: number };
}

/** The latest plan and what has happened to it: check, recommendation, decision, outcome and report. */
export async function latestPlanRecords(db: DB, actor: Actor): Promise<{ planDate: string | null; records: PlanRecords }> {
  const factoryId = actor.factory.id;
  const [plan, report] = await Promise.all([
    db.query.productionPlans.findFirst({ where: eq(productionPlans.factoryId, factoryId), orderBy: desc(productionPlans.planDate) }),
    db.query.verificationReports.findFirst({ where: eq(verificationReports.factoryId, factoryId), orderBy: desc(verificationReports.createdAt) }),
  ]);
  const metrics = report?.metrics as { savings?: { secChangePercent?: number | null } } | undefined;
  const records: PlanRecords = {
    plan: null,
    run: null,
    recommendation: null,
    decidedBy: null,
    outcomeDay: null,
    report: report ? { id: report.id, secChangePct: metrics?.savings?.secChangePercent ?? null, evidence: report.evidenceLabel } : null,
  };
  if (!plan) return { planDate: null, records };

  const [heats, run, rec, outcome] = await Promise.all([
    db.select({ id: plannedHeats.id }).from(plannedHeats).where(eq(plannedHeats.planId, plan.id)).orderBy(asc(plannedHeats.sequence)),
    db.query.optimizationRuns.findFirst({ where: eq(optimizationRuns.planId, plan.id), orderBy: desc(optimizationRuns.createdAt) }),
    db.query.recommendations.findFirst({ where: eq(recommendations.planId, plan.id), orderBy: desc(recommendations.createdAt) }),
    db.query.executionRecords.findFirst({ where: eq(executionRecords.planId, plan.id), orderBy: desc(executionRecords.createdAt) }),
  ]);
  const [decision] = rec ? await db.select({ name: users.name }).from(approvals).leftJoin(users, eq(users.id, approvals.actorId)).where(eq(approvals.recommendationId, rec.id)).limit(1) : [];

  records.plan = { heats: heats.length, startMin: plan.currentPracticeStartMin };
  records.run = run ? { status: run.status, costChangePct: run.status === "OPTIMAL" ? costPerTonneChange(run.result as { current?: RunTotals; recommended?: RunTotals }) : null } : null;
  records.recommendation = rec ? { id: rec.id, version: rec.version, status: rec.status } : null;
  records.decidedBy = decision?.name ?? null;
  records.outcomeDay = outcome?.dayDate ?? null;
  return { planDate: plan.planDate, records };
}

function costPerTonneChange({ current, recommended }: { current?: RunTotals; recommended?: RunTotals }): number | null {
  if (!current?.totals.tonnesPoured || !recommended?.totals.tonnesPoured) return null;
  const before = current.totals.costPaise / current.totals.tonnesPoured;
  return before > 0 ? (100 * (recommended.totals.costPaise / recommended.totals.tonnesPoured - before)) / before : null;
}
