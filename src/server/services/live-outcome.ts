import { and, desc, eq, inArray, max } from "drizzle-orm";
import type { DB } from "@/db/client";
import { executionRecords, heats, liveClosures, liveEvents, recommendations } from "@/db/schema";
import { heatNumber, holdCostPaise, livePlan, outcomeOf } from "@/domain/live-shift";
import type { DayOutcome } from "@/lib/live-state";
import type { Actor } from "../context";
import { requirePerm } from "../context";
import { audit } from "../audit";
import { conflict } from "../errors";
import { newId } from "../ids";
import { analyseFactory } from "./analysis";
import { readingsBetween } from "./common";
import { loadLiveDay, planTaps, type LoadedDay } from "./live";

const MIN = 60_000;
/** A heat this old with no pour was forgotten, not still melting. */
const FORGOTTEN_MIN = 240;

/** Planned against actual for one plan, from the taps, the heat log and the meter as they are now. */
async function workOut(db: DB, actor: Actor, loaded: LoadedDay, now: number): Promise<DayOutcome> {
  const f = actor.factory;
  const { day, dayStart, plan } = loaded;
  const taps = await planTaps(db, plan.id, dayStart);
  const nowMin = Math.floor((now - dayStart) / MIN);
  const base = outcomeOf(day, taps, nowMin);
  const poured = livePlan(day, taps, nowMin).heats.filter((h) => h.poured);
  const logged = poured.length
    ? await db.select().from(heats).where(and(eq(heats.factoryId, f.id), inArray(heats.plannedHeatId, poured.map((h) => h.heat.id))))
    : [];
  // The heat log is where people correct mistakes, so it wins over the taps.
  const rows = poured.map((h) => {
    const row = logged.find((r) => r.plannedHeatId === h.heat.id && r.tapAt !== null);
    const start = row ? Math.floor((row.startAt - dayStart) / MIN) : h.startMin;
    const pour = row ? Math.floor((row.tapAt! - dayStart) / MIN) : h.pourMin;
    return { row, pour, ready: Math.min(pour, start + (h.metalReadyMin - h.startMin)), kg: row?.pouredKg ?? h.heat.pouredKg, corrected: row != null && row.pouredKg !== h.heat.pouredKg };
  });
  let metered = rows.length > 0 && rows.every(({ row }) => row != null && row.meterKwh !== null && row.holdingMinutes !== null && (row.readingCompleteness ?? 0) >= f.minCompleteness);
  if (metered && !f.isSimulation) {
    // Typed-in or sample readings must never turn into a measured result.
    const from = Math.min(...rows.map((r) => r.row!.startAt));
    const to = Math.max(...rows.map((r) => r.row!.tapAt!));
    metered = (await readingsBetween(db, f.id, from, to)).every((r) => r.provenance === "MEASURED");
  }
  const waits = rows.map((r) => {
    const minutes = metered ? r.row!.holdingMinutes! : r.pour - r.ready;
    return { minutes, kwh: metered ? (r.row!.holdingKwh ?? 0) : (minutes * day.holdingKw) / 60, paise: holdCostPaise(day, r.pour - Math.round(minutes), r.pour) };
  });
  const sum = (v: number[]) => v.reduce((a, b) => a + b, 0);
  return {
    ...base,
    tonnes: sum(rows.map((r) => r.kg)) / 1000,
    actualEndMin: rows.length ? Math.max(...rows.map((r) => r.pour)) : null,
    waitMinutes: Math.round(sum(waits.map((w) => w.minutes))),
    waitKwh: sum(waits.map((w) => w.kwh)),
    waitPaise: day.bands ? sum(waits.map((w) => w.paise ?? 0)) : null,
    weights: rows.some((r) => r.corrected) ? "ENTERED" : "PLANNED",
    waitFrom: metered ? "METER" : "EXPECTED_MELT",
    kwh: metered ? sum(rows.map((r) => r.row!.meterKwh!)) : null,
    evidence: f.isSimulation ? "SIMULATED" : metered ? "MEASURED" : "MANUAL",
  };
}

/** The result of a closed day, or null while it is open. */
export async function dayOutcome(db: DB, actor: Actor, planId: string, now = Date.now()): Promise<DayOutcome | null> {
  requirePerm(actor, "view");
  const loaded = await loadLiveDay(db, actor, planId);
  return loaded.closedAt === null ? null : workOut(db, actor, loaded, now);
}

/** Where a plan stands for the office pages. */
export async function liveStatus(db: DB, actor: Actor, planId: string): Promise<{ ran: boolean; outcome: DayOutcome | null }> {
  requirePerm(actor, "view");
  const [tap, outcome] = await Promise.all([db.query.liveEvents.findFirst({ where: and(eq(liveEvents.planId, planId), eq(liveEvents.factoryId, actor.factory.id)) }), dayOutcome(db, actor, planId)]);
  return { ran: tap !== undefined, outcome };
}

const lastSeq = async (db: DB, planId: string) => (await db.select({ seq: max(liveEvents.seq) }).from(liveEvents).where(eq(liveEvents.planId, planId)))[0]?.seq ?? 0;

/** True when the saved result misses taps, or was never written. A plan without a schedule keeps no saved result. */
export async function outcomeIsStale(db: DB, loaded: LoadedDay): Promise<boolean> {
  if (!loaded.scheduleId) return false;
  const records = await db.select({ summary: executionRecords.summary }).from(executionRecords).where(eq(executionRecords.planId, loaded.plan.id));
  const newest = await lastSeq(db, loaded.plan.id);
  return !records.some((r) => r.summary.throughSeq === newest);
}

/** Keep the result where the savings page looks for it. Written again when late taps arrive; the newest counts. */
export async function writeOutcome(db: DB, actor: Actor, planId: string, reason: "CLOSED" | "LATE_TAPS", now = Date.now()): Promise<DayOutcome> {
  try {
    await analyseFactory(db, actor, "live.close");
  } catch (e) {
    // The day is closed either way. The result then rests on the taps alone.
    console.error("[energyos] energy check while closing a day failed", e);
  }
  const loaded = await loadLiveDay(db, actor, planId);
  // Read first: a tap that arrives meanwhile makes the result stale instead of being missed.
  const throughSeq = await lastSeq(db, planId);
  const outcome = await workOut(db, actor, loaded, now);
  const f = actor.factory;
  const summary = {
    ...outcome,
    throughSeq,
    scheduleKind: loaded.scheduleKind,
    heats: outcome.heatsPoured,
    holdMinutes: outcome.waitMinutes,
    note: f.isSimulation ? "SIMULATED. Taps made in a sample factory. Not a field result." : outcome.evidence === "MEASURED" ? "Taps from the live shift with metered energy." : "Taps from the live shift. Energy is not fully metered.",
  };
  await db.transaction(async (tx) => {
    // A plan that was never scheduled has no schedule to file the record under. Its result is still shown.
    const id = loaded.scheduleId ? newId("exe") : null;
    if (id && loaded.scheduleId) {
      const rec = await tx.query.recommendations.findFirst({ where: and(eq(recommendations.planId, planId), eq(recommendations.proposedScheduleId, loaded.scheduleId)), orderBy: desc(recommendations.createdAt) });
      await tx.insert(executionRecords).values({
        id,
        factoryId: f.id,
        planId,
        scheduleVersionId: loaded.scheduleId,
        recommendationId: rec?.id ?? null,
        dayDate: loaded.plan.planDate,
        kind: f.isSimulation ? "SIMULATED_OUTCOME" : "MEASURED_OUTCOME",
        provenance: outcome.evidence,
        summary,
        createdBy: actor.userId,
      });
    }
    await audit(tx, actor, "outcome.record_live", id ? "execution_record" : "production_plan", id ?? planId, { planId, reason, day: loaded.plan.planDate, ...summary });
  });
  return outcome;
}

export async function closeLiveDay(db: DB, actor: Actor, planId: string, now = Date.now()): Promise<DayOutcome> {
  requirePerm(actor, "outcome.record");
  const loaded = await loadLiveDay(db, actor, planId);
  const { day, dayStart, plan } = loaded;
  // Closed earlier, but its result was never written: finish that instead of refusing.
  if (loaded.closedAt !== null && (await outcomeIsStale(db, loaded))) return writeOutcome(db, actor, planId, "CLOSED", now);
  const nowMin = Math.floor((now - dayStart) / MIN);
  await db.transaction(async (tx) => {
    const taps = await planTaps(tx, planId, dayStart);
    if (!taps.length) throw conflict("Nothing has been tapped for this plan yet.");
    const state = livePlan(day, taps, nowMin);
    const melting = state.heats.find((h) => h.heat.id === state.currentId && h.started);
    if (melting && nowMin - melting.startMin < FORGOTTEN_MIN) throw conflict(`Heat ${heatNumber(melting.heat.heatNo)} is still in the furnace.`);
    const done = await tx.insert(liveClosures).values({ planId, factoryId: actor.factory.id, closedAt: now, closedBy: actor.userId, closedByName: actor.name }).onConflictDoNothing();
    if (done.rowsAffected !== 1) throw conflict("This day is already closed.");
    await audit(tx, actor, "live.close", "production_plan", planId, { day: plan.planDate, closedAt: now });
  });
  return writeOutcome(db, actor, planId, "CLOSED", now);
}
