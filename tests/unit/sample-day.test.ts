import { describe, expect, it } from "vitest";
import { sampleDay } from "@/domain/sample-day";

describe("the public pages' sample day", () => {
  const day = sampleDay();

  it("picks the heat that waited longest", () => {
    expect(day.lateNo).toBe(7);
    expect(day.late.holdMin).toBe(45);
    expect(day.late.holdKwh).toBeCloseTo((45 * day.input.process.holdingKw) / 60, 6);
    expect(Math.max(...day.current.items.map((h) => h.holdMin))).toBe(day.late.holdMin);
  });

  it("plans the same heat with no waiting, after its mould is ready", () => {
    expect(day.latePlanned.key).toBe(day.late.key);
    expect(day.latePlanned.holdMin).toBe(0);
    expect(day.latePlanned.meltEndMin).toBeGreaterThanOrEqual(day.late.tapMin);
    expect(day.savedPaise).toBeGreaterThan(0);
  });

  it("covers the whole day with rates, without gaps", () => {
    expect(day.windows[0].startMin).toBe(0);
    expect(day.windows.at(-1)!.endMin).toBe(1440);
    day.windows.slice(1).forEach((w, i) => expect(w.startMin).toBe(day.windows[i].endMin));
  });
});
