import { describe, expect, test } from "vitest";
import { livePlan, refuseTap, type LiveDay, type LiveKind, type LiveTap } from "@/domain/live-shift";

const day = (over: Partial<LiveDay> = {}): LiveDay => ({
  heats: [6, 7, 8, 9, 10, 11, 12].map((n) => ({ id: `h${n}`, heatNo: `H${String(n).padStart(2, "0")}`, mouldSet: n, plannedStartMin: n === 6 ? 650 : 708 + (n - 7) * 45, meltMin: 35, plannedReadyMin: null, chargeKg: 500, pouredKg: 500 })),
  turnaroundMin: 10,
  coldGapMin: 60,
  coldExtraMin: 5,
  holdingKw: 60,
  ratedKw: 550,
  maxHoldMin: 60,
  deadlineMin: 1320,
  bands: [
    { fromMin: 0, toMin: 540, ratePaise: 800 },
    { fromMin: 540, toMin: 1020, ratePaise: 640 },
    { fromMin: 1020, toMin: 1440, ratePaise: 800 },
  ],
  ...over,
});
let n = 0;
const tap = (kind: LiveKind, heatId: string, atMin: number, value: number | null = null, undoes: string | null = null): LiveTap => ({ id: `t${++n}`, heatId, kind, atMin, value, undoes, source: "TAP" });
const six = () => [tap("START", "h6", 650), tap("POUR", "h6", 698)];
const late = (ready: number) => [...six(), tap("LATE", "h7", 700, ready)];

describe("moving a start", () => {
  test("suggests moving heat 7 when its mould is 45 min late", () => {
    expect(livePlan(day(), late(788), 700).ask).toMatchObject({ heatId: "h7", lateByMin: 45, keepStartMin: 708, moveStartMin: 753, keepWaitMin: 45, moveWaitMin: 0, savedKwh: 45, savedPaise: 28800, dayEndKeepMin: 1013, dayEndMoveMin: 1013 });
  });
  test("prefers a 5 min wait to a cold furnace", () => {
    const a = livePlan(day(), late(798), 700).ask!;
    expect([a.moveStartMin, a.moveWaitMin, a.savedKwh]).toEqual([758, 5, 50]);
  });
  test("takes the reheating off the saving when the furnace goes cold", () => {
    const a = livePlan(day(), late(818), 700).ask!;
    expect(a.moveStartMin).toBe(778);
    expect(a.savedKwh).toBeCloseTo(29.17, 2);
    expect(a.savedPaise).toBe(18667);
  });
  test("no tariff gives no money, not zero", () => {
    expect(livePlan(day({ bands: null }), late(788), 700).ask!.savedPaise).toBeNull();
  });
  test("asks nothing for a wait under 5 min", () => {
    expect(livePlan(day(), late(747), 700).ask).toBeNull();
    expect(livePlan(day(), late(748), 700).ask).not.toBeNull();
  });
  test("a start that already happened beats a move", () => {
    const p = livePlan(day(), [...late(788), tap("START", "h7", 708), tap("MOVE", "h7", 709, 753)], 720);
    expect(p.heats[1]).toMatchObject({ startMin: 708, started: true, moved: false });
    expect(p.ask).toBeNull();
  });
  test("a moved start is used and stops the question", () => {
    const p = livePlan(day(), [...late(788), tap("MOVE", "h7", 701, 753)], 701);
    expect(p.ask).toBeNull();
    expect(p.heats[1]).toMatchObject({ startMin: 753, metalReadyMin: 788, waitMin: 0, moved: true, lateByMin: 45 });
  });
  test("keeping stops the question, and a new late time asks again", () => {
    const kept = [...late(788), tap("KEEP", "h7", 701)];
    expect(livePlan(day(), kept, 701).ask).toBeNull();
    expect(livePlan(day(), kept, 701).heats[1]).toMatchObject({ kept: true, startMin: 708, waitMin: 45 });
    const again = livePlan(day(), [...kept, tap("LATE", "h7", 702, 790)], 702);
    expect(again.ask).toMatchObject({ lateByMin: 47 });
    expect(again.heats[1].kept).toBe(false);
  });
  test("undoing the late report restores the old start", () => {
    const l = late(788);
    const p = livePlan(day(), [...l, tap("UNDO", "h7", 701, null, l[2].id)], 701);
    expect(p.ask).toBeNull();
    expect(p.heats[1]).toMatchObject({ startMin: 708, lateByMin: null, mouldDueMin: null });
  });
});

describe("the running day", () => {
  test("a move goes away with the late report it answered", () => {
    const l = tap("LATE", "h7", 700, 788);
    const moved = [...six(), l, tap("MOVE", "h7", 701, 753)];
    expect(livePlan(day(), moved, 702).heats[1]).toMatchObject({ startMin: 753, moved: true });
    expect(livePlan(day(), [...moved, tap("UNDO", "h7", 702, null, l.id)], 702).heats[1]).toMatchObject({ startMin: 708, moved: false });
  });
  test("taking back the newest late time asks again about the one before", () => {
    const second = tap("LATE", "h7", 701, 798);
    const taps = [...late(788), second, tap("MOVE", "h7", 702, 758), tap("UNDO", "h7", 703, null, second.id)];
    expect(livePlan(day(), taps, 703).ask).toMatchObject({ heatId: "h7", moveStartMin: 753 });
  });
  test("a mould that is ready sooner brings a moved start forward", () => {
    const taps = [...late(788), tap("MOVE", "h7", 701, 753), tap("READY", "h7", 710)];
    expect(livePlan(day(), taps, 710).heats[1]).toMatchObject({ startMin: 710, moved: false });
    const ran = livePlan(day(), [...taps, tap("START", "h7", 755)], 760).heats[1];
    expect(ran).toMatchObject({ startMin: 755, moved: true });
  });
  test("leaving a heat out", () => {
    const p = livePlan(day(), [...six(), tap("SKIP", "h7", 700)], 700);
    expect(p.currentId).toBe("h8");
    expect(p.heats[2].startMin).toBe(753);
    const early = day({ heats: day().heats.map((h) => ({ ...h, plannedStartMin: Math.min(h.plannedStartMin, 708) })) });
    expect(livePlan(early, [...six(), tap("START", "h7", 708), tap("SKIP", "h7", 720)], 720).heats[2].startMin).toBe(730);
  });
  test("the first heat of a day is cold", () => {
    expect(livePlan(day(), [], 600).heats[0]).toMatchObject({ cold: true, startMin: 650, metalReadyMin: 690 });
  });
  test("a late crew pushes the start on, minute by minute", () => {
    expect(livePlan(day(), six(), 715).heats[1].startMin).toBe(715);
  });
  test("waiting grows each minute, and is over the limit after 60", () => {
    const w = (now: number) => livePlan(day(), [...six(), tap("START", "h7", 708)], now).heats[1];
    expect(w(743).waitMin).toBe(0);
    expect(w(744).waitMin).toBe(1);
    expect([w(803).waitMin, w(803).overHold]).toEqual([60, false]);
    expect([w(804).waitMin, w(804).overHold]).toEqual([61, true]);
  });
  test("carries on past midnight, with a price for it", () => {
    const p = livePlan(day(), [...six(), tap("LATE", "h7", 1400, 1500)], 1400);
    expect(p.dayEndMin).toBeGreaterThan(1440);
    expect(p.ask!.savedPaise).toBeGreaterThan(0);
  });
  test("a missing mould time never gives NaN", () => {
    for (const h of livePlan(day(), six(), 700).heats) for (const v of [h.startMin, h.metalReadyMin, h.pourMin, h.waitMin]) expect(Number.isFinite(v)).toBe(true);
  });
  test("poured everything: nothing current, the day ends at the last pour", () => {
    expect(livePlan({ ...day(), heats: day().heats.slice(0, 1) }, six(), 900)).toMatchObject({ currentId: null, dayEndMin: 698 });
  });
});

describe("taps that cannot be right", () => {
  const no = (taps: LiveTap[], t: LiveTap) => refuseTap(day(), taps, t);
  const melting = () => [...six(), tap("START", "h7", 708)];
  test("each has its own reason", () => {
    expect(no(melting(), tap("START", "h7", 709))).toBe("ALREADY");
    expect(no(melting(), tap("START", "h8", 709))).toBe("Heat 7 has not been poured yet.");
    expect(no(six(), tap("START", "h8", 709))).toBe("Heat 7 comes first. The supervisor can leave it out.");
    expect(no(six(), tap("START", "h7", 690))).toBe("That is before heat 6 was poured.");
    expect(no(six(), tap("POUR", "h7", 740))).toBe("Tap start first, or say when it started.");
    expect(no(melting(), tap("POUR", "h7", 707))).toBe("That is before the heat started.");
    expect(no(melting(), tap("MOVE", "h7", 709, 753))).toBe("Heat 7 has already started.");
    expect(no(melting(), tap("KEEP", "h7", 709))).toBe("Heat 7 has already started.");
    expect(no(six(), tap("POUR", "h6", 699))).toBe("ALREADY");
    expect(no(six(), tap("READY", "h6", 699))).toBe("Heat 6 has already been poured.");
    expect(no([...six(), tap("SKIP", "h7", 700)], tap("START", "h7", 709))).toBe("Heat 7 was left out.");
    expect(no([...six(), tap("READY", "h7", 700)], tap("READY", "h7", 701))).toBe("ALREADY");
    expect(no([...six(), tap("READY", "h7", 700)], tap("LATE", "h7", 701, 760))).toBe("Mould 7 is already marked ready.");
    expect(no(six(), tap("START", "nope", 700))).toBe("This heat is not in the plan.");
    expect(no(six(), tap("START", "h7", 708))).toBeNull();
    expect(no(melting(), tap("POUR", "h7", 750))).toBeNull();
    expect(no(melting(), tap("POUR", "h7", 708))).toBe("The heat has only just started.");
  });
  test("what happened before the signal came back still counts", () => {
    expect(no(six(), tap("READY", "h6", 695))).toBeNull();
    const out = [...six(), tap("SKIP", "h7", 715)];
    expect(no(out, tap("START", "h7", 710))).toBeNull();
    expect(no(out, tap("START", "h7", 716))).toBe("Heat 7 was left out.");
    const ran = [...out, tap("START", "h7", 710)];
    expect(no(ran, tap("POUR", "h7", 750))).toBeNull();
    expect(livePlan(day(), [...ran, tap("POUR", "h7", 750)], 751).heats[1]).toMatchObject({ skipped: false, poured: true, pourMin: 750 });
  });
});
