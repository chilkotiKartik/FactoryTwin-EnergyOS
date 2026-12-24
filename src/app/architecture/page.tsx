import type { Metadata } from "next";
import { currentActor } from "@/server/auth/session-next";
import { PublicShell } from "@/components/public/public-shell";
import { Boxes, Code2, Database, Layers, Lock, Server, TestTube2 } from "lucide-react";
import { API_V1 } from "@/server/api/v1";
import { CtaLink, Section, SectionTitle } from "@/components/site/site-ui";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Architecture & API" };

const LAYERS = [
  { icon: Layers, name: "Web app (client)", tech: "React 19 · Tailwind CSS v4 · Motion · Recharts + custom SVG", d: "Pages for each module, interactive charts, forms with validation, role-aware controls." },
  { icon: Server, name: "Server (Next.js 16)", tech: "Server components · server actions · route handlers", d: "Renders pages on the server, handles every mutation as a server action, and exposes the REST API, ingest and export routes." },
  { icon: Boxes, name: "Services", tech: "17 service modules · Zod validation · permission checks", d: "One module per area (heats, meters, analysis, optimisation, recommendations, verification…). Every call takes the signed-in actor and checks the role." },
  { icon: Code2, name: "Domain engine", tech: "Pure TypeScript, framework-free", d: "SEC and cost maths, tariff engine, data-quality checks, energy model (OLS), anomaly explainer, exact DP optimiser and independent constraint checker." },
  { icon: Database, name: "Database", tech: "SQLite / libSQL · Drizzle ORM · SQL migrations", d: "25+ tables: organisations, factories, users, sessions, heats, meter readings, tariffs, plans, runs, recommendations, approvals, verification reports, audit events." },
];

const SECURITY = [
  ["Authentication", "scrypt-hashed passwords, opaque session tokens in HTTP-only cookies."],
  ["Authorisation", "Role → permission matrix (owner, supervisor, analyst, operator) checked in every service call, not just in the UI."],
  ["Tenant isolation", "Every query is scoped to the actor's active factory; a user of Foundry B can't read Foundry A."],
  ["Integrity", "Recommendations carry an input fingerprint; edits use revision numbers; the audit log is append-only."],
];

export default async function ArchitecturePage() {
  const signedIn = Boolean(await currentActor());
  return (
    <PublicShell signedIn={signedIn}>
      <Section className="stagger pb-10 pt-16">
        <SectionTitle eyebrow="Architecture" title="A full-stack app: UI, server, services, engine and database.">
          FactoryTwin EnergyOS runs as one Next.js application with a real backend and database. Nothing in the demo is mocked in the browser: every figure is computed on the server from stored records.
        </SectionTitle>
      </Section>

      <Section className="py-6">
        <ol className="grid gap-3">
          {LAYERS.map((l, i) => {
            const Icon = l.icon;
            return (
              <li key={l.name} className="reveal glass tile grid gap-4 rounded-xl border border-line p-5 md:grid-cols-[48px_220px_1fr] md:items-center" style={{ marginLeft: `${i * 0}px` }}>
                <span className="grid size-12 place-items-center rounded-xl border border-accent/30 bg-accent/10 text-accent">
                  <Icon className="size-6" aria-hidden />
                </span>
                <div>
                  <p className="font-semibold text-ink">{l.name}</p>
                  <p className="text-[12.5px] text-accent-2">{l.tech}</p>
                </div>
                <p className="text-[14px] leading-relaxed text-ink-2">{l.d}</p>
              </li>
            );
          })}
        </ol>
        <p className="mt-3 text-center text-[12.5px] text-ink-3">Top to bottom: each layer only calls the one below it. The domain engine has no database or framework code, so it is fully unit tested.</p>
      </Section>

      <Section id="security">
        <SectionTitle eyebrow="Security" title="Enforced on the server, not in the button." />
        <div className="grid gap-4 md:grid-cols-2">
          {SECURITY.map(([t, d]) => (
            <div key={t} className="reveal glass rounded-xl border border-line p-5">
              <p className="flex items-center gap-2 font-semibold text-ink">
                <Lock className="size-4 text-teal" aria-hidden /> {t}
              </p>
              <p className="mt-2 text-[14px] leading-relaxed text-ink-2">{d}</p>
            </div>
          ))}
        </div>
      </Section>

      <Section id="api">
        <SectionTitle eyebrow="REST API" title="Everything in the app is also available as JSON.">
          Read endpoints use the same session as the web app and return <code className="font-mono text-[14px] text-accent-2">{"{ data, meta }"}</code>. Meter gateways push readings to the ingest endpoint with a Bearer token.
        </SectionTitle>
        <div className="reveal glass overflow-hidden rounded-2xl border border-line">
          <table className="w-full text-left text-[13.5px]">
            <thead>
              <tr className="border-b border-line-strong text-[11px] uppercase tracking-[0.1em] text-ink-3">
                <th className="px-4 py-3 font-semibold">Method</th>
                <th className="px-4 py-3 font-semibold">Endpoint</th>
                <th className="hidden px-4 py-3 font-semibold md:table-cell">Returns</th>
                <th className="hidden px-4 py-3 font-semibold lg:table-cell">Parameters</th>
              </tr>
            </thead>
            <tbody>
              {API_V1.map((e) => (
                <tr key={e.path} className="border-b border-line last:border-0 hover:bg-white/[0.03]">
                  <td className="px-4 py-2.5">
                    <span className={cn("rounded-md px-2 py-0.5 font-mono text-[11px] font-semibold", e.method === "GET" ? "bg-teal-soft text-teal" : "bg-amber-soft text-amber")}>{e.method}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[13px] text-ink">{e.path}</td>
                  <td className="hidden px-4 py-2.5 text-ink-2 md:table-cell">{e.summary}</td>
                  <td className="hidden px-4 py-2.5 font-mono text-[12px] text-ink-3 lg:table-cell">{e.params || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <pre className="reveal mt-5 overflow-x-auto rounded-xl border border-line bg-surface-solid p-5 font-mono text-[12.5px] leading-relaxed text-ink-2">
{`# after signing in, with the session cookie
curl -b cookies.txt "http://localhost:3000/api/v1/summary?from=2026-10-20&to=2026-10-20"

{ "data": { "energyKwh": 4035.4, "tonnesPoured": 6, "sec": 672.6, "holdingMinutes": 138, ... },
  "meta": { "apiVersion": "v1", "factory": { "name": "Foundry A — Kolhapur (synthetic)", "simulation": true } } }`}
        </pre>
      </Section>

      <Section id="quality">
        <div className="reveal glass flex flex-col items-start gap-6 rounded-2xl border border-line p-8 md:flex-row md:items-center">
          <TestTube2 className="size-10 shrink-0 text-accent glow-cyan" aria-hidden />
          <div className="flex-1">
            <p className="text-[18px] font-semibold text-ink">Tested end to end</p>
            <p className="mt-1 text-[14px] text-ink-2">Unit tests for the domain engine, integration tests against a temporary database for every workflow and security rule, and Playwright tests that click through the full demo in a real browser.</p>
          </div>
          <CtaLink href="/login">Open the app</CtaLink>
        </div>
      </Section>
    </PublicShell>
  );
}
