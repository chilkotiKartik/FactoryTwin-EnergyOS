import type { Metadata } from "next";
import { currentActor } from "@/server/auth/session-next";
import { PublicShell } from "@/components/public/public-shell";
import Link from "next/link";
import { CtaLink, Screenshot, Section, SectionTitle } from "@/components/site/site-ui";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Platform" };

const MODULES = [
  {
    id: "monitoring",
    name: "Energy monitoring",
    route: "/dashboard",
    title: "What the furnace did, in plain words.",
    body: "The summary says what happened, shows the day's heats in time and lists the totals. Energy & heats has the minute-by-minute power trace, kWh per tonne for each heat and the 30-day SEC trend. Cost & savings splits cost by tariff window and compares current practice with the optimiser's plan.",
    points: ["Day, 7-day and 30-day views", "How each figure is worked out, one click away", "Tariff windows drawn behind the power trace"],
    shot: "/screens/dashboard.webp",
  },
  {
    id: "heats",
    name: "Heat log",
    route: "/heats",
    title: "Every heat is a record with its own energy.",
    body: "Start, melt end, tap, charge, poured kg, mould set and grade, with metered kWh linked automatically from the furnace meter. Operators log heats; edits are versioned and conflicts are detected.",
    points: ["Search, filter by data quality or anomaly", "Optimistic concurrency on edits", "Per-heat expected energy from the fitted model"],
    shot: null,
  },
  {
    id: "anomalies",
    name: "Explainable anomalies",
    route: "/anomalies",
    title: "Overruns explained from the trace and the heat log.",
    body: "A heat is flagged when actual energy exceeds the model by more than max(5%, 3 × RMSE). Findings come with an evidence level, confirmed, strong or hypothesis, and a suggested investigation. Things an energy trace cannot see are never claimed.",
    points: ["Holding plateaus, cold starts, mould waits", "Open, acknowledged and resolved workflow", "Rule and model version stored with every flag"],
    shot: "/screens/heat-07-anomaly.webp",
  },
  {
    id: "optimizer",
    name: "Schedule optimiser",
    route: "/optimizer",
    title: "Lowest-cost start times, under every hard constraint.",
    body: "An exact dynamic programme searches start times on a 5-minute grid, keeping the heat sequence, charges, mould readiness, availability, downtime and order due times. The final schedule is re-checked by an independent constraint checker.",
    points: ["≈ 30 ms for a 12-heat day", "Infeasible plans explained, not hidden", "Plan inputs editable in the same page"],
    shot: "/screens/optimizer.webp",
  },
  {
    id: "approvals",
    name: "Approvals",
    route: "/recommendations",
    title: "A person decides. The server enforces who.",
    body: "Recommendations are versioned and tied to an input fingerprint. Analysts can run the optimiser but cannot approve. If the plan or tariff changes, the recommendation goes stale and can't be approved.",
    points: ["Approve or reject with a reason", "Who, when, version and fingerprint recorded", "No command is ever sent to the furnace"],
    shot: "/screens/approval.webp",
  },
  {
    id: "verification",
    name: "Savings verification",
    route: "/verification",
    title: "Saving measured per tonne against a stated baseline.",
    body: "Compare a baseline day with the outcome day: SEC, cost per tonne, holding and avoided CO₂, then payback on stated capex and opex with a break-even realisation. Reports are saved and printable.",
    points: ["Per-tonne, so output changes can't fake a saving", "Prediction shown next to the outcome", "Print or save as PDF"],
    shot: "/screens/verification.webp",
  },
  {
    id: "data",
    name: "Data & integration",
    route: "/meters",
    title: "Get data in, get data out.",
    body: "Import a meter CSV with a preview that shows every rejected row, or push readings from a gateway to the ingest API with a meter token. Export heats, readings and reports as CSV, or read everything through the REST API.",
    points: ["Duplicate, gap and range checks", "Bearer-token ingest endpoint", "REST API v1 for dashboards and BI tools"],
    shot: null,
  },
  {
    id: "governance",
    name: "Evidence & audit",
    route: "/evidence",
    title: "Nothing is presented as more certain than it is.",
    body: "Each figure carries an evidence label. Assumptions such as tariff rates, holding power and emission factor are editable and sourced. An append-only audit log records every change, decision and import.",
    points: ["Four roles: owner, supervisor, analyst, operator", "Tenant isolation between factories", "Deck figures recomputed, not copied"],
    shot: null,
  },
];

export default async function PlatformPage() {
  const signedIn = Boolean(await currentActor());
  return (
    <PublicShell signedIn={signedIn}>
      <Section className="pb-2 lg:pt-14">
        <SectionTitle as="h1" title="Eight modules, from the meter to a verified saving">
          Each module has its own pages in the app, with its own data and permission checks.
        </SectionTitle>
        <nav aria-label="Modules">
          <ul className="flex flex-wrap gap-x-6">
            {MODULES.map((m) => (
              <li key={m.id}>
                <a href={`#${m.id}`} className="inline-block py-2 underline underline-offset-4">
                  {m.name}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </Section>

      {MODULES.map((m) => (
        <Section key={m.id} id={m.id} className="py-8">
          <div className="grid gap-x-12 gap-y-6 border-t border-line pt-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <div>
              <p className="text-ink-3">{m.name}</p>
              <h2 className="mt-1 text-[24px] font-semibold leading-tight">{m.title}</h2>
              <p className="mt-3 max-w-[60ch] text-[17px] text-ink-2">{m.body}</p>
              <Link href={m.route} className="mt-3 inline-block py-2 underline underline-offset-4">
                Open {m.name.toLowerCase()}
              </Link>
            </div>
            <div className={cn(m.shot && "lg:order-first")}>
              {m.shot ? <Screenshot src={m.shot} alt={`${m.name} screen`} className="mb-4" /> : null}
              <ul className="list-disc pl-5 text-ink-2">
                {m.points.map((p) => (
                  <li key={p} className="py-0.5">
                    {p}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Section>
      ))}

      <Section>
        <h2 className="text-headline font-semibold">Try it with the demo factory</h2>
        <div className="mt-5 flex flex-wrap gap-3">
          <CtaLink href="/login">Sign in to the demo</CtaLink>
          <CtaLink href="/architecture" variant="ghost">
            Architecture & API
          </CtaLink>
        </div>
      </Section>
    </PublicShell>
  );
}
