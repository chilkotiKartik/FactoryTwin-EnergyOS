import { cn } from "@/lib/cn";
import { fmt, hhmm, inr, pct } from "@/lib/format";

export interface Totals {
  kwh: number;
  costPaise: number;
  holdMinutes: number;
  tonnesPoured: number;
  firstStartMin: number | null;
  lastTapMin: number | null;
  meltMinutes: number;
  meltMinutesByPrice: Record<string, number>;
}

export function CompareTable({ cur, rec }: { cur: Totals; rec: Totals }) {
  const secC = cur.tonnesPoured ? cur.kwh / cur.tonnesPoured : null;
  const secR = rec.tonnesPoured ? rec.kwh / rec.tonnesPoured : null;
  const cptC = cur.tonnesPoured ? cur.costPaise / cur.tonnesPoured : null;
  const cptR = rec.tonnesPoured ? rec.costPaise / rec.tonnesPoured : null;
  const ch = (a: number | null, b: number | null) => (a && b !== null ? (100 * (b - a)) / a : null);
  const rows: [string, string, string, string][] = [
    ["kWh per tonne", fmt(secC, 1), fmt(secR, 1), pct(ch(secC, secR))],
    ["₹ per tonne", inr(cptC), inr(cptR), pct(ch(cptC, cptR))],
    ["Energy, kWh", fmt(cur.kwh, 0), fmt(rec.kwh, 0), pct(ch(cur.kwh, rec.kwh))],
    ["Holding, min", fmt(cur.holdMinutes), fmt(rec.holdMinutes), fmt(rec.holdMinutes - cur.holdMinutes)],
    ["Tonnes poured", fmt(cur.tonnesPoured, 2), fmt(rec.tonnesPoured, 2), rec.tonnesPoured === cur.tonnesPoured ? "unchanged" : fmt(rec.tonnesPoured - cur.tonnesPoured, 2)],
    ["First start", hhmm(cur.firstStartMin), hhmm(rec.firstStartMin), ""],
    ["Last tap", hhmm(cur.lastTapMin), hhmm(rec.lastTapMin), ""],
  ];
  return (
    <table className="w-full text-[14.5px]">
      <thead>
        <tr className="text-[13px] text-ink-3">
          <th className="pb-2 text-left font-semibold">Metric</th>
          <th className="pb-2 text-right font-semibold">Current</th>
          <th className="pb-2 text-right font-semibold text-ink">Recommended</th>
          <th className="pb-2 text-right font-semibold">Change</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([k, a, b, c]) => (
          <tr key={k} className="border-t border-line transition-colors hover:bg-surface-3">
            <td className="py-2 text-ink-2">{k}</td>
            <td className="num py-2 text-right text-ink-3">{a}</td>
            <td className="num py-2 text-right font-semibold text-ink">{b}</td>
            <td className="num py-2 text-right">
              {c}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function TariffSplit({ byKind }: { byKind: Record<string, { kwh: number; paise: number }> }) {
  const order = ["SOLAR", "NORMAL", "PEAK", "OFFPEAK"];
  const total = Object.values(byKind).reduce((s, v) => s + v.kwh, 0);
  const names: Record<string, string> = { SOLAR: "Solar hours", NORMAL: "Normal", PEAK: "Peak", OFFPEAK: "Off-peak" };
  const color: Record<string, string> = { SOLAR: "bg-[var(--band-solar)]", NORMAL: "bg-melt", PEAK: "bg-red-mark", OFFPEAK: "bg-blue" };
  const entries = order.filter((k) => byKind[k]);
  if (!entries.length) return <p className="text-[14.5px] text-ink-3">No priced energy in this period.</p>;
  return (
    <div>
      <div className="flex h-6 w-full gap-0.5" role="img" aria-label="Share of kWh by tariff window">
        {entries.map((k) => (
          <div key={k} className={cn("h-full", color[k])} style={{ width: `${(100 * byKind[k].kwh) / total}%` }} />
        ))}
      </div>
      <table className="mt-3 w-full text-[14.5px]">
        <tbody>
          {entries.map((k) => (
            <tr key={k} className="border-t border-line transition-colors hover:bg-surface-3">
              <td className="py-2">
                <span className={cn("mr-2 inline-block size-3 rounded-xs align-middle", color[k])} aria-hidden />
                {names[k]}
              </td>
              <td className="num py-1.5 text-right">{fmt(byKind[k].kwh, 0)} kWh</td>
              <td className="num py-1.5 text-right text-ink-3">{fmt((100 * byKind[k].kwh) / total, 1)}%</td>
              <td className="num py-1.5 text-right font-medium">{inr(byKind[k].paise)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-2 text-[13.5px] text-ink-3">Melting in solar hours costs less. It does not use less energy.</p>
    </div>
  );
}
