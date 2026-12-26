import { and, asc, desc, eq, gte, lte, sql } from "drizzle-orm";
import { z } from "zod";
import type { DB } from "@/db/client";
import * as s from "@/db/schema";
import { adjustedSavings, daysNeeded, DRIVERS, fitBaseline, type AdjustedSavings, type BaselineModel, type DayRecord, type Driver } from "@/domain/savings-model";
import { historyPlans } from "@/domain/scenarios";
import { hashSeed, simulateDay } from "@/domain/simulator";
import { addDays, isIsoDate, localDayStart } from "@/domain/time";
import type { Actor } from "../context";
import { requirePerm } from "../context";
import { audit } from "../audit";
import { AppError, conflict, forbidden, notFound, validation } from "../errors";
import { newId } from "../ids";
import { analyseFactory } from "./analysis";
import { availableDays, dailySeries } from "./analytics";
import { simParamsFor, writeSimDay } from "./demo";

const day = z.string().refine(isIsoDate, "Choose all four dates.");
const studySchema = z
  .object({
    title: z.string().trim().min(3, "Give the study a title.").max(120),
    measure: z.string().trim().min(10, "Describe what changed in the plant, in a sentence.").max(600),
    baselineFrom: day,
    baselineTo: day,
    reportingFrom: day,
    reportingTo: day,
    drivers: z.array(z.enum(DRIVERS)).min(1, "Choose at least one driver."),
  })
  .refine((v) => v.baselineFrom <= v.baselineTo && v.reportingFrom <= v.reportingTo, { message: "Each period must end after it starts." })
  .refine((v) => v.baselineTo < v.reportingFrom, { message: "The baseline must end before the results begin." })
  .refine((v) => (Date.parse(v.reportingTo) - Date.parse(v.baselineFrom)) / 86400000 <= 800, { message: "Keep the study within about two years." });

export async function dayRecords(db: DB, actor: Actor, from: string, to: string): Promise<DayRecord[]> {
  const [series, cold] = await Promise.all([
    dailySeries(db, actor, from, to),
    db
      .select({ day: s.heats.dayDate, n: sql<number>`sum(${s.heats.coldStart})` })
      .from(s.heats)
      .where(and(eq(s.heats.factoryId, actor.factory.id), gte(s.heats.dayDate, from), lte(s.heats.dayDate, to)))
      .groupBy(s.heats.dayDate),
  ]);
  const by = new Map(cold.map((c) => [c.day, Number(c.n)]));
  return series.map((d) => ({ day: d.day, kwh: d.energyKwh, tonnes: d.tonnes, holdingMinutes: d.holdingMinutes, coldStarts: by.get(d.day) ?? 0 }));
}

export async function createStudy(db: DB, actor: Actor, raw: unknown) {
  requirePerm(actor, "verification.create");
  const p = studySchema.safeParse(raw);
  if (!p.success) throw validation(p.error.issues[0].message);
  const fit = fitBaseline(await dayRecords(db, actor, p.data.baselineFrom, p.data.baselineTo), p.data.drivers);
  if (!fit.ok) throw validation(fit.reason);
  const id = newId("stu");
  await db.transaction(async (tx) => {
    await tx.insert(s.savingsStudies).values({ id, factoryId: actor.factory.id, ...p.data, createdBy: actor.userId, createdByName: actor.name });
    await audit(tx, actor, "savings_study.create", "savings_study", id, p.data);
  });
  return { id };
}

export interface StudyResult {
  model: BaselineModel;
  savings: AdjustedSavings | null;
  daysNeeded: number | null;
  baselineDays: DayRecord[];
  evidence: string;
}

type Study = typeof s.savingsStudies.$inferSelect;

async function compute(db: DB, actor: Actor, study: Study): Promise<StudyResult | { error: string }> {
  const [baselineDays, reporting, adjustments] = await Promise.all([
    dayRecords(db, actor, study.baselineFrom, study.baselineTo),
    dayRecords(db, actor, study.reportingFrom, study.reportingTo),
    db.select().from(s.studyAdjustments).where(eq(s.studyAdjustments.studyId, study.id)),
  ]);
  const fit = fitBaseline(baselineDays, study.drivers as Driver[]);
  if (!fit.ok) return { error: fit.reason };
  const savings = adjustedSavings(fit.model, reporting, adjustments);
  return { model: fit.model, savings, daysNeeded: savings ? daysNeeded(fit.model, savings) : null, baselineDays, evidence: actor.factory.isSimulation ? "SIMULATED" : "MODELLED" };
}

async function ownStudy(db: Pick<DB, "query">, actor: Actor, id: string) {
  const st = await db.query.savingsStudies.findFirst({ where: and(eq(s.savingsStudies.id, id), eq(s.savingsStudies.factoryId, actor.factory.id)) });
  if (!st) throw notFound("Savings study");
  return st;
}

export async function getStudy(db: DB, actor: Actor, id: string) {
  requirePerm(actor, "view");
  const study = await ownStudy(db, actor, id);
  const adjustments = await db.select().from(s.studyAdjustments).where(eq(s.studyAdjustments.studyId, id)).orderBy(asc(s.studyAdjustments.day));
  const result = study.issuedResult ? (study.issuedResult as unknown as StudyResult) : await compute(db, actor, study);
  return {
    study,
    adjustments,
    result,
    /** True when the method was fixed before the first result day began. */
    plannedAhead: study.createdAt < localDayStart(study.reportingFrom, actor.factory.timeZone),
  };
}

export async function listStudies(db: DB, actor: Actor) {
  requirePerm(actor, "view");
  return db.select().from(s.savingsStudies).where(eq(s.savingsStudies.factoryId, actor.factory.id)).orderBy(desc(s.savingsStudies.createdAt));
}

const adjSchema = z.object({ studyId: z.string().min(1), day, kwh: z.number().min(-1e6).max(1e6).refine((v) => v !== 0, "Enter the energy of the event."), reason: z.string().trim().min(10, "Explain the event in a sentence, so a reviewer can check it.").max(400) });

export async function addAdjustment(db: DB, actor: Actor, raw: unknown) {
  requirePerm(actor, "verification.create");
  const p = adjSchema.safeParse(raw);
  if (!p.success) throw validation(p.error.issues[0].message);
  await db.transaction(async (tx) => {
    const st = await ownStudy(tx, actor, p.data.studyId);
    if (st.issuedAt) throw conflict("This result has been signed and can no longer change.");
    if (p.data.day < st.reportingFrom || p.data.day > st.reportingTo) throw validation("The day must be inside the results period.");
    const id = newId("adj");
    await tx.insert(s.studyAdjustments).values({ id, factoryId: actor.factory.id, ...p.data, createdByName: actor.name });
    await audit(tx, actor, "savings_study.adjust", "savings_study", st.id, p.data);
  });
}

export async function removeAdjustment(db: DB, actor: Actor, id: string) {
  requirePerm(actor, "verification.create");
  await db.transaction(async (tx) => {
    const a = await tx.query.studyAdjustments.findFirst({ where: and(eq(s.studyAdjustments.id, id), eq(s.studyAdjustments.factoryId, actor.factory.id)) });
    if (!a) throw notFound("Adjustment");
    if ((await ownStudy(tx, actor, a.studyId)).issuedAt) throw conflict("This result has been signed and can no longer change.");
    await tx.delete(s.studyAdjustments).where(eq(s.studyAdjustments.id, id));
    await audit(tx, actor, "savings_study.adjust_remove", "savings_study", a.studyId, { day: a.day, kwh: a.kwh, reason: a.reason });
  });
}

/** A second person signs. The numbers are stored as they stood, whatever they say. */
export async function issueStudy(db: DB, actor: Actor, id: string) {
  requirePerm(actor, "savings.issue");
  const st = await ownStudy(db, actor, id);
  if (st.issuedAt) throw conflict("This result has already been signed.");
  if (st.createdBy === actor.userId) throw forbidden("Someone other than the author has to sign the result.");
  const r = await compute(db, actor, st);
  if ("error" in r) throw validation(r.error);
  if (!r.savings) throw validation("There are no production days in the results period yet.");
  const last = r.savings.days.at(-1)!.day;
  const latest = (await availableDays(db, actor))[0];
  if (latest < st.reportingTo) throw validation(`The results period runs to ${st.reportingTo}. The data stops at ${last}.`);
  await db.transaction(async (tx) => {
    if ((await ownStudy(tx, actor, id)).issuedAt) throw conflict("This result has already been signed.");
    await tx.update(s.savingsStudies).set({ issuedResult: r as unknown as Record<string, unknown>, issuedBy: actor.userId, issuedByName: actor.name, issuedAt: Date.now() }).where(eq(s.savingsStudies.id, id));
    await audit(tx, actor, "savings_study.issue", "savings_study", id, { verdict: r.savings!.verdict, savingKwh: r.savings!.savingKwh, low90Kwh: r.savings!.low90Kwh, high90Kwh: r.savings!.high90Kwh });
  });
}

export const TRIAL_DAYS = 10;

/**
 * Demo factories only: play ten more days in which each heat starts just in time for
 * its mould. The simulator burns the same energy per melt, so any saving found has to
 * come from less holding.
 */
export async function simulateTrial(db: DB, actor: Actor) {
  requirePerm(actor, "outcome.record");
  const f = actor.factory;
  if (!f.isSimulation) throw forbidden("Simulated days can only be added in a simulation factory.");
  const [latest] = await availableDays(db, actor);
  const furnace = await db.query.furnaces.findFirst({ where: eq(s.furnaces.factoryId, f.id) });
  const meter = await db.query.meters.findFirst({ where: eq(s.meters.factoryId, f.id) });
  if (!latest || !furnace || !meter) throw validation("Load a demo scenario first.");
  // Leave the plan's own day free, so its outcome can still be recorded.
  const plan = await db.query.productionPlans.findFirst({ where: eq(s.productionPlans.factoryId, f.id), orderBy: desc(s.productionPlans.planDate) });
  const from = addDays(plan && plan.planDate > latest ? plan.planDate : latest, 1);
  if (from > addDays(historyPlans()[0].date, 90)) throw new AppError("CONFLICT", "Enough simulated days have been added. Reload a scenario to start again.");
  const params = simParamsFor(f, furnace);
  const shapes = historyPlans();
  const grades = new Map([["PO-2611", "FG260 grey iron"], ["PO-2614", "SG500/7 ductile"]]);
  await db.transaction(async (tx) => {
    for (let i = 0; i < TRIAL_DAYS; i++) {
      const date = addDays(from, i);
      // Same mix of charges and mould delays as the history, in another order and with new noise.
      const h = shapes[(i * 7 + 3) % shapes.length].plan;
      let tap: number | null = null;
      const startsMin = h.map((x): number => {
        const melt = Math.ceil((params.nominalMeltMinutes * x.chargeKg) / params.capacityKg - 1e-9) + (tap === null ? params.coldExtraMinutes : 0);
        const start = Math.max(tap === null ? 360 : tap + params.turnaroundMinutes, x.mouldReadyMin - melt);
        tap = Math.max(start + melt, x.mouldReadyMin);
        return start;
      });
      const sim = simulateDay(date, h, { kind: "FIXED_STARTS", startsMin }, params, hashSeed(`trial-${date}`));
      await writeSimDay(tx, { factoryId: f.id, furnaceId: furnace.id, meterId: meter.id, timeZone: f.timeZone }, sim, grades);
    }
    await audit(tx, actor, "demo.trial", "factory", f.id, { from, days: TRIAL_DAYS, note: "SIMULATED days in which heats start just in time for their moulds." });
  });
  await analyseFactory(db, actor, "demo.trial");
  return { from, to: addDays(from, TRIAL_DAYS - 1) };
}
