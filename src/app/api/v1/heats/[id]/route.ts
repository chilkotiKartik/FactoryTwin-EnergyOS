import { getDb } from "@/db/client";
import { v1 } from "@/server/api/v1";
import { getHeat } from "@/server/services/heats";
import { heatAnalysisDetail } from "@/server/services/analysis";
import { notFound } from "@/server/errors";

export async function GET(req: Request, ctx: RouteContext<"/api/v1/heats/[id]">) {
  const { id } = await ctx.params;
  return v1(async (actor) => {
    const db = getDb();
    const heat = await getHeat(db, actor, id);
    if (!heat) throw notFound("Heat");
    const analysis = await heatAnalysisDetail(db, actor, id);
    return { heat, analysis };
  }, req);
}
