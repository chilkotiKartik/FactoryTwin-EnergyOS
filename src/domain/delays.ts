/**
 * Why the furnace waited. The code list is this app's own, grouped by who can fix it.
 * It is not taken from a standard.
 */

export const DELAY_GROUPS = ["Moulding and pouring", "Charging", "Metal quality", "Furnace", "Power and planning"] as const;

export const DELAY_CODES = {
  MOULD_NOT_READY: { label: "Mould not ready", group: 0 },
  LADLE_NOT_READY: { label: "Ladle not ready", group: 0 },
  CRANE_WAIT: { label: "Waiting for crane", group: 0 },
  POURING_SLOW: { label: "Slow pouring", group: 0 },
  CHARGE_NOT_READY: { label: "Charge not ready", group: 1 },
  BRIDGING: { label: "Scrap bridged in furnace", group: 1 },
  WET_OR_RUSTY_CHARGE: { label: "Wet or rusty scrap", group: 1 },
  SPECTRO_WAIT: { label: "Waiting for spectrometer", group: 2 },
  CHEMISTRY_CORRECTION: { label: "Correcting chemistry", group: 2 },
  TEMP_CORRECTION: { label: "Correcting temperature", group: 2 },
  SLAG_REMOVAL: { label: "Slag removal", group: 2 },
  LINING_PATCH: { label: "Lining patch", group: 3 },
  RELINE: { label: "Reline", group: 3 },
  SINTER: { label: "Sintering new lining", group: 3 },
  GROUND_LEAK_TRIP: { label: "Earth-leakage trip", group: 3 },
  COOLING_WATER: { label: "Cooling water fault", group: 3 },
  POWER_PACK: { label: "Power pack fault", group: 3 },
  HYDRAULICS: { label: "Hydraulics fault", group: 3 },
  GRID_FAILURE: { label: "Power cut", group: 4 },
  DEMAND_LIMIT: { label: "Held back for demand limit", group: 4 },
  SHIFT_BREAK: { label: "Shift break", group: 4 },
  NO_PLAN: { label: "No work planned", group: 4 },
  PLANNED_MAINTENANCE: { label: "Planned maintenance", group: 4 },
} as const;
export type DelayCode = keyof typeof DELAY_CODES;
export const DELAY_CODE_LIST = Object.keys(DELAY_CODES) as [DelayCode, ...DelayCode[]];

export const DELAY_PHASES = {
  BEFORE_CHARGE: "Furnace empty",
  MELTING: "While melting",
  LIQUID_WAITING: "Liquid metal waiting",
  AFTER_TAP: "After tapping",
} as const;
export type DelayPhase = keyof typeof DELAY_PHASES;
export const DELAY_PHASE_LIST = Object.keys(DELAY_PHASES) as [DelayPhase, ...DelayPhase[]];

/** Only metal kept hot burns holding energy. An empty furnace costs time. */
export const delayKwh = (phase: DelayPhase, minutes: number, holdingKw: number) => (phase === "LIQUID_WAITING" ? (holdingKw * minutes) / 60 : 0);

export interface ParetoRow {
  code: DelayCode;
  label: string;
  group: string;
  times: number;
  minutes: number;
  kwh: number;
  sharePct: number;
  cumulativePct: number;
  /** Part of the shortest list that makes up 80% of lost time. */
  vital: boolean;
}

export function delayPareto(rows: { code: DelayCode; minutes: number; kwh: number }[]): ParetoRow[] {
  const total = rows.reduce((s, r) => s + r.minutes, 0);
  const by = new Map<DelayCode, { times: number; minutes: number; kwh: number }>();
  for (const r of rows) {
    const c = by.get(r.code) ?? { times: 0, minutes: 0, kwh: 0 };
    by.set(r.code, { times: c.times + 1, minutes: c.minutes + r.minutes, kwh: c.kwh + r.kwh });
  }
  let cum = 0;
  return [...by]
    .sort((a, b) => b[1].minutes - a[1].minutes || a[0].localeCompare(b[0]))
    .map(([code, v]) => {
      const before = total > 0 ? (100 * cum) / total : 0;
      cum += v.minutes;
      return { code, label: DELAY_CODES[code].label, group: DELAY_GROUPS[DELAY_CODES[code].group], ...v, sharePct: total > 0 ? (100 * v.minutes) / total : 0, cumulativePct: total > 0 ? (100 * cum) / total : 0, vital: before < 80 };
    });
}

export interface LostTime {
  heatId: string;
  heatNo: string;
  phase: DelayPhase;
  startAt: number;
  minutes: number;
  /** Set when the log itself points at a reason. */
  suggested: DelayCode | null;
}

/**
 * Time the furnace lost that the heat log and meter already show: metal held past
 * ready, and gaps between heats beyond the normal turnaround.
 */
export function findLostTime(
  heats: { id: string; heatNo: string; startAt: number; meltEndAt: number | null; tapAt: number | null; mouldReadyAt: number | null; holdingMinutes: number | null }[],
  turnaroundMinutes: number,
  minMinutes = 5,
): LostTime[] {
  const out: LostTime[] = [];
  const s = [...heats].sort((a, b) => a.startAt - b.startAt);
  s.forEach((h, i) => {
    const prev = s[i - 1];
    if (prev?.tapAt) {
      const extra = Math.round((h.startAt - prev.tapAt) / 60000) - turnaroundMinutes;
      if (extra >= minMinutes) out.push({ heatId: h.id, heatNo: h.heatNo, phase: "BEFORE_CHARGE", startAt: prev.tapAt + turnaroundMinutes * 60000, minutes: extra, suggested: null });
    }
    if (h.tapAt && h.holdingMinutes !== null && h.holdingMinutes >= minMinutes) {
      const minutes = Math.round(h.holdingMinutes);
      const mouldLate = h.mouldReadyAt !== null && h.meltEndAt !== null && h.mouldReadyAt - h.meltEndAt >= 0.6 * minutes * 60000;
      out.push({ heatId: h.id, heatNo: h.heatNo, phase: "LIQUID_WAITING", startAt: h.tapAt - minutes * 60000, minutes, suggested: mouldLate ? "MOULD_NOT_READY" : null });
    }
  });
  return out;
}

export const SHIFTS = [
  { id: "A", name: "Morning", fromMin: 360, toMin: 840 },
  { id: "B", name: "Afternoon", fromMin: 840, toMin: 1320 },
  { id: "C", name: "Night", fromMin: 1320, toMin: 1800 },
] as const;
export type ShiftId = (typeof SHIFTS)[number]["id"];

/** The shift at a local minute of day. Night belongs to the day it began. */
export const shiftAt = (minute: number): ShiftId => (minute >= 360 && minute < 840 ? "A" : minute >= 840 && minute < 1320 ? "B" : "C");
export const nextShift = (id: ShiftId): ShiftId => (id === "A" ? "B" : id === "B" ? "C" : "A");

/** What the next shift has to know. Every line needs an answer, even "nothing to report". */
export const HANDOVER_ITEMS = [
  { id: "metal", label: "Metal in the furnace", hint: "Empty, melting or holding. Give the temperature and grade." },
  { id: "moulds", label: "Moulds", hint: "Which sets are ready, and which are late." },
  { id: "charge", label: "Charge and alloys", hint: "Next charge weighed? Anything running short?" },
  { id: "lining", label: "Furnace and lining", hint: "Hot spots, patches, slag build-up." },
  { id: "cooling", label: "Cooling water", hint: "Flow, temperature, any alarm." },
  { id: "ladles", label: "Ladles and crane", hint: "Preheated, repaired, out of service." },
  { id: "changes", label: "Temporary changes", hint: "Anything bypassed, borrowed or set differently from normal." },
  { id: "safety", label: "Safety", hint: "Injuries, near misses, water near metal, blocked exits." },
] as const;
export type HandoverItemId = (typeof HANDOVER_ITEMS)[number]["id"];
