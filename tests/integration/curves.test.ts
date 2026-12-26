import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import type { Actor } from "@/server/context";
import { rangeSummary } from "@/server/services/analytics";
import { heatCurves } from "@/server/services/curves";
import { monthHours } from "@/server/services/meter-hours";
import { freshDb, IDS } from "../helpers/db";

let ctx: Awaited<ReturnType<typeof freshDb>>;
let owner: Actor;
const DAY = "2026-10-20";

beforeAll(async () => {
  ctx = await freshDb();
  owner = (await ctx.actor(IDS.ownerA))!;
});
afterAll(() => ctx.cleanup());

describe("curves in the heat log", () => {
  it("draws each heat from its own minutes and marks the wait", async () => {
    const list = await ctx.db.select().from(s.heats).where(eq(s.heats.dayDate, DAY));
    const curves = await heatCurves(ctx.db, owner, list);
    expect(curves.size).toBe(list.length);
    const h7 = list.find((h) => h.heatNo === "H07")!;
    const c = curves.get(h7.id)!;
    expect(c.kw.length).toBe((h7.tapAt! - h7.startAt) / 60000);
    expect(c.kw.length - c.readyMin!).toBeGreaterThanOrEqual(44);
    const kwh = c.kw.reduce<number>((a, k) => a + (k ?? 0) / 60, 0);
    expect(Math.abs(kwh - h7.meterKwh!)).toBeLessThan(5);
  });
  it("has nothing for a heat still in the furnace, or for no heats", async () => {
    const [h] = await ctx.db.select().from(s.heats).where(eq(s.heats.dayDate, DAY)).limit(1);
    expect((await heatCurves(ctx.db, owner, [{ ...h, tapAt: null }])).size).toBe(0);
    expect((await heatCurves(ctx.db, owner, [])).size).toBe(0);
  });
  it("never shows another factory's readings", async () => {
    const other = (await ctx.actor(IDS.ownerB))!;
    const list = await ctx.db.select().from(s.heats).where(eq(s.heats.dayDate, DAY));
    const mine = list.filter((h) => h.factoryId === owner.factory.id);
    const seen = await heatCurves(ctx.db, other, mine);
    const own = await heatCurves(ctx.db, owner, mine);
    expect(JSON.stringify([...seen.values()].map((c) => c.kw))).not.toBe(JSON.stringify([...own.values()].map((c) => c.kw)));
  });
});

describe("a month by the hour", () => {
  it("adds up to the same energy as the day's summary", async () => {
    const m = await monthHours(ctx.db, owner, "2026-10");
    expect(m.days).toHaveLength(31);
    const d = m.days.find((x) => x.day === DAY)!;
    const total = d.hours.reduce((a, c) => a + (c?.kwh ?? 0), 0);
    const sum = await rangeSummary(ctx.db, owner, DAY, DAY);
    expect(total).toBeCloseTo(sum.energyKwh, 3);
    expect(Math.max(...d.hours.map((c) => c?.covered ?? 0))).toBeLessThanOrEqual(1);
    expect((await monthHours(ctx.db, owner, "2031-02")).days).toHaveLength(28);
  });
});
