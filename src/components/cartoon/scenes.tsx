import { Clock, Furnace, Meter, Mould, Person, Sun, Whoosh } from "./cast";
import { At, C, Drawing, Line, Shape } from "./ink";

const poster = { fontFamily: "var(--font-londrina), var(--font-anek), sans-serif", fontWeight: 900 } as const;

/** A speech balloon with its tail pointing down (dx to the left or right). */
function Balloon({ x, y, w, h, tail, children, size = 44 }: { x: number; y: number; w: number; h: number; tail: number; children: string; size?: number }) {
  return (
    <At x={x} y={y}>
      <Shape
        fill={C.paper}
        w={5}
        d={`M14 8 C${w * 0.3} -4 ${w * 0.7} -4 ${w - 12} 8 C${w + 6} ${h * 0.3} ${w + 6} ${h * 0.7} ${w - 12} ${h - 8} C${w * 0.75} ${h} ${w * 0.6} ${h + 2} ${w / 2 + 14} ${h} L${w / 2 + tail} ${h + 34} L${w / 2 - 14} ${h} C${w * 0.35} ${h + 2} ${w * 0.2} ${h} 12 ${h - 8} C-6 ${h * 0.7} -6 ${h * 0.3} 14 8 Z`}
      />
      <text x={w / 2} y={h / 2 + size * 0.33} textAnchor="middle" fontSize={size} fill={C.ink} style={poster}>
        {children}
      </text>
    </At>
  );
}

function Floor({ y, w = 480, h = 360, fill = C.ink }: { y: number; w?: number; h?: number; fill?: string }) {
  return <path d={`M-12 ${y} C${w * 0.3} ${y - 4} ${w * 0.6} ${y + 4} ${w + 12} ${y - 1} L${w + 12} ${h + 12} L-12 ${h + 12} Z`} fill={fill} />;
}

/** The front page: a bored furnace, a supervisor with a watch, and the mould they are both waiting for. */
export function WaitingScene({ at, className }: { at: number; className?: string }) {
  return (
    <Drawing viewBox="0 0 900 470" className={className} label="Cartoon: a furnace full of hot metal stands with its hands on its hips, bored and sweating. A supervisor checks his watch. The mould runs in late.">
      <At x={26} y={200} s={1.1}>
        <Mould />
      </At>
      <At x={330} y={86} s={1.03}>
        <Furnace mood="hold" />
      </At>
      <At x={672} y={48} s={0.98}>
        <Person who="supervisor" />
      </At>
      <At x={196} y={104} s={1.25}>
        <Clock at={at} />
      </At>
    </Drawing>
  );
}

export function CrewScene({ className }: { className?: string }) {
  return (
    <Drawing viewBox="0 0 940 440" className={className} label="Cartoon: the operator with his face shield up, the analyst with a chart, the supervisor checking his watch and the owner with a glass of tea.">
      <At x={0} y={12}>
        <Person who="operator" />
      </At>
      <At x={236} y={12}>
        <Person who="analyst" />
      </At>
      <At x={474} y={12}>
        <Person who="supervisor" />
      </At>
      <At x={694} y={12}>
        <Person who="owner" />
      </At>
    </Drawing>
  );
}

export type PanelId = "start" | "ready" | "gap" | "wait" | "run" | "pour" | "count" | "plan" | "sign" | "next";

const SKY: Record<PanelId, string> = {
  start: C.paper,
  ready: C.sky,
  gap: C.paper,
  wait: C.haze,
  run: C.paper,
  pour: C.sky,
  count: C.steel,
  plan: C.yellow,
  sign: C.paper,
  next: C.sky,
};

const SAID: Record<PanelId, string> = {
  start: "The furnace, flames up, grinning. The clock shows the start time.",
  ready: "The furnace waves and says: Ready!",
  gap: "An empty dotted outline where the mould should be. The operator looks at it.",
  wait: "The furnace, full of metal, bored and sweating, hands on its hips.",
  run: "The mould sprints in, saying: Sorry!",
  pour: "The furnace waves beside the mould, which has finally arrived.",
  count: "The analyst holds up the power chart next to the meter.",
  plan: "The sun in dark glasses above a sleeping furnace.",
  sign: "The supervisor stands next to a plan with new start times and a tick.",
  next: "The mould is there first. The furnace is melting, flames up.",
};

/** One comic panel. `at` sets the clock where the panel has one. */
export function Panel({ id, at, note, className, wide }: { id: PanelId; at?: number; note?: string; className?: string; wide?: boolean }) {
  const w = wide ? 760 : 480;
  return (
    <Drawing viewBox={`0 0 ${w} 360`} className={className} cover label={`Cartoon: ${SAID[id]}`}>
      <rect x={-12} y={-12} width={w + 24} height={384} fill={SKY[id]} />
      <PanelArt id={id} at={at ?? 0} note={note} w={w} />
    </Drawing>
  );
}

function PanelArt({ id, at, note, w }: { id: PanelId; at: number; note?: string; w: number }) {
  const mid = w / 2;
  switch (id) {
    case "start":
      return (
        <>
          <Floor y={318} w={w} />
          <At x={mid - 90} y={6} s={0.86}>
            <Furnace mood="melt" />
          </At>
          <At x={mid - 158} y={92} s={1.3}>
            <Clock at={at} />
          </At>
        </>
      );
    case "ready":
      return (
        <>
          <Floor y={318} w={w} />
          <At x={mid - 220} y={6} s={0.86}>
            <Furnace mood="pour" />
          </At>
          <Balloon x={mid + 62} y={34} w={164} h={72} tail={-40}>
            Ready!
          </Balloon>
        </>
      );
    case "gap":
      return (
        <>
          <Floor y={318} w={w} />
          <At x={mid - 214} y={8} s={0.74}>
            <Person who="operator" />
          </At>
          <path d={`M${mid + 6} 172 L${mid + 190} 166 L${mid + 194} 304 L${mid + 4} 306 Z`} fill="none" stroke={C.ink} strokeWidth={6} strokeDasharray="16 15" />
          <text x={mid + 100} y={262} textAnchor="middle" fontSize={84} fill={C.orange} style={poster}>
            ?
          </text>
          <Balloon x={mid - 24} y={24} w={248} h={70} tail={-92} size={36}>
            {note ?? "Where's my mould?"}
          </Balloon>
        </>
      );
    case "wait":
      return (
        <>
          <Floor y={318} w={w} />
          <At x={mid - 140} y={-4} s={0.89}>
            <Furnace mood="hold" />
          </At>
          <At x={mid - 262} y={104} s={1.45}>
            <Clock at={at} />
          </At>
          <At x={mid + 190} y={36} s={0.68}>
            <Person who="supervisor" />
          </At>
        </>
      );
    case "run":
      return (
        <>
          <Floor y={318} w={w} />
          <At x={mid - 70} y={94} s={1.05}>
            <Mould />
          </At>
          <At x={mid - 190} y={210} s={1.1}>
            <Whoosh />
          </At>
          <Balloon x={mid - 160} y={20} w={170} h={70} tail={64}>
            Sorry!
          </Balloon>
        </>
      );
    case "pour":
      return (
        <>
          <Floor y={318} w={w} />
          <At x={mid - 236} y={24} s={0.8}>
            <Furnace mood="pour" />
          </At>
          <At x={mid + 36} y={134} s={0.82}>
            <Mould calm />
          </At>
        </>
      );
    case "count":
      return (
        <>
          <Floor y={318} w={w} />
          <At x={mid - 190} y={92} s={1}>
            <Meter />
          </At>
          <At x={mid + 6} y={4} s={0.75}>
            <Person who="analyst" />
          </At>
        </>
      );
    case "plan":
      return (
        <>
          <Floor y={318} w={w} />
          <At x={mid + 118} y={116} s={0.8}>
            <Sun />
          </At>
          <At x={mid - 236} y={30} s={0.78}>
            <Furnace mood="empty" />
          </At>
        </>
      );
    case "sign":
      return (
        <>
          <Floor y={318} w={w} />
          <Shape fill={C.sand} w={6} d={`M${mid - 208} 58 L${mid - 10} 50 L${mid - 4} 286 L${mid - 204} 290 Z`} />
          <Shape fill={C.paper} d={`M${mid - 190} 82 L${mid - 28} 76 L${mid - 24} 268 L${mid - 186} 272 Z`} />
          <Shape fill={C.steelDark} d={`M${mid - 140} 62 L${mid - 76} 60 L${mid - 76} 88 L${mid - 140} 90 Z`} />
          {[118, 146, 174].map((y, i) => (
            <g key={y}>
              <Line d={`M${mid - 172} ${y} L${mid - 118 + i * 14} ${y - 1}`} w={11} color={C.steelDark} />
              <Line d={`M${mid - 104 + i * 14} ${y - 1} L${mid - 58 + i * 8} ${y - 2}`} w={11} color={C.teal} />
            </g>
          ))}
          <Line d={`M${mid - 134} 226 L${mid - 112} 250 L${mid - 62} 200`} w={15} color={C.orange} />
          <At x={mid + 14} y={2} s={0.75}>
            <Person who="supervisor" />
          </At>
        </>
      );
    case "next":
      return (
        <>
          <Floor y={318} w={w} />
          <At x={mid - 226} y={128} s={0.84}>
            <Mould calm />
          </At>
          <At x={mid - 16} y={18} s={0.81}>
            <Furnace mood="melt" />
          </At>
          <At x={mid - 122} y={76} s={1.15}>
            <Clock at={at} />
          </At>
        </>
      );
  }
}
