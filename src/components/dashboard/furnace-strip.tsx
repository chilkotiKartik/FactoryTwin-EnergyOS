import Link from "next/link";
import { cn } from "@/lib/cn";
import { heatName, hhmm } from "@/lib/format";
import type { TraceData } from "@/server/services/analytics";

const RATE: Record<string, { text: string; cls: string }> = {
  NORMAL: { text: "Normal rate", cls: "bg-[#e0e5e4] text-ink-2" },
  SOLAR: { text: "Cheaper solar hours", cls: "bg-[var(--band-solar)] text-[var(--band-solar-ink)]" },
  PEAK: { text: "Peak rate", cls: "bg-[var(--band-peak)] text-ink" },
  OFFPEAK: { text: "Off-peak rate", cls: "bg-[var(--band-offpeak)] text-ink" },
};

/** The day's heats laid out in time: solid while melting, hatched orange while hot metal waits. */
export function FurnaceStrip({ trace, title }: { trace: TraceData; title: string }) {
  const heats = trace.heats.map((h) => {
    const end = h.tapMin ?? h.meltEndMin ?? h.startMin + 5;
    return { ...h, end, ready: Math.min(h.meltEndMin ?? end, end), held: Math.round(h.holdingMinutes ?? 0) };
  });
  if (!heats.length) return null;
  const from = Math.min(...heats.map((h) => h.startMin));
  const to = Math.max(...heats.map((h) => h.end));
  const span = Math.max(1, to - from);
  const x = (m: number) => (100 * (Math.min(Math.max(m, from), to) - from)) / span;
  // Only the longest flagged hold is written on the strip, so labels never collide.
  const worst = heats.filter((h) => h.flagged && h.held >= 10).sort((a, b) => b.held - a.held)[0];
  const step = span > 720 ? 240 : 180;
  const hours: number[] = [];
  for (let m = Math.ceil(from / step) * step; m <= to; m += step) hours.push(m);

  return (
    <section aria-labelledby="furnace-h" className="-mx-4 mb-8 bg-surface px-4 pb-4 pt-4 sm:mx-0 sm:rounded-md sm:px-5">
      <div className="mb-9 flex flex-wrap items-baseline gap-x-6 gap-y-1">
        <h2 id="furnace-h" className="mr-auto text-[18px] font-semibold">
          {title}, {hhmm(from)} to {hhmm(to)}
        </h2>
        <span className="inline-flex items-center gap-2 text-[14px] text-ink-2">
          <i className="h-3 w-3.5 rounded-xs bg-melt" aria-hidden /> Melting
        </span>
        <span className="inline-flex items-center gap-2 text-[14px] text-ink-2">
          <i className="hatch-amber h-3 w-3.5 rounded-xs" aria-hidden /> Holding hot metal
        </span>
      </div>
      <ol className="relative h-[74px]" data-testid="furnace-strip">
        {heats.map((h) => {
          const width = Math.max(1, h.end - h.startMin);
          const melt = (100 * Math.max(0, h.ready - h.startMin)) / width;
          const said = `${heatName(h.heatNo)}, ${hhmm(h.startMin)} to ${h.tapMin === null ? "not tapped yet" : hhmm(h.tapMin)}, held ${h.held} ${h.held === 1 ? "minute" : "minutes"}`;
          return (
            <li key={h.id} className="absolute top-0" style={{ left: `${x(h.startMin)}%`, width: `${(100 * width) / span}%` }}>
              <Link href={`/heats/${h.id}`} aria-label={said} title={said} className="group block">
                {h === worst ? (
                  <span className={cn("absolute bottom-full whitespace-nowrap pb-1 text-[14px] font-semibold leading-tight text-amber", x(h.end) < 25 ? "left-0" : "right-0")}>Held {h.held} min</span>
                ) : null}
                <span className="flex h-[54px] overflow-hidden rounded-xs group-hover:brightness-110">
                  <span className="bg-melt" style={{ width: `${melt}%` }} />
                  <span className="hatch-amber" style={{ width: `${100 - melt}%` }} />
                </span>
                <span className={cn("mt-1 block overflow-hidden text-[13px] leading-none", h.flagged ? "font-bold text-amber" : "text-ink-3")}>{heatName(h.heatNo).replace(/^Heat /, "")}</span>
              </Link>
            </li>
          );
        })}
      </ol>
      <div className="relative mt-1 h-6 text-[13px] leading-6">
        {trace.tariffBands
          .filter((b) => b.endMin > from && b.startMin < to)
          .map((b) => {
            const w = x(b.endMin) - x(b.startMin);
            const r = RATE[b.kind] ?? RATE.NORMAL;
            const price = `₹${(b.ratePaise / 100).toFixed(2)} per kWh`;
            return (
              <span key={b.startMin} title={`${r.text}, ${price}`} className={cn("absolute top-0 h-full overflow-hidden whitespace-nowrap", r.cls, w > 14 && "pl-2")} style={{ left: `${x(b.startMin)}%`, width: `${w}%` }}>
                {w > 14 ? r.text : <span className="sr-only">{r.text}</span>}
              </span>
            );
          })}
      </div>
      <div className="relative mt-1 h-5 text-[13px] text-ink-3" aria-hidden>
        {hours.map((m) => (
          <span key={m} className={cn("absolute", x(m) > 94 ? "-translate-x-full" : "")} style={{ left: `${x(m)}%` }}>
            {hhmm(m)}
          </span>
        ))}
      </div>
    </section>
  );
}
