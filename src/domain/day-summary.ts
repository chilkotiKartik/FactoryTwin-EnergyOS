/**
 * Says what happened in a period in one sentence and a short explanation.
 *
 * Everything here is worked out from stored heats. The wording only claims what
 * the records support: "waited for its mould" needs a recorded mould time that
 * falls after the metal was ready, otherwise it is just "held hot metal".
 */
export interface SummaryHeat {
  id: string;
  /** How people say it, e.g. "Heat 7". */
  name: string;
  /** Set when the period covers several days, e.g. "20 Oct". */
  dayText?: string;
  tapped: boolean;
  flagged: boolean;
  usedKwh: number | null;
  expectedKwh: number | null;
  heldMin: number | null;
  readyAt: number | null;
  tapAt: number | null;
  mouldReadyAt: number | null;
  mouldSet: number | null;
}

export interface SummaryInput {
  heats: SummaryHeat[];
  /** 1 for a single day. */
  days: number;
  /** Share of expected meter readings received while producing, 0 to 1. */
  completeness: number | null;
  minCompleteness: number;
  clock: (ts: number) => string;
}

export interface DaySummary {
  headline: string;
  explanation: string[];
  focus: { id: string; name: string } | null;
}

/** A hold shorter than this is ordinary handling, not the story of the day. */
const LONG_HOLD_MIN = 15;
const MINUTE = 60_000;

const n = (v: number) => Math.round(v).toLocaleString("en-IN");
const heatsWord = (c: number) => `${c} ${c === 1 ? "heat" : "heats"}`;
const minutes = (m: number) => `${Math.round(m)} ${Math.round(m) === 1 ? "minute" : "minutes"}`;
const excess = (h: SummaryHeat) => (h.usedKwh !== null && h.expectedKwh !== null ? h.usedKwh - h.expectedKwh : null);

function waitedForMould(h: SummaryHeat): boolean {
  return h.readyAt !== null && h.mouldReadyAt !== null && h.tapAt !== null && h.mouldReadyAt - h.readyAt >= LONG_HOLD_MIN * MINUTE && h.mouldReadyAt <= h.tapAt + MINUTE;
}

function overText(h: SummaryHeat): string | null {
  const e = excess(h);
  return e !== null && e >= 0.5 ? `${n(e)} kWh more than expected` : null;
}

export function summarise({ heats, days, completeness, minCompleteness, clock }: SummaryInput): DaySummary {
  const period = days === 1 ? "on this day" : `in these ${days} days`;
  const tapped = heats.filter((h) => h.tapped);
  const caveat =
    completeness !== null && completeness < minCompleteness
      ? [`The meter sent only ${Math.floor(completeness * 100)}% of its readings while the furnace was working, so read these figures with care.`]
      : [];

  if (!heats.length) return { headline: `No heats were logged ${period}`, explanation: ["Pick another day above, or add heats in the heat log."], focus: null };
  if (!tapped.length)
    return { headline: `${heatsWord(heats.length)} started, none tapped yet`, explanation: ["Figures per tonne appear once a heat has been tapped.", ...caveat], focus: null };

  const flagged = heats.filter((h) => h.flagged).sort((a, b) => (excess(b) ?? 0) - (excess(a) ?? 0));
  const compared = tapped.filter((h) => excess(h) !== null).length;
  const uncompared = tapped.length - compared;
  const uncomparedNote = uncompared > 0 ? [`${heatsWord(uncompared)} could not be compared, because ${uncompared === 1 ? "its" : "their"} meter data or expected energy is missing.`] : [];

  if (!flagged.length) {
    if (!compared) return { headline: `${heatsWord(tapped.length)} poured ${period}`, explanation: ["There is no expected energy to compare them with yet.", ...caveat], focus: null };
    const headline = uncompared || compared === 1 ? `No heat used more energy than it should have ${period}` : `${compared === 2 ? "Both" : `All ${compared}`} heats were within their normal range`;
    const longest = [...tapped].sort((a, b) => (b.heldMin ?? 0) - (a.heldMin ?? 0))[0];
    const held = longest.heldMin && longest.heldMin >= 1 ? [`The longest wait before tapping was ${minutes(longest.heldMin)}, on ${longest.name.toLowerCase()}${longest.dayText ? `, ${longest.dayText}` : ""}.`] : [];
    return { headline, explanation: [...held, ...uncomparedNote, ...caveat], focus: null };
  }

  const top = flagged[0];
  const focus = { id: top.id, name: top.name };
  const over = overText(top);
  const held = top.heldMin ?? 0;
  const mould = waitedForMould(top);
  const cause = mould
    ? `The metal was ready at ${clock(top.readyAt!)}, but ${top.mouldSet !== null ? `mould set ${top.mouldSet}` : "the mould"} wasn't ready until ${clock(top.mouldReadyAt!)}.`
    : held >= LONG_HOLD_MIN
      ? `It was kept hot for ${minutes(held)} before tapping.`
      : null;

  if (flagged.length === 1 && days === 1) {
    const headline = mould && held >= LONG_HOLD_MIN ? `${top.name} waited ${minutes(held)} for its mould` : held >= LONG_HOLD_MIN ? `${top.name} was kept hot for ${minutes(held)}` : over ? `${top.name} used ${over}` : `${top.name} used more energy than expected`;
    const others = compared - 1;
    const rest = others > 0 ? [others === 1 ? "The other heat was within its normal range." : `The other ${others} heats were within their normal range.`] : [];
    return {
      headline,
      explanation: [...(mould && cause ? [cause] : []), ...(over && !headline.includes(over) ? [`${top.name} used ${over}.`] : []), ...rest, ...uncomparedNote, ...caveat],
      focus,
    };
  }

  const where = `${top.name}${top.dayText ? ` on ${top.dayText}` : ""}`;
  return {
    headline: `${flagged.length} of ${heatsWord(tapped.length)} used more energy than expected`,
    explanation: [`${where} was the furthest over${over ? `, using ${over}` : ""}.`, ...(cause ? [cause] : []), ...uncomparedNote, ...caveat],
    focus,
  };
}
