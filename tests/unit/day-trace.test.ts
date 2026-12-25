import { describe, expect, it } from "vitest";
import { deckDayInput, deckPeriods } from "@/domain/deck";
import { pointsFromRun, readingsPath, runningTotals, runPath, type RunHeat } from "@/domain/day-trace";
import { optimise, type ScheduleEvaluation } from "@/domain/optimizer";

const input = deckDayInput();
const result = optimise(input);
const run = (e: ScheduleEvaluation): RunHeat[] =>
  e.items.map((h) => ({ key: h.key, startMin: h.startMin, meltEndMin: h.meltEndMin, tapMin: h.tapMin, meltKwh: h.meltKwh }));

describe("day trace", () => {
  it("adds up to the optimiser's own totals for both schedules", () => {
    // Normal rate outside the named windows.
    const bands = Array.from({ length: 1440 }, (_, m) => ({ startMin: m, endMin: m + 1, ratePaise: input.pricePaise[m] }));
    for (const e of [result.current, result.recommended!]) {
      const t = runningTotals(pointsFromRun(run(e), input.process.holdingKw, 0, 1440), bands, 1440);
      expect(t.kwh).toBeCloseTo(e.totals.kwh, 3);
      expect(t.costPaise).toBeCloseTo(e.totals.costPaise, 0);
    }
    expect(deckPeriods().length).toBeGreaterThan(0);
  });

  it("counts only the minutes before the pen", () => {
    const points = [0, 1, 2, 3].map((m) => ({ m, kw: 60 }));
    expect(runningTotals(points, [{ startMin: 0, endMin: 2, ratePaise: 100 }], 3)).toEqual({ kwh: 3, costPaise: 200 });
  });

  it("lifts the pen over missing readings instead of joining them", () => {
    const d = readingsPath([{ m: 0, kw: 100 }, { m: 1, kw: null }, { m: 2, kw: 100 }], 0, 3);
    expect(d.match(/M/g)).toHaveLength(2);
    expect(d).not.toContain("L");
  });

  it("draws a hold only for heats that waited", () => {
    const h = { key: "a", startMin: 10, meltEndMin: 20, tapMin: 20, meltKwh: 90 };
    const none = runPath([h], 60, 0, 30);
    expect(none).toBe("M0,640H10V100H20V640H30");
    expect(runPath([{ ...h, tapMin: 25 }], 60, 0, 30)).toBe("M0,640H10V100H20V580H25V640H30");
  });
});
