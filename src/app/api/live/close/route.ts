import { z } from "zod";
import { getDb, isEphemeralDemoDb } from "@/db/client";
import { liveJson } from "@/server/api/live";
import { conflict, validation } from "@/server/errors";
import { closeLiveDay } from "@/server/services/live-outcome";

const bodySchema = z.object({ planId: z.string().min(1).max(64) });

/** POST /api/live/close: end the day and answer with how it turned out. */
export function POST(req: Request) {
  return liveJson(req, async (actor, raw) => {
    if (isEphemeralDemoDb()) throw conflict("This demo keeps no shared day. Use the practice shift.");
    const body = bodySchema.safeParse(raw);
    if (!body.success) throw validation("Say which plan to close.");
    return { outcome: await closeLiveDay(getDb(), actor, body.data.planId) };
  });
}
