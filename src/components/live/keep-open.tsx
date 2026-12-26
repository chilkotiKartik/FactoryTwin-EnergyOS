"use client";

import { useEffect } from "react";

/** Lets the live pages open again without signal. Browsers allow this on https and localhost only. */
export function KeepOpen() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker
      .register("/live-sw.js", { scope: "/live" })
      .then(() => navigator.serviceWorker.ready)
      .then((reg) => {
        const files = performance
          .getEntriesByType("resource")
          .map((e) => new URL(e.name))
          .filter((u) => u.origin === location.origin && u.pathname.startsWith("/_next/static/"))
          .map((u) => u.pathname + u.search);
        reg.active?.postMessage({ shell: location.pathname, files: [...new Set(files)] });
      })
      .catch((e) => console.warn("[live] this page cannot be kept for offline use", e));
  }, []);
  return null;
}
