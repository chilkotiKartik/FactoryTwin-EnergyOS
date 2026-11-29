import "server-only";
import { desc, eq } from "drizzle-orm";
import { getDb } from "@/db/client";
import { optimizationRuns, productionPlans } from "@/db/schema";
import { requireActor } from "@/server/auth/session-next";
import { selectedDay } from "@/server/day";
import { rangeSummary } from "@/server/services/analytics";
import { addDays } from "@/domain/time";
import { dayLabel } from "@/lib/format";
import type { Totals } from "@/components/dashboard/tables";

export const RANGES = { day: { label: "Day", days: 1 }, "7d": { label: "7 days", days: 7 }, "30d": { label: "30 days", days: 30 } } as const;
export type RangeKey = keyof typeof RANGES;

export function parseRange(v: unknown): RangeKey {
  return typeof v === "string" && v in RANGES ? (v as RangeKey) : "day";
}

/** Shared loader for the dashboard pages: actor, selected day, period and range summary. */
export async function dashboardContext(sp: Record<string, string | string[] | undefined>) {
  const actor = await requireActor();
  const db = getDb();
  const { day } = await selectedDay(actor, sp.day);
  const range = parseRange(sp.range);
  if (!day) return { actor, db, day: null, range } as const;
  const fromDay = addDays(day, -(RANGES[range].days - 1));
  const [sum, daySum] = await Promise.all([rangeSummary(db, actor, fromDay, day), range === "day" ? null : rangeSummary(db, actor, day, day)]);
  const period = range === "day" ? dayLabel(day) : `${dayLabel(fromDay)} – ${dayLabel(day)}`;
  return { actor, db, day, range, fromDay, sum, daySum, period } as const;
}

export async function latestRun(actorFactoryId: string) {
  const db = getDb();
  const plan = await db.query.productionPlans.findFirst({ where: eq(productionPlans.factoryId, actorFactoryId), orderBy: desc(productionPlans.planDate) });
  const run = plan ? await db.query.optimizationRuns.findFirst({ where: eq(optimizationRuns.planId, plan.id), orderBy: desc(optimizationRuns.createdAt) }) : null;
  const runResult = run?.status === "OPTIMAL" ? (run.result as { current: { totals: Totals }; recommended: { totals: Totals } }) : null;
  return { plan, run, runResult };
}
