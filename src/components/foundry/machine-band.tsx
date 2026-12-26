"use client";

import { usePathname } from "next/navigation";
import { Suspense, use, useMemo, useState } from "react";
import { foundryAt, furnaceLabel, mouldLabel, type FoundryHeat } from "@/domain/foundry";
import { dayShort, fmt, hhmm } from "@/lib/format";
import { whereAmI, type PlaceId } from "@/lib/places";
import { Scene } from "./scene";
import type { ViewName } from "./views";
import "./foundry.css";

export interface BandData {
  heats: FoundryHeat[];
  day: string;
  minute: number;
  kw: number | null;
}
type BandPlace = Exclude<PlaceId, "office">;
const VIEW: Record<BandPlace, ViewName> = { furnace: "furnace", moulding: "moulding", scrap: "scrap", meter: "meter", board: "board" };

/**
 * The machine a working page belongs to, across its top. A ready-made picture, so the page is not slowed;
 * pressing the button puts the live 3D in its place. The furnace page has its own large drawing.
 */
export function MachineBand({ data }: { data: Promise<BandData | null> }) {
  const at = whereAmI(usePathname());
  const path = usePathname();
  if (!at || at.place.id === "office" || path !== at.page.href || path === "/lining") return null;
  return (
    <div className="band no-print" key={at.place.id}>
      <Suspense>
        <Band place={at.place.id} data={data} />
      </Suspense>
    </div>
  );
}

function Band({ place, data }: { place: BandPlace; data: Promise<BandData | null> }) {
  const d = use(data);
  const m = useMemo(() => (d ? foundryAt(d.heats, d.minute) : null), [d]);
  const [state, setState] = useState<"still" | "loading" | "live" | "none">("still");
  const pic = place !== "furnace" ? place : m?.mode === "waiting" ? "furnace-waiting" : m?.heat ? "furnace-melting" : "furnace-empty";
  const now = d && m && d.heats.length ? caption(place, d, m) : null;
  return (
    <>
      {/* Drawn from the same model by scripts, already the right size and format. */}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={`/foundry/${pic}.webp`} alt="" width={1800} height={420} className="band-pic" />
      {state === "loading" || state === "live" ? (
        <div className="band-live" data-live={state === "live" || undefined}>
          <Scene moment={m} view={VIEW[place]} onState={(s) => setState(s)} />
        </div>
      ) : null}
      <div className="band-words">
        {now ? (
          <p>
            <b>
              {dayShort(d!.day)}, {hhmm(d!.minute)}
            </b>{" "}
            {now}
          </p>
        ) : null}
        {state === "still" ? (
          <button type="button" onClick={() => setState("loading")}>
            Turn it in 3D
          </button>
        ) : (
          <span role="status">{state === "live" ? "Drag to turn it" : state === "loading" ? "Opening…" : "This device cannot show 3D"}</span>
        )}
      </div>
    </>
  );
}

function caption(place: BandPlace, d: BandData, m: ReturnType<typeof foundryAt>): string | null {
  if (place === "furnace") return furnaceLabel(m, d.kw).text;
  if (place === "moulding") return mouldLabel(m).text;
  if (place === "scrap") {
    const h = m.heat ?? d.heats.filter((x) => x.tapMin !== null).at(-1);
    return h ? `${fmt(h.chargeKg)} kg charged in ${h.name.toLowerCase()}` : null;
  }
  if (place === "meter") return d.kw === null ? null : `The furnace draws ${fmt(d.kw)} kW`;
  return null;
}
