import { eq } from "drizzle-orm";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { heats, liveClosures, liveEvents, liveScreens, plannedHeats } from "@/db/schema";
import { can } from "@/server/permissions";
import { resetScenario } from "@/server/services/demo";
import { addMember } from "@/server/services/team";
import { freshDb, IDS } from "../helpers/db";

let t: Awaited<ReturnType<typeof freshDb>>;
beforeAll(async () => {
  t = await freshDb();
});
afterAll(() => t.cleanup());

describe("moulding role", () => {
  it("marks moulds and nothing else", async () => {
    expect(can("MOULDER", "mould.write")).toBe(true);
    expect(can("MOULDER", "view")).toBe(true);
    expect(can("MOULDER", "heat.write")).toBe(false);
    expect(can("OPERATOR", "mould.write")).toBe(false);
    expect(can("SUPERVISOR", "mould.write")).toBe(true);
    expect((await t.actor(IDS.moulderA)).role).toBe("MOULDER");
    const r = await addMember(t.db, await t.actor(IDS.ownerB, IDS.facB), { email: "m@foundry-b.test", name: "Mould Team", role: "MOULDER" });
    expect((await t.actor(r.userId, IDS.facB)).role).toBe("MOULDER");
  });

  it("a demo reset clears the running shift", async () => {
    const h = (await t.db.select().from(plannedHeats))[0];
    const row = { factoryId: h.factoryId, planId: h.planId };
    await t.db.insert(liveEvents).values({ ...row, id: "tap-1", plannedHeatId: h.id, kind: "START", at: 1, receivedAt: 1, source: "TAP", userId: "u", userName: "U" });
    await t.db.insert(liveScreens).values({ planId: h.planId, screen: "FURNACE", lastSeenAt: 1 });
    await t.db.insert(liveClosures).values({ ...row, closedAt: 1, closedBy: "u", closedByName: "U" });
    await t.db.update(heats).set({ plannedHeatId: h.id }).where(eq(heats.id, (await t.db.select().from(heats).limit(1))[0].id));
    await resetScenario(t.db, await t.actor(IDS.ownerA), "holding-anomaly");
    for (const x of [liveEvents, liveScreens, liveClosures]) expect(await t.db.select().from(x)).toHaveLength(0);
  });
});
