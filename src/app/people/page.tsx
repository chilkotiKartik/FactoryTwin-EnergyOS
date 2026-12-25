import type { Metadata } from "next";
import { currentActor } from "@/server/auth/session-next";
import { can, type Permission } from "@/server/permissions";
import type { Role } from "@/db/schema";
import { PublicShell } from "@/components/public/public-shell";
import { PageTop } from "@/components/public/page-top";
import { Person, type Who } from "@/components/cartoon/cast";
import { Drawing } from "@/components/cartoon/ink";
import { CrewScene } from "@/components/cartoon/scenes";
import { CtaLink } from "@/components/site/site-ui";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Who uses it" };

const CREW: { who: Who; role: Role; name: string; day: string; ground: string }[] = [
  { who: "operator", role: "OPERATOR", name: "The operator", day: "Runs the furnace. Writes down when each heat started, was ready and was poured, and how many kilos. The form has big buttons and works on a tablet.", ground: "bg-paper" },
  { who: "analyst", role: "ANALYST", name: "The analyst", day: "Loads the meter file, looks into the heats that ran over, and prepares the next plan. Can suggest anything, but can't approve it.", ground: "bg-[var(--poster-yellow)]" },
  { who: "supervisor", role: "SUPERVISOR", name: "The supervisor", day: "Knows the shift better than any software. Reads the plan, approves or rejects it, gives a reason, and records what really ran.", ground: "bg-[var(--poster-sky)]" },
  { who: "owner", role: "OWNER", name: "The owner", day: "Pays the electricity bill. Sets up the factory and the team, and looks at whether the saving was real.", ground: "bg-paper" },
];

const JOBS: { label: string; needs: Permission }[] = [
  { label: "See the figures", needs: "view" },
  { label: "Log a heat", needs: "heat.write" },
  { label: "Load meter data", needs: "meter.import" },
  { label: "Prepare a plan", needs: "optimizer.run" },
  { label: "Approve a plan", needs: "recommendation.decide" },
  { label: "Record what ran", needs: "outcome.record" },
  { label: "Change the rates", needs: "tariff.write" },
  { label: "Manage the team", needs: "team.manage" },
];

export default async function People() {
  const signedIn = Boolean(await currentActor());
  return (
    <PublicShell signedIn={signedIn}>
      <PageTop title="Four people, one furnace" ground="sky" art={<CrewScene className="block w-full lg:w-[600px]" />}>
        Everyone sees the same day. What they can change depends on their job.
      </PageTop>
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        {CREW.map((c, i) => (
          <section key={c.who} className={cn("grid items-center gap-x-12 gap-y-5 border-b border-line-strong py-10", i % 2 ? "sm:grid-cols-[minmax(0,1fr)_240px]" : "sm:grid-cols-[240px_minmax(0,1fr)]")} aria-labelledby={c.who}>
            <div className={cn("border-[3px] border-[var(--poster-ink)] px-5 pt-4", c.ground, i % 2 && "sm:order-last")}>
              <Drawing viewBox="6 -4 244 434" className="mx-auto block w-full max-w-[190px]">
                <Person who={c.who} />
              </Drawing>
            </div>
            <div>
              <h2 id={c.who} className="poster text-[40px] leading-none sm:text-[54px]">
                {c.name}
              </h2>
              <p className="mt-3 max-w-[54ch] text-[19px] text-ink-2">{c.day}</p>
            </div>
          </section>
        ))}
        <section className="py-12" aria-labelledby="jobs">
          <h2 id="jobs" className="poster text-[40px] leading-none sm:text-[54px]">
            Who can do what
          </h2>
          <p className="mt-3 max-w-[60ch] text-[17px] text-ink-2">This table is read from the same rules the server checks on every request.</p>
          <div className="mt-6 overflow-x-auto" role="region" aria-labelledby="jobs" tabIndex={0}>
            <table className="w-full min-w-[560px] border-collapse text-left text-[17px]">
              <thead>
                <tr className="border-b-[3px] border-[var(--poster-ink)]">
                  <th scope="col" className="py-2.5 pr-4 font-semibold">
                    Job
                  </th>
                  {CREW.map((c) => (
                    <th key={c.role} scope="col" className="px-2 py-2.5 font-semibold">
                      {c.name.replace("The ", "").replace(/^./, (x) => x.toUpperCase())}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {JOBS.map((j) => (
                  <tr key={j.needs} className="border-b border-line-strong">
                    <th scope="row" className="py-2.5 pr-4 font-normal">
                      {j.label}
                    </th>
                    {CREW.map((c) => (
                      <td key={c.role} className="px-2 py-2.5">
                        {can(c.role, j.needs) ? <b className="font-semibold text-teal">Yes</b> : <span className="text-ink-3">No</span>}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
        <CtaLink href="/login">Sign in as any of them in the demo</CtaLink>
      </div>
    </PublicShell>
  );
}
