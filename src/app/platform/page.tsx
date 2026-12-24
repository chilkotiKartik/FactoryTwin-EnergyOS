import type { Metadata } from "next";
import { currentActor } from "@/server/auth/session-next";
import { PublicShell } from "@/components/public/public-shell";
import Link from "next/link";
import { BadgeCheck, CalendarClock, CheckCircle2, ClipboardCheck, Database, Flame, Gauge, ShieldCheck, TriangleAlert } from "lucide-react";
import { CtaLink, Screenshot, Section, SectionTitle } from "@/components/site/site-ui";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Platform" };

const MODULES = [
  {
    id: "monitoring",
    icon: Gauge,
    name: "Energy monitoring",
    route: "/dashboard",
    title: "A dashboard in three focused pages.",
    body: "Overview shows the decision loop and ten headline KPIs. Energy & heats has the minute-by-minute power trace, kWh per tonne for each heat and the 30-day SEC trend. Cost & savings splits cost by tariff window and compares current practice with the optimiser's plan.",
    points: ["Day, 7-day and 30-day views", "Hover any KPI for its exact calculation and source", "Tariff windows drawn behind the power trace"],
    shot: "/screens/dashboard.png",
  },
  {
    id: "heats",
    icon: Flame,
    name: "Heat log",
    route: "/heats",
    title: "Every heat is a record with its own energy.",
    body: "Start, melt end, tap, charge, poured kg, mould set and grade, with metered kWh linked automatically from the furnace meter. Operators log heats; edits are versioned and conflicts are detected.",
    points: ["Search, filter by data quality or anomaly", "Optimistic concurrency on edits", "Per-heat expected energy from the fitted model"],
    shot: null,
  },
  {
    id: "anomalies",
    icon: TriangleAlert,
    name: "Explainable anomalies",
    route: "/anomalies",
    title: "Overruns explained from the trace and the heat log.",
    body: "A heat is flagged when actual energy exceeds the model by more than max(5%, 3 × RMSE). Findings come with an evidence level, confirmed, strong or hypothesis, and a suggested investigation. Things an energy trace cannot see are never claimed.",
    points: ["Holding plateaus, cold starts, mould waits", "Open, acknowledged and resolved workflow", "Rule and model version stored with every flag"],
    shot: "/screens/heat-07-anomaly.png",
  },
  {
    id: "optimizer",
    icon: CalendarClock,
    name: "Schedule optimiser",
    route: "/optimizer",
    title: "Lowest-cost start times, under every hard constraint.",
    body: "An exact dynamic programme searches start times on a 5-minute grid, keeping the heat sequence, charges, mould readiness, availability, downtime and order due times. The final schedule is re-checked by an independent constraint checker.",
    points: ["≈ 30 ms for a 12-heat day", "Infeasible plans explained, not hidden", "Plan inputs editable in the same page"],
    shot: "/screens/optimizer.png",
  },
  {
    id: "approvals",
    icon: ClipboardCheck,
    name: "Approvals",
    route: "/recommendations",
    title: "A person decides. The server enforces who.",
    body: "Recommendations are versioned and tied to an input fingerprint. Analysts can run the optimiser but cannot approve. If the plan or tariff changes, the recommendation goes stale and can't be approved.",
    points: ["Approve or reject with a reason", "Who, when, version and fingerprint recorded", "No command is ever sent to the furnace"],
    shot: "/screens/approval.png",
  },
  {
    id: "verification",
    icon: BadgeCheck,
    name: "Savings verification",
    route: "/verification",
    title: "Saving measured per tonne against a stated baseline.",
    body: "Compare a baseline day with the outcome day: SEC, cost per tonne, holding and avoided CO₂, then payback on stated capex and opex with a break-even realisation. Reports are saved and printable.",
    points: ["Per-tonne, so output changes can't fake a saving", "Prediction shown next to the outcome", "Print or save as PDF"],
    shot: "/screens/verification.png",
  },
  {
    id: "data",
    icon: Database,
    name: "Data & integration",
    route: "/meters",
    title: "Get data in, get data out.",
    body: "Import a meter CSV with a preview that shows every rejected row, or push readings from a gateway to the ingest API with a meter token. Export heats, readings and reports as CSV, or read everything through the REST API.",
    points: ["Duplicate, gap and range checks", "Bearer-token ingest endpoint", "REST API v1 for dashboards and BI tools"],
    shot: null,
  },
  {
    id: "governance",
    icon: ShieldCheck,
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
      <Section className="stagger pb-8 pt-16">
        <SectionTitle eyebrow="Platform" title="Eight modules, one loop from meter to verified saving.">
          Each module is a separate workspace in the app with its own pages, server service, database tables and permission checks.
        </SectionTitle>
        <nav aria-label="Modules" className="flex flex-wrap gap-2">
          {MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <a key={m.id} href={`#${m.id}`} className="inline-flex items-center gap-2 rounded-full border border-line-strong bg-surface-2 px-3.5 py-1.5 text-[13px] text-ink-2 transition-colors hover:border-accent/50 hover:text-ink">
                <Icon className="size-4 text-accent" aria-hidden />
                {m.name}
              </a>
            );
          })}
        </nav>
      </Section>

      {MODULES.map((m, i) => {
        const Icon = m.icon;
        return (
          <Section key={m.id} id={m.id} className="py-14">
            <div className={cn("grid items-center gap-10", m.shot ? "lg:grid-cols-2" : "")}>
              <div className={cn("reveal", m.shot && i % 2 ? "lg:order-2" : "")}>
                <p className="flex items-center gap-2 text-[12px] font-semibold uppercase tracking-[0.18em] text-accent">
                  <Icon className="size-4" aria-hidden /> {String(i + 1).padStart(2, "0")} · {m.name}
                </p>
                <h2 className="mt-3 text-[28px] font-semibold leading-tight tracking-tight text-ink">{m.title}</h2>
                <p className="mt-4 max-w-2xl text-[15.5px] leading-relaxed text-ink-2">{m.body}</p>
                <ul className="mt-5 grid gap-2">
                  {m.points.map((p) => (
                    <li key={p} className="flex items-start gap-2.5 text-[14px] text-ink-2">
                      <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-teal" aria-hidden />
                      {p}
                    </li>
                  ))}
                </ul>
                <Link href={m.route} className="mt-6 inline-flex text-[14px] font-medium text-accent-2 hover:underline">
                  Open {m.name.toLowerCase()} in the app →
                </Link>
              </div>
              {m.shot ? <Screenshot src={m.shot} alt={`${m.name} screen`} className="reveal" /> : null}
            </div>
            {i < MODULES.length - 1 ? <div aria-hidden className="mt-14 h-px bg-gradient-to-r from-transparent via-line-strong to-transparent" /> : null}
          </Section>
        );
      })}

      <Section className="pb-28 text-center">
        <h2 className="text-gradient text-[34px] font-semibold tracking-tight">Try it with the demo factory.</h2>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <CtaLink href="/login">Sign in to the demo</CtaLink>
          <CtaLink href="/architecture" variant="ghost">
            Architecture & API
          </CtaLink>
        </div>
      </Section>
    </PublicShell>
  );
}
