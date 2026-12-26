"use client";

import { useState, useSyncExternalStore } from "react";
import { LiveClient, NOTHING, type Live, type LiveActions } from "@/lib/live-client";
import type { Screen } from "@/lib/live-state";
import type { Box } from "@/lib/live-store";

/** Reading `localStorage` itself can throw when the browser blocks it. */
export const phoneBox: Box = {
  getItem: (k) => window.localStorage.getItem(k),
  setItem: (k, v) => window.localStorage.setItem(k, v),
  removeItem: (k) => window.localStorage.removeItem(k),
};

export function useLive(screen: Screen): Live & { actions: LiveActions } {
  const [client] = useState(() => new LiveClient(screen, { box: phoneBox, fetch: (u, i) => fetch(u, i), now: Date.now, online: () => navigator.onLine }));
  const live = useSyncExternalStore(client.subscribe, client.snapshot, () => NOTHING);
  return { ...live, actions: client };
}
