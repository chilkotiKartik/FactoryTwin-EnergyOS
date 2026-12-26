import "server-only";
import Link from "next/link";
import { Button } from "@/components/ui/button";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { getDb, isEphemeralDemoDb } from "@/db/client";
import { localDate } from "@/domain/time";
import { requestNow } from "@/lib/clock";
import type { Actor } from "@/server/context";
import { can } from "@/server/permissions";
import { liveStatus } from "@/server/services/live-outcome";
import { CloseDayButton } from "./close-day-button";
import { DayResult } from "./day-result";

const LABEL = { MEASURED: "Measured", MANUAL: "From taps, not fully metered", SIMULATED: "Sample factory" } as const;

/** How a plan turned out when it was run on the live screens. Nothing for plans that were not. */
export async function LiveResultPanel({ actor, plan }: { actor: Actor; plan: { id: string; planDate: string } }) {
  const today = localDate(requestNow(), actor.factory.timeZone) === plan.planDate;
  const { ran, outcome } = await liveStatus(getDb(), actor, plan.id);
  if (!outcome && !ran && (!today || isEphemeralDemoDb())) return null;
  return (
    <div data-testid="live-result">
      <Panel>
        <PanelHeader title="Planned against actual" subtitle={outcome ? LABEL[outcome.evidence] : undefined} />
        <PanelBody>
          {outcome ? (
            <DayResult outcome={outcome} />
          ) : (
            <>
              <p className="mb-3 text-[15px] text-ink-2">{ran ? "This plan was run live and is not closed yet." : "The result appears here once the shift has been run live and closed."}</p>
              {today && can(actor.role, "recommendation.decide") ? (
                <Button asChild>
                  <Link href="/live/supervisor">Open the live shift</Link>
                </Button>
              ) : ran && !today && can(actor.role, "outcome.record") ? (
                <CloseDayButton planId={plan.id} />
              ) : null}
            </>
          )}
        </PanelBody>
      </Panel>
    </div>
  );
}
