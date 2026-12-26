import type { Metadata } from "next";
import { requestNow } from "@/lib/clock";
import { getDb } from "@/db/client";
import { requireActor } from "@/server/auth/session-next";
import { can } from "@/server/permissions";
import { availableDays } from "@/server/services/analytics";
import { liningOverview } from "@/server/services/linings";
import type { LiningOutlook } from "@/domain/lining";
import { localDate } from "@/domain/time";
import { FurnaceDrawing } from "@/components/lining/furnace-drawing";
import { LiningCheckForm, RetireLiningButton, StartLiningForm } from "@/components/lining/lining-forms";
import { PageHeader } from "@/components/ui/page-header";
import { Panel, PanelBody, PanelHeader } from "@/components/ui/panel";
import { Badge, Evidence, type Tone } from "@/components/ui/badge";
import { Table, Td, Th } from "@/components/ui/table";
import { dayLabel, dayShort, fmt } from "@/lib/format";

export const metadata: Metadata = { title: "Furnace lining" };

const STATE: Record<LiningOutlook["state"], { label: string; tone: Tone }> = {
  ON_TRACK: { label: "Above the limit", tone: "teal" },
  PLAN_RELINE: { label: "Plan the reline", tone: "amber" },
  STOP_AND_INSPECT: { label: "Stop and inspect", tone: "red" },
  NO_CHECK: { label: "Not measured yet", tone: "neutral" },
  NO_LIMIT: { label: "No limit entered", tone: "neutral" },
};

export default async function LiningPage() {
  const actor = await requireActor();
  const db = getDb();
  const [{ active, history }, days] = await Promise.all([liningOverview(db, actor), availableDays(db, actor)]);
  const today = actor.factory.isSimulation && days[0] ? days[0] : localDate(requestNow(), actor.factory.timeZone);
  const canCheck = can(actor.role, "heat.write");
  const canManage = can(actor.role, "lining.manage");
  const nextNo = Number(/(\d+)\s*$/.exec((active?.lining ?? history[0])?.name ?? "")?.[1] ?? 0) + 1;

  return (
    <>
      <PageHeader title="Furnace lining" crumbs={[{ label: actor.factory.name }, { label: "Furnace lining" }]} description="Heats are counted from the log. Add a thickness check and the app works out how fast the lining wears." />
      {active ? <Active a={active} today={today} canCheck={canCheck} canManage={canManage} /> : null}
      {!active ? (
        <Panel>
          <PanelHeader title="No lining in use" subtitle={canManage ? "Record the lining that is in the furnace now." : "An owner or supervisor can record the lining in the furnace."} />
          {canManage ? (
            <PanelBody>
              <StartLiningForm defaultDay={today} suggestedName={`Lining ${nextNo}`} />
            </PanelBody>
          ) : null}
        </Panel>
      ) : null}
      {history.length ? (
        <Panel className="mt-4">
          <PanelHeader title="Earlier linings" />
          <PanelBody>
            <Table flush>
              <thead>
                <tr>
                  <Th>Lining</Th>
                  <Th>In use</Th>
                  <Th align="right">Heats</Th>
                  <Th align="right">Planned</Th>
                  <Th>Why it came out</Th>
                </tr>
              </thead>
              <tbody>
                {history.map((l) => (
                  <tr key={l.id}>
                    <Td className="font-medium">{l.name}</Td>
                    <Td>
                      {dayShort(l.installedOn)} to {dayShort(l.retiredOn!)}
                    </Td>
                    <Td align="right">{fmt(l.heats)}</Td>
                    <Td align="right">{fmt(l.plannedHeats)}</Td>
                    <Td className="min-w-52 whitespace-normal text-ink-2">{l.retireReason}</Td>
                  </tr>
                ))}
              </tbody>
            </Table>
          </PanelBody>
        </Panel>
      ) : null}
    </>
  );
}

function Active({ a, today, canCheck, canManage }: { a: NonNullable<Awaited<ReturnType<typeof liningOverview>>["active"]>; today: string; canCheck: boolean; canManage: boolean }) {
  const { lining: l, checks, heatsNow, outlook: o, energy } = a;
  const st = STATE[o.state];
  return (
    <>
      <section aria-label="The furnace" className="mb-10">
        <FurnaceDrawing key={`${l.id}:${heatsNow}:${checks.length}`} name={l.name} installedMm={l.installedMm} limitMm={l.limitMm} plannedHeats={l.plannedHeats} heatsNow={heatsNow} checks={checks.map((c) => ({ heats: c.heats, minMm: c.minMm, position: c.position, day: c.day }))} outlook={{ averageWear: o.averageWear, recentWear: o.recentWear, heatsLeft: o.heatsLeft }} />
      </section>
    <div className="grid items-start gap-x-10 gap-y-8 xl:grid-cols-[minmax(0,1.35fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
      <Panel>
        <PanelHeader title={l.name} subtitle={`In use since ${dayLabel(l.installedOn)}${l.material ? `. ${l.material}.` : "."}`} actions={<><Badge tone={st.tone}>{st.label}</Badge><Evidence label={l.provenance} /></>} />
        <PanelBody>
          <div className="mb-6 flex flex-wrap gap-x-10 gap-y-4">
            <div>
              <p className="num text-[34px] font-semibold leading-tight" data-testid="lining-heats">
                {fmt(heatsNow)}
              </p>
              <p className="text-[15px] text-ink-2">heats melted</p>
            </div>
            <div>
              <p className="num text-[34px] font-semibold leading-tight" data-testid="heats-left">
                {o.heatsLeft === null ? "Not known" : `About ${fmt(o.heatsLeft)}`}
              </p>
              <p className="text-[15px] text-ink-2">heats to the limit</p>
            </div>
            <div>
              <p className="num text-[34px] font-semibold leading-tight">{o.estimatedMm === null ? "Not known" : `${fmt(o.estimatedMm, 1)} mm`}</p>
              <p className="text-[15px] text-ink-2">estimated now, at the thinnest point</p>
            </div>
          </div>
          <p className="mb-6 max-w-[65ch] text-[15.5px]">{o.reason}</p>
          <p className="mt-5 text-[14px] text-ink-3">
            {l.limitMm !== null ? `Limit: ${l.limitSource} ` : ""}
            Wear is not even, and a crack does not show as thickness. This estimate never replaces looking at the lining or the earth-leakage reading.
          </p>
        </PanelBody>
      </Panel>
        {energy.length > 1 ? (
          <Panel>
            <PanelHeader title="Does wear change the energy?" subtitle="Melting energy per tonne in groups of 25 heats, with holding and cold starts left out." />
            <PanelBody>
              <Table flush>
                <thead>
                  <tr>
                    <Th>Heats</Th>
                    <Th align="right">kWh per tonne</Th>
                    <Th align="right">Against the first group</Th>
                  </tr>
                </thead>
                <tbody>
                  {energy.map((e) => (
                    <tr key={e.fromHeat}>
                      <Td className="num">
                        {e.fromHeat}–{e.toHeat}
                      </Td>
                      <Td align="right">{fmt(e.kwhPerTonne, 1)}</Td>
                      <Td align="right">{e === energy[0] ? "Start" : `${e.kwhPerTonne >= energy[0].kwhPerTonne ? "+" : "−"}${fmt(Math.abs(e.kwhPerTonne - energy[0].kwhPerTonne), 1)}`}</Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
              <p className="mt-3 text-[14px] text-ink-3">A thinner lining brings metal closer to the coil and often lowers energy. Slag build-up does the opposite. Low energy alone does not mean a healthy lining.</p>
            </PanelBody>
          </Panel>
        ) : null}
      </div>
      <div className="flex min-w-0 flex-col gap-4">
        <Panel>
          <PanelHeader title="Thickness checks" subtitle={o.averageWear !== null ? `${fmt(o.averageWear, 2)} mm a heat on average${o.recentWear !== null ? `, ${fmt(o.recentWear, 2)} between the last two checks` : ""}.` : undefined} />
          <PanelBody className="flex flex-col gap-5">
            {checks.length ? (
              <Table flush>
                <thead>
                  <tr>
                    <Th>Day</Th>
                    <Th align="right">Heats</Th>
                    <Th align="right">Thinnest</Th>
                    <Th>Where</Th>
                  </tr>
                </thead>
                <tbody>
                  {[...checks].reverse().map((c) => (
                    <tr key={c.id}>
                      <Td>{dayShort(c.day)}</Td>
                      <Td align="right">{c.heats}</Td>
                      <Td align="right">{fmt(c.minMm, 1)} mm</Td>
                      <Td className="whitespace-normal">
                        {c.position}
                        {c.note ? <span className="block text-[14px] text-ink-3">{c.note}</span> : null}
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </Table>
            ) : null}
            {canCheck ? <LiningCheckForm liningId={l.id} defaultDay={today} minDay={l.installedOn} /> : null}
            {canManage ? (
              <div className="border-t border-line pt-4">
                <RetireLiningButton liningId={l.id} name={l.name} defaultDay={today} minDay={l.installedOn} />
              </div>
            ) : null}
          </PanelBody>
        </Panel>
      </div>
    </div>
    </>
  );
}
