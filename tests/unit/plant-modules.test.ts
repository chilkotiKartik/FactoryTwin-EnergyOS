import { describe, expect, it } from "vitest";
import { bestContract, computeBill, dayDemand, dayUsage, DEFAULT_BILL_CONFIG as C, whatIf, type BillUsage } from "@/domain/bill";
import { cheapestMix, computeCharge, DEFAULT_CHARGE, GRADES, type ChargeSettings } from "@/domain/charge";
import { liningOutlook } from "@/domain/lining";
import { delayPareto, findLostTime, shiftAt } from "@/domain/delays";
import { bufferedStarts, replay, scheduleDemand, stressTest } from "@/domain/stress";
import { carbonByMonth, fiscalYear, gridFactor } from "@/domain/carbon";
import { currentPracticeStarts, optimise } from "@/domain/optimizer";
import { adjustedSavings, daysNeeded, fitBaseline, studentT, type DayRecord } from "@/domain/savings-model";
import { gaussian, mulberry32 } from "@/domain/simulator";
import { deckInput } from "../helpers/optimizer-input";

const line = (b: ReturnType<typeof computeBill>, id: string) => b.lines.find((l) => l.id === id)!.amount;

describe("electricity bill", () => {
  it("recalculates a published MSEDCL bill for October 2026 to the paisa", () => {
    const u: BillUsage = { month: "2026-10", kwh: 38048, kvah: 39024, zoneKvah: [13930, 12159], mdKva: 180 };
    const b = computeBill({ ...C, contractKva: 280, fuelRate: 0.4 }, u);
    expect(b.billingKva).toBe(210);
    expect(line(b, "demand")).toBe(136500);
    expect(line(b, "energy")).toBe(329362.56);
    expect(line(b, "wheeling")).toBe(31609.44);
    expect(line(b, "tod")).toBe(-3736.81);
    expect(line(b, "fuel")).toBe(15609.6);
    expect(line(b, "duty")).toBe(38200.86);
    expect(line(b, "saletax")).toBe(10615.39);
    expect(b.total).toBeCloseTo(558161.04, 2);
  });
  it("recalculates a second published bill, with the bulk rebate", () => {
    const b = computeBill({ ...C, contractKva: 4150, fuelRate: 0.45 }, { month: "2026-11", kwh: 1216894.56, kvah: 1224240, zoneKvah: [181579, 494023], mdKva: 2900 });
    expect(b.billingKva).toBe(3113);
    expect(line(b, "bulk")).toBe(-83181.6);
    expect(Math.abs(b.total - 15906004.43)).toBeLessThan(0.02);
  });
  it("charges demand above the contract, and duty on it only when asked", () => {
    const kvah = 120000 / 0.96;
    const u: BillUsage = { month: "2026-11", kwh: 120000, kvah, zoneKvah: [kvah * 0.45, kvah * 0.35], mdKva: 640 };
    expect(computeBill(C, u).total).toBeCloseTo(1754014.38, 1);
    expect(computeBill(C, { ...u, mdKva: 760 }).total).toBeCloseTo(1896364.38, 1);
    expect(computeBill({ ...C, dutyOnExcess: true }, { ...u, mdKva: 760 }).total).toBeCloseTo(1900751.88, 1);
  });
  it("says a lower peak is worth nothing below the minimum, and what it is worth above", () => {
    const u: BillUsage = { month: "2026-11", kwh: 1e5, kvah: 1e5, zoneKvah: [0, 0], mdKva: 400 };
    expect(computeBill(C, u).nextKva).toBe(0);
    expect(computeBill(C, { ...u, mdKva: 600 }).nextKva).toBeCloseTo(698.75, 6);
    const at = computeBill(C, { ...u, mdKva: 600 }).total;
    expect(computeBill(C, { ...u, mdKva: 601 }).total - at).toBeCloseTo(698.75, 1);
  });
  it("averages demand over each window and splits use by zone", () => {
    const m = new Float64Array(1440);
    for (let i = 600; i < 615; i++) m[i] = 8; // 480 kW for a quarter of an hour
    const c = { ...C, powerFactor: 1, otherKva: 100 };
    const top = dayDemand(c, "2026-10-20", m, true).sort((a, b) => b.kva - a.kva)[0];
    expect(top.startMin).toBe(600);
    expect(top.kva).toBeCloseTo(240 + 100, 6);
    const use = dayUsage(c, m, false);
    expect(use.kwh).toBeCloseTo(120, 6);
    expect(use.zoneKvah[0]).toBeCloseTo(120, 6);
  });
  it("what-if keeps production the same, and an unchanged what-if gives the same bill", () => {
    const u: BillUsage = { month: "2026-10", kwh: 1e5, kvah: 1e5 / 0.96, zoneKvah: [40000, 30000], mdKva: 650 };
    const same = whatIf(C, u, { contractKva: C.contractKva, powerFactor: C.powerFactor, peakCutKva: 0, shiftPct: 0 });
    expect(same.total).toBe(computeBill(C, u).total);
    expect(whatIf(C, u, { contractKva: 700, powerFactor: 0.96, peakCutKva: 0, shiftPct: 50 }).total).toBeLessThan(same.total);
    expect(whatIf(C, u, { contractKva: 700, powerFactor: 0.99, peakCutKva: 0, shiftPct: 0 }).total).toBeLessThan(same.total);
  });
  it("finds a contract no dearer than today's, and never one that costs more", () => {
    const u: BillUsage = { month: "2026-10", kwh: 1e5, kvah: 1e5, zoneKvah: [0, 0], mdKva: 300 };
    const b = bestContract(C, [u])!;
    expect(b.contractKva).toBeLessThan(700);
    expect(b.yearlySaving).toBeGreaterThan(0);
  });
});

describe("charge mix", () => {
  const flat: ChargeSettings = { ...DEFAULT_CHARGE, materials: DEFAULT_CHARGE.materials.map((m) => ({ ...m, yieldPct: 100 })) };
  const lines = [
    { materialId: "steel", kg: 200 },
    { materialId: "returns", kg: 225 },
    { materialId: "pig", kg: 75 },
  ];
  it("matches the worked example by hand", () => {
    const r = computeCharge(flat, GRADES[0], lines)!;
    const c = Object.fromEntries(r.chemistry.map((x) => [x.element, x.base]));
    expect(c.C).toBeCloseTo(2.08, 2);
    expect(c.Si).toBeCloseTo(1.03, 2);
    expect(c.Mn).toBeCloseTo(0.54, 2);
    const kg = Object.fromEntries(r.additions.map((a) => [a.additive.element, a.kg]));
    expect(kg.C).toBeCloseTo(6.7, 1);
    expect(kg.Si).toBeCloseTo(6.4, 1);
    expect(kg.Mn).toBeCloseTo(1.2, 1);
    expect(r.ce).toBeCloseTo(3.85, 2);
    // This mix is a little short of sulphur for grey iron (0.05% against 0.06%). Everything else is in range.
    expect(r.chemistry.filter((x) => x.status !== "OK").map((x) => `${x.element} ${x.status}`)).toEqual(["S LOW"]);
    expect(r.cost).toBeNull();
  });
  it("leaves room for silicon that arrives with magnesium treatment", () => {
    const r = computeCharge(flat, GRADES[1], [{ materialId: "steel", kg: 500 }])!;
    expect(r.chemistry.find((c) => c.element === "Si")!.final).toBeCloseTo(1.35, 6);
  });
  it("refuses phosphorus it cannot remove", () => {
    const r = computeCharge(flat, GRADES[1], [{ materialId: "cast", kg: 500 }])!;
    const p = r.chemistry.find((c) => c.element === "P")!;
    expect(p.status).toBe("HIGH");
    expect(p.advice).toMatch(/less of the scrap/);
    expect(r.ok).toBe(false);
  });
  it("finds the cheapest mix within the limits, and none without prices", () => {
    expect(cheapestMix(flat, GRADES[0], 500)).toBeNull();
    const price: Record<string, number> = { steel: 34, returns: 30, pig: 46, cast: 36, carb: 90, fesi: 120, femn: 110 };
    const s: ChargeSettings = { ...flat, materials: flat.materials.map((m) => ({ ...m, price: price[m.id] })), additives: flat.additives.map((a) => ({ ...a, price: price[a.id] })) };
    const best = cheapestMix(s, GRADES[0], 500)!;
    expect(best.result.ok).toBe(true);
    expect(best.lines.reduce((t, l) => t + l.kg, 0)).toBeCloseTo(500, 6);
    for (const l of best.lines) expect(l.kg / 5).toBeLessThanOrEqual(s.materials.find((m) => m.id === l.materialId)!.maxPct + 1e-9);
    expect(best.result.costPerTonne!).toBeLessThanOrEqual(computeCharge(s, GRADES[0], lines)!.costPerTonne!);
  });
});

describe("lining", () => {
  const spec = { installedMm: 75, limitMm: 45, plannedHeats: 150 };
  it("uses the faster of the average and the recent wear", () => {
    const o = liningOutlook(spec, [{ heats: 40, minMm: 71 }, { heats: 80, minMm: 63 }], 90);
    expect(o.averageWear).toBeCloseTo(0.15, 6);
    expect(o.recentWear).toBeCloseTo(0.2, 6);
    expect(o.estimatedMm).toBeCloseTo(61, 6);
    expect(o.heatsLeft).toBe(80);
    expect(o.state).toBe("ON_TRACK");
  });
  it("gives no estimate without the maker's limit", () => {
    const o = liningOutlook({ ...spec, limitMm: null }, [{ heats: 40, minMm: 70 }], 50);
    expect(o.state).toBe("NO_LIMIT");
    expect(o.heatsLeft).toBeNull();
  });
  it("stops at the limit, measured or estimated", () => {
    expect(liningOutlook(spec, [{ heats: 100, minMm: 45 }], 100).state).toBe("STOP_AND_INSPECT");
    expect(liningOutlook(spec, [{ heats: 100, minMm: 50 }], 130).state).toBe("STOP_AND_INSPECT");
    expect(liningOutlook(spec, [{ heats: 100, minMm: 50 }], 105).state).toBe("PLAN_RELINE");
    expect(liningOutlook(spec, [], 10).state).toBe("NO_CHECK");
  });
});

describe("delays", () => {
  it("ranks reasons and marks the few that make 80%", () => {
    const p = delayPareto([
      { code: "MOULD_NOT_READY", minutes: 60, kwh: 60 },
      { code: "CRANE_WAIT", minutes: 25, kwh: 0 },
      { code: "SPECTRO_WAIT", minutes: 15, kwh: 0 },
    ]);
    expect(p.map((r) => r.code)).toEqual(["MOULD_NOT_READY", "CRANE_WAIT", "SPECTRO_WAIT"]);
    expect(p.map((r) => r.vital)).toEqual([true, true, false]);
    expect(p[2].cumulativePct).toBeCloseTo(100, 6);
    expect(delayPareto([])).toEqual([]);
  });
  it("finds waiting metal and long gaps, and names the mould when the log shows it was late", () => {
    const at = (m: number) => m * 60000;
    const r = findLostTime(
      [
        { id: "a", heatNo: "H01", startAt: at(0), meltEndAt: at(35), tapAt: at(55), mouldReadyAt: at(55), holdingMinutes: 20 },
        { id: "b", heatNo: "H02", startAt: at(90), meltEndAt: at(125), tapAt: at(127), mouldReadyAt: at(120), holdingMinutes: 2 },
      ],
      10,
    );
    expect(r).toEqual([
      { heatId: "a", heatNo: "H01", phase: "LIQUID_WAITING", startAt: at(35), minutes: 20, suggested: "MOULD_NOT_READY" },
      { heatId: "b", heatNo: "H02", phase: "BEFORE_CHARGE", startAt: at(65), minutes: 25, suggested: null },
    ]);
  });
  it("puts each minute in one shift", () => {
    expect([359, 360, 839, 840, 1319, 1320, 0].map(shiftAt)).toEqual(["C", "A", "A", "B", "B", "C", "C"]);
  });
});

describe("schedule stress test", () => {
  const input = deckInput();
  const starts = optimise(input).recommended!.items.map((i) => i.startMin);
  it("changes nothing when moulds are on time", () => {
    expect(replay(input, starts, Array(12).fill(0)).items.map((i) => i.startMin)).toEqual(starts);
  });
  it("never starts a heat before the furnace is free, and costs more when moulds are late", () => {
    const r = replay(input, starts, Array(12).fill(45));
    r.items.forEach((i, k) => k && expect(i.startMin).toBeGreaterThanOrEqual(r.items[k - 1].tapMin + 10));
    const s = stressTest(input, starts);
    expect(s.onTime.feasible).toBe(true);
    expect(s.allLate[3].holdMinutes).toBeGreaterThan(s.onTime.totals.holdMinutes);
    expect(s.allLate[3].extraPaise).toBeGreaterThan(0);
    expect(s.oneLate).toHaveLength(12);
    expect(replay(input, starts, Array(12).fill(s.tolerance)).feasible).toBe(true);
    if (s.tolerance < 120) expect(replay(input, starts, Array(12).fill(s.tolerance + 1)).feasible).toBe(false);
  });
  it("a plan with slack waits less when moulds are late", () => {
    const b = bufferedStarts(input, 15)!;
    const late = Array(12).fill(15);
    expect(replay(input, b, late).totals.holdMinutes).toBeLessThanOrEqual(replay(input, starts, late).totals.holdMinutes);
  });
  it("adds the other load to the furnace's peak", () => {
    const w = scheduleDemand(input, replay(input, currentPracticeStarts(input), Array(12).fill(0)), C, "2026-10-21");
    expect(w[0].kva).toBeGreaterThan(600);
    expect(w[0].kva).toBeLessThanOrEqual((323 / 35) * 60 / 0.96 + 80 + 1);
  });
});

describe("carbon", () => {
  it("uses the factor of the financial year, and says when it had to borrow one", () => {
    expect(fiscalYear("2026-03-31")).toBe("2025-26");
    expect(fiscalYear("2026-04-01")).toBe("2026-27");
    expect(gridFactor("2024-02-01")).toMatchObject({ exact: true, factor: { kgPerKwh: 0.727 } });
    expect(gridFactor("2025-04-01").factor.kgPerKwh).toBe(0.675);
    expect(gridFactor("2026-10-20")).toMatchObject({ exact: false, factor: { fy: "2025-26" } });
  });
  it("divides by accepted castings only when the yield is known", () => {
    const d = [{ day: "2025-05-02", kwh: 6000, tonnes: 10 }];
    const r = carbonByMonth(d, null)[0];
    expect(r.kgCo2).toBeCloseTo(4050, 6);
    expect(r.perTonneMelted).toBeCloseTo(405, 6);
    expect(r.perTonneGood).toBeNull();
    expect(carbonByMonth(d, 50)[0].perTonneGood).toBeCloseTo(810, 6);
  });
});

describe("savings proof", () => {
  const make = (n: number, seed: number, offset: number, from: number): DayRecord[] => {
    const r = mulberry32(seed);
    return Array.from({ length: n }, (_, i) => {
      const tonnes = 5 + 2 * r();
      return { day: new Date(Date.UTC(2026, 0, from + i)).toISOString().slice(0, 10), tonnes, kwh: 500 + 600 * tonnes + 60 * gaussian(r) + offset, holdingMinutes: 40, coldStarts: 1 };
    });
  };
  const fit = fitBaseline(make(30, 7, 0, 1), ["tonnes"]);
  if (!fit.ok) throw new Error(fit.reason);
  it("recovers the energy per tonne it was built with", () => {
    expect(fit.model.coefficients[1]).toBeGreaterThan(560);
    expect(fit.model.coefficients[1]).toBeLessThan(640);
    expect(fit.model.cvRmsePct).toBeLessThan(3);
  });
  it("proves a real saving, and calls a real increase worse", () => {
    const real = adjustedSavings(fit.model, make(20, 11, -300, 40))!;
    expect(real.verdict).toBe("PROVEN");
    expect(real.low90Kwh).toBeLessThan(6000);
    expect(real.high90Kwh).toBeGreaterThan(6000);
    expect(adjustedSavings(fit.model, make(20, 11, 300, 40))!.verdict).toBe("WORSE");
  });
  it("when nothing was saved, the range holds zero about nine times in ten and a false proof is rare", () => {
    let inside = 0;
    let falseProof = 0;
    for (let s = 0; s < 400; s++) {
      const f = fitBaseline(make(25, 1000 + s, 0, 1), ["tonnes"]);
      if (!f.ok) throw new Error(f.reason);
      const r = adjustedSavings(f.model, make(15, 9000 + s, 0, 40))!;
      if (r.low90Kwh <= 0 && r.high90Kwh >= 0) inside++;
      if (r.verdict === "PROVEN") falseProof++;
    }
    // Nominal rates are 90% and 5%. The margins allow for 400 trials.
    expect(inside / 400).toBeGreaterThan(0.86);
    expect(falseProof / 400).toBeLessThan(0.075);
  });
  it("takes itemised adjustments, needs enough days, and drops drivers that never move", () => {
    const rep = make(5, 3, 0, 40);
    const a = adjustedSavings(fit.model, rep)!;
    const b = adjustedSavings(fit.model, rep, [{ day: rep[0].day, kwh: 100 }])!;
    expect(b.savingKwh - a.savingKwh).toBeCloseTo(100, 6);
    expect(fitBaseline(make(9, 1, 0, 1), ["tonnes"]).ok).toBe(false);
    const d = fitBaseline(make(20, 1, 0, 1), ["tonnes", "coldStarts"]);
    expect(d.ok && d.model.dropped).toEqual(["coldStarts"]);
    const small = adjustedSavings(fit.model, make(3, 11, -60, 40))!;
    const need = daysNeeded(fit.model, small);
    if (need !== null) expect(need).toBeGreaterThan(0);
  });
  it("t quantiles match the tables", () => {
    expect(studentT(1.64485363, 10)).toBeCloseTo(1.812, 2);
    expect(studentT(1.64485363, 30)).toBeCloseTo(1.697, 2);
  });
});
