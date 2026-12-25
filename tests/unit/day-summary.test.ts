import { describe, expect, it } from "vitest";
import { summarise, type SummaryHeat, type SummaryInput } from "@/domain/day-summary";
import { heatName, plain } from "@/lib/format";

const at = (hhmm: string) => {
  const [h, m] = hhmm.split(":").map(Number);
  return (h * 60 + m) * 60_000;
};
const clock = (ts: number) => `${String(Math.floor(ts / 3_600_000)).padStart(2, "0")}:${String(Math.floor(ts / 60_000) % 60).padStart(2, "0")}`;
const heat = (no: number, over: Partial<SummaryHeat> = {}): SummaryHeat => ({
  id: `h${no}`, name: `Heat ${no}`, tapped: true, flagged: false, usedKwh: 325, expectedKwh: 323, heldMin: 5, readyAt: at("08:00"), tapAt: at("08:05"), mouldReadyAt: at("08:05"), mouldSet: no, ...over,
});
const late = heat(7, { flagged: true, usedKwh: 366, expectedKwh: 323, heldMin: 45, readyAt: at("12:23"), tapAt: at("13:08"), mouldReadyAt: at("13:08") });
const run = (heats: SummaryHeat[], o: Partial<SummaryInput> = {}) => summarise({ heats, days: 1, completeness: 1, minCompleteness: 0.95, clock, ...o });

describe("day summary", () => {
  it("names the mould wait when the records show one", () => {
    const s = run([heat(1), heat(2), late]);
    expect(s.headline).toBe("Heat 7 waited 45 minutes for its mould");
    expect(s.explanation).toEqual(["The metal was ready at 12:23, but mould set 7 wasn't ready until 13:08.", "Heat 7 used 43 kWh more than expected.", "The other 2 heats were within their normal range."]);
    expect(s.focus).toEqual({ id: "h7", name: "Heat 7" });
  });

  it("does not blame the mould without a mould time", () => {
    const s = run([heat(1), { ...late, mouldReadyAt: null }]);
    expect(s.headline).toBe("Heat 7 was kept hot for 45 minutes");
    expect(s.explanation.join(" ")).not.toMatch(/mould/);
  });

  it("does not blame the mould when it was ready before the metal", () => {
    expect(run([heat(1), { ...late, mouldReadyAt: at("12:00") }]).headline).toBe("Heat 7 was kept hot for 45 minutes");
  });

  it("gives the energy when a flagged heat was not held", () => {
    const s = run([heat(1), { ...late, heldMin: 2, mouldReadyAt: null }]);
    expect(s.headline).toBe("Heat 7 used 43 kWh more than expected");
    expect(s.explanation).toEqual(["The other heat was within its normal range."]);
  });

  it("counts several flagged heats and points to the worst", () => {
    const s = run([heat(1), heat(3, { flagged: true, usedKwh: 350 }), late]);
    expect(s.headline).toBe("2 of 3 heats used more energy than expected");
    expect(s.explanation[0]).toBe("Heat 7 was the furthest over, using 43 kWh more than expected.");
    expect(s.focus?.id).toBe("h7");
  });

  it("says which day over a longer period", () => {
    const s = run([heat(1), { ...late, dayText: "20 Oct" }], { days: 7 });
    expect(s.headline).toBe("1 of 2 heats used more energy than expected");
    expect(s.explanation[0]).toMatch(/^Heat 7 on 20 Oct was/);
  });

  it("says so when nothing is wrong", () => {
    const s = run([heat(1), heat(2, { heldMin: 12 })]);
    expect(s.headline).toBe("Both heats were within their normal range");
    expect(s.explanation).toEqual(["The longest wait before tapping was 12 minutes, on heat 2."]);
    expect(s.focus).toBeNull();
  });

  it("does not call heats normal when they could not be compared", () => {
    const s = run([heat(1), heat(2), heat(3, { usedKwh: null })]);
    expect(s.headline).toBe("No heat used more energy than it should have on this day");
    expect(s.explanation.join(" ")).toContain("1 heat could not be compared");
    expect(run([heat(1, { expectedKwh: null })]).headline).toBe("1 heat poured on this day");
  });

  it("handles empty days, open heats and missing readings", () => {
    expect(run([]).headline).toBe("No heats were logged on this day");
    expect(run([], { days: 30 }).headline).toBe("No heats were logged in these 30 days");
    expect(run([heat(1, { tapped: false, tapAt: null })]).headline).toBe("1 heat started, none tapped yet");
    expect(run([heat(1), heat(2)], { completeness: 0.914 }).explanation.at(-1)).toBe("The meter sent only 91% of its readings while the furnace was working, so read these figures with care.");
  });
});

describe("plain words", () => {
  it("reads heat numbers and stored codes aloud", () => {
    expect(heatName("H07")).toBe("Heat 7");
    expect(heatName("A-12")).toBe("Heat A-12");
    expect(heatName("Heat 3")).toBe("Heat 3");
    expect(plain("NO_METER_DATA")).toBe("No meter data");
    expect(plain("HIGH")).toBe("High");
    expect(plain("rev 2")).toBe("rev 2");
    expect(plain("FG260")).toBe("FG260");
  });
});
