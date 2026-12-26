/**
 * What the foundry looked like at one minute of a recorded day. The 3D view, its labels and
 * the pictures above the working pages all read this, so they cannot disagree.
 *
 * Start, tap, mould and metal-ready times are recorded. The metal level between them is drawn
 * as if the charge melted evenly.
 */
export interface FoundryHeat {
  id: string;
  /** "Heat 7". */
  name: string;
  startMin: number;
  /** Null when the metal-ready time is unknown. */
  readyMin: number | null;
  tapMin: number | null;
  mouldReadyMin: number | null;
  mouldSet: number | null;
  flagged: boolean;
  chargeKg: number;
  grade: string;
}

export type FurnaceMode = "empty" | "melting" | "waiting" | "running";
export type MouldState = "due" | "ready" | "poured" | "unknown";

export interface FoundryMoment {
  mode: FurnaceMode;
  heat: FoundryHeat | null;
  next: FoundryHeat | null;
  /** Minutes the metal has been ready. */
  waited: number;
  /** Share of the furnace filled, and how hot it looks, 0 to 1. */
  level: number;
  hot: number;
  moulds: { id: string; set: number | null; state: MouldState; pouredFor: number }[];
  /** The heat whose metal is going into its mould now. */
  pouring: string | null;
  tapped: number;
}

export const POUR_MIN = 8;
const EMPTY = { level: 0.05, hot: 0.3 };
const FULL = 0.82;

/** A heat nobody wrote a tap time for is over once the next one starts. */
const endOf = (heats: FoundryHeat[], i: number) => heats[i].tapMin ?? heats[i + 1]?.startMin ?? Infinity;

export function foundryAt(heats: FoundryHeat[], t: number): FoundryMoment {
  const heat = heats.find((h, i) => t >= h.startMin && t < endOf(heats, i)) ?? null;
  const next = heats.find((h) => h.startMin > t) ?? null;
  const moulds = heats.map((h) => {
    const poured = h.tapMin !== null && t >= h.tapMin;
    const state: MouldState = poured ? "poured" : h.mouldReadyMin === null ? "unknown" : t >= h.mouldReadyMin ? "ready" : "due";
    return { id: h.id, set: h.mouldSet, state, pouredFor: poured ? t - h.tapMin! : 0 };
  });
  const base = { heat, next, moulds, pouring: heats.find((h) => h.tapMin !== null && t >= h.tapMin && t < h.tapMin + POUR_MIN)?.id ?? null, tapped: moulds.filter((m) => m.state === "poured").length };
  if (!heat) return { ...base, mode: "empty", waited: 0, ...EMPTY };
  const done = heat.readyMin ?? heat.tapMin;
  const melted = done === null ? 0.5 : Math.min(1, (t - heat.startMin) / Math.max(1, done - heat.startMin));
  const look = { level: 0.3 + (FULL - 0.3) * melted, hot: 0.4 + 0.6 * melted };
  if (heat.readyMin === null) return { ...base, mode: "running", waited: 0, ...look };
  return t < heat.readyMin ? { ...base, mode: "melting", waited: 0, ...look } : { ...base, mode: "waiting", waited: Math.floor(t - heat.readyMin), ...look };
}

export interface PlaceLabel {
  text: string;
  alert: boolean;
}

export function furnaceLabel(m: FoundryMoment, kw: number | null): PlaceLabel {
  if (!m.heat) return { text: "Empty", alert: false };
  if (m.mode === "waiting") return { text: m.waited < 1 ? `${m.heat.name} is ready` : `${m.heat.name} waiting ${m.waited} min`, alert: m.waited >= 1 };
  const power = kw === null ? "no meter reading" : `${Math.round(kw)} kW`;
  return { text: `${m.heat.name} ${m.mode === "melting" ? "melting" : "in the furnace"}, ${power}`, alert: false };
}

export function mouldLabel(m: FoundryMoment): PlaceLabel {
  const mine = m.heat ? m.moulds.find((x) => x.id === m.heat!.id) : undefined;
  const set = mine?.set !== null && mine?.set !== undefined ? `Set ${mine.set}` : "Mould";
  if (m.mode === "waiting" && mine?.state === "due") return { text: `${set} not ready`, alert: true };
  if (m.mode === "waiting" && mine?.state === "ready") return { text: `${set} ready`, alert: false };
  return { text: m.moulds.length ? `${m.tapped} of ${m.moulds.length} ${m.moulds.length === 1 ? "set" : "sets"} poured` : "No moulds today", alert: false };
}

/** Where the day opens: well into the wait the headline is about, otherwise just before the last tap. */
export function openingMinute(heats: FoundryHeat[], focusId: string | null): number {
  const f = heats.find((h) => h.id === focusId);
  if (f && f.readyMin !== null && f.tapMin !== null && f.tapMin - f.readyMin >= 2) return Math.round(f.readyMin + (f.tapMin - f.readyMin) * 0.7);
  const taps = heats.flatMap((h) => (h.tapMin === null ? [] : [h.tapMin]));
  if (taps.length) return Math.max(...taps) - 1;
  return heats.length ? heats[heats.length - 1].startMin + 5 : 720;
}
