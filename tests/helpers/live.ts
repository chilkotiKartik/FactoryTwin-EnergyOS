import { asc, eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import { plannedHeats, productionPlans } from "@/db/schema";
import type { LiveKind, LiveSource } from "@/domain/live-shift";
import { localDate, localDayStart } from "@/domain/time";
import type { Actor } from "@/server/context";
import { createPlan } from "@/server/services/plans";

let n = 0;
/** Today's three-heat plan. Foundry B: 45 min melt, 10 min turnaround, no meter, no tariff. */
export async function livePlanDay(db: DB, actor: Actor, planDate = localDate(Date.now(), actor.factory.timeZone), heats = 3) {
  const planId = await createPlan(db, actor, { planDate, heatsCount: heats, chargeKg: 500, orderCode: "PO-1", grade: "FG260", deadlineMin: 1320 });
  await db.update(productionPlans).set({ currentPracticeStartMin: 600 }).where(eq(productionPlans.id, planId));
  const h = await db.select().from(plannedHeats).where(eq(plannedHeats.planId, planId)).orderBy(asc(plannedHeats.sequence));
  const dayStart = localDayStart(planDate, actor.factory.timeZone);
  const at = (min: number) => dayStart + min * 60_000;
  return {
    planId,
    planDate,
    dayStart,
    at,
    h: h.map((x) => x.id),
    tap: (kind: LiveKind, heatId: string, min: number, extra: { value?: number; undoes?: string; id?: string; source?: LiveSource } = {}) => ({
      id: extra.id ?? `tap-${process.pid}-${++n}-0000`,
      heatId,
      kind,
      at: at(min),
      value: extra.value === undefined ? null : at(extra.value),
      undoes: extra.undoes ?? null,
      source: extra.source ?? ("TAP" as const),
    }),
  };
}
