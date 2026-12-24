import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { sessions, users } from "@/db/schema";
import { resolveActor, SESSION_TTL_MS } from "@/server/context";
import { hashToken } from "@/server/auth/password";
import { createSignedToken, readSignedToken, SignedSessions } from "@/server/auth/signed-session";
import { freshDb, IDS } from "../helpers/db";

const KEY = "test-key-shared-by-all-instances-of-one-build";
const HOUR = 3_600_000;

type Db = Awaited<ReturnType<typeof freshDb>>;
let a: Db;
let b: Db;
// Two databases with the same demo accounts, like two server instances on Vercel.
beforeAll(async () => {
  [a, b] = await Promise.all([freshDb(), freshDb()]);
});
afterAll(() => {
  a.cleanup();
  b.cleanup();
});

const pair = () => [new SignedSessions(KEY), new SignedSessions(KEY)] as const;

describe("signed session tokens", () => {
  const session = () => ({ userId: IDS.analystA, factoryId: IDS.facA, expiresAt: Date.now() + HOUR });

  it("round-trips and gives every sign-in its own token", () => {
    const s = session();
    const token = createSignedToken(s, KEY);
    expect(readSignedToken(token, KEY)).toEqual(s);
    expect(createSignedToken(s, KEY)).not.toBe(token);
  });

  it("rejects changed, foreign, expired and malformed tokens", () => {
    const [prefix, payload, sig] = createSignedToken(session(), KEY).split(".");
    const owner = createSignedToken({ ...session(), userId: IDS.ownerA }, "another-key").split(".")[1];
    const bad = [
      `${prefix}.${owner}.${sig}`, // another user's payload with this signature
      `${prefix}.${payload}.${sig.slice(0, -4)}AAAA`,
      `${prefix}.${payload}.`,
      `${prefix}.${payload}`,
      `s2.${payload}.${sig}`,
      createSignedToken(session(), "another-key"),
      createSignedToken({ ...session(), expiresAt: Date.now() - 1 }, KEY),
      createSignedToken({ ...session(), expiresAt: Date.now() + SESSION_TTL_MS + HOUR }, KEY),
      "x".repeat(43),
      "x".repeat(5000),
      "",
      null,
    ];
    for (const t of bad) expect(readSignedToken(t, KEY), String(t).slice(0, 80)).toBeNull();
  });
});

describe("signed sessions across server instances", () => {
  it("accepts a sign-in made on another instance, also for parallel requests", async () => {
    const [sa, sb] = pair();
    const token = await sa.start(a.db, IDS.analystA);
    expect(await b.db.query.sessions.findFirst({ where: eq(sessions.id, hashToken(token)) })).toBeUndefined();
    const found = await Promise.all(Array.from({ length: 8 }, () => sb.find(b.db, token)));
    for (const f of found) expect(f?.user.id).toBe(IDS.analystA);
    expect(await b.db.select().from(sessions).where(eq(sessions.id, hashToken(token)))).toHaveLength(1);
  });

  it("does not accept a forged or random token", async () => {
    const [, sb] = pair();
    const forged = createSignedToken({ userId: IDS.ownerA, factoryId: null, expiresAt: Date.now() + HOUR }, "guessed-key");
    expect(await sb.find(b.db, forged)).toBeNull();
    expect(await sb.find(b.db, "x".repeat(43))).toBeNull();
    expect(await sb.find(b.db, undefined)).toBeNull();
  });

  it("keeps a session ended on the instance that ended it", async () => {
    const [sa, sb] = pair();
    const token = await sa.start(a.db, IDS.analystA);
    await sa.end(a.db, token);
    expect(await sa.find(a.db, token)).toBeNull();

    // Signing out on an instance that never served this session counts as well.
    const other = await sa.start(a.db, IDS.analystA);
    await sb.end(b.db, other);
    expect(await sb.find(b.db, other)).toBeNull();

    // "Sign out other devices" and password resets delete the rows directly.
    const third = await sa.start(a.db, IDS.analystA);
    await a.db.delete(sessions).where(eq(sessions.userId, IDS.analystA));
    expect(await sa.find(a.db, third)).toBeNull();
  });

  it("refuses accounts that are disabled or do not exist on the instance", async () => {
    const [sa, sb] = pair();
    const token = await sa.start(a.db, IDS.operatorA);
    await b.db.update(users).set({ disabled: true }).where(eq(users.id, IDS.operatorA));
    expect(await sb.find(b.db, token)).toBeNull();
    const elsewhere = createSignedToken({ userId: "registered-on-another-instance", factoryId: null, expiresAt: Date.now() + HOUR }, KEY);
    expect(await sb.find(b.db, elsewhere)).toBeNull();
  });

  it("carries the chosen factory, keeps the expiry, and never grants a factory without membership", async () => {
    const [sa, sb] = pair();
    const token = await sa.start(a.db, IDS.ownerA, null, Date.now() + HOUR);
    const before = await sa.find(a.db, token);
    const next = await sa.switchFactory(a.db, token, IDS.facB);
    const seen = await sb.find(b.db, next);
    expect(seen?.session).toMatchObject({ activeFactoryId: IDS.facB, expiresAt: before!.session.expiresAt });
    expect(await sa.find(a.db, token)).toBeNull();

    const actor = await resolveActor(b.db, IDS.analystA, IDS.facB);
    expect(actor.factory.id).toBe(IDS.facA);
  });
});
