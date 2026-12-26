import type { LiveState, TapIn } from "@/lib/live-state";

/** What a live phone keeps on itself: taps that were not sent yet, and the day as it last saw it. */

export type Box = Pick<Storage, "getItem" | "setItem" | "removeItem">;

export interface Unsent {
  userId: string;
  userName: string;
  factoryId: string;
  factoryName: string;
  planId: string;
  tap: TapIn;
}

const UNSENT = "live.unsent.1";
const LAST = "live.day.1";

function read(box: Box, key: string): unknown {
  try {
    return JSON.parse(box.getItem(key) ?? "null");
  } catch {
    return null;
  }
}
function write(box: Box, key: string, value: unknown): boolean {
  try {
    box.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

const isUnsent = (x: unknown): x is Unsent => {
  const u = x as Partial<Unsent> | null;
  return typeof u?.userId === "string" && typeof u.userName === "string" && typeof u.factoryId === "string" && typeof u.factoryName === "string" && typeof u.planId === "string" && typeof u.tap?.id === "string" && typeof u.tap.at === "number";
};

export function readUnsent(box: Box): Unsent[] {
  const list = read(box, UNSENT);
  return Array.isArray(list) ? list.filter(isUnsent) : [];
}

/** False when the phone cannot store it: storage is full or blocked. */
export const addUnsent = (box: Box, u: Unsent): boolean => write(box, UNSENT, [...readUnsent(box), u]);

export function removeUnsent(box: Box, ids: string[]): void {
  const gone = new Set(ids);
  write(box, UNSENT, readUnsent(box).filter((u) => !gone.has(u.tap.id)));
}

export const unsentFor = (list: Unsent[], userId: string) => list.filter((u) => u.userId === userId);

/** Taps this person made for another factory wait until that factory is open again. */
export function waitingElsewhere(list: Unsent[], me: LiveState["me"]): { name: string; count: number } | null {
  const away = unsentFor(list, me.id).filter((u) => u.factoryId !== me.factory.id);
  return away.length ? { name: away[0].factoryName, count: away.filter((u) => u.factoryId === away[0].factoryId).length } : null;
}

/** Someone else's taps wait until that person signs in here again. */
export function waitingOthers(list: Unsent[], userId: string): { name: string; count: number } | null {
  const first = list.find((u) => u.userId !== userId);
  return first ? { name: first.userName, count: unsentFor(list, first.userId).length } : null;
}

export function readLast(box: Box): LiveState | null {
  const s = read(box, LAST) as LiveState | null;
  return s && typeof s === "object" && Array.isArray(s.events) && s.me?.factory && s.plan && s.day ? s : null;
}
export function writeLast(box: Box, s: LiveState | null): void {
  if (s?.plan) write(box, LAST, s);
  else {
    try {
      box.removeItem(LAST);
    } catch {
      /* nothing was stored */
    }
  }
}

/** The day as the last person saw it. Taps that were not sent yet stay. */
export const forgetDay = (box: Box) => writeLast(box, null);

/** Adds what is new. A different plan or person starts clean. */
export function mergeState(prev: LiveState | null, next: LiveState): LiveState {
  if (!prev || !next.plan || prev.plan?.id !== next.plan.id || prev.me.id !== next.me.id) return next;
  const known = new Set(prev.events.map((e) => e.seq));
  const events = [...prev.events, ...next.events.filter((e) => !known.has(e.seq))].sort((a, b) => a.seq - b.seq);
  return { ...next, events, last: Math.max(prev.last, next.last) };
}

/** Works without https, unlike crypto.randomUUID. */
export function newTapId(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** Server time minus phone time, taking the server's clock to be read halfway through the call. */
export const clockGap = (serverNow: number, sentAt: number, receivedAt: number) => Math.round(serverNow - (sentAt + receivedAt) / 2);
