import type { Metadata } from "next";
import Link from "next/link";
import { getDb } from "@/db/client";
import { requireActor } from "@/server/auth/session-next";
import { listRecommendations } from "@/server/services/recommendations";
import { PageHeader } from "@/components/ui/page-header";
import { EmptyState } from "@/components/ui/empty";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/recommendations/status-badge";
import { dayLong, inr, localTime, pct } from "@/lib/format";
import type { Predicted } from "@/components/optimizer/schedule-views";

export const metadata: Metadata = { title: "Approvals" };

export default async function RecommendationsPage() {
  const actor = await requireActor();
  const rows = await listRecommendations(getDb(), actor);
  const tz = actor.factory.timeZone;
  return (
    <>
      <PageHeader
        title="Approvals"
        crumbs={[{ label: actor.factory.name }, { label: "Approvals" }]}
        description="Suggested schedules, and who decided. What was really saved is under Verification."
      />
      {rows.length === 0 ? (
        <EmptyState title="No suggestions yet" action={<Button asChild><Link href="/optimizer">Open the schedule</Link></Button>}>
          Ask for a better schedule on a production plan. It appears here when one is cheaper and meets every limit.
        </EmptyState>
      ) : (
        <ol className="border-t-2 border-ink">
          {rows.map((r) => {
            const p = r.predicted as unknown as Predicted;
            const down = p.delta.costPaise <= 0;
            return (
              <li key={r.id} className="grid gap-x-10 gap-y-4 border-b-2 border-ink py-6 md:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
                <div>
                  <p className="flex flex-wrap items-center gap-3 text-ink-2">
                    Plan for {dayLong(r.planDate)}, version {r.version} <StatusBadge status={r.status} />
                  </p>
                  <h2 className="condensed mt-1 text-[29px] font-bold leading-tight">
                    <Link href={`/recommendations/${r.id}`} className="underline decoration-line-strong underline-offset-4 hover:decoration-ink">
                      {down ? "Save" : "Add"} {inr(Math.abs(p.delta.costPaise))} on this day
                    </Link>
                  </h2>
                  <p className="mt-1 max-w-[62ch]">{r.summary}</p>
                  <p className="mt-1 text-[15px] text-ink-2">
                    Worked out before the shift: cost {pct(p.delta.costPct)}, energy {pct(p.delta.kwhPct)}.
                  </p>
                </div>
                <div className="flex flex-col justify-end border-line-strong md:border-l md:pl-8">
                  {r.decision ? (
                    <>
                      <p className="text-ink-2">{r.decision.a.decision === "APPROVED" ? "Released by" : "Turned down by"}</p>
                      <p className="text-[21px] font-semibold leading-tight">{r.decision.name ?? "Someone no longer here"}</p>
                      <p className="mt-1 border-t border-ink pt-1 text-[15px] text-ink-2">{localTime(r.decision.a.decidedAt, tz, true)}</p>
                      {r.decision.a.reason ? <p className="mt-2">“{r.decision.a.reason}”</p> : null}
                    </>
                  ) : (
                    <>
                      <p className="border-b border-dashed border-ink pb-7 text-ink-2">Released by</p>
                      <p className="mt-1 text-[15px] text-ink-2">{r.status === "PENDING" ? "Waiting for a decision" : "No decision was taken"}. Asked for {localTime(r.createdAt, tz, true)}.</p>
                    </>
                  )}
                </div>
              </li>
            );
          })}
        </ol>
      )}
    </>
  );
}
