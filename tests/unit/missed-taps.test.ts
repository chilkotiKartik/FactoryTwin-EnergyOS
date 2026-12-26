import { describe, expect, it } from "vitest";
import { livePlan, type LiveDay, type LiveTap } from "@/domain/live-shift";
import { missedTaps } from "@/domain/missed-taps";

const day: LiveDay = {
  heats: [1, 2].map((n) => ({ id: `h${n}`, heatNo: `H0${n}`, mouldSet: n, plannedStartMin: 700 + (n - 1) * 45, meltMin: 35, plannedReadyMin: null, chargeKg: 500, pouredKg: 480 })),
  turnaroundMin: 10, coldGapMin: 60, coldExtraMin: 0, holdingKw: 60, ratedKw: 550, maxHoldMin: 45, deadlineMin: 1320, bands: null,
};
const tap = (kind: LiveTap["kind"], heatId: string, atMin: number): LiveTap => ({ id: `${kind}${heatId}`, heatId, kind, atMin, value: null, undoes: null, source: "TAP" });
const from = (min: number, ...kw: number[]) => kw.map((k, i) => ({ min: min + i, kw: k }));
const at = (now: number, taps: LiveTap[], readings: { min: number; kw: number }[]) => missedTaps(readings, livePlan(day, taps, now), day);

describe("taps the crew may have forgotten", () => {
  it("full power for five readings looks like a start", () => {
    expect(at(715, [], from(710, 540, 540, 540, 540, 540))).toEqual([{ kind: "START", heatId: "h1", atMin: 710 }]);
    expect(at(714, [], from(710, 540, 540, 540, 540))).toEqual([]);
  });
  it("one dip starts the count again", () => {
    expect(at(716, [], from(708, 540, 540, 540, 200, 540, 540, 540, 540))).toEqual([]);
    expect(at(717, [], from(708, 540, 540, 540, 200, 540, 540, 540, 540, 540))).toEqual([{ kind: "START", heatId: "h1", atMin: 712 }]);
  });
  it("power that has already stopped is not a start", () => {
    expect(at(717, [], from(710, 540, 540, 540, 540, 540, 5))).toEqual([]);
  });
  it("holding power is not a pour, no power is", () => {
    const taps = [tap("START", "h1", 700)];
    expect(at(745, taps, from(740, 60, 60, 60, 60))).toEqual([]);
    expect(at(745, taps, from(740, 60, 5, 5, 5))).toEqual([{ kind: "POUR", heatId: "h1", atMin: 741 }]);
    expect(at(745, taps, from(740, 60, 60, 5, 5))).toEqual([]);
  });
  it("a stop before the metal is ready is not a pour", () => {
    expect(at(724, [tap("START", "h1", 700)], from(720, 5, 5, 5, 5))).toEqual([]);
  });
  it("power from the heat before does not start the next one", () => {
    expect(at(741, [tap("START", "h1", 700), tap("POUR", "h1", 740)], from(734, 540, 540, 540, 540, 540, 540, 540))).toEqual([]);
  });
  it("no readings, no suggestion", () => {
    expect(at(715, [], [])).toEqual([]);
  });
});
