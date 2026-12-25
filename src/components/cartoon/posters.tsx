import { cn } from "@/lib/cn";
import { Furnace, Meter, Mould, Person, Sun, Whoosh } from "./cast";
import { At, C, Drawing } from "./ink";

export type PosterId = "waiting" | "mould" | "sun" | "write" | "decide" | "gap";

/** Text for the canteen wall, and why it matters. */
export const POSTERS: { id: PosterId; title: string; strip: string; why: string }[] = [
  { id: "waiting", title: "Don't keep hot metal waiting", strip: "It costs money and makes nothing", why: "A full furnace needs about 60 kW just to stay hot. The meter runs the whole time." },
  { id: "mould", title: "Mould first, then melt", strip: "Ask the moulding line before you start", why: "Most of the waiting on the sample day came from moulds that were not ready." },
  { id: "sun", title: "Melt while the sun shines", strip: "Check your tariff for the cheap hours", why: "On the sample tariff, solar hours cost 20% less than normal hours." },
  { id: "write", title: "Poured it? Write it down", strip: "Start, ready, pour, kilos", why: "Without the heat log, the meter can say how much was used but not what for." },
  { id: "decide", title: "It suggests. You decide.", strip: "No plan counts until a supervisor approves it", why: "The app never sends a command to the furnace." },
  { id: "gap", title: "No reading is not zero", strip: "Leave the gap and find out why", why: "Missing minutes are shown as missing. If there are too many, the advice pauses." },
];

const GROUND: Record<PosterId, string> = { waiting: C.sky, mould: C.paper, sun: C.yellow, write: C.steel, decide: C.paper, gap: C.yellow };

function Art({ id }: { id: PosterId }) {
  switch (id) {
    case "waiting":
      return (
        <At x={22} y={4} s={1.12}>
          <Furnace mood="hold" />
        </At>
      );
    case "mould":
      return (
        <>
          <At x={92} y={84} s={1.16}>
            <Mould />
          </At>
          <At x={32} y={250} s={0.9}>
            <Whoosh />
          </At>
        </>
      );
    case "sun":
      return (
        <>
          <At x={284} y={112} s={0.92}>
            <Sun />
          </At>
          <At x={8} y={122} s={0.8}>
            <Furnace mood="melt" />
          </At>
        </>
      );
    case "write":
      return (
        <At x={82} y={-2} s={0.98}>
          <Person who="operator" />
        </At>
      );
    case "decide":
      return (
        <At x={84} y={-2} s={0.98}>
          <Person who="supervisor" />
        </At>
      );
    case "gap":
      return (
        <At x={76} y={36} s={1.35}>
          <Meter asleep />
        </At>
      );
  }
}

/** A safety poster in the old style: one line, one drawing, one black strip. Sized by its container. */
export function Poster({ id, className, heading: H = "p" }: { id: PosterId; className?: string; heading?: "p" | "h2" }) {
  const p = POSTERS.find((x) => x.id === id)!;
  return (
    <div className={cn("@container border border-line-strong bg-[var(--poster-paper)] p-[3.5%] text-[var(--poster-ink)]", className)}>
      <div className="flex aspect-[3/4] flex-col overflow-hidden" style={{ background: GROUND[id] }}>
        <H className="poster px-[6cqw] pt-[6cqw] text-[13.4cqw] leading-[0.92]">{p.title}</H>
        <div className="min-h-0 flex-1 px-[4cqw] pt-[2cqw]">
          <Drawing viewBox="0 0 400 422" className="mx-auto block h-full max-w-full">
            <Art id={id} />
          </Drawing>
        </div>
        <p className="poster bg-[var(--poster-ink)] px-[6cqw] py-[4cqw] text-[max(13px,6.6cqw)] leading-none text-[var(--poster-paper)]">{p.strip}</p>
      </div>
    </div>
  );
}
