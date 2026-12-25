import type { Metadata } from "next";
import { currentActor } from "@/server/auth/session-next";
import { PublicShell } from "@/components/public/public-shell";
import { PageTop } from "@/components/public/page-top";
import { Clock, Furnace, Meter, Mould, Person, Sun } from "@/components/cartoon/cast";
import { Drawing } from "@/components/cartoon/ink";

export const metadata: Metadata = { title: "Foundry words" };

const FURNACE = "-10 -8 346 384";

const PICTURED = [
  { word: "Melting", text: "Full power, about 550 kW on the sample furnace. Cold iron goes in and liquid iron comes out about 35 minutes later.", box: FURNACE, art: <Furnace mood="melt" /> },
  { word: "Holding", text: "The metal is ready but can't be poured yet. The furnace keeps it hot at about 60 kW. This is the part worth removing.", box: FURNACE, art: <Furnace mood="hold" /> },
  { word: "Mould", text: "A box of packed sand with the shape of the casting inside. Metal can't be poured until it's ready.", box: "-8 0 250 236", art: <Mould calm /> },
  { word: "Solar hours", text: "The part of the day when some tariffs charge less. In the sample tariff it runs from 09:00 to 17:00.", box: "-134 -134 268 268", art: <Sun /> },
  { word: "Meter gap", text: "Minutes with no reading. A gap is shown as a gap and never filled in with a guess.", box: "-6 0 214 252", art: <Meter asleep /> },
  { word: "Dispatch cut-off", text: "The time the last casting has to be poured so the truck can leave.", box: "-60 -60 120 120", art: <Clock at={600} /> },
];

const PLAIN = [
  ["Heat", "One batch of metal, from cold charge to pouring. The sample furnace makes 500 kg each time."],
  ["Charge", "What goes into the furnace: scrap, pig iron and additions."],
  ["Tap", "Pouring the metal out of the furnace. The heat ends here."],
  ["Lining", "The heat-proof layer inside the furnace. It wears out and needs inspecting, which takes the furnace out of use."],
  ["Cold start", "The first heat after the furnace has stood empty for more than an hour. It takes longer and uses more."],
  ["kWh per tonne", "Energy used for each tonne poured. Also called SEC, specific energy consumption. Lower is better."],
  ["Time-of-day tariff", "An electricity price that changes with the hour: cheaper in solar hours, dearer in the evening peak."],
  ["Baseline day", "The day a saving is compared with. Without one, a saving is only a claim."],
];

export default async function Words() {
  const signedIn = Boolean(await currentActor());
  return (
    <PublicShell signedIn={signedIn}>
      <PageTop
        title="Foundry words"
        ground="sky"
        art={
          <Drawing viewBox="0 -6 250 436" className="hidden w-[190px] lg:block">
            <Person who="operator" />
          </Drawing>
        }
      >
        The words the app uses, for anyone who hasn&apos;t stood next to a furnace.
      </PageTop>
      <div className="mx-auto max-w-6xl px-4 pt-10 sm:px-6">
        <dl className="grid gap-x-12 gap-y-9 md:grid-cols-2">
          {PICTURED.map((w) => (
            <div key={w.word} className="grid grid-cols-[116px_minmax(0,1fr)] items-center gap-x-6 sm:grid-cols-[164px_minmax(0,1fr)]">
              <dt className="col-start-2 self-end">
                <span className="poster text-[32px] leading-none sm:text-[38px]">{w.word}</span>
              </dt>
              <dd className="col-start-2 mt-1.5 self-start text-[17px] text-ink-2">{w.text}</dd>
              <dd className="col-start-1 row-span-2 row-start-1 grid aspect-square place-items-center bg-paper p-3" aria-hidden>
                <Drawing viewBox={w.box} className="block size-full">
                  {w.art}
                </Drawing>
              </dd>
            </div>
          ))}
        </dl>
        <dl className="mt-12 border-b border-line-strong">
          {PLAIN.map(([word, text]) => (
            <div key={word} className="grid gap-x-8 gap-y-0.5 border-t border-line-strong py-4 sm:grid-cols-[240px_minmax(0,1fr)] sm:items-baseline">
              <dt className="poster text-[25px] leading-tight">{word}</dt>
              <dd className="max-w-[64ch] text-[17px] text-ink-2">{text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </PublicShell>
  );
}
