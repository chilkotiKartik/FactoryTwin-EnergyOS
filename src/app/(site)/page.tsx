import type { Metadata } from "next";
import Link from "next/link";
import { BadgeCheck, CalendarClock, ClipboardCheck, Database, FileText, Flame, Gauge, ShieldCheck, TriangleAlert, Zap } from "lucide-react";
import { HeroTrace } from "@/components/fx/hero-trace";
import { CtaLink, Screenshot, Section, SectionTitle } from "@/components/site/site-ui";
import { DECK_REFERENCE } from "@/domain/scenarios";

export const metadata: Metadata = { title: { absolute: "FactoryTwin EnergyOS: energy intelligence for induction-furnace foundries" } };

const LOOP = [
  { t: "Meter readings", d: "1-minute furnace energy via CSV or the ingest API, with gaps and bad readings flagged, never filled in." },
  { t: "Heat association", d: "Every kWh linked to the heat that drew it, from charge to tap." },
  { t: "Expected vs actual", d: "A fitted energy model says what each heat should have used." },
  { t: "Anomaly explanation", d: "The trace and heat log explain an overrun: holding, cold start, waiting for moulds." },
  { t: "Alternative schedule", d: "An exact optimiser moves start times into cheaper windows without touching production." },
  { t: "Human decision", d: "A supervisor approves or rejects; the server enforces who may decide." },
  { t: "Verification", d: "Outcome compared per tonne against a stated baseline, with payback." },
];

const MODULES = [
  { id: "monitoring", icon: Gauge, t: "Energy monitoring", d: "Live dashboard, power trace, SEC by heat and 30-day trends." },
  { id: "heats", icon: Flame, t: "Heat log", d: "Each heat's energy, charge, holding and data quality in one record." },
  { id: "anomalies", icon: TriangleAlert, t: "Explainable anomalies", d: "Flags with evidence levels and what to check, not who to blame." },
  { id: "optimizer", icon: CalendarClock, t: "Schedule optimiser", d: "Lowest-cost start times under every hard constraint, re-checked." },
  { id: "approvals", icon: ClipboardCheck, t: "Approvals", d: "Role-based decisions, versioned and fingerprinted against inputs." },
  { id: "verification", icon: BadgeCheck, t: "Savings verification", d: "Baseline vs outcome per tonne, CO₂ avoided and payback." },
  { id: "data", icon: Database, t: "Data & integration", d: "CSV import with preview, meter ingest API, CSV exports, REST API." },
  { id: "governance", icon: ShieldCheck, t: "Evidence & audit", d: "Every number labelled; every change in an append-only audit log." },
];

export default function Landing() {
  const r = DECK_REFERENCE;
  const stats = [
    { v: `${r.secChangePct}%`, l: "kWh per tonne", s: `${r.baselineSec} → ${r.optimisedSec}` },
    { v: `${r.costPerTonneChangePct}%`, l: "₹ per tonne", s: `₹${r.baselineCostPerTonne.toLocaleString("en-IN")} → ₹${r.optimisedCostPerTonne.toLocaleString("en-IN")}` },
    { v: `${r.totalHoldMinutes} → 0`, l: "minutes of holding", s: "same 12 heats, same sequence" },
    { v: `${r.tonnes.toFixed(1)} t`, l: "output unchanged", s: `start ${r.recommendedStart} instead of 06:00` },
  ];
  return (
    <>
      {/* Hero */}
      <div className="relative overflow-hidden">
        <div aria-hidden className="float-slow pointer-events-none absolute -left-40 top-10 size-[28rem] rounded-full bg-accent/15 blur-[120px]" />
        <div aria-hidden className="float-slow pointer-events-none absolute -right-20 top-40 size-96 rounded-full bg-accent-2/15 blur-[120px] [animation-delay:-4s]" />
        <Section className="stagger relative grid items-center gap-12 pb-16 pt-16 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-amber-mark/30 bg-amber-mark/10 px-3 py-1 text-[12px] font-semibold uppercase tracking-[0.14em] text-amber">
              <span aria-hidden className="live-dot !size-1.5" /> Yuva Yodha 2026 · Smart Manufacturing
            </p>
            <h1 className="text-gradient mt-5 text-[42px] font-semibold leading-[1.08] tracking-tight sm:text-[54px]">Know what every heat should have used.</h1>
            <p className="mt-5 max-w-xl text-[17px] leading-relaxed text-ink-2">
              FactoryTwin EnergyOS links furnace meter data to each heat, explains the overruns, and plans the next shift around cheaper power, without changing production. A supervisor decides; the app verifies the result.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <CtaLink href="/login">Try the live demo</CtaLink>
              <CtaLink href="/platform" variant="ghost">
                Explore the platform
              </CtaLink>
            </div>
            <p className="mt-4 text-[12.5px] text-ink-3">
              Demo login: supervisor@foundry-a.test{process.env.COOKIE_SECURE === "true" ? "" : " · energyos-demo"} (synthetic factory)
            </p>
          </div>
          <div className="glass rounded-2xl border border-line-strong p-5">
            <div className="mb-3 flex items-center justify-between text-[12px] text-ink-3">
              <span className="font-semibold uppercase tracking-[0.12em]">Furnace F1 · one production day</span>
              <span className="flex items-center gap-1.5 text-violet">
                <span aria-hidden className="live-dot !size-1.5" /> simulated
              </span>
            </div>
            <HeroTrace />
            <p className="mt-2 text-[12px] text-ink-3">The amber block is metal held at temperature, waiting for a mould. That wait is energy the bill never shows.</p>
          </div>
        </Section>
      </div>

      {/* Impact strip */}
      <Section className="py-0">
        <div className="reveal glass grid grid-cols-2 overflow-hidden rounded-2xl border border-line lg:grid-cols-4">
          {stats.map((s, i) => (
            <div key={s.l} className={`p-6 ${i > 0 ? "lg:border-l" : ""} ${i % 2 ? "border-l" : ""} ${i > 1 ? "border-t lg:border-t-0" : ""} border-line`}>
              <p className="num font-mono text-[30px] font-semibold text-accent [text-shadow:0_0_20px_rgba(34,197,94,0.45)]">{s.v}</p>
              <p className="mt-1 text-[14px] font-medium text-ink">{s.l}</p>
              <p className="num mt-0.5 text-[12.5px] text-ink-3">{s.s}</p>
            </div>
          ))}
        </div>
        <p className="mt-3 text-center text-[12px] text-ink-3">Modelled on the synthetic demonstration day (500 kg furnace, 12 heats). Not a field result.</p>
      </Section>

      {/* Problem */}
      <Section id="problem">
        <div className="grid gap-10 lg:grid-cols-2">
          <SectionTitle eyebrow="The problem" title="A monthly bill can't tell you which heat made a tonne expensive.">
            Induction furnaces are a foundry&apos;s largest power load. Metal held at temperature while moulds catch up, cold starts, and melting in peak hours all hide inside one monthly number.
          </SectionTitle>
          <ul className="reveal grid gap-3 self-center">
            {[
              ["Holding", "Metal kept hot after melting finishes: 45 minutes on one heat alone in the demo day."],
              ["Timing", "Melting at 06:00 in normal-rate hours instead of inside the solar window."],
              ["Blind spots", "No link between meter data and the heat log, so no one can say which heat overran."],
            ].map(([t, d]) => (
              <li key={t} className="glass tile flex gap-4 rounded-xl border border-line p-4">
                <Zap className="mt-0.5 size-5 shrink-0 text-amber glow-amber" aria-hidden />
                <div>
                  <p className="font-semibold text-ink">{t}</p>
                  <p className="text-[14px] text-ink-2">{d}</p>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </Section>

      {/* Decision loop */}
      <Section id="how-it-works">
        <SectionTitle eyebrow="How it works" title="One closed loop, from meter reading to verified saving." center>
          Each step reads stored records, so the dashboard shows exactly how far the factory has got.
        </SectionTitle>
        <ol className="relative grid gap-3 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-7">
          {LOOP.map((s, i) => (
            <li key={s.t} className="reveal glass tile rounded-xl border border-line p-4">
              <span className="num grid size-8 place-items-center rounded-full border border-accent/50 bg-accent/10 font-mono text-[13px] font-semibold text-accent">{i + 1}</span>
              <p className="mt-3 text-[14px] font-semibold text-ink">{s.t}</p>
              <p className="mt-1 text-[13px] leading-snug text-ink-3">{s.d}</p>
            </li>
          ))}
        </ol>
      </Section>

      {/* Modules */}
      <Section id="modules">
        <SectionTitle eyebrow="The platform" title="Eight modules, each with its own workspace.">
          Every module is its own page in the app, backed by its own server service, database tables and permissions.
        </SectionTitle>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {MODULES.map((m) => {
            const Icon = m.icon;
            return (
              <Link key={m.id} href={`/platform#${m.id}`} className="reveal glass tile group rounded-xl border border-line p-5">
                <span className="grid size-10 place-items-center rounded-xl border border-accent/30 bg-accent/10 text-accent transition-transform group-hover:scale-110">
                  <Icon className="size-5" aria-hidden />
                </span>
                <p className="mt-4 font-semibold text-ink">{m.t}</p>
                <p className="mt-1 text-[13.5px] leading-snug text-ink-3">{m.d}</p>
              </Link>
            );
          })}
        </div>
      </Section>

      {/* Product shot */}
      <Section>
        <div className="grid items-center gap-10 lg:grid-cols-[1fr_1.3fr]">
          <SectionTitle eyebrow="Explainable" title="It tells you what to check, not who to blame.">
            Heat H07 used 366 kWh against 323 expected. The trace shows 45 minutes of holding; the heat log shows mould set 7 was ready 45 minutes after the metal. Evidence level: confirmed.
          </SectionTitle>
          <Screenshot src="/screens/heat-07-anomaly.png" alt="Heat H07 detail: expected vs actual energy, the power trace with the holding period, and the explanation." className="reveal" />
        </div>
      </Section>

      {/* Trust */}
      <Section id="trust">
        <div className="reveal glass grid gap-8 rounded-2xl border border-line p-8 lg:grid-cols-3">
          {[
            [ShieldCheck, "Advisory only", "Recommendations never reach the furnace. A person approves, and the server, not the button, enforces who can."],
            [FileText, "Every number labelled", "MEASURED, SIMULATED, MODELLED, ASSUMPTION or VERIFIED on every figure, with the calculation on hover."],
            [Database, "Full audit trail", "Approvals record who, when, plan version and input fingerprint. Stale recommendations can't be approved."],
          ].map(([Icon, t, d]) => {
            const I = Icon as typeof ShieldCheck;
            return (
              <div key={t as string}>
                <I className="size-6 text-teal glow-teal" aria-hidden />
                <p className="mt-3 text-[16px] font-semibold text-ink">{t as string}</p>
                <p className="mt-1 text-[14px] leading-relaxed text-ink-2">{d as string}</p>
              </div>
            );
          })}
        </div>
      </Section>

      {/* CTA */}
      <Section className="pb-28 text-center">
        <h2 className="text-gradient text-[34px] font-semibold tracking-tight sm:text-[42px]">See the three-minute demo.</h2>
        <p className="mx-auto mt-4 max-w-xl text-[16px] text-ink-2">Sign in as the supervisor, open the anomaly on H07, run the optimiser, approve, and verify the saving.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <CtaLink href="/login">Open the demo</CtaLink>
          <CtaLink href="/architecture" variant="ghost">
            How it&apos;s built
          </CtaLink>
        </div>
      </Section>
    </>
  );
}
