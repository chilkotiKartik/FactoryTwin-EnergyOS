import { beforeEach, describe, expect, test } from "vitest";
import { standing, type LiveDay } from "@/domain/live-shift";
import { LiveClient } from "@/lib/live-client";
import type { LiveState, TapIn } from "@/lib/live-state";
import { forgetDay, readUnsent, type Box } from "@/lib/live-store";

const day: LiveDay = {
  heats: [1, 2].map((n) => ({ id: `h${n}`, heatNo: `H0${n}`, mouldSet: n, plannedStartMin: 600 + n * 50, meltMin: 35, plannedReadyMin: null, chargeKg: 500, pouredKg: 480 })),
  turnaroundMin: 10,
  coldGapMin: 60,
  coldExtraMin: 6,
  holdingKw: 60,
  ratedKw: 550,
  maxHoldMin: 45,
  deadlineMin: 1320,
  bands: null,
};
const MIN = 60_000;
let m: Map<string, string>;
let box: Box;
let phone: number;
let person: { id: string; name: string };
let factory: { id: string; name: string };
let stored: (TapIn & { userId: string })[];
let net: "ok" | "down" | "out" | "lose-answer";
let calls: { method: string; url: string; body: { as: string; taps: TapIn[] } | null }[];
let gate: Promise<void> | null;
const SERVER_AHEAD = 7 * MIN;

const answer = (after: number): LiveState => ({
  me: { ...person, factory, furnace: true, moulding: true, decide: true, close: true, plan: true, sample: false },
  now: phone + SERVER_AHEAD,
  practiceOnly: false,
  plan: { id: factory.id === "fa" ? "p" : "q", date: "2026-12-25", dayStart: 0, closedAt: null, approved: true },
  notClosed: null,
  day,
  events: stored.map((t, i) => ({ seq: i + 1, id: t.id, heatId: t.heatId, kind: t.kind, atMin: Math.floor(t.at / MIN), value: t.value === null ? null : t.value / MIN, undoes: t.undoes, source: t.source, userId: t.userId, userName: "" })).slice(after),
  last: stored.length,
  seen: { FURNACE: null, MOULDING: null, SUPERVISOR: null },
  hints: [],
  outcome: null,
});
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const fakeFetch = async (url: string, init?: RequestInit) => {
  const body = init?.body ? JSON.parse(String(init.body)) : null;
  calls.push({ method: init?.method ?? "GET", url, body });
  if (gate) await gate;
  if (net === "down") throw new TypeError("no signal");
  if (net === "out") return json({ error: { code: "UNAUTHENTICATED", message: "" } }, 401);
  if (!body) return json(answer(Number(new URL(url, "http://x").searchParams.get("after"))));
  if (body.factory !== factory.id) return json({ error: { code: "CONFLICT", message: "This phone is on another factory now." } }, 409);
  if (body.as !== person.id) return json({ error: { code: "CONFLICT", message: "Someone else is signed in on this phone now." } }, 409);
  const results = body.taps.map((t: TapIn) => {
    if (stored.some((s) => s.id === t.id)) return { id: t.id, status: "ALREADY", reason: null };
    if (stored.some((s) => s.kind === t.kind && s.heatId === t.heatId)) return { id: t.id, status: "ALREADY", reason: "Heat 1 was already started at 11:46." };
    if (t.kind === "MOVE") return { id: t.id, status: "REFUSED", reason: "The day is closed." };
    stored.push({ ...t, userId: person.id });
    return { id: t.id, status: "SAVED", reason: null };
  });
  if (net === "lose-answer") throw new TypeError("cut off");
  return json({ ...answer(body.after), results });
};
const client = () => new LiveClient("FURNACE", { box, fetch: fakeFetch, now: () => phone, online: () => net !== "down" });

beforeEach(() => {
  m = new Map();
  box = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v), removeItem: (k) => void m.delete(k) };
  phone = 700 * MIN;
  person = { id: "a", name: "Asha" };
  factory = { id: "fa", name: "Foundry A" };
  stored = [];
  net = "ok";
  calls = [];
  gate = null;
});

describe("a phone on the shop floor", () => {
  test("shows a tap at once, then sends it with the server's time", async () => {
    const c = client();
    await c.sync();
    const sent = c.tap("START", "h1");
    expect(c.snapshot().taps).toMatchObject([{ kind: "START", heatId: "h1", atMin: 707 }]);
    expect(c.snapshot().unsent).toBe(1);
    await sent;
    expect(stored).toMatchObject([{ kind: "START", at: 707 * MIN }]);
    expect(c.snapshot()).toMatchObject({ unsent: 0, signal: "OK", nowMin: 707 });
    expect(c.snapshot().taps).toHaveLength(1);
  });

  test("keeps taps without signal, survives a reload, sends them in order later", async () => {
    const c = client();
    await c.sync();
    net = "down";
    await c.tap("START", "h1");
    phone += 40 * MIN;
    await c.tap("POUR", "h1");
    expect(c.snapshot()).toMatchObject({ signal: "LOST", unsent: 2 });
    const again = client();
    again.open();
    expect(again.snapshot()).toMatchObject({ unsent: 2, nowMin: 747 });
    expect(again.snapshot().state?.plan?.id).toBe("p");
    net = "ok";
    await again.sync();
    expect(stored.map((t) => [t.kind, t.at / MIN])).toEqual([["START", 707], ["POUR", 747]]);
    expect(readUnsent(box)).toHaveLength(0);
  });

  test("an answer that got lost does not double the tap", async () => {
    const c = client();
    await c.sync();
    net = "lose-answer";
    await c.tap("START", "h1");
    net = "ok";
    await c.sync();
    expect(stored).toHaveLength(1);
    expect(c.snapshot().taps).toHaveLength(1);
    expect(c.snapshot().unsent).toBe(0);
  });

  test("another person on the same phone never sends the first one's taps", async () => {
    const c = client();
    await c.sync();
    net = "down";
    await c.tap("START", "h1");
    person = { id: "b", name: "Sunil" };
    net = "ok";
    await c.sync();
    expect(stored).toHaveLength(0);
    expect(c.snapshot()).toMatchObject({ unsent: 0, othersUnsent: { name: "Asha", count: 1 } });
    expect(c.snapshot().taps).toHaveLength(0);
    person = { id: "a", name: "Asha" };
    await c.sync();
    await c.sync();
    expect(stored).toMatchObject([{ userId: "a" }]);
  });

  test("after a new sign-in, nothing can be tapped under the last person's name", async () => {
    const asha = client();
    await asha.sync();
    net = "down";
    await asha.tap("START", "h1");
    forgetDay(box);
    person = { id: "b", name: "Sunil" };
    const c = client();
    c.open();
    await c.tap("START", "h1");
    expect(readUnsent(box).map((u) => u.userId)).toEqual(["a"]);
    net = "ok";
    await c.sync();
    await c.tap("START", "h1");
    expect(stored).toMatchObject([{ userId: "b" }]);
  });

  test("tells the second person that it was already done", async () => {
    const c = client();
    await c.sync();
    stored.push({ id: "other", heatId: "h1", kind: "START", at: 706 * MIN, value: null, undoes: null, source: "TAP", userId: "b" });
    await c.tap("START", "h1");
    expect(c.snapshot().refused).toBe("Heat 1 was already started at 11:46.");
    expect(readUnsent(box)).toHaveLength(0);
  });

  test("says why a tap was refused, here or by the server", async () => {
    const c = client();
    await c.sync();
    await c.tap("POUR", "h1");
    expect(c.snapshot().refused).toBe("Tap start first, or say when it started.");
    expect(calls.filter((x) => x.method === "POST")).toHaveLength(0);
    c.dismissRefused();
    await c.tap("MOVE", "h1", { value: 760 });
    expect(c.snapshot()).toMatchObject({ refused: "The day is closed.", unsent: 0 });
    expect(c.snapshot().taps).toHaveLength(0);
  });

  test("undo works without signal, and takes back a sent tap", async () => {
    const c = client();
    await c.sync();
    net = "down";
    await c.tap("START", "h1");
    await c.undo();
    expect(standing(c.snapshot().taps)).toHaveLength(0);
    net = "ok";
    await c.sync();
    expect(c.snapshot().unsent).toBe(0);
    expect(stored.map((t) => t.kind)).toEqual(["START", "UNDO"]);
  });

  test("undo takes back a tap that was sent", async () => {
    const c = client();
    await c.sync();
    await c.tap("START", "h1");
    expect(c.snapshot().undoable).toMatchObject({ kind: "START", heatId: "h1" });
    await c.undo();
    expect(stored.map((t) => t.kind)).toEqual(["START", "UNDO"]);
    expect(stored[1].undoes).toBe(stored[0].id);
    expect(c.snapshot().undoable).toBeNull();
  });

  test("taps for one factory wait while another is open, and go out when it is open again", async () => {
    const c = client();
    await c.sync();
    net = "down";
    await c.tap("START", "h1");
    factory = { id: "fb", name: "Foundry B" };
    net = "ok";
    await c.sync();
    expect(stored).toHaveLength(0);
    expect(c.snapshot()).toMatchObject({ unsent: 0, refused: null, elsewhere: { name: "Foundry A", count: 1 } });
    expect(c.snapshot().taps).toHaveLength(0);
    factory = { id: "fa", name: "Foundry A" };
    await c.sync();
    await c.sync();
    expect(stored).toMatchObject([{ kind: "START", userId: "a" }]);
    expect(c.snapshot().elsewhere).toBeNull();
  });

  test("a start cannot be taken back once somebody else entered the pour", async () => {
    const c = client();
    await c.sync();
    await c.tap("START", "h1");
    expect(c.snapshot().undoable).not.toBeNull();
    stored.push({ id: "b-pour-0001", heatId: "h1", kind: "POUR", at: phone + SERVER_AHEAD + MIN, value: null, undoes: null, source: "TAP", userId: "b" });
    await c.sync();
    expect(c.snapshot().undoable).toBeNull();
  });

  test("undo while the tap is on its way still reaches the server", async () => {
    const c = client();
    await c.sync();
    let open!: () => void;
    gate = new Promise((r) => (open = r));
    const sending = c.tap("START", "h1");
    const undoing = c.undo();
    gate = null;
    open();
    await Promise.all([sending, undoing]);
    await c.sync();
    expect(stored.map((t) => t.kind)).toEqual(["START", "UNDO"]);
  });

  test("a sign-out keeps the queue and says so", async () => {
    const c = client();
    await c.sync();
    net = "out";
    await c.tap("START", "h1");
    expect(c.snapshot()).toMatchObject({ signal: "SIGNED_OUT", unsent: 1 });
  });

  test("still works for now when the phone cannot store anything", async () => {
    const c = client();
    await c.sync();
    box.setItem = () => {
      throw new Error("blocked");
    };
    net = "down";
    await c.tap("START", "h1");
    expect(c.snapshot()).toMatchObject({ unsent: 1, canStore: false });
    net = "ok";
    await c.sync();
    expect(stored).toHaveLength(1);
    expect(c.snapshot().unsent).toBe(0);
  });

  test("taps the server cannot read are dropped with a reason, not sent forever", async () => {
    const c = client();
    await c.sync();
    const real = fakeFetch;
    const strict = new LiveClient("FURNACE", { box, now: () => phone, online: () => true, fetch: async (u, i) => (i?.method === "POST" ? json({ error: { code: "NOT_FOUND", message: "Plan not found." } }, 404) : real(u, i)) });
    await strict.sync();
    await strict.tap("START", "h1");
    expect(strict.snapshot()).toMatchObject({ unsent: 0, refused: "Plan not found. Not saved: 1 tap made at 11:47. Enter it in the heat log." });
  });
});
