import { and, asc, desc, eq, gt, inArray, isNull, max } from "drizzle-orm";
import { z } from "zod";
import { isEphemeralDemoDb, type DB } from "@/db/client";
import { delays, executionRecords, heats, LIVE_KINDS, LIVE_SOURCES, liveClosures, liveEvents, liveScreens, productionPlans } from "@/db/schema";
import { alreadyDone, heatNumber, livePlan, refuseTap, standing, type LiveDay, type LiveKind, type LiveTap, type RateBand } from "@/domain/live-shift";
import { missedTaps } from "@/domain/missed-taps";
import { minuteRateTable, versionAt } from "@/domain/tariff";
import { addDays, localDate, localDayStart, minuteToHHMM } from "@/domain/time";
import type { LiveHint, LiveState, Screen, TapIn, TapResult } from "@/lib/live-state";
import type { Actor } from "../context";
import { requirePerm } from "../context";
import { audit } from "../audit";
import { notFound, validation } from "../errors";
import { newId } from "../ids";
import { can, type Permission } from "../permissions";
import { raiseAlert } from "./alerts";
import { loadTariffVersions, readingsBetween, requireFurnace } from "./common";
import { dayOutcome, outcomeIsStale, writeOutcome } from "./live-outcome";
import { getPlan } from "./plans";
import { activeSchedule } from "./recommendations";

/**
 * The live shift. Phones send taps; each is stored once in `live_events` and never
 * edited. What the day looks like is worked out by `domain/live-shift`. Poured heats
 * are copied into the heat log with a link to the planned heat. Advisory only: no
 * command is ever sent to equipment.
 */

const MIN = 60_000;
const UNDO_MS = 5 * MIN;
const SEEN_EVERY_MS = 20_000;
const METER_WINDOW_MS = 60 * MIN;
const METER_FRESH_MS = 10 * MIN;
const FORGOTTEN_AFTER_MS = 4 * 60 * MIN;
/** Today's plan takes the screens over from a finished night shift this long before its first start. */
const HANDOVER_MIN = 15;

const NEEDS: Record<Exclude<LiveKind, "UNDO">, Permission> = {
  START: "heat.write",
  POUR: "heat.write",
  READY: "mould.write",
  LATE: "mould.write",
  MOVE: "recommendation.decide",
  KEEP: "recommendation.decide",
  SKIP: "recommendation.decide",
};
const SCREEN_NEEDS: Record<Screen, Permission> = { FURNACE: "heat.write", MOULDING: "mould.write", SUPERVISOR: "recommendation.decide" };

type EventRow = typeof liveEvents.$inferSelect;
type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0];
/** Heats this module wrote itself, as opposed to heats typed into the log by hand. */
export const liveMark = (planId: string) => `live_${planId}`;

const minuteOf = (ts: number, dayStart: number) => Math.floor((ts - dayStart) / MIN);
const toTap = (e: Pick<EventRow, "id" | "plannedHeatId" | "kind" | "at" | "value" | "undoes" | "source">, dayStart: number): LiveTap => ({
  id: e.id,
  heatId: e.plannedHeatId,
  kind: e.kind,
  atMin: minuteOf(e.at, dayStart),
  value: e.value === null ? null : minuteOf(e.value, dayStart),
  undoes: e.undoes,
  source: e.source,
});

function joinBands(perMinute: ArrayLike<number>): RateBand[] {
  const out: RateBand[] = [];
  for (let m = 0; m < 1440; m++) {
    const last = out.at(-1);
    if (last && last.ratePaise === perMinute[m]) last.toMin = m + 1;
    else out.push({ fromMin: m, toMin: m + 1, ratePaise: perMinute[m] });
  }
  return out;
}

export interface LoadedDay {
  plan: typeof productionPlans.$inferSelect;
  orders: Map<string, { code: string; grade: string }>;
  orderOf: Map<string, string | null>;
  dayStart: number;
  day: LiveDay;
  approved: boolean;
  scheduleId: string | null;
  scheduleKind: string | null;
  closedAt: number | null;
}

/** The plan as the live shift needs it. Works without a tariff, a meter or an approved schedule. */
export async function loadLiveDay(db: DB, actor: Actor, planId: string): Promise<LoadedDay> {
  const f = actor.factory;
  const detail = await getPlan(db, actor, planId);
  if (!detail) throw notFound("Plan");
  const [furnace, versions, active, closure] = await Promise.all([
    requireFurnace(db, f.id),
    loadTariffVersions(db, f.id),
    activeSchedule(db, actor, planId),
    db.query.liveClosures.findFirst({ where: eq(liveClosures.planId, planId) }),
  ]);
  const dayStart = localDayStart(detail.plan.planDate, f.timeZone);
  const tariff = versionAt(versions, dayStart + 720 * MIN);
  const starts = new Map(active?.items.map((i) => [i.sequence, i.startMin]));
  let prev: number | null = null;
  const heatsOut = detail.heats.map((h) => {
    const meltMin = Math.ceil((furnace.nominalMeltMinutes * h.chargeKg) / furnace.capacityKg - 1e-9);
    const plannedStartMin = starts.get(h.sequence) ?? (prev === null ? detail.plan.currentPracticeStartMin : prev + f.turnaroundMinutes);
    const cold = prev === null || plannedStartMin - prev > f.coldGapMinutes;
    prev = Math.max(plannedStartMin + meltMin + (cold ? f.coldExtraMinutes : 0), h.mouldReadyMin ?? 0);
    return { id: h.id, heatNo: h.heatNo, mouldSet: h.mouldSet, plannedStartMin, meltMin, plannedReadyMin: h.mouldReadyMin, chargeKg: h.chargeKg, pouredKg: h.pouredKg };
  });
  return {
    plan: detail.plan,
    orders: new Map(detail.orders.map((o) => [o.id, { code: o.code, grade: o.grade }])),
    orderOf: new Map(detail.heats.map((h) => [h.id, h.orderId])),
    dayStart,
    day: {
      heats: heatsOut,
      turnaroundMin: f.turnaroundMinutes,
      coldGapMin: f.coldGapMinutes,
      coldExtraMin: f.coldExtraMinutes,
      holdingKw: f.holdingKw,
      ratedKw: furnace.ratedKw,
      maxHoldMin: f.maxHoldMinutes,
      deadlineMin: detail.plan.deadlineMin,
      bands: tariff ? joinBands(minuteRateTable(tariff)) : null,
    },
    approved: active?.version.kind === "RECOMMENDED",
    scheduleId: active?.version.id ?? null,
    scheduleKind: active?.version.kind ?? null,
    closedAt: closure?.closedAt ?? null,
  };
}

const planEvents = (db: Pick<DB, "select">, planId: string, after = 0) =>
  db.select().from(liveEvents).where(and(eq(liveEvents.planId, planId), gt(liveEvents.seq, after))).orderBy(asc(liveEvents.seq));

/** All taps of a plan, in the form the rules use. */
export async function planTaps(db: Pick<DB, "select">, planId: string, dayStart: number): Promise<LiveTap[]> {
  return (await planEvents(db, planId)).map((e) => toTap(e, dayStart));
}

export const tapSchema = z
  .object({
    id: z.string().regex(/^[A-Za-z0-9_-]{8,64}$/),
    heatId: z.string().min(1).max(64),
    kind: z.enum(LIVE_KINDS),
    at: z.number().int().positive(),
    value: z.number().int().positive().nullable(),
    undoes: z.string().max(64).nullable(),
    source: z.enum(LIVE_SOURCES),
  })
  .strict();
const tapsSchema = z.array(tapSchema).max(50);

/** Undo is only for your own last tap, soon after. Anything older is corrected in the heat log. */
function refuseUndo(rows: EventRow[], loaded: LoadedDay, actor: Actor, tap: TapIn, now: number): string | null {
  const alive = new Set(standing(rows.map((r) => toTap(r, loaded.dayStart))).map((x) => x.id));
  const target = rows.find((r) => r.id === tap.undoes);
  const last = rows.filter((r) => r.userId === actor.userId && alive.has(r.id)).at(-1);
  if (!target || target.plannedHeatId !== tap.heatId || last?.id !== target.id) return "Only your own last tap can be taken back.";
  if (now - target.receivedAt > UNDO_MS) return "That was more than 5 minutes ago. Correct it in the heat log.";
  if (target.kind === "START" && rows.some((r) => r.kind === "POUR" && r.plannedHeatId === target.plannedHeatId && alive.has(r.id)))
    return `Heat ${heatNumber(loaded.day.heats.find((h) => h.id === target.plannedHeatId)!.heatNo)} is already poured. The pour has to be taken back first.`;
  if (["START", "POUR", "SKIP"].includes(target.kind)) {
    const order = loaded.day.heats.map((h) => h.id);
    const later = rows.some((r) => r.kind === "START" && alive.has(r.id) && order.indexOf(r.plannedHeatId) > order.indexOf(target.plannedHeatId));
    if (later) return "A later heat has already started.";
  }
  return null;
}

/** A new time has to be ahead, and at most 8 hours after the metal is expected: a mould due tonight can be reported this morning. */
function impossibleTime(day: LiveDay, taps: LiveTap[], tap: LiveTap): boolean {
  if (tap.value === null || tap.value <= tap.atMin) return true;
  const metal = livePlan(day, taps, tap.atMin).heats.find((h) => h.heat.id === tap.heatId)?.metalReadyMin ?? 0;
  return tap.value > Math.max(tap.atMin, metal) + 480;
}

/** A typed row with the heat's number is the same heat when its start is this close. */
const SAME_HEAT_MS = 240 * MIN;

/** The row a person typed for this heat. After midnight the log files by the next date. */
async function typedRow(tx: Tx, actor: Actor, date: string, heatNo: string, startAt: number) {
  const rows = await tx.select().from(heats).where(and(eq(heats.factoryId, actor.factory.id), inArray(heats.dayDate, [date, addDays(date, 1)]), eq(heats.heatNo, heatNo), isNull(heats.plannedHeatId)));
  const gap = (r: { startAt: number }) => Math.abs(r.startAt - startAt);
  return rows.filter((r) => gap(r) <= SAME_HEAT_MS).sort((a, b) => gap(a) - gap(b))[0];
}

/** The heat's number, or the next free one when a different heat has it on that date. */
async function freeNumber(tx: Tx, actor: Actor, date: string, heatNo: string) {
  const used = new Set((await tx.select({ no: heats.heatNo }).from(heats).where(and(eq(heats.factoryId, actor.factory.id), eq(heats.dayDate, date)))).map((r) => r.no));
  if (!used.has(heatNo)) return heatNo;
  let n = 2;
  while (used.has(`${heatNo}-${n}`)) n++;
  return `${heatNo}-${n}`;
}

const UNTOUCHABLE = "This heat was changed in the heat log. Correct it there.";

/** The heat log follows the taps, but never changes a row a person typed or corrected. */
async function copyToLog(tx: Tx, actor: Actor, loaded: LoadedDay, taps: LiveTap[], heatId: string, nowMin: number): Promise<string | null> {
  const { plan, dayStart } = loaded;
  const state = livePlan(loaded.day, taps, nowMin).heats.find((h) => h.heat.id === heatId)!;
  const linked = await tx.query.heats.findFirst({ where: and(eq(heats.plannedHeatId, heatId), eq(heats.factoryId, actor.factory.id)) });
  const ours = linked?.executionId === liveMark(plan.id);
  if (!state.poured) {
    if (!linked) return null;
    if (!ours) {
      await tx.update(heats).set({ plannedHeatId: null }).where(eq(heats.id, linked.id));
      return null;
    }
    const explained = await tx.query.delays.findFirst({ where: eq(delays.heatId, linked.id) });
    if (linked.revision > 1 || explained) return UNTOUCHABLE;
    await tx.delete(heats).where(eq(heats.id, linked.id));
    return null;
  }
  const mouldReadyAt = state.mouldReadyMin === null ? null : dayStart + state.mouldReadyMin * MIN;
  if (linked) {
    if (ours && linked.revision === 1 && linked.mouldReadyAt !== mouldReadyAt) await tx.update(heats).set({ mouldReadyAt, updatedAt: Date.now() }).where(eq(heats.id, linked.id));
    return null;
  }
  const typed = await typedRow(tx, actor, plan.planDate, state.heat.heatNo, dayStart + state.startMin * MIN);
  if (typed) {
    await tx.update(heats).set({ plannedHeatId: heatId }).where(eq(heats.id, typed.id));
    return null;
  }
  const order = loaded.orders.get(loaded.orderOf.get(heatId) ?? "");
  const heatNo = await freeNumber(tx, actor, plan.planDate, state.heat.heatNo);
  await tx.insert(heats).values({
    id: newId("het"),
    factoryId: actor.factory.id,
    furnaceId: plan.furnaceId,
    dayDate: plan.planDate,
    heatNo,
    grade: order?.grade ?? "",
    orderCode: order?.code ?? null,
    chargeKg: state.heat.chargeKg,
    pouredKg: state.heat.pouredKg,
    startAt: dayStart + state.startMin * MIN,
    tapAt: dayStart + state.pourMin * MIN,
    mouldSet: state.heat.mouldSet,
    mouldReadyAt,
    operatorNotes: heatNo === state.heat.heatNo ? "Weights are the planned ones." : `Weights are the planned ones. ${state.heat.heatNo} was already used on this date.`,
    provenance: actor.factory.isSimulation ? "SIMULATED" : "MANUAL",
    executionId: liveMark(plan.id),
    plannedHeatId: heatId,
    createdBy: actor.userId,
    updatedBy: actor.userId,
    updatedAt: Date.now(),
  });
  return null;
}

/**
 * Save taps in the order they were made. Each gets its own answer, so one bad tap never
 * holds back the rest of a phone's queue. Runs in one write transaction: SQLite lets one
 * writer in at a time, so two phones cannot both start the same heat.
 */
export async function saveTaps(db: DB, actor: Actor, planId: string, raw: unknown, now = Date.now()): Promise<{ results: TapResult[]; poured: boolean; changed: boolean }> {
  requirePerm(actor, "view");
  const parsed = tapsSchema.safeParse(raw);
  if (!parsed.success) throw validation("These taps could not be read.");
  const loaded = await loadLiveDay(db, actor, planId);
  const nowMin = minuteOf(now, loaded.dayStart);
  const results: TapResult[] = [];
  let poured = false;
  let closed = false;
  let after: LiveTap[] = [];
  await db.transaction(async (tx) => {
    const rows = await planEvents(tx, planId);
    // Closing may have happened since the day was loaded; this is the moment that counts.
    const closedAt = (await tx.query.liveClosures.findFirst({ where: eq(liveClosures.planId, planId) }))?.closedAt ?? null;
    closed = closedAt !== null;
    const known = new Set(rows.map((r) => r.id));
    for (const tap of parsed.data) {
      const answer = (status: TapResult["status"], reason: string | null = null) => results.push({ id: tap.id, status, reason });
      if (known.has(tap.id)) {
        // Sent before, but the answer may have been lost with the work that follows saving.
        if (tap.kind === "POUR") poured = true;
        answer("ALREADY");
        continue;
      }
      const taps = rows.map((r) => toTap(r, loaded.dayStart));
      const one = toTap({ ...tap, plannedHeatId: tap.heatId }, loaded.dayStart);
      const bad =
        tap.kind !== "UNDO" && !can(actor.role, NEEDS[tap.kind])
          ? "Your role cannot do this."
          : tap.at > now + 2 * MIN
            ? "This phone's clock is ahead. Check its time."
            : tap.at < now - 18 * 60 * MIN
              ? "This tap is too old to add. Use the heat log."
              : closedAt !== null && tap.at > closedAt
                ? "The day is closed."
                : (tap.kind === "LATE" || tap.kind === "MOVE") && impossibleTime(loaded.day, taps, one)
                  ? "Give a time after now, no more than 8 hours late."
                  : tap.kind === "UNDO"
                    ? refuseUndo(rows, loaded, actor, tap, now)
                    : refuseTap(loaded.day, taps, one);
      if (bad) {
        answer(bad === "ALREADY" ? "ALREADY" : "REFUSED", bad === "ALREADY" ? alreadyDone(loaded.day, taps, one) : bad);
        continue;
      }
      // Try the log first: an undo it cannot follow is refused before anything is stored.
      const kindTouched = tap.kind === "UNDO" ? rows.find((r) => r.id === tap.undoes)!.kind : tap.kind;
      if (kindTouched === "POUR" || kindTouched === "READY") {
        const blocked = await copyToLog(tx, actor, loaded, [...taps, one], tap.heatId, nowMin);
        if (blocked) {
          answer("REFUSED", blocked);
          continue;
        }
      }
      const [row] = await tx
        .insert(liveEvents)
        .values({
          id: tap.id,
          factoryId: actor.factory.id,
          planId,
          plannedHeatId: tap.heatId,
          kind: tap.kind,
          at: tap.at,
          receivedAt: now,
          value: tap.kind === "LATE" || tap.kind === "MOVE" ? tap.value : null,
          undoes: tap.kind === "UNDO" ? tap.undoes : null,
          source: tap.source,
          userId: actor.userId,
          userName: actor.name,
        })
        .returning();
      rows.push(row);
      known.add(row.id);
      if (kindTouched === "POUR") poured = true;
      answer("SAVED");
      await audit(tx, actor, `live.${tap.kind.toLowerCase()}`, "planned_heat", tap.heatId, {
        planId,
        at: tap.at,
        source: tap.source,
        ...(tap.value !== null ? { value: tap.value } : {}),
        ...(tap.kind === "MOVE" || tap.kind === "KEEP" || tap.kind === "SKIP" ? { note: "Advisory decision recorded. No command was sent to equipment." } : {}),
      });
    }
    after = rows.map((r) => toTap(r, loaded.dayStart));
  });
  const saved = new Set(results.filter((r) => r.status === "SAVED").map((r) => r.id));
  // Both can be repeated: when one fails, the phone sends its taps again and it is made up for.
  if (closed) {
    if (saved.size || (await outcomeIsStale(db, loaded))) await writeOutcome(db, actor, planId, "LATE_TAPS", now);
  } else if (results.some((r) => r.status !== "REFUSED")) await alertLate(db, actor, loaded, after, nowMin);
  return { results, poured, changed: saved.size > 0 };
}

/**
 * Tell the supervisor's alert list about every late mould that needs a decision. A mould can
 * start to matter only after another tap, so all are looked at each time; the key keeps it
 * at one alert for each late tap.
 */
async function alertLate(db: DB, actor: Actor, loaded: LoadedDay, taps: LiveTap[], nowMin: number) {
  const { asks, heats: states } = livePlan(loaded.day, taps, nowMin);
  const stateOf = (id: string) => states.find((h) => h.heat.id === id)!;
  for (const ask of asks) {
    const tap = standing(taps).findLast((t) => t.kind === "LATE" && t.heatId === ask.heatId);
    if (!tap) continue;
    const { heat, mouldDueMin } = stateOf(ask.heatId);
    const n = heatNumber(heat.heatNo);
    // The later start times depend on the first answer, so they are not given yet.
    const next =
      ask === asks[0]
        ? `Heat ${n} can start at ${minuteToHHMM(ask.moveStartMin)} instead of ${minuteToHHMM(ask.keepStartMin)}. Choose on the supervisor screen.`
        : `Choose the start of heat ${heatNumber(stateOf(asks[0].heatId).heat.heatNo)} first, on the supervisor screen.`;
    await raiseAlert(db, actor.factory, {
      kind: "MOULD_LATE",
      key: `mould-late:${tap.id}`,
      title: `Mould ${heat.mouldSet ?? n} is ${ask.lateByMin} min late`,
      body: `It should be ready at ${minuteToHHMM(mouldDueMin!)}. ${next}`,
      href: "/live/supervisor",
    });
  }
}

/** What the meter says about the running heat. Old readings say nothing about now. */
async function meterHints(db: DB, actor: Actor, loaded: LoadedDay, now: number): Promise<LiveHint[]> {
  const readings = (await readingsBetween(db, actor.factory.id, now - METER_WINDOW_MS, now + 1)).filter((r) => r.quality !== "INVALID");
  const newest = readings.at(-1);
  if (!newest || now - newest.ts > METER_FRESH_MS) return [];
  const plan = livePlan(loaded.day, await planTaps(db, loaded.plan.id, loaded.dayStart), minuteOf(now, loaded.dayStart));
  return missedTaps(
    readings.map((r) => ({ min: minuteOf(r.ts, loaded.dayStart), kw: r.powerKw })),
    plan,
    loaded.day,
  );
}

const planOn = (db: DB, actor: Actor, date: string) => db.query.productionPlans.findFirst({ where: and(eq(productionPlans.factoryId, actor.factory.id), eq(productionPlans.planDate, date)) });

/** Plans that were run live and never closed, newest first. */
async function openPlans(db: DB, actor: Actor) {
  const ran = await db
    .select({ id: productionPlans.id, date: productionPlans.planDate, lastAt: max(liveEvents.receivedAt) })
    .from(liveEvents)
    .innerJoin(productionPlans, eq(productionPlans.id, liveEvents.planId))
    .where(eq(liveEvents.factoryId, actor.factory.id))
    .groupBy(productionPlans.id)
    .orderBy(desc(productionPlans.planDate));
  if (!ran.length) return [];
  const closed = await db.select({ id: liveClosures.planId }).from(liveClosures).where(inArray(liveClosures.planId, ran.map((r) => r.id)));
  return ran.filter((r) => !closed.some((c) => c.id === r.id));
}

/** Whether last night's finished shift still has the screens, for the undo of its last pour and for closing it. */
async function lingers(db: DB, actor: Actor, today: string, lastAt: number, now: number) {
  if (now - lastAt < UNDO_MS) return true;
  const plan = await planOn(db, actor, today);
  if (!plan) return true;
  if (await db.query.liveEvents.findFirst({ where: eq(liveEvents.planId, plan.id) })) return false;
  const next = await loadLiveDay(db, actor, plan.id);
  const first = next.day.heats[0];
  return !first || now < next.dayStart + (first.plannedStartMin - HANDOVER_MIN) * MIN;
}

/** The shift people are in: last night's until it is closed or today's work is about to begin, otherwise today's plan. */
export async function currentLivePlanId(db: DB, actor: Actor, now = Date.now()): Promise<string | null> {
  requirePerm(actor, "view");
  const today = localDate(now, actor.factory.timeZone);
  const running = (await openPlans(db, actor)).find((p) => p.date === addDays(today, -1) && now - (p.lastAt ?? 0) < FORGOTTEN_AFTER_MS);
  if (running) {
    const { day, dayStart } = await loadLiveDay(db, actor, running.id);
    if (livePlan(day, await planTaps(db, running.id, dayStart), minuteOf(now, dayStart)).currentId || (await lingers(db, actor, today, running.lastAt ?? 0, now))) return running.id;
  }
  const plan = await planOn(db, actor, today);
  if (!plan) return null;
  const [simulated, closure] = await Promise.all([
    db.query.executionRecords.findFirst({ where: eq(executionRecords.planId, plan.id) }),
    db.query.liveClosures.findFirst({ where: eq(liveClosures.planId, plan.id) }),
  ]);
  return simulated && !closure ? null : plan.id;
}

async function markSeen(db: DB, planId: string, screen: Screen, now: number) {
  const row = await db.query.liveScreens.findFirst({ where: and(eq(liveScreens.planId, planId), eq(liveScreens.screen, screen)) });
  if (row && now - row.lastSeenAt < SEEN_EVERY_MS) return;
  await db
    .insert(liveScreens)
    .values({ planId, screen, lastSeenAt: now })
    .onConflictDoUpdate({ target: [liveScreens.planId, liveScreens.screen], set: { lastSeenAt: now } });
}

export async function liveState(db: DB, actor: Actor, opts: { after: number; screen: Screen | null; have?: string | null; planId?: string; now?: number }): Promise<LiveState> {
  requirePerm(actor, "view");
  const now = opts.now ?? Date.now();
  const practiceOnly = isEphemeralDemoDb();
  const state: LiveState = {
    me: {
      id: actor.userId,
      name: actor.name,
      factory: { id: actor.factory.id, name: actor.factory.name },
      furnace: can(actor.role, "heat.write"),
      moulding: can(actor.role, "mould.write"),
      decide: can(actor.role, "recommendation.decide"),
      close: can(actor.role, "outcome.record"),
      plan: can(actor.role, "plan.write") && !actor.factory.isSimulation,
      sample: actor.factory.isSimulation,
    },
    now,
    practiceOnly,
    plan: null,
    notClosed: null,
    day: null,
    events: [],
    last: 0,
    seen: { FURNACE: null, MOULDING: null, SUPERVISOR: null },
    hints: [],
    outcome: null,
  };
  if (practiceOnly) return state;
  const planId = opts.planId ?? (await currentLivePlanId(db, actor, now));
  if (state.me.close) {
    const today = localDate(now, actor.factory.timeZone);
    const old = (await openPlans(db, actor)).find((p) => p.id !== planId && p.date < today);
    if (old) state.notClosed = { id: old.id, date: old.date };
  }
  if (!planId) return state;
  const loaded = await loadLiveDay(db, actor, planId);
  if (opts.screen && can(actor.role, SCREEN_NEEDS[opts.screen])) await markSeen(db, planId, opts.screen, now);
  // Tap numbers run across all plans, so "after" only means something for the plan the phone already holds.
  const after = opts.have == null || opts.have === `${planId}:${actor.userId}` ? opts.after : 0;
  const [events, screens] = await Promise.all([planEvents(db, planId, after), db.select().from(liveScreens).where(eq(liveScreens.planId, planId))]);
  for (const s of screens) state.seen[s.screen] = s.lastSeenAt;
  state.plan = { id: planId, date: loaded.plan.planDate, dayStart: loaded.dayStart, closedAt: loaded.closedAt, approved: loaded.approved };
  state.day = loaded.day;
  state.events = events.map((e) => ({ ...toTap(e, loaded.dayStart), seq: e.seq, userId: e.userId, userName: e.userName }));
  state.last = events.at(-1)?.seq ?? after;
  if (loaded.closedAt !== null) state.outcome = await dayOutcome(db, actor, planId, now);
  else if (opts.screen === "FURNACE" && state.me.furnace) state.hints = await meterHints(db, actor, loaded, now);
  return state;
}
