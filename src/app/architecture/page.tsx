import type { Metadata } from "next";
import { currentActor } from "@/server/auth/session-next";
import { PublicShell } from "@/components/public/public-shell";
import { API_V1 } from "@/server/api/v1";
import { CtaLink, Section, SectionTitle } from "@/components/site/site-ui";
import { cn } from "@/lib/cn";

export const metadata: Metadata = { title: "Architecture & API" };

const LAYERS = [
  { name: "Web app (client)", tech: "React 19 · Tailwind CSS v4 · Motion · Recharts + custom SVG", d: "Pages for each module, interactive charts, forms with validation, role-aware controls." },
  { name: "Server (Next.js 16)", tech: "Server components · server actions · route handlers", d: "Renders pages on the server, handles every mutation as a server action, and exposes the REST API, ingest and export routes." },
  { name: "Services", tech: "17 service modules · Zod validation · permission checks", d: "One module per area (heats, meters, analysis, optimisation, recommendations, verification…). Every call takes the signed-in actor and checks the role." },
  { name: "Domain engine", tech: "Pure TypeScript, framework-free", d: "SEC and cost maths, tariff engine, data-quality checks, energy model (OLS), anomaly explainer, exact DP optimiser and independent constraint checker." },
  { name: "Database", tech: "SQLite / libSQL · Drizzle ORM · SQL migrations", d: "25+ tables: organisations, factories, users, sessions, heats, meter readings, tariffs, plans, runs, recommendations, approvals, verification reports, audit events." },
];

const SECURITY = [
  ["Authentication", "Passwords are hashed with scrypt. Sessions use signed cookies that page scripts cannot read."],
  ["Authorisation", "Role → permission matrix (owner, supervisor, analyst, operator) checked in every service call, not just in the UI."],
  ["Tenant isolation", "Every query is scoped to the actor's active factory; a user of Foundry B can't read Foundry A."],
  ["Integrity", "Recommendations carry an input fingerprint; edits use revision numbers; the audit log is append-only."],
];

export default async function ArchitecturePage() {
  const signedIn = Boolean(await currentActor());
  return (
    <PublicShell signedIn={signedIn}>
      <Section className="pb-2 lg:pt-14">
        <SectionTitle as="h1" title="One app: pages, server, services, engine and database">
          FactoryTwin EnergyOS runs as one Next.js application with a real backend and database. Nothing in the demo is mocked in the browser: every figure is computed on the server from stored records.
        </SectionTitle>
      </Section>

      <Section className="py-6">
        <ol className="border-t border-line">
          {LAYERS.map((l) => (
            <li key={l.name} className="grid gap-x-8 gap-y-1 border-b border-line py-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
              <div>
                <h2 className="text-[18px] font-semibold">{l.name}</h2>
                <p className="text-[15px] text-ink-3">{l.tech}</p>
              </div>
              <p className="text-ink-2">{l.d}</p>
            </li>
          ))}
        </ol>
        <p className="mt-3 text-[15px] text-ink-3">Top to bottom: each layer only calls the one below it. The domain engine has no database or framework code, so it is fully unit tested.</p>
      </Section>

      <Section id="security">
        <SectionTitle title="Enforced on the server, not in the button" />
        <dl className="grid gap-x-12 md:grid-cols-2">
          {SECURITY.map(([t, d]) => (
            <div key={t} className="border-t border-line py-4">
              <dt className="text-[18px] font-semibold">{t}</dt>
              <dd className="mt-0.5 text-ink-2">{d}</dd>
            </div>
          ))}
        </dl>
      </Section>

      <Section id="api">
        <SectionTitle title="Everything in the app is also available as JSON">
          Read endpoints use the same session as the web app and return <code className="font-mono text-[15px] text-ink">{"{ data, meta }"}</code>. Meter gateways push readings to the ingest endpoint with a Bearer token.
        </SectionTitle>
        <div className="overflow-x-auto rounded-md bg-surface">
          <table className="w-full text-left text-[15px]">
            <thead>
              <tr className="border-b border-line-strong text-[13px] text-ink-3">
                <th className="px-4 py-3 font-semibold">Method</th>
                <th className="px-4 py-3 font-semibold">Endpoint</th>
                <th className="hidden px-4 py-3 font-semibold md:table-cell">Returns</th>
                <th className="hidden px-4 py-3 font-semibold lg:table-cell">Parameters</th>
              </tr>
            </thead>
            <tbody>
              {API_V1.map((e) => (
                <tr key={e.path} className="border-b border-line last:border-0 hover:bg-surface-3">
                  <td className="px-4 py-2.5">
                    <span className={cn("rounded px-1.5 py-0.5 font-mono text-[13px] font-semibold", e.method === "GET" ? "bg-teal-soft text-teal" : "bg-amber-soft text-amber")}>{e.method}</span>
                  </td>
                  <td className="whitespace-nowrap px-4 py-2.5 font-mono text-[14.5px] text-ink">{e.path}</td>
                  <td className="hidden px-4 py-2.5 text-ink-2 md:table-cell">{e.summary}</td>
                  <td className="hidden px-4 py-2.5 font-mono text-[13.5px] text-ink-3 lg:table-cell">{e.params || "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <pre className="mt-5 overflow-x-auto rounded-md border border-line bg-surface-solid p-5 font-mono text-[14px] leading-relaxed text-ink-2">
{`# after signing in, with the session cookie
curl -b cookies.txt "http://localhost:3000/api/v1/summary?from=2026-10-20&to=2026-10-20"

{ "data": { "energyKwh": 4035.4, "tonnesPoured": 6, "sec": 672.6, "holdingMinutes": 138, ... },
  "meta": { "apiVersion": "v1", "factory": { "name": "Foundry A — Kolhapur (synthetic)", "simulation": true } } }`}
        </pre>
      </Section>

      <Section id="quality">
        <h2 className="text-headline font-semibold">How it is tested</h2>
        <p className="mb-6 mt-3 max-w-[62ch] text-[17px] text-ink-2">
          Unit tests cover the calculations. Integration tests run every workflow and security rule against a temporary database. Browser tests click through the whole demo.
        </p>
        <CtaLink href="/login">Open the app</CtaLink>
      </Section>
    </PublicShell>
  );
}
