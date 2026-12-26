import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import * as s from "@/db/schema";
import type { Actor } from "@/server/context";
import { dayTrace, rangeSummary } from "@/server/services/analytics";
import { unexplainedTime } from "@/server/services/shifts";
import { freshDb, IDS } from "../helpers/db";

let ctx: Awaited<ReturnType<typeof freshDb>>;
let owner: Actor;
const DAY = "2026-10-20";

beforeAll(async () => {
  ctx = await freshDb();
  owner = (await ctx.actor(IDS.ownerA))!;
});
afterAll(() => ctx.cleanup());

describe("metal ready on every page", () => {
  it("agrees with the stored time where one exists, and does not need it", async () => {
    const stored = await ctx.db.select().from(s.heats).where(eq(s.heats.dayDate, DAY));
    const before = (await rangeSummary(ctx.db, owner, DAY, DAY)).heats;
    for (const h of before) expect(Math.abs(h.readyAt! - stored.find((x) => x.id === h.id)!.meltEndAt!)).toBeLessThanOrEqual(60_000);

    // A heat that someone logged by hand has no stored time and no reason yet.
    await ctx.db.update(s.heats).set({ meltEndAt: null }).where(eq(s.heats.dayDate, DAY));
    await ctx.db.delete(s.delays);
    const after = (await rangeSummary(ctx.db, owner, DAY, DAY)).heats;
    expect(after.map((h) => h.readyAt)).toEqual(before.map((h) => h.readyAt));

    const h7 = (await dayTrace(ctx.db, owner, DAY)).heats.find((h) => h.heatNo === "H07")!;
    expect(h7.tapMin! - h7.meltEndMin!).toBeGreaterThanOrEqual(44);
    const wait = (await unexplainedTime(ctx.db, owner, DAY)).find((x) => x.heatNo === "H07" && x.phase === "LIQUID_WAITING")!;
    expect(wait.suggested).toBe("MOULD_NOT_READY");
  });

  it("puts a wait after midnight in the night shift that began the day before", async () => {
    const [h12] = await ctx.db.select().from(s.heats).where(eq(s.heats.id, (await rangeSummary(ctx.db, owner, DAY, DAY)).heats.at(-1)!.id));
    const startAt = Date.UTC(2026, 9, 20, 20, 0); // 01:30 on 21 October in India
    await ctx.db.insert(s.heats).values({ ...h12, id: "ht_night", heatNo: "N01", dayDate: "2026-10-21", startAt, tapAt: startAt + 55 * 60_000, meltEndAt: startAt + 35 * 60_000, holdingMinutes: 20, mouldReadyAt: null });
    const night = await unexplainedTime(ctx.db, owner, DAY);
    expect(night.filter((x) => x.heatNo === "N01")).toMatchObject([{ phase: "LIQUID_WAITING", minutes: 20, shift: "C" }]);
    expect(night.some((x) => x.phase === "BEFORE_CHARGE" && x.minutes > 300)).toBe(false);
    expect((await unexplainedTime(ctx.db, owner, "2026-10-21")).some((x) => x.heatNo === "N01")).toBe(false);
  });
});
