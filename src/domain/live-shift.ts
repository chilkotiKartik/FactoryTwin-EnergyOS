/**
 * The running shift, worked out from what was planned and what people tapped.
 *
 * Taps are facts: they are added, never edited. Everything a screen shows comes from
 * `livePlan(day, taps, now)`, which runs the same way on a phone without signal and on
 * the server. Times are whole minutes from the plan day's local midnight and may pass 1440.
 * It advises and records. It never controls equipment.
 */

import { minuteToHHMM } from "./time";

export type LiveKind = "START" | "POUR" | "READY" | "LATE" | "MOVE" | "KEEP" | "SKIP" | "UNDO";
export type LiveSource = "TAP" | "LATER" | "METER";

export interface LiveTap {
  id: string;
  heatId: string;
  kind: LiveKind;
  atMin: number;
  /** LATE: when the mould will be ready. MOVE: the new start. Otherwise null. */
  value: number | null;
  /** UNDO: the id of the tap it takes back. */
  undoes: string | null;
  source: LiveSource;
}

export interface LiveHeat {
  id: string;
  heatNo: string;
  mouldSet: number | null;
  plannedStartMin: number;
  /** Melting time with a warm furnace. */
  meltMin: number;
  plannedReadyMin: number | null;
  chargeKg: number;
  pouredKg: number;
}

export interface RateBand {
  fromMin: number;
  toMin: number;
  ratePaise: number;
}

export interface LiveDay {
  heats: LiveHeat[];
  turnaroundMin: number;
  coldGapMin: number;
  coldExtraMin: number;
  holdingKw: number;
  ratedKw: number;
  maxHoldMin: number;
  deadlineMin: number;
  /** Null when no tariff is in force: then no money is shown, never zero. */
  bands: RateBand[] | null;
}

export interface LiveHeatState {
  heat: LiveHeat;
  startMin: number;
  metalReadyMin: number;
  pourMin: number;
  waitMin: number;
  cold: boolean;
  started: boolean;
  poured: boolean;
  skipped: boolean;
  /** Set once the moulding team marked it ready. */
  mouldReadyMin: number | null;
  mouldDueMin: number | null;
  /** How long after the metal the mould will come, if the start had not been moved. */
  lateByMin: number | null;
  moved: boolean;
  kept: boolean;
  overHold: boolean;
}

export interface MoveChoice {
  heatId: string;
  lateByMin: number;
  keepStartMin: number;
  moveStartMin: number;
  keepWaitMin: number;
  moveWaitMin: number;
  savedKwh: number;
  savedPaise: number | null;
  dayEndKeepMin: number;
  dayEndMoveMin: number;
}

export interface LivePlan {
  heats: LiveHeatState[];
  currentId: string | null;
  /** The question on the supervisor screen: the first of `asks`. */
  ask: MoveChoice | null;
  /** Every late mould that needs a decision, in heat order. */
  asks: MoveChoice[];
  dayEndMin: number | null;
}

/** A wait shorter than this is not worth interrupting the supervisor for. */
export const MIN_WAIT_TO_ASK = 5;

interface Facts {
  start?: number;
  pour?: number;
  ready?: number;
  eta?: number;
  go?: number;
  keep?: boolean;
  skip?: number;
}

/** Taps that still count: without the ones taken back, and without the taking back itself. */
export function standing(taps: LiveTap[]): LiveTap[] {
  const undone = new Set(taps.filter((t) => t.kind === "UNDO").map((t) => t.undoes));
  return taps.filter((t) => t.kind !== "UNDO" && !undone.has(t.id));
}

function factsOf(taps: LiveTap[]): Map<string, Facts> {
  const out = new Map<string, Facts>();
  const alive = standing(taps);
  const stands = new Set(alive.map((t) => t.id));
  // A decision answers the late report of that moment. When that report is taken back, so is its answer.
  const answers = new Map<string, string>();
  const reports = new Map<string, string[]>();
  for (const t of taps) {
    const open = reports.get(t.heatId) ?? [];
    if (t.kind === "LATE") reports.set(t.heatId, [...open, t.id]);
    else if (t.kind === "UNDO") reports.set(t.heatId, open.filter((id) => id !== t.undoes));
    else if ((t.kind === "MOVE" || t.kind === "KEEP") && open.length) answers.set(t.id, open.at(-1)!);
  }
  for (const t of alive) {
    const report = answers.get(t.id);
    if (report && !stands.has(report)) continue;
    const f = out.get(t.heatId) ?? {};
    out.set(t.heatId, f);
    if (t.kind === "START") f.start ??= t.atMin;
    else if (t.kind === "POUR") f.pour ??= t.atMin;
    else if (t.kind === "READY") f.ready ??= t.atMin;
    else if (t.kind === "SKIP") f.skip ??= t.atMin;
    else if (t.kind === "KEEP") f.keep = true;
    else if (t.kind === "MOVE") f.go = t.value ?? undefined;
    else if (t.kind === "LATE") {
      f.eta = t.value ?? undefined;
      f.go = undefined;
      f.keep = undefined;
    }
  }
  // The mould came before the furnace started: there is nothing left to wait for.
  for (const f of out.values()) if (f.ready !== undefined && f.start === undefined) f.go = undefined;
  return out;
}

function run(day: LiveDay, facts: Map<string, Facts>, nowMin: number): { heats: LiveHeatState[]; currentId: string | null; dayEndMin: number | null } {
  let prev: number | null = null;
  let currentId: string | null = null;
  let dayEndMin: number | null = null;
  const heats = day.heats.map((heat): LiveHeatState => {
    const f = facts.get(heat.id) ?? {};
    const started = f.start !== undefined;
    const poured = f.pour !== undefined;
    const skipped = f.skip !== undefined && !poured;
    const current = currentId === null && !poured && !skipped;
    if (current) currentId = heat.id;

    const earliest = Math.max(heat.plannedStartMin, prev === null ? 0 : prev + day.turnaroundMin);
    const unmoved = f.start ?? Math.max(earliest, current ? nowMin : 0);
    const startMin = f.start ?? Math.max(unmoved, f.go ?? 0);
    const metalFrom = (s: number) => {
      const cold = prev === null || s - prev > day.coldGapMin;
      return { cold, at: s + heat.meltMin + (cold ? day.coldExtraMin : 0) };
    };
    const metal = metalFrom(startMin);
    const mouldDueMin = f.ready ?? f.eta ?? (heat.plannedReadyMin === null ? null : Math.max(heat.plannedReadyMin, nowMin));
    const pourMin = f.pour ?? Math.max(metal.at, mouldDueMin ?? 0, current && started ? nowMin : 0);
    const waitMin = Math.max(0, pourMin - metal.at);
    // Before `prev` moves on: a cold start is judged against the heat before this one.
    const lateByMin = f.eta === undefined ? null : Math.max(0, f.eta - metalFrom(unmoved).at);
    if (skipped) {
      if (started) prev = f.skip!;
    } else {
      prev = pourMin;
      dayEndMin = pourMin;
    }
    return {
      heat,
      startMin,
      metalReadyMin: metal.at,
      pourMin,
      waitMin,
      cold: metal.cold,
      started,
      poured,
      skipped,
      mouldReadyMin: f.ready ?? null,
      mouldDueMin,
      lateByMin,
      moved: f.go !== undefined && startMin >= f.go,
      kept: f.keep === true,
      overHold: waitMin > day.maxHoldMin,
    };
  });
  return { heats, currentId, dayEndMin };
}

const ratePaise = (bands: RateBand[], minute: number) => {
  const m = ((minute % 1440) + 1440) % 1440;
  return bands.find((b) => m >= b.fromMin && m < b.toMin)?.ratePaise ?? 0;
};

function costPaise(day: LiveDay, kw: number, fromMin: number, toMin: number): number | null {
  if (!day.bands) return null;
  let sum = 0;
  for (let m = fromMin; m < toMin; m++) sum += (kw / 60) * ratePaise(day.bands, m);
  return sum;
}

/** What keeping metal hot costs between two minutes. Null without a tariff. */
export function holdCostPaise(day: LiveDay, fromMin: number, toMin: number): number | null {
  const c = costPaise(day, day.holdingKw, fromMin, toMin);
  return c === null ? null : Math.round(c);
}

/** The start that brings metal and mould together, without letting the furnace go cold for nothing. */
function meetingStart(day: LiveDay, heat: LiveHeat, prev: number | null, eta: number): number {
  const cold = eta - heat.meltMin - day.coldExtraMin;
  if (prev === null || cold - prev > day.coldGapMin) return cold;
  const warm = eta - heat.meltMin;
  return warm - prev <= day.coldGapMin ? warm : prev + day.coldGapMin;
}

export function livePlan(day: LiveDay, taps: LiveTap[], nowMin: number): LivePlan {
  const facts = factsOf(taps);
  const base = run(day, facts, nowMin);
  const asks: MoveChoice[] = [];
  let prev: number | null = null;
  for (const h of base.heats) {
    const f = facts.get(h.heat.id) ?? {};
    const open = f.eta !== undefined && f.ready === undefined && !h.started && !h.poured && !h.skipped && f.go === undefined && !f.keep;
    if (open && h.waitMin >= MIN_WAIT_TO_ASK) {
      const moveStartMin = Math.max(h.startMin, meetingStart(day, h.heat, prev, f.eta!));
      const moved = run(day, new Map(facts).set(h.heat.id, { ...f, go: moveStartMin }), nowMin);
      const m = moved.heats.find((x) => x.heat.id === h.heat.id)!;
      const extraMin = m.cold && !h.cold ? day.coldExtraMin : 0;
      const savedKwh = ((h.waitMin - m.waitMin) * day.holdingKw - extraMin * day.ratedKw) / 60;
      if (savedKwh > 0) {
        const money = [
          costPaise(day, day.holdingKw, h.metalReadyMin, h.pourMin),
          costPaise(day, day.holdingKw, m.metalReadyMin, m.pourMin),
          costPaise(day, day.ratedKw, m.metalReadyMin - extraMin, m.metalReadyMin),
        ];
        asks.push({
          heatId: h.heat.id,
          lateByMin: h.lateByMin ?? h.waitMin,
          keepStartMin: h.startMin,
          moveStartMin,
          keepWaitMin: h.waitMin,
          moveWaitMin: m.waitMin,
          savedKwh,
          savedPaise: money[0] === null ? null : Math.round(money[0] - money[1]! - money[2]!),
          dayEndKeepMin: base.dayEndMin!,
          dayEndMoveMin: moved.dayEndMin!,
        });
      }
    }
    if (!h.skipped) prev = h.pourMin;
    else if (h.started) prev = f.skip!;
  }
  return { ...base, ask: asks[0] ?? null, asks };
}

/** "H07" is heat 7 to the people who pour it. */
export const heatNumber = (heatNo: string) => /^H0*(\d+)$/i.exec(heatNo)?.[1] ?? heatNo;

/** Why this tap cannot be recorded, in words for the person who tapped. "ALREADY": the same fact is there. */
export function refuseTap(day: LiveDay, taps: LiveTap[], tap: LiveTap): string | null {
  const index = day.heats.findIndex((h) => h.id === tap.heatId);
  if (index < 0) return "This heat is not in the plan.";
  if (tap.kind === "UNDO") return null;
  const facts = factsOf(taps);
  const heat = day.heats[index];
  const f = facts.get(heat.id) ?? {};
  const name = `Heat ${heatNumber(heat.heatNo)}`;
  // A phone without signal can report something that happened before the others moved on.
  if (tap.kind === "READY" && f.pour !== undefined && f.ready === undefined && tap.atMin <= f.pour) return null;
  if (f.pour !== undefined) return tap.kind === "POUR" || (tap.kind === "START" && f.start !== undefined) ? "ALREADY" : `${name} has already been poured.`;
  const ranAnyway = (tap.kind === "START" && f.start === undefined && f.skip !== undefined && tap.atMin <= f.skip) || (tap.kind === "POUR" && f.start !== undefined);
  if (f.skip !== undefined && !ranAnyway) return tap.kind === "SKIP" ? "ALREADY" : `${name} was left out.`;
  switch (tap.kind) {
    case "START": {
      if (f.start !== undefined) return "ALREADY";
      let before: { name: string; pour: number } | null = null;
      for (const h of day.heats) {
        const g = facts.get(h.id) ?? {};
        const other = `Heat ${heatNumber(h.heatNo)}`;
        if (g.pour !== undefined) {
          if (!before || g.pour > before.pour) before = { name: other.toLowerCase(), pour: g.pour };
        } else if (g.skip === undefined && h.id !== heat.id) {
          if (g.start !== undefined) return `${other} has not been poured yet.`;
          if (day.heats.indexOf(h) < index) return `${other} comes first. The supervisor can leave it out.`;
        }
      }
      return before && tap.atMin < before.pour ? `That is before ${before.name} was poured.` : null;
    }
    case "POUR":
      if (f.start === undefined) return "Tap start first, or say when it started.";
      if (tap.atMin === f.start) return "The heat has only just started.";
      return tap.atMin < f.start ? "That is before the heat started." : null;
    case "READY":
      return f.ready !== undefined ? "ALREADY" : null;
    case "LATE":
      return f.ready !== undefined ? `Mould ${heat.mouldSet ?? heatNumber(heat.heatNo)} is already marked ready.` : null;
    case "MOVE":
    case "KEEP":
      if (f.start !== undefined) return `${name} has already started.`;
      return tap.kind === "KEEP" && f.keep ? "ALREADY" : null;
    case "SKIP":
      return null;
  }
}

/** What a second person hears when somebody else recorded the same thing first. */
export function alreadyDone(day: LiveDay, taps: LiveTap[], tap: LiveTap): string | null {
  const heat = day.heats.find((h) => h.id === tap.heatId);
  const first = standing(taps).find((t) => t.heatId === tap.heatId && t.kind === tap.kind);
  if (!heat || !first) return null;
  const n = heatNumber(heat.heatNo);
  const at = minuteToHHMM(first.atMin);
  if (tap.kind === "START") return `Heat ${n} was already started at ${at}.`;
  if (tap.kind === "POUR") return `Heat ${n} was already poured at ${at}.`;
  if (tap.kind === "READY") return `Mould ${heat.mouldSet ?? n} was already marked ready at ${at}.`;
  if (tap.kind === "SKIP") return `Heat ${n} was already left out.`;
  return tap.kind === "KEEP" ? `The start of heat ${n} was already kept.` : null;
}

export interface LiveOutcome {
  heatsPlanned: number;
  heatsPoured: number;
  heatsLeftOut: number;
  tonnes: number;
  plannedEndMin: number | null;
  actualEndMin: number | null;
  waitMinutes: number;
  waitKwh: number;
  waitPaise: number | null;
  /** Heats whose start the supervisor moved. */
  moves: number;
}

/** How the day turned out against its plan, from the taps alone. */
export function outcomeOf(day: LiveDay, taps: LiveTap[], nowMin: number): LiveOutcome {
  const { heats } = livePlan(day, taps, nowMin);
  const poured = heats.filter((h) => h.poured);
  const costs = poured.map((h) => holdCostPaise(day, h.metalReadyMin, h.pourMin));
  const waitMinutes = poured.reduce((a, h) => a + h.waitMin, 0);
  return {
    heatsPlanned: heats.length,
    heatsPoured: poured.length,
    heatsLeftOut: heats.filter((h) => h.skipped).length,
    tonnes: poured.reduce((a, h) => a + h.heat.pouredKg, 0) / 1000,
    plannedEndMin: livePlan(day, [], 0).dayEndMin,
    actualEndMin: poured.length ? Math.max(...poured.map((h) => h.pourMin)) : null,
    waitMinutes,
    waitKwh: (waitMinutes * day.holdingKw) / 60,
    waitPaise: day.bands ? costs.reduce<number>((a, c) => a + (c ?? 0), 0) : null,
    moves: new Set(standing(taps).filter((t) => t.kind === "MOVE").map((t) => t.heatId)).size,
  };
}
