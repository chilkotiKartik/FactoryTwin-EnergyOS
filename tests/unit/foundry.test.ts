import { describe, expect, it } from "vitest";
import { foundryAt, furnaceLabel, mouldLabel, openingMinute, type FoundryHeat } from "@/domain/foundry";

const h = (n: number, startMin: number, readyMin: number | null, tapMin: number | null, o: Partial<FoundryHeat> = {}): FoundryHeat => ({
  id: `h${n}`, name: `Heat ${n}`, startMin, readyMin, tapMin, mouldReadyMin: tapMin, mouldSet: n, flagged: false, chargeKg: 500, grade: "FG260", ...o,
});
const DAY = [h(1, 360, 400, 408), h(2, 418, 453, 498, { flagged: true }), h(3, 520, null, 570)];

describe("the foundry at one minute", () => {
  it("melts, waits, then pours", () => {
    expect(foundryAt(DAY, 380)).toMatchObject({ mode: "melting", heat: { id: "h1" }, waited: 0 });
    expect(foundryAt(DAY, 473)).toMatchObject({ mode: "waiting", heat: { id: "h2" }, waited: 20 });
    expect(foundryAt(DAY, 500)).toMatchObject({ mode: "empty", heat: null, next: { id: "h3" }, pouring: "h2" });
  });
  it("moves on when a heat has no tap time but the next one has started", () => {
    const open = [h(1, 360, 400, null), h(2, 418, 453, 498)];
    expect(foundryAt(open, 410).heat?.id).toBe("h1");
    expect(foundryAt(open, 430)).toMatchObject({ mode: "melting", heat: { id: "h2" } });
  });
  it("fills as the charge melts and stays full while it waits", () => {
    expect(foundryAt(DAY, 361).level).toBeLessThan(foundryAt(DAY, 395).level);
    expect(foundryAt(DAY, 460).level).toBe(foundryAt(DAY, 490).level);
    expect(foundryAt(DAY, 510).level).toBeLessThan(0.1);
  });
  it("shows no waiting when the metal-ready time is unknown", () => {
    const m = foundryAt(DAY, 565);
    expect(m).toMatchObject({ mode: "running", waited: 0 });
    expect(furnaceLabel(m, 60)).toEqual({ text: "Heat 3 in the furnace, 60 kW", alert: false });
  });
  it("knows which moulds are there", () => {
    expect(foundryAt(DAY, 473).moulds.map((x) => x.state)).toEqual(["poured", "due", "due"]);
    const early = [h(1, 360, 400, 410, { mouldReadyMin: 380 })];
    expect(foundryAt(early, 385).moulds[0].state).toBe("ready");
    expect(foundryAt([h(1, 360, 400, 410, { mouldReadyMin: null })], 405).moulds[0].state).toBe("unknown");
  });
  it("only turns a label to the problem colour while metal waits", () => {
    expect(furnaceLabel(foundryAt(DAY, 380), 551.6)).toEqual({ text: "Heat 1 melting, 552 kW", alert: false });
    expect(furnaceLabel(foundryAt(DAY, 473), 61)).toEqual({ text: "Heat 2 waiting 20 min", alert: true });
    expect(furnaceLabel(foundryAt(DAY, 510), 0)).toEqual({ text: "Empty", alert: false });
    expect(furnaceLabel(foundryAt(DAY, 380), null).text).toBe("Heat 1 melting, no meter reading");
    expect(mouldLabel(foundryAt(DAY, 473))).toEqual({ text: "Set 2 not ready", alert: true });
    expect(mouldLabel(foundryAt(DAY, 510))).toEqual({ text: "2 of 3 sets poured", alert: false });
  });
  it("does not blame a mould that was already there, or that nobody recorded", () => {
    const there = [h(1, 360, 400, 440, { mouldReadyMin: 390 })];
    expect(mouldLabel(foundryAt(there, 420))).toEqual({ text: "Set 1 ready", alert: false });
    const none = [h(1, 360, 400, 440, { mouldReadyMin: null })];
    expect(mouldLabel(foundryAt(none, 420))).toEqual({ text: "0 of 1 set poured", alert: false });
  });
  it("opens inside the wait the headline is about, else at the last tap", () => {
    const t = openingMinute(DAY, "h2");
    expect(t).toBeGreaterThan(453);
    expect(t).toBeLessThan(498);
    expect(openingMinute(DAY, null)).toBe(569);
    expect(openingMinute(DAY, "h3")).toBe(569);
    expect(openingMinute([], null)).toBe(720);
    expect(openingMinute([h(1, 360, null, null)], null)).toBe(365);
  });
});
