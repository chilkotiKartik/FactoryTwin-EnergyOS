import { describe, expect, it } from "vitest";
import { metalReady } from "@/domain/metal-ready";

const cfg = { ratedKw: 550, holdingKw: 60, nominalMeltMinutes: 35, intervalSeconds: 60, timeZone: "UTC" };
const M = 60_000;
/** Minute readings: `runs` is [from, to, kW]. */
const read = (...runs: [number, number, number][]) => runs.flatMap(([a, b, kw]) => Array.from({ length: b - a }, (_, i) => ({ ts: (a + i) * M, powerKw: kw, energyKwh: kw / 60 })));
const heat = (o: Partial<{ startAt: number; tapAt: number | null; meltEndAt: number | null }> = {}) => ({ startAt: 0, tapAt: 80 * M, meltEndAt: null, ...o });

describe("metal ready", () => {
  it("is the end of full power for a heat someone logged by hand", () => {
    expect(metalReady(heat(), read([0, 35, 550], [35, 80, 60]), cfg)).toBe(35 * M);
  });
  it("trusts the meter over the stored time", () => {
    expect(metalReady(heat({ meltEndAt: 30 * M }), read([0, 35, 550], [35, 80, 60]), cfg)).toBe(35 * M);
  });
  it("counts a top-up at full power as still melting", () => {
    expect(metalReady(heat(), read([0, 30, 550], [30, 40, 60], [40, 45, 550], [45, 80, 60]), cfg)).toBe(45 * M);
  });
  it("uses the stored time when the meter sent nothing", () => {
    expect(metalReady(heat({ meltEndAt: 34 * M }), [], cfg)).toBe(34 * M);
    expect(metalReady(heat(), [], cfg)).toBeNull();
  });
  it("is unknown when a gap covers the change, but not for one lost reading", () => {
    expect(metalReady(heat({ meltEndAt: 34 * M }), read([0, 30, 550], [50, 80, 60]), cfg)).toBeNull();
    expect(metalReady(heat(), read([0, 35, 550], [36, 80, 60]), cfg)).toBe(35 * M);
  });
  it("is unknown while the heat is still melting", () => {
    expect(metalReady(heat({ tapAt: null }), read([0, 20, 550]), cfg)).toBeNull();
    expect(metalReady(heat({ tapAt: null }), read([0, 35, 550], [35, 50, 60]), cfg)).toBe(35 * M);
  });
  it("stops at the next heat when nobody wrote the tap time", () => {
    const two = read([0, 35, 550], [35, 50, 60], [60, 95, 550], [95, 110, 60]);
    expect(metalReady({ ...heat({ tapAt: null }), nextStartAt: 60 * M }, two, cfg)).toBe(35 * M);
  });
  it("is the tap when the heat was poured straight away", () => {
    expect(metalReady(heat({ tapAt: 35 * M }), read([0, 35, 550]), cfg)).toBe(35 * M);
  });
});
