import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { anomalies, delays, heats, liveClosures, liveEvents, liveScreens, plannedHeats, productionPlans } from "@/db/schema";
import { addDays } from "@/domain/time";
import type { Actor } from "@/server/context";
import { createHeat, updateHeat } from "@/server/services/heats";
import { currentLivePlanId, liveState, saveTaps } from "@/server/services/live";
import { addMember } from "@/server/services/team";
import { freshDb, IDS } from "../helpers/db";
import { livePlanDay } from "../helpers/live";

let t: Awaited<ReturnType<typeof freshDb>>;
let owner: Actor;
let operator: Actor;
let moulder: Actor;
let d: Awaited<ReturnType<typeof livePlanDay>>;

beforeAll(async () => {
  t = await freshDb();
  owner = await t.actor(IDS.ownerB, IDS.facB);
  const add = async (role: string) => t.actor((await addMember(t.db, owner, { email: `${role.toLowerCase()}@foundry-b.test`, name: `The ${role}`, role })).userId, IDS.facB);
  operator = await add("OPERATOR");
  moulder = await add("MOULDER");
});
afterAll(() => t.cleanup());
beforeEach(async () => {
  await t.db.delete(heats).where(eq(heats.factoryId, IDS.facB));
  await t.db.delete(productionPlans).where(eq(productionPlans.factoryId, IDS.facB));
  d = await livePlanDay(t.db, owner);
});

const save = (a: Actor, taps: unknown[], min: number) => saveTaps(t.db, a, d.planId, taps, d.at(min));
const statuses = async (p: ReturnType<typeof save>) => (await p).results.map((r) => r.status);
const reason = async (p: ReturnType<typeof save>) => (await p).results.at(-1)!.reason;
const log = () => t.db.select().from(heats).where(eq(heats.factoryId, IDS.facB));

describe("taps become the heat log", () => {
  it("a poured heat lands in the log, linked to its plan", async () => {
    const r = await save(owner, [d.tap("START", d.h[0], 600), d.tap("READY", d.h[0], 630), d.tap("POUR", d.h[0], 650)], 651);
    expect(r.poured).toBe(true);
    expect(await log()).toMatchObject([
      { plannedHeatId: d.h[0], heatNo: "H01", startAt: d.at(600), tapAt: d.at(650), mouldReadyAt: d.at(630), mouldSet: 1, provenance: "MANUAL", dayDate: d.planDate, grade: "FG260", orderCode: "PO-1", chargeKg: 500, pouredKg: 500 },
    ]);
  });

  it("sending the same tap twice stores it once", async () => {
    const s = d.tap("START", d.h[0], 600);
    expect(await statuses(save(owner, [s], 601))).toEqual(["SAVED"]);
    expect(await statuses(save(owner, [s], 602))).toEqual(["ALREADY"]);
    expect(await t.db.select().from(liveEvents)).toHaveLength(1);
  });

  it("two phones at once: one counts, the other hears it was already done", async () => {
    const both = await Promise.all([statuses(save(owner, [d.tap("START", d.h[0], 600)], 601)), statuses(save(operator, [d.tap("START", d.h[0], 600)], 601))]);
    expect(both.flat().sort()).toEqual(["ALREADY", "SAVED"]);
    expect(await reason(save(operator, [d.tap("START", d.h[0], 603)], 604))).toBe("Heat 1 was already started at 10:00.");
    const own = d.tap("POUR", d.h[0], 650);
    await save(operator, [own], 651);
    expect(await reason(save(operator, [own], 652))).toBeNull();
    expect(await reason(save(owner, [d.tap("POUR", d.h[0], 655)], 656))).toBe("Heat 1 was already poured at 10:50.");
  });

  it("links a heat typed by hand and leaves its figures alone", async () => {
    await createHeat(t.db, owner, { heatNo: "H01", chargeKg: 480, pouredKg: 470, startAt: `${d.planDate}T00:10`, tapAt: `${d.planDate}T00:55` });
    await save(owner, [d.tap("START", d.h[0], 11), d.tap("POUR", d.h[0], 56)], 57);
    expect(await log()).toMatchObject([{ pouredKg: 470, plannedHeatId: d.h[0], startAt: d.at(10) }]);
    const pour = (await t.db.select().from(liveEvents)).at(-1)!;
    expect(await statuses(save(owner, [d.tap("UNDO", d.h[0], 58, { undoes: pour.id })], 58))).toEqual(["SAVED"]);
    expect(await log()).toMatchObject([{ pouredKg: 470, plannedHeatId: null }]);
  });

  it("a heat poured after midnight stays on the plan's day", async () => {
    await save(owner, [d.tap("START", d.h[0], 1430), d.tap("POUR", d.h[0], 1470)], 1471);
    expect(await log()).toMatchObject([{ dayDate: d.planDate, tapAt: d.at(1470) }]);
  });

  it("a night heat typed by hand after midnight is linked, not logged twice", async () => {
    const next = addDays(d.planDate, 1);
    await createHeat(t.db, owner, { heatNo: "H01", chargeKg: 480, pouredKg: 470, startAt: `${next}T00:10`, tapAt: `${next}T00:55` }).catch((e) => {
      throw new Error(JSON.stringify(e));
    });
    await save(owner, [d.tap("START", d.h[0], 1450), d.tap("POUR", d.h[0], 1495)], 1496);
    expect(await log()).toMatchObject([{ pouredKg: 470, plannedHeatId: d.h[0], dayDate: next }]);
  });

  it("correcting a night heat keeps it on its plan's day, and tomorrow's heat 1 gets its own row", async () => {
    const y = await livePlanDay(t.db, owner, addDays(d.planDate, -1));
    await saveTaps(t.db, owner, y.planId, [y.tap("START", y.h[0], 1450), y.tap("POUR", y.h[0], 1495)], y.at(1496));
    const [night] = await log();
    await updateHeat(t.db, owner, night.id, 1, { heatNo: "H01", chargeKg: 500, pouredKg: 470, startAt: `${d.planDate}T00:10`, tapAt: `${d.planDate}T00:55`, mouldSet: 1 });
    expect(await log()).toMatchObject([{ dayDate: y.planDate, pouredKg: 470, plannedHeatId: y.h[0] }]);
    await save(owner, [d.tap("START", d.h[0], 600), d.tap("POUR", d.h[0], 650)], 651);
    const rows = await log();
    expect(rows).toHaveLength(2);
    expect(rows.find((r) => r.plannedHeatId === y.h[0])).toMatchObject({ pouredKg: 470, startAt: d.at(10) });
    expect(rows.find((r) => r.plannedHeatId === d.h[0])).toMatchObject({ dayDate: d.planDate, startAt: d.at(600) });
  });

  it("a different heat that already has the number never swallows a poured one", async () => {
    await createHeat(t.db, owner, { heatNo: "H01", chargeKg: 480, pouredKg: 470, startAt: `${d.planDate}T00:10`, tapAt: `${d.planDate}T00:55` });
    expect(await statuses(save(owner, [d.tap("START", d.h[0], 600), d.tap("POUR", d.h[0], 650)], 651))).toEqual(["SAVED", "SAVED"]);
    const rows = (await log()).sort((a, b) => a.startAt - b.startAt);
    expect(rows).toMatchObject([
      { heatNo: "H01", plannedHeatId: null, pouredKg: 470 },
      { heatNo: "H01-2", plannedHeatId: d.h[0], startAt: d.at(600) },
    ]);
  });

  it("one refused tap does not stop the others", async () => {
    expect(await statuses(save(owner, [d.tap("START", d.h[0], 600), d.tap("START", d.h[1], 610), d.tap("POUR", d.h[0], 650)], 651))).toEqual(["SAVED", "REFUSED", "SAVED"]);
  });
});

describe("who and when", () => {
  it("each role does its own part", async () => {
    expect(await reason(save(operator, [d.tap("READY", d.h[0], 600)], 601))).toBe("Your role cannot do this.");
    expect(await reason(save(moulder, [d.tap("START", d.h[0], 600)], 601))).toBe("Your role cannot do this.");
    expect(await reason(save(moulder, [d.tap("SKIP", d.h[0], 600)], 601))).toBe("Your role cannot do this.");
    expect(await statuses(save(moulder, [d.tap("LATE", d.h[0], 600, { value: 700 })], 601))).toEqual(["SAVED"]);
    expect(await statuses(save(operator, [d.tap("START", d.h[0], 600)], 601))).toEqual(["SAVED"]);
  });

  it("another factory's plan is not found", async () => {
    await expect(saveTaps(t.db, await t.actor(IDS.ownerA), d.planId, [d.tap("START", d.h[0], 600)], d.at(601))).rejects.toMatchObject({ code: "NOT_FOUND" });
    await expect(liveState(t.db, await t.actor(IDS.ownerA), { after: 0, screen: null, planId: d.planId })).rejects.toMatchObject({ code: "NOT_FOUND" });
  });

  it("refuses a clock that runs ahead, very old taps and an impossible late time", async () => {
    expect(await reason(save(owner, [d.tap("START", d.h[0], 610)], 600))).toBe("This phone's clock is ahead. Check its time.");
    expect(await reason(save(owner, [d.tap("START", d.h[0], 10)], 1200))).toBe("This tap is too old to add. Use the heat log.");
    expect(await reason(save(owner, [d.tap("LATE", d.h[0], 600, { value: 599 })], 600))).toBe("Give a time after now, no more than 8 hours late.");
    expect(await reason(save(owner, [d.tap("LATE", d.h[0], 600)], 600))).toBe("Give a time after now, no more than 8 hours late.");
  });

  it("a late mould can be reported long before its heat is due", async () => {
    // Heat 3 needs its mould around 11:45. At 01:40 a time 45 min after that is more than 8 hours away.
    expect(await statuses(save(owner, [d.tap("LATE", d.h[2], 100, { value: 750 })], 100))).toEqual(["SAVED"]);
    expect(await reason(save(owner, [d.tap("LATE", d.h[2], 101, { value: 1300 })], 101))).toBe("Give a time after now, no more than 8 hours late.");
  });

  it("rejects malformed input as a whole", async () => {
    await expect(save(owner, [{ id: "x" }], 600)).rejects.toMatchObject({ code: "VALIDATION" });
    await expect(save(owner, Array.from({ length: 51 }, () => d.tap("KEEP", d.h[0], 600)), 600)).rejects.toMatchObject({ code: "VALIDATION" });
  });
});

describe("undo", () => {
  const pourOne = async () => {
    const s = d.tap("START", d.h[0], 600);
    const p = d.tap("POUR", d.h[0], 650);
    await save(owner, [s, p], 650);
    return { s, p };
  };
  it("takes the logged heat out again, even after the energy check flagged it", async () => {
    const { p } = await pourOne();
    const row = (await log())[0];
    await t.db.insert(anomalies).values({ id: "an1", factoryId: IDS.facB, heatId: row.id, rule: "X", modelVersion: "1", expectedKwh: 1, thresholdKwh: 1, evidenceLevel: "HYPOTHESIS", explanation: "x", findings: [], investigation: [], provenance: "MANUAL", detectedAt: 1 });
    expect(await statuses(save(owner, [d.tap("UNDO", d.h[0], 651, { undoes: p.id })], 651))).toEqual(["SAVED"]);
    expect(await log()).toHaveLength(0);
  });
  it("is refused once the heat was corrected or explained in the log", async () => {
    const { p } = await pourOne();
    const row = (await log())[0];
    const undo = () => reason(save(owner, [d.tap("UNDO", d.h[0], 651, { undoes: p.id })], 651));
    await t.db.insert(delays).values({ id: "dl1", factoryId: IDS.facB, heatId: row.id, dayDate: d.planDate, shift: "A", code: "CRANE_WAIT", phase: "LIQUID_WAITING", startAt: d.at(645), minutes: 5, kwh: 5, costPaise: 0, provenance: "MANUAL", createdBy: owner.userId });
    expect(await undo()).toBe("This heat was changed in the heat log. Correct it there.");
    await t.db.delete(delays).where(eq(delays.id, "dl1"));
    await t.db.update(heats).set({ revision: 2 }).where(eq(heats.id, row.id));
    expect(await undo()).toBe("This heat was changed in the heat log. Correct it there.");
  });
  it("only your own last tap, for 5 minutes", async () => {
    const { s, p } = await pourOne();
    expect(await reason(save(operator, [d.tap("UNDO", d.h[0], 651, { undoes: p.id })], 651))).toBe("Only your own last tap can be taken back.");
    expect(await reason(save(owner, [d.tap("UNDO", d.h[0], 651, { undoes: s.id })], 651))).toBe("Only your own last tap can be taken back.");
    expect(await reason(save(owner, [d.tap("UNDO", d.h[0], 656, { undoes: p.id })], 656))).toBe("That was more than 5 minutes ago. Correct it in the heat log.");
  });
  it("a start stays while somebody else's pour stands on it", async () => {
    const s = d.tap("START", d.h[0], 600);
    const p = d.tap("POUR", d.h[0], 602);
    await save(owner, [s], 600);
    await save(operator, [p], 602);
    const undo = (min: number) => save(owner, [d.tap("UNDO", d.h[0], min, { undoes: s.id })], min);
    expect(await reason(undo(603))).toBe("Heat 1 is already poured. The pour has to be taken back first.");
    expect(await log()).toHaveLength(1);
    await save(operator, [d.tap("UNDO", d.h[0], 603, { undoes: p.id })], 603);
    expect(await statuses(undo(604))).toEqual(["SAVED"]);
    expect(await log()).toHaveLength(0);
  });
  it("cannot reopen a heat when a later one is running", async () => {
    const { p } = await pourOne();
    await save(operator, [d.tap("START", d.h[1], 660)], 660);
    await t.db.update(liveEvents).set({ receivedAt: d.at(660) }).where(eq(liveEvents.id, p.id));
    expect(await reason(save(owner, [d.tap("UNDO", d.h[0], 661, { undoes: p.id })], 661))).toBe("A later heat has already started.");
  });
});

describe("what the phones are told", () => {
  it("only what is new, with times in the plan's day", async () => {
    await save(owner, [d.tap("START", d.h[0], 600), d.tap("LATE", d.h[1], 601, { value: 720 })], 602);
    const all = await liveState(t.db, operator, { after: 0, screen: "FURNACE", now: d.at(602) });
    expect(all.events).toMatchObject([{ kind: "START", atMin: 600, value: null }, { kind: "LATE", atMin: 601, value: 720, userName: owner.name }]);
    expect(all.me).toMatchObject({ furnace: true, moulding: false, decide: false, close: false });
    expect((await liveState(t.db, operator, { after: all.events[0].seq, screen: null, now: d.at(602) })).events).toHaveLength(1);
    expect((await liveState(t.db, operator, { after: all.last, screen: null, now: d.at(602) })).events).toHaveLength(0);
  });

  it("without a tariff or an approved plan it still works, and says so", async () => {
    const s = await liveState(t.db, owner, { after: 0, screen: null, now: d.at(500) });
    expect(s.day!.bands).toBeNull();
    expect(s.plan!.approved).toBe(false);
    expect(s.day!.heats.map((h) => [h.plannedStartMin, h.meltMin])).toEqual([[600, 23], [638, 23], [671, 23]]);
  });

  it("uses the approved start times in the demo factory", async () => {
    const a = await t.actor(IDS.supervisorA);
    const plan = (await t.db.select().from(productionPlans).where(eq(productionPlans.factoryId, IDS.facA)))[0];
    const s = await liveState(t.db, a, { after: 0, screen: null, planId: plan.id });
    expect(s.day!.bands!.length).toBeGreaterThan(1);
    expect(s.day!.bands!.at(-1)!.toMin).toBe(1440);
    expect(s.day!.heats).toHaveLength(12);
    expect(s.day!.heats[0].meltMin).toBe(35);
  });

  it("remembers when each phone was last heard, at most every 20 s", async () => {
    const seen = async () => (await t.db.select().from(liveScreens))[0]?.lastSeenAt;
    const poll = (ms: number) => liveState(t.db, owner, { after: 0, screen: "FURNACE", now: d.at(600) + ms });
    await poll(0);
    await poll(15_000);
    expect(await seen()).toBe(d.at(600));
    expect((await poll(25_000)).seen).toEqual({ FURNACE: d.at(600) + 25_000, MOULDING: null, SUPERVISOR: null });
  });

  it("a moulding phone does not count as the furnace phone", async () => {
    await liveState(t.db, moulder, { after: 0, screen: "FURNACE", now: d.at(600) });
    expect(await t.db.select().from(liveScreens)).toHaveLength(0);
  });

  it("stays on yesterday's shift past midnight, until it is finished, closed or forgotten", async () => {
    const y = await livePlanDay(t.db, owner, addDays(d.planDate, -1));
    const now = d.at(20);
    expect(await currentLivePlanId(t.db, owner, now)).toBe(d.planId);
    await saveTaps(t.db, owner, y.planId, [y.tap("START", y.h[0], 1430)], y.at(1431));
    expect(await currentLivePlanId(t.db, owner, now)).toBe(y.planId);
    const morning = await liveState(t.db, owner, { after: 0, screen: null, now: d.at(420) });
    expect([morning.plan!.id, morning.notClosed!.id]).toEqual([d.planId, y.planId]);
    await t.db.insert(liveClosures).values({ planId: y.planId, factoryId: IDS.facB, closedAt: now, closedBy: "x", closedByName: "X" });
    expect(await currentLivePlanId(t.db, owner, now)).toBe(d.planId);
    expect((await liveState(t.db, owner, { after: 0, screen: null, now })).notClosed).toBeNull();
  });

  it("stays on last night's shift after its last pour, for the undo and the closing", async () => {
    const y = await livePlanDay(t.db, owner, addDays(d.planDate, -1), 1);
    await saveTaps(t.db, owner, y.planId, [y.tap("START", y.h[0], 1430), y.tap("POUR", y.h[0], 1485)], y.at(1486));
    expect(await currentLivePlanId(t.db, owner, d.at(47))).toBe(y.planId);
    expect(await currentLivePlanId(t.db, owner, d.at(200))).toBe(y.planId);
    // Today's plan starts at 10:00; a start at 01:30 would need the screens by 01:15.
    await t.db.update(productionPlans).set({ currentPracticeStartMin: 90 }).where(eq(productionPlans.id, d.planId));
    expect(await currentLivePlanId(t.db, owner, d.at(48))).toBe(y.planId);
    expect(await currentLivePlanId(t.db, owner, d.at(76))).toBe(d.planId);
  });

  it("has nothing to show on a day without a plan", async () => {
    await t.db.delete(plannedHeats).where(eq(plannedHeats.planId, d.planId));
    await t.db.delete(productionPlans).where(eq(productionPlans.id, d.planId));
    expect(await liveState(t.db, owner, { after: 0, screen: null })).toMatchObject({ plan: null, day: null, events: [], last: 0 });
  });
});
