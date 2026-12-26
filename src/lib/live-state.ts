import type { LiveDay, LiveKind, LiveOutcome, LiveSource, LiveTap } from "@/domain/live-shift";

/** What the live screens and the server say to each other. Types only, safe on both sides. */

export type Screen = "FURNACE" | "MOULDING" | "SUPERVISOR";

/** A tap as the phone sends it. Times are UTC ms, so a phone's own time zone does not matter. */
export interface TapIn {
  id: string;
  heatId: string;
  kind: LiveKind;
  at: number;
  /** LATE: when the mould will be ready. MOVE: the new start. */
  value: number | null;
  undoes: string | null;
  source: LiveSource;
}

export interface TapResult {
  id: string;
  status: "SAVED" | "ALREADY" | "REFUSED";
  reason: string | null;
}

export interface LiveEventOut extends LiveTap {
  seq: number;
  userId: string;
  userName: string;
}

export interface LiveHint {
  kind: "START" | "POUR";
  heatId: string;
  atMin: number;
}

/** Planned against actual, once the day is closed. */
export interface DayOutcome extends LiveOutcome {
  /** ENTERED: somebody corrected at least one weight in the heat log. */
  weights: "PLANNED" | "ENTERED";
  /** Where the waiting time comes from: the meter, or the expected melting time. */
  waitFrom: "METER" | "EXPECTED_MELT";
  /** Metered energy of the poured heats. Null unless every one has a trustworthy meter reading. */
  kwh: number | null;
  evidence: "MEASURED" | "MANUAL" | "SIMULATED";
}

export interface LiveState {
  me: { id: string; name: string; factory: { id: string; name: string }; furnace: boolean; moulding: boolean; decide: boolean; close: boolean; plan: boolean; sample: boolean };
  now: number;
  /** The public demo: phones do not share data there, so only the practice shift works. */
  practiceOnly: boolean;
  plan: { id: string; date: string; dayStart: number; closedAt: number | null; approved: boolean } | null;
  /** An earlier day that was run but never closed. */
  notClosed: { id: string; date: string } | null;
  day: LiveDay | null;
  events: LiveEventOut[];
  last: number;
  seen: Record<Screen, number | null>;
  hints: LiveHint[];
  outcome: DayOutcome | null;
}
