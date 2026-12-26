import { refuseTap, standing, type LiveKind, type LiveSource, type LiveTap } from "@/domain/live-shift";
import { minuteToHHMM } from "@/domain/time";
import type { LiveState, Screen, TapIn, TapResult } from "@/lib/live-state";
import { addUnsent, clockGap, mergeState, newTapId, readLast, readUnsent, removeUnsent, unsentFor, waitingElsewhere, waitingOthers, writeLast, type Box, type Unsent } from "@/lib/live-store";

const MIN = 60_000;
const POLL_MS = 5_000;
const UNDO_MIN = 5;
const SILENT_MS = 60_000;

export type Signal = "OK" | "LOST" | "SIGNED_OUT";
export interface TapExtra {
  atMin?: number;
  value?: number;
  source?: LiveSource;
}

/** What a screen needs. The practice shift provides the same without a server. */
export interface Live {
  state: LiveState | null;
  /** Everything known, with this phone's own unsent taps at the end. */
  taps: LiveTap[];
  nowMin: number;
  signal: Signal;
  unsent: number;
  othersUnsent: { name: string; count: number } | null;
  /** Own taps made for another factory than the one that is open. */
  elsewhere: { name: string; count: number } | null;
  /** False when this phone cannot keep taps through a reload. */
  canStore: boolean;
  refused: string | null;
  /** This person's last tap, while it can still be taken back. */
  undoable: LiveTap | null;
  /** Phones the server has not heard from, and since when. */
  silent: { screen: Screen; sinceMin: number }[];
}
export interface LiveActions {
  tap(kind: LiveKind, heatId: string, extra?: TapExtra): Promise<void>;
  undo(): Promise<void>;
  dismissRefused(): void;
  closeDay(): Promise<void>;
}

export interface Deps {
  box: Box;
  fetch: (url: string, init?: RequestInit) => Promise<Response>;
  now: () => number;
  online: () => boolean;
}

export const NOTHING: Live = { state: null, taps: [], nowMin: 0, signal: "OK", unsent: 0, othersUnsent: null, elsewhere: null, canStore: true, refused: null, undoable: null, silent: [] };

/**
 * One phone's side of the live shift. A tap is stored first, shown at once and then sent.
 * Unsent taps wait through lost signal, a reload or a sign-out, and only ever leave
 * under the name of the person who made them.
 */
export class LiveClient implements LiveActions {
  private state: LiveState | null = null;
  private gap = 0;
  private fails = 0;
  private signedOut = false;
  private refused: string | null = null;
  private canStore = true;
  /** Used instead of storage when that is blocked. */
  private memory: Unsent[] = [];
  private running: Promise<void> | null = null;
  private again = false;
  private listeners = new Set<() => void>();
  private current: Live = NOTHING;

  constructor(
    private readonly screen: Screen,
    private readonly deps: Deps,
  ) {}

  snapshot = (): Live => this.current;

  subscribe = (fn: () => void): (() => void) => {
    if (!this.listeners.size) this.start();
    this.listeners.add(fn);
    return () => {
      this.listeners.delete(fn);
      if (!this.listeners.size) this.stop();
    };
  };

  /** Show the day as this phone last saw it, before the first answer. */
  open() {
    if (this.state) return;
    const last = readLast(this.deps.box);
    if (last) {
      this.state = last;
      const kept = last as LiveState & { gap?: number };
      this.gap = typeof kept.gap === "number" ? kept.gap : 0;
    }
    this.publish();
  }

  private stop: () => void = () => {};
  private start() {
    this.open();
    const wake = () => {
      if (!document.hidden) void this.sync();
    };
    const poll = setInterval(wake, POLL_MS);
    const clock = setInterval(() => this.publish(), 1000);
    const events = [
      [window, "online"],
      [window, "offline"],
      [window, "storage"],
      [document, "visibilitychange"],
    ] as const;
    for (const [target, name] of events) target.addEventListener(name, wake);
    this.stop = () => {
      clearInterval(poll);
      clearInterval(clock);
      for (const [target, name] of events) target.removeEventListener(name, wake);
    };
    void this.sync();
  }

  private queue(): Unsent[] {
    const stored = readUnsent(this.deps.box);
    const ids = new Set(stored.map((u) => u.tap.id));
    return [...stored, ...this.memory.filter((u) => !ids.has(u.tap.id))];
  }
  /** What this person can send now: their own taps for the factory that is open. */
  private mine(queue = this.queue()): Unsent[] {
    const me = this.state?.me;
    return me ? unsentFor(queue, me.id).filter((u) => u.factoryId === me.factory.id) : [];
  }
  private forget(ids: string[]) {
    removeUnsent(this.deps.box, ids);
    this.memory = this.memory.filter((u) => !ids.includes(u.tap.id));
  }

  private minuteNow() {
    return this.state?.plan ? Math.floor((this.deps.now() + this.gap - this.state.plan.dayStart) / MIN) : 0;
  }

  /** What the screens see. Only replaced when something in it changed. */
  private publish() {
    const s = this.state;
    const queue = this.queue();
    const mine = this.mine(queue);
    const nowMin = this.minuteNow();
    const events: LiveTap[] = s?.events ?? [];
    const known = new Set(events.map((e) => e.id));
    const waiting = s?.plan ? mine.filter((u) => u.planId === s.plan!.id && !known.has(u.tap.id)).map((u) => toLiveTap(u.tap, s.plan!.dayStart)) : [];
    const taps = waiting.length ? [...events, ...waiting] : events;
    const own = new Set([...(s?.events ?? []).filter((e) => e.userId === s?.me.id).map((e) => e.id), ...waiting.map((t) => t.id)]);
    const last = standing(taps).filter((t) => own.has(t.id)).at(-1) ?? null;
    // A start that somebody else's pour stands on stays until that pour is taken back.
    const stuck = last?.kind === "START" && standing(taps).some((t) => t.kind === "POUR" && t.heatId === last.heatId);
    const next: Live = {
      state: s,
      taps,
      nowMin,
      signal: this.signedOut ? "SIGNED_OUT" : this.fails >= 2 || !this.deps.online() ? "LOST" : "OK",
      unsent: mine.length,
      othersUnsent: s ? waitingOthers(queue, s.me.id) : null,
      elsewhere: s ? waitingElsewhere(queue, s.me) : null,
      canStore: this.canStore,
      refused: this.refused,
      undoable: last && !stuck && this.recent(last, nowMin) ? last : null,
      silent: [],
    };
    // Without signal this phone cannot tell whether the others have any.
    if (s?.plan && next.signal === "OK") {
      const { plan, seen } = s;
      const now = this.deps.now() + this.gap;
      for (const screen of ["FURNACE", "MOULDING", "SUPERVISOR"] as const) {
        const at = seen[screen];
        if (screen !== this.screen && at !== null && now - at > SILENT_MS) next.silent.push({ screen, sinceMin: Math.floor((at - plan.dayStart) / MIN) });
      }
    }
    if (same(this.current, next)) return;
    this.current = next;
    for (const fn of this.listeners) fn();
  }
  /** Taps entered later carry an older time, so count those from now as well: the server decides. */
  private recent = (t: LiveTap, nowMin: number) => t.source !== "TAP" || nowMin - t.atMin < UNDO_MIN;

  async tap(kind: LiveKind, heatId: string, extra: TapExtra = {}) {
    const s = this.state;
    if (!s?.plan || !s.day) return;
    const { dayStart } = s.plan;
    const at = extra.atMin === undefined ? this.deps.now() + this.gap : dayStart + extra.atMin * MIN;
    const tap: TapIn = {
      id: newTapId(),
      heatId,
      kind,
      at: Math.round(at),
      value: extra.value === undefined ? null : dayStart + extra.value * MIN,
      undoes: null,
      source: extra.source ?? "TAP",
    };
    const why = refuseTap(s.day, this.current.taps, toLiveTap(tap, dayStart));
    if (why) {
      this.refused = why === "ALREADY" ? null : why;
      this.publish();
      return;
    }
    this.refused = null;
    this.keep(tap);
    await this.sync();
  }

  async undo() {
    const s = this.state;
    const last = this.current.undoable;
    if (!s?.plan || !last) return;
    this.refused = null;
    // Even an unsent tap may have arrived with only the answer lost, so taking it back is always a tap of its own.
    this.keep({ id: newTapId(), heatId: last.heatId, kind: "UNDO", at: Math.round(this.deps.now() + this.gap), value: null, undoes: last.id, source: "TAP" });
    await this.sync();
  }

  dismissRefused() {
    this.refused = null;
    this.publish();
  }

  async closeDay() {
    this.refused = null;
    await this.sync();
    const planId = this.state?.plan?.id;
    if (!planId) return;
    if (this.current.unsent) this.refused = "Some taps are still on this phone. Wait for a signal, then close the day.";
    else {
      try {
        const r = await this.call("/api/live/close", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ planId }) });
        if (r && !r.ok) this.refused = r.message;
      } catch {
        this.refused = "No signal. The day is not closed yet.";
      }
      await this.sync();
    }
    this.publish();
  }

  private keep(tap: TapIn) {
    const s = this.state!;
    const u: Unsent = { userId: s.me.id, userName: s.me.name, factoryId: s.me.factory.id, factoryName: s.me.factory.name, planId: s.plan!.id, tap };
    this.canStore = addUnsent(this.deps.box, u);
    if (!this.canStore) this.memory.push(u);
    this.publish();
  }

  /** Send what waits, then ask for news. One at a time; a call during another runs it once more. */
  sync(): Promise<void> {
    if (this.running) {
      this.again = true;
      return this.running;
    }
    this.running = (async () => {
      do {
        this.again = false;
        await this.round();
      } while (this.again);
    })().finally(() => {
      this.running = null;
    });
    return this.running;
  }

  private async round() {
    try {
      for (let n = 0; n < 40; n++) {
        const mine = this.mine();
        if (!mine.length) break;
        await this.send(mine.filter((u) => u.planId === mine[0].planId).slice(0, 50));
        if (this.signedOut) return;
      }
      await this.ask();
    } catch {
      this.fails++;
    } finally {
      this.publish();
    }
  }

  private have = () => (this.state?.plan ? `${this.state.plan.id}:${this.state.me.id}` : "");

  private async send(batch: Unsent[]) {
    const { planId, userId, factoryId } = batch[0];
    const shown = planId === this.state?.plan?.id;
    const ids = batch.map((u) => u.tap.id);
    const r = await this.call("/api/live", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ planId, screen: shown ? this.screen : null, after: shown ? this.state!.last : 0, have: this.have(), as: userId, factory: factoryId, taps: batch.map((u) => u.tap) }),
    });
    if (!r) return;
    if (!r.ok) {
      if (r.status === 409) {
        // Someone else signed in, another factory is open, or the demo keeps no day. The next answer says which.
        this.state = null;
        await this.ask();
        return;
      }
      this.forget(ids);
      this.refused = `${r.message} ${this.lost(batch)}`;
      return;
    }
    const { results, ...next } = r.body as LiveState & { results: TapResult[] };
    this.forget(results.map((x) => x.id));
    const why = results.filter((x) => x.reason !== null).at(-1)?.reason;
    if (why) this.refused = why;
    if (shown) this.take(next);
  }

  /** Names the taps that could not be saved, so they can still be written down. */
  private lost(batch: Unsent[]): string {
    const clock = (at: number) => (this.state?.plan ? minuteToHHMM(Math.floor((at - this.state.plan.dayStart) / MIN) % 1440) : new Date(at).toTimeString().slice(0, 5));
    const from = clock(Math.min(...batch.map((u) => u.tap.at)));
    const to = clock(Math.max(...batch.map((u) => u.tap.at)));
    return batch.length === 1 ? `Not saved: 1 tap made at ${from}. Enter it in the heat log.` : `Not saved: ${batch.length} taps made from ${from} to ${to}. Enter them in the heat log.`;
  }

  private async ask() {
    const q = new URLSearchParams({ after: String(this.state?.last ?? 0), have: this.have(), screen: this.screen });
    const r = await this.call(`/api/live?${q}`);
    if (r?.ok) this.take(r.body as LiveState);
    else if (r) this.fails++;
  }

  private take(next: LiveState) {
    this.state = mergeState(this.state, next);
    writeLast(this.deps.box, { ...this.state, gap: this.gap } as LiveState);
  }

  /** Null when signed out. Throws when there is no signal or the server is in trouble. */
  private async call(url: string, init: RequestInit = {}): Promise<{ ok: boolean; status: number; body: unknown; message: string } | null> {
    const sentAt = this.deps.now();
    const res = await this.deps.fetch(url, { ...init, cache: "no-store", signal: AbortSignal.timeout(10_000) });
    if (res.status >= 500 || res.status === 429) throw new Error(`HTTP ${res.status}`);
    const body = (await res.json()) as { now?: number; error?: { message?: string } };
    this.signedOut = res.status === 401 || res.status === 403;
    if (this.signedOut) return null;
    if (res.ok) {
      this.fails = 0;
      if (typeof body.now === "number") this.gap = clockGap(body.now, sentAt, this.deps.now());
    }
    return { ok: res.ok, status: res.status, body, message: body.error?.message ?? "The server did not accept this tap." };
  }
}

export const toLiveTap = (t: TapIn, dayStart: number): LiveTap => ({
  id: t.id,
  heatId: t.heatId,
  kind: t.kind,
  atMin: Math.floor((t.at - dayStart) / MIN),
  value: t.value === null ? null : Math.floor((t.value - dayStart) / MIN),
  undoes: t.undoes,
  source: t.source,
});

const same = (a: Live, b: Live) =>
  a.state === b.state &&
  a.nowMin === b.nowMin &&
  a.signal === b.signal &&
  a.unsent === b.unsent &&
  a.canStore === b.canStore &&
  a.refused === b.refused &&
  a.taps.length === b.taps.length &&
  a.taps.at(-1)?.id === b.taps.at(-1)?.id &&
  a.undoable?.id === b.undoable?.id &&
  a.othersUnsent?.name === b.othersUnsent?.name &&
  a.othersUnsent?.count === b.othersUnsent?.count &&
  a.elsewhere?.name === b.elsewhere?.name &&
  a.elsewhere?.count === b.elsewhere?.count &&
  JSON.stringify(a.silent) === JSON.stringify(b.silent);
