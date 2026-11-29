import { getDb } from "@/db/client";
import { v1 } from "@/server/api/v1";
import { selectedDay } from "@/server/day";
import { dailySeries } from "@/server/services/analytics";
import { addDays, isIsoDate } from "@/domain/time";
import { validation } from "@/server/errors";

export function GET(req: Request) {
  return v1(async (actor, url) => {
    const { day } = await selectedDay(actor);
    const to = url.searchParams.get("to") ?? day;
    if (!to) return [];
    const from = url.searchParams.get("from") ?? addDays(to, -29);
    if (!isIsoDate(from) || !isIsoDate(to) || from > to) throw validation("from/to must be YYYY-MM-DD with from ≤ to.");
    if (addDays(from, 366) < to) throw validation("Range is limited to 366 days.");
    return dailySeries(getDb(), actor, from, to);
  }, req);
}
