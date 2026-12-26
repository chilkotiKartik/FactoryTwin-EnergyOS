import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { requireActor } from "@/server/auth/session-next";
import { can } from "@/server/permissions";
import { carbonReport, getCarbonSettings } from "@/server/services/carbon";
import { GRID_FACTORS } from "@/domain/carbon";
import { UseFactorButton, YieldForm } from "@/components/carbon/carbon-forms";
import { PrintButton } from "@/components/verification/actions";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Badge, Evidence } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty";
import { Table, Td, Th } from "@/components/ui/table";
import { fmt } from "@/lib/format";

export const metadata: Metadata = { title: "Melting carbon report" };

const monthLabel = (m: string) => new Intl.DateTimeFormat("en-GB", { timeZone: "UTC", month: "long", year: "numeric" }).format(new Date(`${m}-01T00:00:00Z`));

export default async function CarbonPage() {
  const actor = await requireActor();
  const db = getDb();
  const [report, st] = await Promise.all([carbonReport(db, actor), getCarbonSettings(db, actor)]);
  const good = st.value.goodYieldPct;
  const borrowed = report?.rows.some((r) => !r.exact);
  const last = report?.rows.at(-1);
  return (
    <>
      <PageHeader title="Melting carbon report" crumbs={[{ label: actor.factory.name }, { label: "Reports", href: "/reports" }, { label: "Carbon" }]} description="CO₂ from the electricity used to melt, month by month. For customers who ask." actions={<PrintButton />} />
      {!report || !last ? (
        <Panel>
          <EmptyState title="No production days yet">Log heats and import meter data to fill this report.</EmptyState>
        </Panel>
      ) : (
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_380px]">
          <div className="flex min-w-0 flex-col gap-4">
            <Panel>
              <PanelHeader title={`${monthLabel(last.month)}: ${fmt(last.perTonneMelted)} kg CO₂ per tonne poured`} subtitle={last.perTonneGood !== null ? `${fmt(last.perTonneGood)} kg per tonne of good castings, at ${fmt(good, 1)}% yield (${st.value.yieldSource || "source not given"}).` : "Enter your yield to see the figure per tonne of good castings, which is what customers usually mean."} actions={<Evidence label={actor.factory.isSimulation ? "SIMULATED" : "MODELLED"} />} />
              <PanelBody>
                <Table flush>
                  <thead>
                    <tr>
                      <Th>Month</Th>
                      <Th align="right">kg per t poured</Th>
                      {good !== null ? <Th align="right">kg per t good</Th> : null}
                      <Th align="right">Days</Th>
                      <Th align="right">kWh</Th>
                      <Th align="right">Poured, t</Th>
                      <Th align="right">kg per kWh</Th>
                      <Th align="right">CO₂, t</Th>
                    </tr>
                  </thead>
                  <tbody>
                    {report.rows.map((r) => (
                      <tr key={r.month}>
                        <Td className="font-medium">{monthLabel(r.month)}</Td>
                        <Td align="right">{fmt(r.perTonneMelted)}</Td>
                        {good !== null ? <Td align="right">{fmt(r.perTonneGood)}</Td> : null}
                        <Td align="right">{r.days}</Td>
                        <Td align="right">{fmt(r.kwh)}</Td>
                        <Td align="right">{fmt(r.tonnesMelted, 1)}</Td>
                        <Td align="right">
                          {fmt(r.factor.kgPerKwh, 3)}
                          {r.exact ? "" : "*"}
                        </Td>
                        <Td align="right">{fmt(r.kgCo2 / 1000, 1)}</Td>
                      </tr>
                    ))}
                  </tbody>
                </Table>
                {borrowed ? <p className="mt-3 text-[14.5px] text-ink-2">* The factor for that year is not published yet. The nearest published year is used, so these months will change.</p> : null}
              </PanelBody>
            </Panel>
            <Panel>
              <PanelHeader title="What this figure covers" />
              <PanelBody className="grid gap-6 text-[15px] sm:grid-cols-2">
                <div>
                  <h3 className="font-semibold">Counted</h3>
                  <p className="mt-1 text-ink-2">Electricity through the furnace meter, times the average CO₂ of the Indian grid.</p>
                </div>
                <div>
                  <h3 className="font-semibold">Left out</h3>
                  <p className="mt-1 text-ink-2">Pig iron, scrap and alloys, carburiser burnt off, moulding sand, heat treatment, transport, diesel sets and the rest of the plant. It is not a product carbon footprint.</p>
                </div>
              </PanelBody>
            </Panel>
          </div>
          <div className="no-print flex min-w-0 flex-col gap-4">
            <Panel>
              <PanelHeader title="Your yield" />
              <PanelBody>{can(actor.role, "verification.create") ? <YieldForm key={st.revision} {...st.value} revision={st.revision} /> : <p className="text-[15px] text-ink-3">{good === null ? "Not entered." : `${fmt(good, 1)}%.`}</p>}</PanelBody>
            </Panel>
            <Panel>
              <PanelHeader title="Grid factors" subtitle="Published by the Central Electricity Authority for each financial year." />
              <PanelBody>
                <ul>
                  {[...GRID_FACTORS].reverse().map((g) => (
                    <li key={g.fy} className="flex flex-wrap items-center justify-between gap-3 border-b border-line py-3 last:border-0">
                      <span className="min-w-0 text-[15px]">
                        <span className="num font-medium">
                          {g.fy}: {fmt(g.kgPerKwh, 3)} kg per kWh
                        </span>
                        <a href={g.url} target="_blank" rel="noreferrer" className="block text-[14px] underline underline-offset-4">
                          {g.source}
                        </a>
                      </span>
                      {actor.factory.emissionFactor === g.kgPerKwh ? <Badge tone="teal">Used in the app</Badge> : can(actor.role, "factory.configure") ? <UseFactorButton fy={g.fy} /> : null}
                    </li>
                  ))}
                </ul>
                <p className="mt-3 text-[14px] text-ink-3">This report picks the right year by itself. The dashboard and verification use one factor for all days, set here or in Settings.</p>
              </PanelBody>
            </Panel>
          </div>
        </div>
      )}
    </>
  );
}
