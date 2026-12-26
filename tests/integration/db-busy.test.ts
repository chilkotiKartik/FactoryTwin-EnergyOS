import { afterAll, beforeAll, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { factories } from "@/db/schema";
import { freshDb, IDS } from "../helpers/db";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  t = await freshDb();
});
afterAll(() => t.cleanup());

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const rename = (db: Pick<typeof t.db, "update">, name: string) => db.update(factories).set({ location: name }).where(eq(factories.id, IDS.facB));

it("a write waits for the one before it instead of failing", async () => {
  const slow = t.db.transaction(async (tx) => {
    await rename(tx, "slow");
    await wait(150);
  });
  await wait(20);
  const all = await Promise.allSettled([slow, t.db.transaction(async (tx) => void (await rename(tx, "second"))), rename(t.db, "single")]);
  expect(all.map((r) => r.status)).toEqual(["fulfilled", "fulfilled", "fulfilled"]);
  await rename(t.db, "after");
  expect((await t.db.query.factories.findFirst({ where: eq(factories.id, IDS.facB) }))!.location).toBe("after");
});

it("a failed transaction leaves nothing locked", async () => {
  await expect(
    t.db.transaction(async (tx) => {
      await rename(tx, "gone");
      throw new Error("stop");
    }),
  ).rejects.toThrow("stop");
  await rename(t.db, "fine");
  expect((await t.db.query.factories.findFirst({ where: eq(factories.id, IDS.facB) }))!.location).toBe("fine");
});

it("connections that waited can still write afterwards", async () => {
  const readAll = () => Promise.all(Array.from({ length: 4 }, () => t.db.query.factories.findMany()));
  await readAll();
  const write = (name: string) =>
    t.db.transaction(async (tx) => {
      await rename(tx, name);
      await wait(10);
    });
  await Promise.all(["a", "b", "c", "d"].map(write));
  for (let i = 0; i < 6; i++) {
    await readAll();
    await write(`later ${i}`);
  }
  expect((await t.db.query.factories.findFirst({ where: eq(factories.id, IDS.facB) }))!.location).toBe("later 5");
}, 20_000);
