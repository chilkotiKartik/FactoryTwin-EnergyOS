import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { and, eq, ne } from "drizzle-orm";
import { alerts, executionRecords, heats, meterReadings, meters, productionPlans, scheduleVersions } from "@/db/schema";
import type { Actor } from "@/server/context";
import { recordSimulatedOutcome } from "@/server/services/execution";
import { liveState, saveTaps } from "@/server/services/live";
import { closeLiveDay, dayOutcome } from "@/server/services/live-outcome";
import { addMember } from "@/server/services/team";
import { computeVerification } from "@/server/services/verification";
import { freshDb, IDS } from "../helpers/db";
import { livePlanDay } from "../helpers/live";

let t: Awaited<ReturnType<typeof freshDb>>;
let owner: Actor;
let operator: Actor;
let d: Awaited<ReturnType<typeof livePlanDay>>;

beforeAll(async () => {
  t = await freshDb();
  owner = await t.actor(IDS.ownerB, IDS.facB);
  operator = await t.actor((await addMember(t.db, owner, { email: "operator@foundry-b.test", name: "The OPERATOR", role: "OPERATOR" })).userId, IDS.facB);
});
afterAll(() => t.cleanup());
beforeEach(async () => {
  for (const x of [heats, productionPlans, meterReadings, alerts]) await t.db.delete(x).where(eq(x.factoryId, IDS.facB));
  d = await livePlanDay(t.db, owner);
});

const save = (taps: unknown[], min: number, who = owner) => saveTaps(t.db, who, d.planId, taps, d.at(min));
const heat = (i: number, start: number, pour: number) => [d.tap("START", d.h[i], start), d.tap("READY", d.h[i], pour), d.tap("POUR", d.h[i], pour)];
/** Three heats of 28, 23 and 23 min melting. The second waits 20 min. */
const pourAll = () => save([...heat(0, 600, 628), ...heat(1, 638, 681), ...heat(2, 691, 714)], 715);
const schedule = () => t.db.insert(scheduleVersions).values({ id: `sch_${d.planId}`, factoryId: IDS.facB, planId: d.planId, kind: "CURRENT_PRACTICE", status: "ACTIVE", version: 1, totals: {} });
const records = () => t.db.select().from(executionRecords).where(eq(executionRecords.planId, d.planId));

async function meterDay(provenance: "MEASURED" | "MANUAL") {
  const id = "mtr_live_b";
  await t.db.insert(meters).values({ id, factoryId: IDS.facB, name: "Main", intervalSeconds: 60 } as typeof meters.$inferInsert).onConflictDoNothing();
  const on = (m: number) => (m < 628 ? 540 : m >= 638 && m < 661 ? 540 : m >= 661 && m < 681 ? 60 : m >= 691 && m < 714 ? 540 : 2);
  const rows = Array.from({ length: 130 }, (_, i) => 595 + i).map((m) => ({ factoryId: IDS.facB, meterId: id, ts: d.at(m), powerKw: m < 600 ? 2 : on(m), energyKwh: (m < 600 ? 2 : on(m)) / 60, quality: "VALID", provenance }));
  await t.db.insert(meterReadings).values(rows as (typeof meterReadings.$inferInsert)[]);
}

describe("closing the day", () => {
  it("a real plant can record how its plan turned out", async () => {
    await schedule();
    await pourAll();
    const o = await closeLiveDay(t.db, owner, d.planId, d.at(800));
    expect(o).toMatchObject({ heatsPlanned: 3, heatsPoured: 3, waitMinutes: 20, waitPaise: null, waitFrom: "EXPECTED_MELT", kwh: null, weights: "PLANNED", evidence: "MANUAL", actualEndMin: 714 });
    expect(o.waitKwh).toBeCloseTo((20 * owner.factory.holdingKw) / 60);
    expect(await records()).toMatchObject([{ kind: "MEASURED_OUTCOME", provenance: "MANUAL", summary: { heats: 3, holdMinutes: 20 } }]);
  });

  it("a plan without a schedule still shows its result", async () => {
    await pourAll();
    await closeLiveDay(t.db, owner, d.planId, d.at(800));
    expect(await records()).toEqual([]);
    expect((await dayOutcome(t.db, owner, d.planId))!.heatsPoured).toBe(3);
  });

  it("taps from an offline phone still count after closing, later ones do not", async () => {
    await schedule();
    await save([...heat(0, 600, 628), ...heat(1, 638, 681)], 682);
    await closeLiveDay(t.db, owner, d.planId, d.at(800));
    const r = await save([d.tap("START", d.h[2], 740), d.tap("POUR", d.h[2], 790)], 805);
    expect(r.results.map((x) => x.status)).toEqual(["SAVED", "SAVED"]);
    expect((await dayOutcome(t.db, owner, d.planId))!.heatsPoured).toBe(3);
    expect(await records()).toHaveLength(2);
    expect((await save([d.tap("READY", d.h[2], 804)], 805)).results).toMatchObject([{ status: "REFUSED", reason: "The day is closed." }]);
  });

  it("a retry finishes what a failure cut off, and an ordinary repeat adds nothing", async () => {
    await schedule();
    await save(heat(0, 600, 628), 629);
    await closeLiveDay(t.db, owner, d.planId, d.at(800));
    // As if the write of the result had failed after the day was closed.
    await t.db.delete(executionRecords).where(eq(executionRecords.planId, d.planId));
    expect((await closeLiveDay(t.db, owner, d.planId, d.at(801))).heatsPoured).toBe(1);
    expect(await records()).toHaveLength(1);
    await expect(closeLiveDay(t.db, owner, d.planId, d.at(802))).rejects.toThrow("already closed");
    // The same for taps that came late: saved, but the result was not written again.
    const lateTaps = heat(1, 740, 790);
    const [first] = await records();
    await save(lateTaps, 805);
    await t.db.delete(executionRecords).where(ne(executionRecords.id, first.id));
    expect((await save(lateTaps, 806)).results.map((r) => r.status)).toEqual(["ALREADY", "ALREADY", "ALREADY"]);
    expect((await records()).at(-1)!.summary).toMatchObject({ heats: 2 });
    await save(lateTaps, 807);
    expect(await records()).toHaveLength(2);
  });

  it("is refused twice, while a heat melts, without any tap, and for an operator", async () => {
    await expect(closeLiveDay(t.db, owner, d.planId, d.at(610))).rejects.toThrow("Nothing has been tapped");
    await save([d.tap("START", d.h[0], 600)], 601);
    await expect(closeLiveDay(t.db, owner, d.planId, d.at(610))).rejects.toThrow("Heat 1 is still in the furnace.");
    await save([d.tap("POUR", d.h[0], 630)], 631);
    await expect(closeLiveDay(t.db, operator, d.planId, d.at(640))).rejects.toMatchObject({ code: "FORBIDDEN" });
    const two = await Promise.allSettled([closeLiveDay(t.db, owner, d.planId, d.at(640)), closeLiveDay(t.db, owner, d.planId, d.at(640))]);
    expect(two.map((x) => x.status).sort()).toEqual(["fulfilled", "rejected"]);
    await expect(closeLiveDay(t.db, owner, d.planId, d.at(641))).rejects.toMatchObject({ code: "CONFLICT" });
  });

  it("a heat nobody poured does not keep an old day open for ever", async () => {
    await save([d.tap("START", d.h[0], 600)], 601);
    expect((await closeLiveDay(t.db, owner, d.planId, d.at(900))).heatsPoured).toBe(0);
  });

  it("measured readings give measured energy; typed-in ones never do", async () => {
    await meterDay("MEASURED");
    await pourAll();
    const o = await closeLiveDay(t.db, owner, d.planId, d.at(800));
    expect(o).toMatchObject({ waitFrom: "METER", evidence: "MEASURED", waitMinutes: 20 });
    expect(o.kwh).toBeCloseTo(((28 + 23 + 23) * 540 + 20 * 60) / 60, 0);
    await t.db.update(meterReadings).set({ provenance: "MANUAL" }).where(eq(meterReadings.factoryId, IDS.facB));
    expect(await dayOutcome(t.db, owner, d.planId)).toMatchObject({ waitFrom: "EXPECTED_MELT", evidence: "MANUAL", kwh: null });
  });

  it("a weight corrected in the heat log is used and said", async () => {
    await pourAll();
    await closeLiveDay(t.db, owner, d.planId, d.at(800));
    await t.db.update(heats).set({ pouredKg: 400, revision: 2 }).where(and(eq(heats.factoryId, IDS.facB), eq(heats.heatNo, "H01")));
    expect(await dayOutcome(t.db, owner, d.planId)).toMatchObject({ weights: "ENTERED", tonnes: 1.4 });
  });

  it("the savings page still loads for that day", async () => {
    await schedule();
    await pourAll();
    await closeLiveDay(t.db, owner, d.planId, d.at(800));
    const v = await computeVerification(t.db, owner, d.planDate, d.planDate, { capexInr: 0, opexInrPerYear: 0, operatingDaysPerYear: 300, realisationPct: 70 } as Parameters<typeof computeVerification>[4]);
    expect(v.comparison.tonnesPoured).toBeCloseTo(1.5);
  });

  it("phones get the result once the day is closed", async () => {
    await pourAll();
    await closeLiveDay(t.db, owner, d.planId, d.at(800));
    const s = await liveState(t.db, operator, { after: 0, screen: "FURNACE", now: d.at(801) });
    expect(s.outcome).toMatchObject({ heatsPoured: 3 });
  });
});

describe("a sample factory", () => {
  it("never calls anything measured, and will not simulate a plan that was run live", async () => {
    const a = await t.actor(IDS.ownerA, IDS.facA);
    const p = await livePlanDay(t.db, a, "2027-03-02");
    const at = p.at(700);
    await saveTaps(t.db, a, p.planId, [p.tap("START", p.h[0], 600), p.tap("POUR", p.h[0], 660)], at);
    await expect(recordSimulatedOutcome(t.db, a, p.planId)).rejects.toThrow("This plan was run live. Close the day instead.");
    expect((await closeLiveDay(t.db, a, p.planId, at)).evidence).toBe("SIMULATED");
  });
});

describe("late moulds and the meter", () => {
  it("one late tap, sent twice, raises one alert", async () => {
    const late = d.tap("LATE", d.h[0], 590, { value: 673 });
    await save([late], 590);
    await save([late], 591);
    const all = await t.db.select().from(alerts).where(eq(alerts.factoryId, IDS.facB));
    await t.db.delete(alerts).where(eq(alerts.factoryId, IDS.facB));
    await save([late], 592);
    expect(await t.db.select().from(alerts).where(eq(alerts.factoryId, IDS.facB))).toHaveLength(1);
    expect(all).toMatchObject([{ kind: "MOULD_LATE", title: "Mould 1 is 45 min late", href: "/live/supervisor" }]);
  });

  const raised = async () => (await t.db.select().from(alerts).where(eq(alerts.factoryId, IDS.facB))).sort((a, b) => a.title.localeCompare(b.title));

  it("a second late mould raises its own alert while the first waits for an answer", async () => {
    await save([d.tap("LATE", d.h[0], 590, { value: 673 })], 590);
    await save([d.tap("LATE", d.h[1], 591, { value: 760 })], 591);
    const [first, second] = await raised();
    expect(first.title).toBe("Mould 1 is 45 min late");
    expect(second.title).toMatch(/^Mould 2 is \d+ min late$/);
    expect(second.body).toBe("It should be ready at 12:40. Choose the start of heat 1 first, on the supervisor screen.");
  });

  it("a late mould that only starts to matter later raises its alert then", async () => {
    // Heat 2 starts after the wait of heat 1, so its mould comes in time until heat 1 is ready sooner.
    await save([d.tap("LATE", d.h[0], 590, { value: 673 }), d.tap("LATE", d.h[1], 590, { value: 700 })], 590);
    expect((await raised()).map((a) => a.title)).toEqual(["Mould 1 is 45 min late"]);
    await save([d.tap("READY", d.h[0], 595)], 595);
    expect((await raised()).map((a) => a.title)).toEqual(["Mould 1 is 45 min late", "Mould 2 is 39 min late"]);
  });

  it("only fresh readings make a suggestion, and only on the furnace screen", async () => {
    await meterDay("MEASURED");
    // Readings end at minute 724. Heat 3 is melting on the meter from 691 but nobody tapped.
    await save([...heat(0, 600, 628), ...heat(1, 638, 681)], 682);
    await t.db.delete(meterReadings).where(and(eq(meterReadings.factoryId, IDS.facB), eq(meterReadings.powerKw, 2)));
    const ask = (screen: "FURNACE" | "MOULDING", min: number) => liveState(t.db, owner, { after: 0, screen, now: d.at(min) }).then((s) => s.hints);
    expect(await ask("FURNACE", 714)).toEqual([{ kind: "START", heatId: d.h[2], atMin: 691 }]);
    expect(await ask("MOULDING", 714)).toEqual([]);
    expect(await ask("FURNACE", 725)).toEqual([]);
  });
});
