import { and, eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import { DEFAULT_BILL_CONFIG } from "@/domain/bill";
import { DEFAULT_CHARGE } from "@/domain/charge";
import { HANDOVER_ITEMS } from "@/domain/delays";
import type { Actor } from "@/server/context";
import { billMonths, contractAdvice, getBillConfig, monthBill, saveActualBill, saveBillConfig } from "@/server/services/bills";
import { applyGridFactor, carbonReport, getCarbonSettings, saveCarbonSettings } from "@/server/services/carbon";
import { deleteChargeMix, getChargeSettings, listChargeMixes, saveChargeMix, saveChargeSettings } from "@/server/services/charges";
import { resetScenario } from "@/server/services/demo";
import { buildExport } from "@/server/services/exports";
import { liningOverview, recordLiningCheck, retireLining, startLining } from "@/server/services/linings";
import { acceptHandover, deleteDelay, listDelays, listHandovers, recordDelay, shiftOf, shiftSnapshot, signHandover, unexplainedTime } from "@/server/services/shifts";
import { addAdjustment, createStudy, getStudy, issueStudy, listStudies, removeAdjustment, simulateTrial, type StudyResult } from "@/server/services/studies";
import { readingsBetween } from "@/server/services/common";
import { freshDb, IDS } from "../helpers/db";

let ctx: Awaited<ReturnType<typeof freshDb>>;
let owner: Actor, supervisor: Actor, operator: Actor, analyst: Actor, ownerB: Actor;
const DAY = "2026-10-20";

beforeAll(async () => {
  ctx = await freshDb();
  owner = (await ctx.actor(IDS.ownerA))!;
  supervisor = (await ctx.actor(IDS.supervisorA))!;
  operator = (await ctx.actor(IDS.operatorA))!;
  analyst = (await ctx.actor(IDS.analystA))!;
  ownerB = (await ctx.actor(IDS.ownerB, IDS.facB))!;
});
afterAll(() => ctx.cleanup());

describe("electricity bill", () => {
  it("rebuilds the month from the meter and names the heats at the peak", async () => {
    const months = await billMonths(ctx.db, owner);
    expect(months).toEqual(["2026-10", "2026-09"]);
    const b = (await monthBill(ctx.db, owner, "2026-10"))!;
    expect(b.coveredDays).toBe(20);
    const [sum] = await ctx.client.execute("select sum(energy_kwh) k from meter_readings where factory_id='fac_foundry_a_sim' and ts >= 1790793000000").then((r) => r.rows);
    expect(b.furnaceKwh).toBeCloseTo(Number(sum.k), 3); // from 1 October, local midnight
    expect(b.usage.kwh).toBeGreaterThan(b.furnaceKwh);
    expect(b.usage.mdKva).toBeGreaterThan(550);
    expect(b.usage.mdKva).toBeLessThan(700);
    expect(b.peaks).toHaveLength(10);
    expect(b.peaks[0].kva).toBe(b.usage.mdKva);
    expect(b.peaks[0].heats.length).toBeGreaterThan(0);
    expect(b.fullMonth!.total).toBeGreaterThan(b.bill.total);
    expect(b.bill.lines.reduce((t, l) => t + l.amount, 0)).toBeCloseTo(b.bill.total, 1);
    expect(b.evidence).toBe("SIMULATED");
    expect(await monthBill(ctx.db, owner, "2020-01")).toBeNull();
    const advice = await contractAdvice(ctx.db, owner, months);
    expect(advice!.months).toBe(2);
    expect(await contractAdvice(ctx.db, owner, months, b)).toEqual(advice);
  });
  it("loads readings in time order, to the last digit, and only this factory's", async () => {
    const meter = (await ctx.db.query.meters.findFirst({ where: eq(s.meters.factoryId, IDS.facB) }))!;
    const row = (minute: number, energyKwh: number, quality: "OK" | "INVALID" = "OK") => ({ factoryId: IDS.facB, meterId: meter.id, ts: minute * 60000, powerKw: 100 / 3, energyKwh, quality, provenance: "MANUAL" as const });
    await ctx.db.insert(s.meterReadings).values([row(3, 0.1 + 0.2), row(1, 1 / 3), row(2, 1e-17, "INVALID"), row(4, 5)]);
    expect(await readingsBetween(ctx.db, IDS.facB, 60000, 240000)).toEqual([
      { ts: 60000, powerKw: 100 / 3, energyKwh: 1 / 3, quality: "OK", provenance: "MANUAL" },
      { ts: 120000, powerKw: 100 / 3, energyKwh: 1e-17, quality: "INVALID", provenance: "MANUAL" },
      { ts: 180000, powerKw: 100 / 3, energyKwh: 0.1 + 0.2, quality: "OK", provenance: "MANUAL" },
    ]);
    expect(await readingsBetween(ctx.db, IDS.facA, 60000, 240000)).toEqual([]);
    await ctx.db.delete(s.meterReadings).where(and(eq(s.meterReadings.factoryId, IDS.facB), eq(s.meterReadings.provenance, "MANUAL")));
  });
  it("only people who set tariffs may change rates, and a stale save is refused", async () => {
    const cfg = { ...DEFAULT_BILL_CONFIG, contractKva: 800 };
    await expect(saveBillConfig(ctx.db, operator, cfg, 0)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await saveBillConfig(ctx.db, owner, cfg, 0);
    expect((await getBillConfig(ctx.db, owner)).value.contractKva).toBe(800);
    await expect(saveBillConfig(ctx.db, owner, cfg, 0)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(saveBillConfig(ctx.db, owner, { ...cfg, powerFactor: 1.4 }, 1)).rejects.toThrow(/Power factor/);
    const z = cfg.zones[0];
    await expect(saveBillConfig(ctx.db, owner, { ...cfg, zones: [z, z] }, 1)).rejects.toThrow(/overlap/);
    expect((await getBillConfig(ctx.db, ownerB)).value.contractKva).toBe(700);
  });
  it("stores one actual bill per month", async () => {
    await saveActualBill(ctx.db, owner, { month: "2026-10", total: 1234567.89, kwh: 90000, maxDemandKva: 640, note: "" });
    await saveActualBill(ctx.db, owner, { month: "2026-10", total: 1000000, kwh: null, maxDemandKva: null, note: "corrected" });
    expect((await monthBill(ctx.db, owner, "2026-10"))!.actual!.totalPaise).toBe(100000000);
    expect(await ctx.db.select().from(s.utilityBills)).toHaveLength(1);
    await expect(saveActualBill(ctx.db, operator, { month: "2026-10", total: 1, kwh: null, maxDemandKva: null, note: "" })).rejects.toMatchObject({ code: "FORBIDDEN" });
  });
});

describe("charge mix", () => {
  const mix = { name: "Mix one", gradeId: "FG260", lines: [{ materialId: "steel", kg: 200 }, { materialId: "returns", kg: 225 }, { materialId: "pig", kg: 75 }] };
  it("recalculates on the server, refuses an overfull furnace, and stays in its factory", async () => {
    const { id } = await saveChargeMix(ctx.db, supervisor, { ...mix, result: { cost: 1 } });
    const [m] = await listChargeMixes(ctx.db, analyst);
    expect(m.result.cost).toBeGreaterThan(10000);
    await expect(saveChargeMix(ctx.db, supervisor, mix)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(saveChargeMix(ctx.db, supervisor, { ...mix, name: "Big", lines: [{ materialId: "steel", kg: 900 }] })).rejects.toThrow(/furnace holds 500 kg/);
    await expect(saveChargeMix(ctx.db, operator, { ...mix, name: "x1" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    expect(await listChargeMixes(ctx.db, ownerB)).toHaveLength(0);
    await expect(deleteChargeMix(ctx.db, ownerB, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    // A later price change does not rewrite what was saved.
    const st = await getChargeSettings(ctx.db, supervisor);
    await saveChargeSettings(ctx.db, supervisor, { ...st.value, materials: st.value.materials.map((x) => ({ ...x, price: 99 })) }, st.revision);
    expect((await listChargeMixes(ctx.db, owner))[0].result.cost).toBe(m.result.cost);
    await deleteChargeMix(ctx.db, supervisor, id);
    expect(await listChargeMixes(ctx.db, owner)).toHaveLength(0);
  });
  it("starts real factories without prices", async () => {
    expect((await getChargeSettings(ctx.db, ownerB)).value).toEqual(DEFAULT_CHARGE);
  });
});

describe("lining", () => {
  it("counts heats from the log and keeps the record straight", async () => {
    const o = (await liningOverview(ctx.db, operator)).active!;
    expect(o.checks.map((c) => c.heats)).toEqual([48, 96, 144]);
    expect(o.heatsNow).toBe(156);
    expect(o.outlook.state).toBe("ON_TRACK");
    expect(o.outlook.heatsLeft).toBeGreaterThan(40);
    expect(o.energy.length).toBeGreaterThan(3);
    const c = { liningId: o.lining.id, day: DAY, minMm: 56, position: "Slag line", note: "" };
    await expect(recordLiningCheck(ctx.db, operator, { ...c, minMm: 60 })).rejects.toThrow(/does not grow back/);
    await expect(recordLiningCheck(ctx.db, analyst, c)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(recordLiningCheck(ctx.db, ownerB, c)).rejects.toMatchObject({ code: "NOT_FOUND" });
    await recordLiningCheck(ctx.db, operator, c);
    await expect(recordLiningCheck(ctx.db, operator, c)).rejects.toMatchObject({ code: "CONFLICT" });
    expect((await liningOverview(ctx.db, operator)).active!.outlook.heatsSinceCheck).toBe(0);
  });
  it("replaces a lining only after the old one is out", async () => {
    const id = (await liningOverview(ctx.db, owner)).active!.lining.id;
    const next = { name: "Lining 15", material: "", installedOn: "2026-10-21", installedMm: 75, limitMm: 45, limitSource: "Maker", plannedHeats: 150, heatsBefore: 0 };
    await expect(startLining(ctx.db, supervisor, next)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(retireLining(ctx.db, operator, { liningId: id, day: DAY, reason: "worn out" })).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(retireLining(ctx.db, supervisor, { liningId: id, day: "2026-10-12", reason: "worn out" })).rejects.toThrow(/after that date/);
    await retireLining(ctx.db, supervisor, { liningId: id, day: DAY, reason: "worn out" });
    await expect(startLining(ctx.db, supervisor, { ...next, limitSource: "" })).rejects.toThrow(/who gave/);
    await expect(startLining(ctx.db, supervisor, { ...next, installedOn: DAY })).rejects.toThrow(/after that day/);
    await startLining(ctx.db, supervisor, next);
    const o = await liningOverview(ctx.db, owner);
    expect(o.active!.outlook.state).toBe("NO_CHECK");
    expect(o.active!.heatsNow).toBe(0);
    expect(o.history[0].heats).toBe(156);
  });
});

describe("delays and handover", () => {
  it("offers the unexplained waits of the day and closes each when a reason is given", async () => {
    const before = await unexplainedTime(ctx.db, operator, DAY);
    expect(before.length).toBeGreaterThan(0);
    const w = before[0];
    const input = { heatId: w.heatId, code: "MOULD_NOT_READY", phase: w.phase, startAt: w.startAt, minutes: w.minutes, note: "" };
    await expect(recordDelay(ctx.db, analyst, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(recordDelay(ctx.db, operator, { ...input, code: "BAD_LUCK" })).rejects.toThrow(/Choose a reason/);
    const { id } = await recordDelay(ctx.db, operator, input);
    expect(await unexplainedTime(ctx.db, operator, DAY)).toHaveLength(before.length - 1);
    await expect(recordDelay(ctx.db, operator, { ...input, startAt: w.startAt + 60000, minutes: 1 })).rejects.toThrow(/already covers/);
    const d = (await ctx.db.query.delays.findFirst({ where: eq(s.delays.id, id) }))!;
    if (w.phase === "LIQUID_WAITING") {
      expect(d.kwh).toBeCloseTo(w.minutes, 6);
      expect(d.costPaise).toBeGreaterThan(0);
    } else expect(d.kwh).toBe(0);
    await expect(deleteDelay(ctx.db, ownerB, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
    const seeded = (await listDelays(ctx.db, operator, "2026-10-01", "2026-10-10"))[0];
    await expect(deleteDelay(ctx.db, operator, seeded.d.id)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const csv = await buildExport(ctx.db, owner, "delays", DAY, DAY);
    expect(JSON.stringify(csv)).toMatch(/Mould not ready/);
  });
  it("a night delay belongs to the evening it began", () => {
    expect(shiftOf(Date.UTC(2026, 9, 20, 20, 30), "Asia/Kolkata")).toEqual({ day: "2026-10-20", shift: "C" }); // 02:00 on the 21st
  });
  it("needs every answer, a different person to accept, and then stays closed", async () => {
    const items = Object.fromEntries(HANDOVER_ITEMS.map((i) => [i.id, { state: "OK", note: "" }]));
    const h = { day: DAY, shift: "A", items, message: "" };
    const missing = Object.fromEntries(Object.entries(items).filter(([k]) => k !== "safety"));
    await expect(signHandover(ctx.db, operator, { ...h, items: missing })).rejects.toThrow(/Safety/);
    await expect(signHandover(ctx.db, operator, { ...h, items: { ...items, cooling: { state: "ATTENTION", note: "" } } })).rejects.toThrow(/Describe the problem/);
    const snap = await shiftSnapshot(ctx.db, operator, DAY, "A");
    expect(snap.heatsTapped).toBe(7);
    expect(snap.kwh).toBeGreaterThan(2000);
    const { id } = await signHandover(ctx.db, operator, h);
    await expect(signHandover(ctx.db, supervisor, h)).rejects.toMatchObject({ code: "CONFLICT" });
    await expect(acceptHandover(ctx.db, operator, id, "")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(acceptHandover(ctx.db, ownerB, id, "")).rejects.toMatchObject({ code: "NOT_FOUND" });
    await acceptHandover(ctx.db, supervisor, id, "Is set 7 ready?");
    await expect(acceptHandover(ctx.db, owner, id, "")).rejects.toMatchObject({ code: "CONFLICT" });
    const left = (await unexplainedTime(ctx.db, operator, DAY)).find((x) => x.shift === "A");
    if (left) await expect(recordDelay(ctx.db, operator, { heatId: null, code: "CRANE_WAIT", phase: left.phase, startAt: left.startAt, minutes: 1, note: "" })).rejects.toThrow(/closed/);
    expect((await listHandovers(ctx.db, operator))[0].incomingName).toBeTruthy();
    expect(await listHandovers(ctx.db, ownerB)).toHaveLength(0);
  });
});

describe("carbon", () => {
  it("reports the month, and changes the app's factor only for people who may", async () => {
    const st = await getCarbonSettings(ctx.db, analyst);
    await saveCarbonSettings(ctx.db, analyst, { goodYieldPct: 60, yieldSource: "Fettling log" }, st.revision);
    const r = (await carbonReport(ctx.db, operator))!;
    expect(r.rows.map((x) => x.month)).toEqual(["2026-09", "2026-10"]);
    expect(r.rows[1].factor.fy).toBe("2025-26");
    expect(r.rows[1].perTonneGood! * 0.6).toBeCloseTo(r.rows[1].perTonneMelted!, 6);
    await expect(applyGridFactor(ctx.db, supervisor, "2025-26")).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(applyGridFactor(ctx.db, owner, "1999-00")).rejects.toThrow(/Unknown/);
    await applyGridFactor(ctx.db, owner, "2025-26");
    expect((await ctx.db.query.factories.findFirst({ where: eq(s.factories.id, IDS.facA) }))!.emissionFactor).toBe(0.675);
  });
});

describe("savings proof", () => {
  it("finds nothing proven in a period where nothing changed", async () => {
    const [st] = await listStudies(ctx.db, analyst);
    const r = (await getStudy(ctx.db, analyst, st.id)).result as StudyResult;
    expect(r.model.n).toBe(20);
    expect(r.savings!.verdict).toBe("NOT_PROVEN");
  });
  it("proves the simulated trial, freezes it on a second signature, and keeps it", async () => {
    const t = await simulateTrial(ctx.db, supervisor);
    expect(t.from).toBe("2026-10-22");
    await expect(simulateTrial(ctx.db, analyst)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(simulateTrial(ctx.db, ownerB)).rejects.toMatchObject({ code: "FORBIDDEN" });
    const input = { title: "Just-in-time starts", measure: "Each heat starts so that it is ready with its mould.", baselineFrom: "2026-09-20", baselineTo: "2026-10-19", reportingFrom: t.from, reportingTo: t.to, drivers: ["tonnes"] };
    await expect(createStudy(ctx.db, operator, input)).rejects.toMatchObject({ code: "FORBIDDEN" });
    await expect(createStudy(ctx.db, owner, { ...input, baselineTo: "2026-10-25" })).rejects.toThrow(/before the results/);
    const { id } = await createStudy(ctx.db, owner, input);
    const a = (await getStudy(ctx.db, owner, id)).result as StudyResult;
    expect(a.savings!.verdict).toBe("PROVEN");
    expect(a.savings!.savingPct).toBeGreaterThan(1);
    expect(a.savings!.savingPct).toBeLessThan(5);
    await addAdjustment(ctx.db, analyst, { studyId: id, day: t.from, kwh: 50, reason: "Welding set ran on the furnace feeder" });
    const b = await getStudy(ctx.db, owner, id);
    expect((b.result as StudyResult).savings!.savingKwh - a.savings!.savingKwh).toBeCloseTo(50, 3);
    await expect(addAdjustment(ctx.db, analyst, { studyId: id, day: "2026-10-01", kwh: 5, reason: "Outside the period" })).rejects.toThrow(/inside/);
    await expect(issueStudy(ctx.db, owner, id)).rejects.toThrow(/other than the author/);
    await issueStudy(ctx.db, supervisor, id);
    await expect(removeAdjustment(ctx.db, analyst, b.adjustments[0].id)).rejects.toMatchObject({ code: "CONFLICT" });
    await ctx.db.delete(s.heats).where(and(eq(s.heats.factoryId, IDS.facA), eq(s.heats.dayDate, t.to)));
    expect(((await getStudy(ctx.db, owner, id)).result as StudyResult).savings!.savingKwh).toBeCloseTo((b.result as StudyResult).savings!.savingKwh, 6);
    await expect(getStudy(ctx.db, ownerB, id)).rejects.toMatchObject({ code: "NOT_FOUND" });
  });
});

it("reloading a scenario clears every new table and seeds it again", async () => {
  await resetScenario(ctx.db, owner, "missing-readings");
  expect(await billMonths(ctx.db, owner)).toEqual(["2026-10", "2026-09"]);
  expect(await listStudies(ctx.db, owner)).toHaveLength(1);
  expect(await listHandovers(ctx.db, owner)).toHaveLength(1);
  expect(await ctx.db.select().from(s.utilityBills)).toHaveLength(0);
  expect((await getBillConfig(ctx.db, owner)).revision).toBe(0);
  expect((await liningOverview(ctx.db, owner)).active!.lining.name).toBe("Lining 14");
  expect((await ctx.client.execute("PRAGMA foreign_key_check")).rows).toHaveLength(0);
}, 60000);
