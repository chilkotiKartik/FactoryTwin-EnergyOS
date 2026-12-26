import { after } from "next/server";
import { z } from "zod";
import { getDb, isEphemeralDemoDb } from "@/db/client";
import { LIVE_SCREENS } from "@/db/schema";
import type { Screen } from "@/lib/live-state";
import { liveJson } from "@/server/api/live";
import { conflict, validation } from "@/server/errors";
import { analyseFactory } from "@/server/services/analysis";
import { liveState, saveTaps } from "@/server/services/live";

const screenOf = (v: string | null): Screen | null => LIVE_SCREENS.find((s) => s === v) ?? null;
const seqOf = (v: string | null) => (/^\d{1,15}$/.test(v ?? "") ? Number(v) : 0);

/** GET /api/live?after=&have=&screen=: what happened since `after`. `have` is "plan:person", so a new day starts from the beginning. */
export function GET(req: Request) {
  const q = new URL(req.url).searchParams;
  return liveJson(req, (actor) => liveState(getDb(), actor, { after: seqOf(q.get("after")), have: q.get("have"), screen: screenOf(q.get("screen")) }));
}

const bodySchema = z.object({
  planId: z.string().min(1).max(64),
  screen: z.enum(LIVE_SCREENS).nullable(),
  after: z.number().int().min(0),
  have: z.string().max(140).nullish(),
  /** Whose taps these are. A shared phone may hold someone else's. */
  as: z.string().max(64).optional(),
  /** The factory they were made for. The person may have opened another one since. */
  factory: z.string().max(64).optional(),
  taps: z.unknown(),
});

/** POST /api/live: save taps, then answer like GET. */
export function POST(req: Request) {
  return liveJson(req, async (actor, raw) => {
    if (isEphemeralDemoDb()) throw conflict("This demo keeps no shared day. Use the practice shift.");
    const body = bodySchema.safeParse(raw);
    if (!body.success) throw validation("These taps could not be read.");
    const { planId, screen, after: last, have, as, factory, taps } = body.data;
    if (as !== undefined && as !== actor.userId) throw conflict("Someone else is signed in on this phone now.");
    if (factory !== undefined && factory !== actor.factory.id) throw conflict("This phone is on another factory now.");
    const db = getDb();
    const { results, poured } = await saveTaps(db, actor, planId, taps);
    // The energy check reads a month of data. The phone does not wait for it.
    if (poured) {
      after(async () => {
        try {
          await analyseFactory(db, actor, "live.pour");
        } catch (e) {
          console.error("[energyos] energy check after a pour failed", e);
        }
      });
    }
    return { ...(await liveState(db, actor, { after: last, have, screen, planId })), results };
  });
}
