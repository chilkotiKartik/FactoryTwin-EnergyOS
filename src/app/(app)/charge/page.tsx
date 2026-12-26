import type { Metadata } from "next";
import { getDb } from "@/db/client";
import { requireActor } from "@/server/auth/session-next";
import { can } from "@/server/permissions";
import { getChargeSettings, listChargeMixes } from "@/server/services/charges";
import { primaryFurnace } from "@/server/services/common";
import { ChargeCalculator } from "@/components/charge/charge-calculator";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Table, Td, Th } from "@/components/ui/table";
import { localTime } from "@/lib/format";

export const metadata: Metadata = { title: "Charge mix" };

/** Published effects of charge quality on melting energy. Ranges, not additive. */
const EFFECTS = [
  { what: "Each 1% of slag", effect: "About 10 kWh per tonne", act: "Shot-blast returns. Buy cleaner scrap." },
  { what: "Rusty scrap", effect: "About 30 kWh per tonne", act: "Store it under a roof." },
  { what: "25 kg of sand per tonne of returns", effect: "12 to 25 kWh per tonne", act: "Knock the sand off runners and risers." },
  { what: "Light, bulky scrap", effect: "About 25 kWh per tonne", act: "Bale or shear it. Keep the furnace full early in the melt." },
  { what: "Each 100 °C of extra tapping temperature", effect: "40 to 50 kWh per tonne", act: "Preheat ladles, then tap cooler." },
];

export default async function ChargePage() {
  const actor = await requireActor();
  const db = getDb();
  const [s, mixes, furnace] = await Promise.all([getChargeSettings(db, actor), listChargeMixes(db, actor), primaryFurnace(db, actor.factory.id)]);
  return (
    <>
      <PageHeader title="Charge mix" crumbs={[{ label: actor.factory.name }, { label: "Charge mix" }]} description="Plan the scrap and alloys for a grade before the furnace is loaded, so fewer heats wait for a chemistry correction." />
      <ChargeCalculator key={s.revision} settings={s.value} revision={s.revision} capacityKg={furnace?.capacityKg ?? 500} canEdit={can(actor.role, "plan.write")} mixes={mixes.map((m) => ({ id: m.id, name: m.name, gradeId: m.gradeId, lines: m.lines, result: m.result, date: localTime(m.createdAt, actor.factory.timeZone, true) }))} />
      <Panel className="mt-4">
        <PanelHeader title="Scrap quality costs electricity" subtitle="Published ranges from foundry energy guides. They overlap, so do not add them up." />
        <PanelBody>
          <Table flush>
            <thead>
              <tr>
                <Th>Cause</Th>
                <Th>Extra energy</Th>
                <Th>What helps</Th>
              </tr>
            </thead>
            <tbody>
              {EFFECTS.map((e) => (
                <tr key={e.what}>
                  <Td className="whitespace-normal font-medium">{e.what}</Td>
                  <Td className="whitespace-normal">{e.effect}</Td>
                  <Td className="whitespace-normal text-ink-2">{e.act}</Td>
                </tr>
              ))}
            </tbody>
          </Table>
          <p className="mt-4 text-[14px] text-ink-3">Material values: {s.value.source}</p>
        </PanelBody>
      </Panel>
    </>
  );
}
