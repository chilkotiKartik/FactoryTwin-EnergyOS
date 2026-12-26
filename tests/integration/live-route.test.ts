import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { eq } from "drizzle-orm";
import { modelFits } from "@/db/schema";
import type { DB } from "@/db/client";
import type { Actor } from "@/server/context";
import { freshDb, IDS } from "../helpers/db";
import { livePlanDay } from "../helpers/live";

const now = vi.hoisted(() => ({ db: null as unknown, actor: null as unknown, later: [] as (() => unknown)[], demo: false }));
vi.mock("@/server/auth/session-next", () => ({ currentActor: async () => now.actor }));
vi.mock("@/db/client", async (real) => ({ ...(await real<object>()), getDb: () => now.db as DB, isEphemeralDemoDb: () => now.demo }));
vi.mock("next/server", async (real) => ({ ...(await real<object>()), after: (fn: () => unknown) => void now.later.push(fn) }));
const { GET, POST } = await import("@/app/api/live/route");

let t: Awaited<ReturnType<typeof freshDb>>;
let owner: Actor;
let d: Awaited<ReturnType<typeof livePlanDay>>;
beforeAll(async () => {
  t = await freshDb();
  now.db = t.db;
  owner = await t.actor(IDS.ownerB, IDS.facB);
  d = await livePlanDay(t.db, owner);
});
afterAll(() => t.cleanup());

const get = (q = "") => GET(new Request(`http://localhost/api/live${q}`));
const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(new Request("http://localhost/api/live", { method: "POST", headers: { "content-type": "application/json", "sec-fetch-site": "same-origin", ...headers }, body: typeof body === "string" ? body : JSON.stringify(body) }));
const minuteNow = () => Math.floor((Date.now() - d.dayStart) / 60_000);

describe("/api/live", () => {
  it("answers signed-in people only", async () => {
    now.actor = null;
    const r = await get();
    expect(r.status).toBe(401);
    expect(await r.json()).toMatchObject({ error: { code: "UNAUTHENTICATED" } });
    now.actor = { ...owner, mustChangePassword: true };
    expect((await get()).status).toBe(403);
    now.actor = owner;
    const ok = await get("?after=0&screen=FURNACE");
    expect(ok.status).toBe(200);
    expect(ok.headers.get("cache-control")).toBe("no-store");
    expect(await ok.json()).toMatchObject({ plan: { id: d.planId }, last: 0 });
  });

  it("refuses other sites, other formats and broken input", async () => {
    now.actor = owner;
    const body = { planId: d.planId, screen: null, after: 0, taps: [] };
    expect((await post(body, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await post(body, { "content-type": "text/plain" })).status).toBe(400);
    expect((await post("{")).status).toBe(400);
    expect((await post({ ...body, planId: 7 })).status).toBe(400);
    expect((await post({ ...body, planId: "someone-elses" })).status).toBe(404);
  });

  it("saves, answers with the new day, and checks the energy afterwards", async () => {
    now.actor = owner;
    now.later = [];
    const m = Math.max(minuteNow(), 2);
    const r = await post({ planId: d.planId, screen: "FURNACE", after: 0, taps: [d.tap("START", d.h[0], m - 2), d.tap("POUR", d.h[0], m)] });
    const json = await r.json();
    expect(json.results.map((x: { status: string }) => x.status)).toEqual(["SAVED", "SAVED"]);
    expect(json.events).toHaveLength(2);
    expect(now.later).toHaveLength(1);
    await now.later[0]();
    expect(await t.db.select().from(modelFits).where(eq(modelFits.factoryId, IDS.facB))).toHaveLength(1);
  });

  it("never takes one person's taps under another person's name", async () => {
    now.actor = owner;
    const r = await post({ planId: d.planId, screen: null, after: 0, as: "someone-else", taps: [d.tap("LATE", d.h[1], 5, { value: 9 })] });
    expect(r.status).toBe(409);
    expect((await (await get()).json()).events).toHaveLength(2);
  });

  it("starts from the beginning when the phone holds another plan", async () => {
    now.actor = owner;
    const events = async (have: string) => (await (await get(`?after=9999&have=${have}`)).json()).events.length;
    expect(await events(`${d.planId}:${owner.userId}`)).toBe(0);
    expect(await events(`yesterday:${owner.userId}`)).toBe(2);
    expect(await events(`${d.planId}:someone-else`)).toBe(2);
  });

  it("the public demo keeps no shared day", async () => {
    now.actor = owner;
    now.demo = true;
    expect(await (await get()).json()).toMatchObject({ practiceOnly: true, plan: null });
    expect((await post({ planId: d.planId, screen: null, after: 0, taps: [] })).status).toBe(409);
    now.demo = false;
  });
});
