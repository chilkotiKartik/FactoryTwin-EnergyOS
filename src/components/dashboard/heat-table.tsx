import Link from "next/link";
import { cn } from "@/lib/cn";
import { dayShort, fmt, heatName, localTime, signed } from "@/lib/format";
import type { HeatRow } from "@/server/services/analytics";

const wide = "max-sm:hidden";

/** One row per heat. Phones keep the four columns that answer "which heat, and how bad". */
export function HeatTable({ heats, timeZone, showDay, label }: { heats: HeatRow[]; timeZone: string; showDay: boolean; label: string }) {
  const metal = heats.some((h) => h.grade);
  const th = "whitespace-nowrap py-1.5 pl-4 text-right text-[14px] font-normal text-ink-3";
  const td = "h-11 whitespace-nowrap border-t border-line pl-4 text-right";
  return (
    <div className="overflow-x-auto" role="region" aria-label={label} tabIndex={0}>
      <table className="w-full border-collapse">
        <thead>
          <tr>
            <th scope="col" className={cn(th, "pl-0 text-left")}>Heat</th>
            {showDay ? <th scope="col" className={cn(th, "text-left")}>Day</th> : null}
            {metal ? <th scope="col" className={cn(th, "text-left", wide)}>Metal</th> : null}
            <th scope="col" className={cn(th, showDay && wide)}>Started</th>
            <th scope="col" className={cn(th, wide)}>Ready</th>
            <th scope="col" className={cn(th, wide)}>Tapped</th>
            <th scope="col" className={th}>Held</th>
            <th scope="col" className={cn(th, wide)}>Used</th>
            <th scope="col" className={cn(th, wide)}>Expected</th>
            <th scope="col" className={th}>Difference</th>
          </tr>
        </thead>
        <tbody>
          {heats.map((h) => {
            const over = Boolean(h.anomalySeverity);
            return (
              <tr key={h.id} className={cn("hover:bg-[#dfe5e3]", over && "font-semibold")}>
                <td className={cn(td, "pl-0 text-left")}>
                  <Link href={`/heats/${h.id}`} className="inline-block py-2.5 pr-3 underline underline-offset-4">
                    {heatName(h.heatNo)}
                  </Link>
                </td>
                {showDay ? <td className={cn(td, "text-left")}>{dayShort(h.dayDate)}</td> : null}
                {metal ? <td className={cn(td, "text-left", wide)}>{h.grade || "—"}</td> : null}
                <td className={cn(td, showDay && wide)}>{localTime(h.startAt, timeZone)}</td>
                <td className={cn(td, wide)}>{localTime(h.meltEndAt, timeZone)}</td>
                <td className={cn(td, wide)}>{h.tapAt === null ? "Not yet" : localTime(h.tapAt, timeZone)}</td>
                <td className={cn(td, over && "text-amber")}>{h.holdingMinutes === null ? "—" : `${fmt(h.holdingMinutes, 0)} min`}</td>
                <td className={cn(td, wide)}>{h.meterKwh === null ? "—" : `${fmt(h.meterKwh, 0)} kWh`}</td>
                <td className={cn(td, wide)}>{h.expectedKwh === null ? "—" : `${fmt(h.expectedKwh, 0)} kWh`}</td>
                <td className={cn(td, over && "text-amber")}>{h.varianceKwh === null ? "—" : `${signed(h.varianceKwh, 0)} kWh`}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
