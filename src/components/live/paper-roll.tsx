import type { LivePlan } from "@/domain/live-shift";
import { hhmm, no } from "./parts";
import type { Words } from "./words";

const LEFT = 66; // furnace off
const HOLD = 88; // holding
const MELT = 236; // melting
const PX = 3; // per minute

/** Stripes for hot metal that waits. */
export function HotStripes({ id }: { id: string }) {
  return (
    <pattern id={id} width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
      <rect width="9" height="9" fill="#f3b498" />
      <rect width="4.5" height="9" fill="#d9480f" />
    </pattern>
  );
}

/** The furnace's day as a strip chart: ink for what happened, pencil for what should come. */
export function PaperRoll({ plan, now, words: w, title }: { plan: LivePlan; now: number; words: Words; title: string }) {
  const first = plan.heats[0]?.startMin ?? now;
  const from = Math.floor((Math.min(first, now) - 20) / 30) * 30;
  const to = Math.ceil((Math.max(plan.dayEndMin ?? now, now) + 130) / 30) * 30;
  const y = (t: number) => (t - from) * PX;
  const height = y(to);
  const yNow = y(now);

  let ink = `M${LEFT} 0`;
  let pencil = "";
  let pen = LEFT;
  const blocks: React.ReactNode[] = [];
  const labels: React.ReactNode[] = [];
  const running = plan.heats.find((h) => h.heat.id === plan.currentId && h.started);
  for (const h of plan.heats) {
    if (h.skipped) continue;
    const [y1, y2, y3] = [y(h.startMin), y(h.metalReadyMin), y(h.pourMin)];
    const waits = h.pourMin > h.metalReadyMin;
    const past = h.poured || h.started;
    const id = h.heat.id;
    // A heat can be poured before its expected melting time is over.
    const top = Math.max(0, Math.min(y2, y3) - y1);
    blocks.push(<rect key={`m${id}`} x={LEFT} y={y1} width={MELT - LEFT} height={top} fill="var(--melt)" opacity={past ? 0.2 : 0.09} />);
    if (waits) blocks.push(<rect key={`h${id}`} x={LEFT} y={y2} width={MELT - LEFT} height={y3 - y2} fill="url(#hot)" opacity={h.poured || now >= h.metalReadyMin ? 1 : 0.45} />);
    const down = waits ? `V${y2}H${HOLD}V${y3}H${LEFT}` : `V${y3}H${LEFT}`;
    if (h.poured) ink += `V${y1}H${MELT}${down}`;
    else if (h.started) {
      const holding = now > h.metalReadyMin;
      pen = holding ? HOLD : MELT;
      ink += `V${y1}H${MELT}V${Math.min(yNow, y2)}${holding ? `H${HOLD}V${yNow}` : ""}`;
      pencil += holding ? `M${HOLD} ${yNow}V${y3}H${LEFT}` : `M${MELT} ${yNow}${down}`;
    } else pencil += `${pencil ? "" : `M${LEFT} ${yNow}`}V${y1}H${MELT}${down}`;
    labels.push(
      <text key={`n${id}`} x={LEFT + 12} y={y1 + top / 2 + 6} className="heat">
        {w.heat(no(h))}
      </text>,
    );
    if (h.waitMin >= 8)
      labels.push(
        <g key={`w${id}`}>
          <rect x={LEFT + 30} y={(y2 + y3) / 2 - 10.5} width="122" height="21" fill="var(--paper)" />
          <text x={LEFT + 36} y={(y2 + y3) / 2 + 5.5} className="hotword">
            {h.poured ? w.rw(h.waitMin) : w.rf(h.waitMin)}
          </text>
        </g>,
      );
    const side = (at: number, s: string, key: string) =>
      Math.abs(at - yNow) < 13 ? null : (
        <text key={key} x={MELT + 8} y={at + 6}>
          {s}
        </text>
      );
    labels.push(side(y1, `${w.rs()} ${hhmm(h.startMin)}`, `s${id}`), side(y3, `${w.rp()} ${hhmm(h.pourMin)}`, `p${id}`));
  }
  if (!running) ink += `V${yNow}`;

  const lines: React.ReactNode[] = [];
  for (let t = from; t < to; t += 10) {
    const hour = t % 60 === 0;
    lines.push(<path key={t} d={`M20 ${y(t)}H340`} stroke={hour ? "var(--g2)" : "var(--g1)"} strokeWidth={hour ? 1.6 : 1} />);
    if (t % 30 === 0 && t > from)
      lines.push(
        <text key={`t${t}`} x="25" y={y(t) - 4} className="hour">
          {hhmm(t)}
        </text>,
      );
  }
  for (let x = LEFT; x <= 340; x += 34) lines.push(<path key={`x${x}`} d={`M${x} 0V${height}`} stroke="var(--g1)" />);

  return (
    <div className="mid paper" style={{ "--y": yNow, "--x": pen } as React.CSSProperties}>
      <div className="roll">
        <svg viewBox={`0 0 360 ${height}`} role="img" aria-label={title}>
          <defs>
            <HotStripes id="hot" />
            <pattern id="holes" width="360" height="24" patternUnits="userSpaceOnUse">
              <circle cx="9" cy="12" r="4.2" fill="#cdd5d2" />
              <circle cx="351" cy="12" r="4.2" fill="#cdd5d2" />
            </pattern>
          </defs>
          {lines}
          <rect width="360" height={height} fill="url(#holes)" />
          {blocks}
          <path d={pencil} fill="none" stroke="#43555b" strokeWidth="2" strokeDasharray="6 5" />
          <path d={ink} fill="none" stroke="#17262b" strokeWidth="2.6" strokeLinejoin="round" />
          {labels}
        </svg>
      </div>
      <div className="pen" />
      <div className="now">{hhmm(now)}</div>
    </div>
  );
}
