import { getDb } from "@/db/client";
import { intParam, v1 } from "@/server/api/v1";
import { listHeats } from "@/server/services/heats";

export function GET(req: Request) {
  return v1(async (actor, url) => {
    const p = url.searchParams;
    return listHeats(getDb(), actor, {
      day: p.get("day") ?? undefined,
      q: p.get("q") ?? undefined,
      flagged: p.get("flagged") === "1" || p.get("flagged") === "true",
      page: intParam(url, "page", 1),
      pageSize: intParam(url, "pageSize", 25),
    });
  }, req);
}
