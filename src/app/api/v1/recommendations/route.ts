import { getDb } from "@/db/client";
import { v1 } from "@/server/api/v1";
import { listRecommendations } from "@/server/services/recommendations";

export function GET(req: Request) {
  return v1(async (actor) => {
    const rows = await listRecommendations(getDb(), actor);
    return rows.map((r) => ({
      id: r.id,
      planDate: r.planDate,
      version: r.version,
      status: r.status,
      summary: r.summary,
      createdAt: r.createdAt,
      decision: r.decision ? { decision: r.decision.a.decision, by: r.decision.name, at: r.decision.a.decidedAt, reason: r.decision.a.reason } : null,
    }));
  }, req);
}
