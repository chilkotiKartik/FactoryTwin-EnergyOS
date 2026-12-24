import { getDb } from "@/db/client";
import { v1 } from "@/server/api/v1";
import { selectedDay } from "@/server/day";
import { rangeSummary } from "@/server/services/analytics";
import { isIsoDate } from "@/domain/time";
import { validation } from "@/server/errors";

export function GET(req: Request) {
  return v1(async (actor, url) => {
    const { day } = await selectedDay(actor);
    const to = url.searchParams.get("to") ?? url.searchParams.get("from") ?? day;
    const from = url.searchParams.get("from") ?? to;
    if (!from || !to) return null;
    if (!isIsoDate(from) || !isIsoDate(to) || from > to) throw validation("from/to must be YYYY-MM-DD with from ≤ to.");
    const s = await rangeSummary(getDb(), actor, from, to);
    const { heats, unlinkedSpans, gaps, ...totals } = s;
    return { ...totals, gapCount: gaps.length, unlinkedSpanCount: unlinkedSpans.length, heatCount: heats.length };
  }, req);
}
