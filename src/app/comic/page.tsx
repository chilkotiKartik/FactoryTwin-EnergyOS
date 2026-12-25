import type { Metadata } from "next";
import { currentActor } from "@/server/auth/session-next";
import { PublicShell } from "@/components/public/public-shell";
import { PageTop } from "@/components/public/page-top";
import { Panel, type PanelId } from "@/components/cartoon/scenes";
import { CtaLink } from "@/components/site/site-ui";
import { cn } from "@/lib/cn";
import { sampleDay } from "@/domain/sample-day";
import { fmt, hhmm, inr } from "@/lib/format";

export const metadata: Metadata = { title: "The comic: heat 7 waits" };

export default async function Comic() {
  const signedIn = Boolean(await currentActor());
  const { late, lateNo, latePlanned, holdPaise, savedPaise, input, recommended } = sampleDay();
  const middle = Math.round((late.meltEndMin + late.tapMin) / 2);
  const strips: { id: PanelId; at?: number; wide?: boolean; note?: string; time?: string; text: string }[] = [
    { id: "start", at: late.startMin, time: hhmm(late.startMin), text: `Heat ${lateNo} goes in. ${fmt(late.chargeKg, 0)} kg of iron, full power.` },
    { id: "ready", time: hhmm(late.meltEndMin), text: `${late.meltEndMin - late.startMin} minutes later the metal is ready. So far, so good.` },
    { id: "gap", time: hhmm(late.meltEndMin + 1), note: `Where's mould ${lateNo}?`, text: `Nobody told the furnace that mould ${lateNo} was still being made.` },
    { id: "wait", at: middle, wide: true, time: hhmm(middle), text: `You can't switch off a furnace full of liquid iron. It holds at ${fmt(input.process.holdingKw, 0)} kW, and everyone watches the clock.` },
    { id: "run", time: hhmm(late.tapMin - 1), text: `Mould ${lateNo} arrives at a run.` },
    { id: "pour", time: hhmm(late.tapMin), text: `Poured at last. The metal waited ${late.holdMin} minutes.` },
    { id: "count", time: "That evening", text: `The meter adds it up: ${fmt(late.holdKwh, 0)} kWh for holding, about ${inr(holdPaise)}. The castings are no better for it.` },
    { id: "plan", time: "The plan", text: `FactoryTwin moves the same ${recommended.items.length} heats. The day starts at ${hhmm(recommended.items[0].startMin)}, closer to the moulds and to the cheap solar hours.` },
    { id: "sign", time: "The decision", text: "It's still only a plan. The supervisor reads it, checks the limits and approves it." },
    { id: "next", at: latePlanned.startMin, wide: true, time: hhmm(latePlanned.startMin), text: `With the plan, heat ${lateNo} starts when its mould is already waiting. It pours at ${hhmm(latePlanned.tapMin)} with no holding, and the day costs ${inr(savedPaise)} less.` },
  ];
  return (
    <PublicShell signedIn={signedIn}>
      <PageTop title="The long wait of heat 7" ground="yellow">
        One late mould, told in ten pictures. The times and costs come from the simulated sample day, not from a real foundry.
      </PageTop>
      <ol className="mx-auto grid max-w-6xl gap-4 px-4 pt-8 sm:grid-cols-2 sm:px-6 lg:grid-cols-6" data-testid="comic">
        {strips.map((s, i) => (
          <li key={s.id} className={cn("panel-in flex flex-col border-[3px] border-[var(--poster-ink)] bg-paper", span(i))}>
            <p className="border-b-[3px] border-[var(--poster-ink)] px-3.5 py-2.5 text-[17px] leading-snug sm:min-h-[76px]">
              <b className="poster mr-1.5 text-[21px] leading-none">{s.time}</b> {s.text}
            </p>
            <Panel id={s.id} at={s.at} note={s.note} wide={s.wide} className="block w-full flex-1" />
          </li>
        ))}
      </ol>
      <div className="mx-auto mt-8 flex max-w-6xl flex-wrap items-center gap-x-6 gap-y-3 px-4 sm:px-6">
        <CtaLink href="/#simulator">Make the mould later yourself</CtaLink>
        <CtaLink href="/posters" variant="ghost">
          Print a poster about it
        </CtaLink>
      </div>
    </PublicShell>
  );
}

/** Three across, then a wide panel beside a narrow one, so the page reads like a comic and not a grid. */
function span(i: number) {
  return ["lg:col-span-2", "lg:col-span-2", "lg:col-span-2", "sm:col-span-2 lg:col-span-4", "lg:col-span-2", "lg:col-span-2", "lg:col-span-2", "lg:col-span-2", "lg:col-span-2", "sm:max-lg:col-span-2 lg:col-span-4"][i];
}
