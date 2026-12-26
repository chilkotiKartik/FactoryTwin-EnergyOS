import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vitest";
import { FurnaceScreen } from "@/components/live/furnace-screen";
import { MouldingScreen } from "@/components/live/moulding-screen";
import { Notices } from "@/components/live/parts";
import { wordsFor } from "@/components/live/words";
import { livePlan, type LiveDay, type LiveKind, type LiveTap } from "@/domain/live-shift";
import { NOTHING, type Live } from "@/lib/live-client";
import type { LiveState } from "@/lib/live-state";

const day: LiveDay = {
  heats: [7, 8].map((n) => ({ id: `h${n}`, heatNo: `H0${n}`, mouldSet: n, plannedStartMin: 708 + (n - 7) * 45, meltMin: 35, plannedReadyMin: null, chargeKg: 500, pouredKg: 500 })),
  turnaroundMin: 10,
  coldGapMin: 60,
  coldExtraMin: 5,
  holdingKw: 60,
  ratedKw: 550,
  maxHoldMin: 60,
  deadlineMin: 1320,
  bands: null,
};
const actions = { tap: async () => {}, undo: async () => {}, dismissRefused: () => {}, closeDay: async () => {} };
const tap = (kind: LiveKind, heatId: string, atMin: number, value: number | null = null): LiveTap => ({ id: `${kind}${heatId}`, heatId, kind, atMin, value, undoes: null, source: "TAP" });
const show = (Screen: typeof FurnaceScreen, taps: LiveTap[], nowMin: number) =>
  renderToStaticMarkup(createElement(Screen, { live: { ...NOTHING, taps, nowMin }, actions, plan: livePlan(day, taps, nowMin), day, words: wordsFor("en") }));

describe("a late mould whose time has passed", () => {
  // Mould 8 was promised for 13:20. Heat 7 poured at 13:25. It is 13:35.
  const taps = [tap("START", "h7", 708), tap("LATE", "h8", 740, 800), tap("POUR", "h7", 805)];
  test("the furnace is told to check it, never that there is no delay", () => {
    const html = show(FurnaceScreen, taps, 815);
    expect(html).not.toContain("No delay reported");
    expect(html).toContain("Check mould 8");
    expect(html).toContain("13:20");
    expect(html).toContain("Start heat 8");
  });
  test("moulding is asked for a new time", () => {
    const html = show(MouldingScreen, taps, 815);
    expect(html).toContain("Is mould 8 ready?");
    expect(html).toContain("You said 13:20.");
  });
  test("before that time both read as before", () => {
    expect(show(FurnaceScreen, taps.slice(0, 2), 720)).not.toContain("Check mould");
    expect(show(MouldingScreen, [tap("READY", "h7", 700), ...taps.slice(0, 2)], 750)).not.toContain("You said");
  });
});

describe("what people must know", () => {
  const state = { plan: { id: "p", date: "2026-12-25", dayStart: 0, closedAt: null, approved: true }, notClosed: null } as LiveState;
  const notices = (over: Partial<Live>) => renderToStaticMarkup(createElement(Notices, { live: { ...NOTHING, state, ...over }, actions, words: wordsFor("en"), watch: [], screen: "FURNACE" }));
  test("a day that is not today's says which day it is", () => {
    expect(notices({ nowMin: 1440, signal: "LOST" })).toContain("This is the shift of 25 Dec.");
    expect(notices({ nowMin: 1439, signal: "LOST" })).not.toContain("This is the shift of");
  });
  test("taps for another factory are named", () => {
    expect(notices({ elsewhere: { name: "Foundry A", count: 2 } })).toContain("2 taps are for Foundry A.");
  });
});
