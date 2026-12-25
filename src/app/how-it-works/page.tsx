import type { Metadata } from "next";
import { currentActor } from "@/server/auth/session-next";
import { PublicShell } from "@/components/public/public-shell";
import { CtaLink, SectionTitle } from "@/components/site/site-ui";

export const metadata: Metadata = { title: "How it works" };

const STEPS = [
  {
    title: "Measure energy per heat",
    what: "1-minute furnace power from the incomer meter (live gateway, CSV import or simulation) is split across heats by their start, melt-end and tap times.",
    guard: "Readings carry an evidence label. Gaps are shown as gaps, never interpolated. Energy that falls between heats is reported as unlinked, not silently assigned.",
    where: "Dashboard, Heat log, Meter data",
  },
  {
    title: "Explain anomalies with a cause",
    what: "Each heat is compared with an energy model fitted robustly on recent heats (charge weight, cold start, holding minutes), so a few bad heats cannot drag the baseline. Overruns are flagged with the evidence: holding minutes while the mould line was late, a cold start, a data gap.",
    guard: "The explanation lists its inputs and the expected-versus-actual kWh, so a supervisor can check it, then acknowledge or resolve the anomaly.",
    where: "Anomalies, Heat detail",
  },
  {
    title: "Plan an exact, feasible schedule",
    what: "A dynamic-programming optimiser places each heat's melt start on a 5-minute grid. It minimises energy cost (melting plus holding) under the tariff in force.",
    guard:
      "Hard limits are never relaxed: mould-ready times, maximum holding, furnace hours and downtime, the dispatch cut-off, and the tonnes per order. If no schedule fits, it says infeasible and names the blocking limit. An independent checker re-evaluates every plan.",
    where: "Schedule",
  },
  {
    title: "A supervisor approves or rejects",
    what: "The recommendation shows the schedule, the expected saving and every constraint check. A supervisor approves or rejects it, with a reason.",
    guard: "Permissions are enforced on the server. If the plan or tariff changed after the run, the recommendation is marked stale and cannot be approved.",
    where: "Approvals",
  },
  {
    title: "Record what actually ran",
    what: "The executed heats are recorded against the approved plan. Deviations from it are kept, not overwritten.",
    guard: "Simulated outcomes are labelled as simulated. Only data from a connected meter is ever called measured.",
    where: "Approvals → Outcome",
  },
  {
    title: "Verify savings against a stated baseline",
    what: "kWh per tonne, ₹ per tonne and CO₂ are compared with a named baseline period, with the method, data completeness and confidence shown next to the result.",
    guard: "If completeness is below the factory threshold, the report says so instead of claiming a saving.",
    where: "Verification, Reports",
  },
];

export default async function HowItWorks() {
  const signedIn = Boolean(await currentActor());
  return (
    <PublicShell signedIn={signedIn}>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6 lg:pt-14">
        <SectionTitle as="h1" title="From a meter reading to a checked saving">
          Each step says what the app does, and the rule that keeps it honest. All demo data is simulated and labelled as such.
        </SectionTitle>
        <ol className="max-w-3xl">
          {STEPS.map((s, i) => (
            <li key={s.title} className="flex gap-4 border-t border-line py-6">
              <span className="w-6 shrink-0 text-[20px] leading-snug text-ink-3" aria-hidden>
                {i + 1}
              </span>
              <div>
                <h2 className="text-[20px] font-semibold leading-snug">{s.title}</h2>
                <p className="mt-2 text-[17px] text-ink-2">{s.what}</p>
                <p className="mt-3 text-[17px] text-ink-2">
                  <b className="font-semibold text-ink">The rule:</b> {s.guard}
                </p>
                <p className="mt-3 text-[15px] text-ink-3">In the app: {s.where}</p>
              </div>
            </li>
          ))}
        </ol>
        <div className="mt-4 flex flex-wrap gap-3">
          <CtaLink href="/#simulator">Try the simulator</CtaLink>
          <CtaLink href={signedIn ? "/dashboard" : "/register"} variant="ghost">
            {signedIn ? "Open dashboard" : "Create a sandbox"}
          </CtaLink>
        </div>
      </div>
    </PublicShell>
  );
}
