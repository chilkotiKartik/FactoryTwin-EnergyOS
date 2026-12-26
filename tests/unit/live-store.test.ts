import { describe, expect, test } from "vitest";
import { addUnsent, clockGap, mergeState, newTapId, readUnsent, removeUnsent, unsentFor, waitingElsewhere, waitingOthers, type Box, type Unsent } from "@/lib/live-store";
import type { LiveState } from "@/lib/live-state";

const box = (): Box & { m: Map<string, string> } => {
  const m = new Map<string, string>();
  return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
};
const u = (id: string, userId = "a", planId = "p"): Unsent => ({
  userId,
  userName: userId === "a" ? "Asha" : "Sunil",
  factoryId: "fa",
  factoryName: "Foundry A",
  planId,
  tap: { id, heatId: "h1", kind: "START", at: 1, value: null, undoes: null, source: "TAP" },
});
const state = (over: Partial<LiveState> = {}): LiveState => ({
  me: { id: "a", name: "Asha", factory: { id: "fa", name: "Foundry A" }, furnace: true, moulding: false, decide: false, close: false, plan: false, sample: false },
  now: 1,
  practiceOnly: false,
  plan: { id: "p", date: "2026-12-25", dayStart: 0, closedAt: null, approved: true },
  notClosed: null,
  day: null,
  events: [],
  last: 0,
  seen: { FURNACE: null, MOULDING: null, SUPERVISOR: null },
  hints: [],
  outcome: null,
  ...over,
});
test("own taps for another factory are counted apart from other people's", () => {
  const away = { factoryId: "fb", factoryName: "Foundry B" };
  const list = [u("1"), { ...u("2"), ...away }, { ...u("3"), ...away }, { ...u("4", "b"), ...away }];
  expect(waitingElsewhere(list, state().me)).toEqual({ name: "Foundry B", count: 2 });
  expect(waitingElsewhere([u("1")], state().me)).toBeNull();
});
const ev = (seq: number) => ({ seq, id: `e${seq}`, heatId: "h1", kind: "START" as const, atMin: seq, value: null, undoes: null, source: "TAP" as const, userId: "a", userName: "Asha" });

describe("unsent taps", () => {
  test("keep their order and leave once answered", () => {
    const b = box();
    for (const id of ["1", "2", "3"]) expect(addUnsent(b, u(id))).toBe(true);
    removeUnsent(b, ["2"]);
    expect(readUnsent(b).map((x) => x.tap.id)).toEqual(["1", "3"]);
  });
  test("a broken stored value reads as empty", () => {
    const b = box();
    for (const bad of ["{", "7", "null", '[{"x":1}]']) {
      b.m.clear();
      addUnsent(b, u("1"));
      b.m.set([...b.m.keys()][0], bad);
      expect(readUnsent(b)).toEqual([]);
    }
  });
  test("says so when the phone cannot store them", () => {
    const b = box();
    b.setItem = () => {
      throw new Error("full");
    };
    expect(addUnsent(b, u("1"))).toBe(false);
    b.getItem = () => {
      throw new Error("blocked");
    };
    expect(readUnsent(b)).toEqual([]);
  });
  test("are never sent under someone else's name", () => {
    const b = box();
    addUnsent(b, u("1", "a"));
    addUnsent(b, u("2", "b"));
    addUnsent(b, u("3", "b"));
    expect(unsentFor(readUnsent(b), "a").map((x) => x.tap.id)).toEqual(["1"]);
    expect(waitingOthers(readUnsent(b), "a")).toEqual({ name: "Sunil", count: 2 });
    expect(waitingOthers(readUnsent(b), "b")).toEqual({ name: "Asha", count: 1 });
    removeUnsent(b, ["2", "3"]);
    expect(waitingOthers(readUnsent(b), "a")).toBeNull();
  });
  test("ids do not repeat and the server accepts their form", () => {
    const ids = new Set(Array.from({ length: 10_000 }, newTapId));
    expect(ids.size).toBe(10_000);
    expect([...ids].every((x) => /^[A-Za-z0-9_-]{8,64}$/.test(x))).toBe(true);
  });
});

describe("news from the server", () => {
  test("adds new taps once", () => {
    const a = state({ events: [ev(1), ev(2)], last: 2 });
    expect(mergeState(null, a)).toBe(a);
    const b = mergeState(a, state({ events: [ev(2), ev(3)], last: 3 }));
    expect(b.events.map((e) => e.seq)).toEqual([1, 2, 3]);
    expect(b.last).toBe(3);
    expect(mergeState(b, state({ events: [], last: 3 })).events).toHaveLength(3);
  });
  test("an older answer that arrives late loses nothing", () => {
    const b = state({ events: [ev(1), ev(2), ev(3)], last: 3 });
    expect(mergeState(b, state({ events: [ev(2)], last: 2 }))).toMatchObject({ last: 3 });
  });
  test("starts clean when the plan or the person changes", () => {
    const a = state({ events: [ev(1)], last: 1 });
    const other = state({ plan: { id: "q", date: "2026-12-26", dayStart: 0, closedAt: null, approved: true } });
    expect(mergeState(a, other).events).toHaveLength(0);
    expect(mergeState(a, state({ me: { ...a.me, id: "b" } })).events).toHaveLength(0);
  });
  test("a wrong phone clock is measured from the middle of the call", () => {
    expect(clockGap(10_000, 4_000, 4_200)).toBe(5_900);
  });
});
