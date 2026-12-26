import Link from "next/link";
import { cn } from "@/lib/cn";
import { dayLong, fmt } from "@/lib/format";
import type { MonthHours } from "@/server/services/meter-hours";

const two = (n: number) => String(n).padStart(2, "0");
/** One colour, light to dark: more energy is darker. */
const shade = (share: number) => `color-mix(in oklab, #174f63 ${Math.round(6 + 94 * share)}%, #f4f7f6)`;

/** A month of the furnace: a line for each day, a square for each hour. */
export function MonthHoursSheet({ m, day }: { m: MonthHours; day: string }) {
  const cells = m.days.flatMap((d) => d.hours.map((c, h) => ({ d: d.day, h, c })));
  const best = cells.reduce((a, b) => ((b.c?.kwh ?? 0) > (a.c?.kwh ?? 0) ? b : a));
  const gaps = cells.filter((x) => x.c && x.c.covered < 0.98).length;
  return (
    <figure>
      <div role="group" aria-label="Days of the month. Choose one to see its readings.">
        {m.days.map((d) => {
          const total = d.hours.reduce((s, c) => s + (c?.kwh ?? 0), 0);
          const has = d.hours.some(Boolean);
          const row = (
            <>
              <span className="w-7 shrink-0 text-right text-[14px] leading-none">{Number(d.day.slice(8))}</span>
              <span className="grid h-full min-w-0 flex-1 grid-cols-[repeat(24,minmax(0,1fr))] gap-px" aria-hidden>
                {d.hours.map((c, h) => (
                  <i key={h} title={c ? `${two(h)}:00, ${fmt(c.kwh)} kWh${c.covered < 0.98 ? ", readings missing" : ""}` : undefined} className={cn("h-full", !c && "bg-surface-3")} style={c ? { background: c.covered < 0.98 ? `repeating-linear-gradient(135deg, #b4360f 0 2px, ${shade(c.kwh / m.top)} 2px 6px)` : shade(c.kwh / m.top) } : undefined} />
                ))}
              </span>
              <span className="w-[74px] shrink-0 text-right text-[14px] leading-none max-sm:hidden">{has ? `${fmt(total)} kWh` : ""}</span>
            </>
          );
          const cls = "flex h-[19px] items-center gap-2 max-sm:h-6";
          return has ? (
            <Link key={d.day} href={`/meters?day=${d.day}`} scroll={false} prefetch={false} aria-current={d.day === day ? "date" : undefined} aria-label={`${dayLong(d.day)}, ${fmt(total)} kWh`} className={cn(cls, d.day === day ? "font-bold outline-[3px] outline-pen" : "hover:bg-hover")} style={d.day === day ? { outlineStyle: "solid", outlineOffset: -1 } : undefined}>
              {row}
            </Link>
          ) : (
            <div key={d.day} className={cn(cls, "text-ink-3")}>
              {row}
            </div>
          );
        })}
      </div>
      <div className="ml-9 mt-1 flex justify-between text-[14px] text-ink-2 sm:mr-[82px]" aria-hidden>
        {[0, 6, 12, 18, 24].map((h) => (
          <span key={h}>{two(h)}:00</span>
        ))}
      </div>
      <figcaption className="mt-3">
        {best.c ? `The busiest hour was ${two(best.h)}:00 on ${dayLong(best.d)}, with ${fmt(best.c.kwh)} kWh. ` : ""}
        {gaps ? `${fmt(gaps)} ${gaps === 1 ? "hour has" : "hours have"} readings missing, shown with orange stripes.` : "No readings are missing."}
      </figcaption>
    </figure>
  );
}
