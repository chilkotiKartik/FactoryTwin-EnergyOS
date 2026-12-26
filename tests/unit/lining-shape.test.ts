import { describe, expect, it } from "vitest";
import { liningOutlook } from "@/domain/lining";
import { thinnestAt } from "@/domain/lining-shape";

const checks = [
  { heats: 48, minMm: 70 },
  { heats: 96, minMm: 64.5 },
];
describe("thinnestAt", () => {
  const o = liningOutlook({ installedMm: 75, limitMm: 45, plannedHeats: 200 }, checks, 120);
  it("starts at the new thickness and passes through every check", () => {
    expect([0, 48, 96].map((h) => thinnestAt(h, 75, checks, o))).toEqual([75, 70, 64.5]);
    expect(thinnestAt(24, 75, checks, o)).toBe(72.5);
  });
  it("agrees with the outlook now and reaches the limit when it says so", () => {
    expect(thinnestAt(120, 75, checks, o)).toBeCloseTo(o.estimatedMm!, 9);
    expect(thinnestAt(120 + o.heatsLeft!, 75, checks, o)!).toBeGreaterThanOrEqual(45);
    expect(thinnestAt(121 + o.heatsLeft!, 75, checks, o)!).toBeLessThan(45);
  });
  it("believes the later of two checks at the same heat count", () => {
    const twice = [...checks, { heats: 96, minMm: 52 }];
    expect(thinnestAt(96, 75, twice, o)).toBe(52);
    expect(thinnestAt(97, 75, twice, { averageWear: 0.5, recentWear: null })).toBe(51.5);
  });
  it("starts from a check made before the first heat", () => {
    expect(thinnestAt(0, 75, [{ heats: 0, minMm: 73 }], { averageWear: null, recentWear: null })).toBe(73);
  });
  it("does not guess without a measurement, and never goes below nothing", () => {
    expect(thinnestAt(30, 75, [], { averageWear: null, recentWear: null })).toBeNull();
    expect(thinnestAt(5000, 75, checks, o)).toBe(0);
  });
});
