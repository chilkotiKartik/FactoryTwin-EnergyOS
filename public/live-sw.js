// Reopens the live shift pages without signal. Keeps page shells and app code only.
// The shells hold no plant data, and /api is never stored.
const CACHE = "live-1";
const SHELL = /^\/live(\/(furnace|moulding|supervisor|practice))?\/?$/;
const MAX_FILES = 200;

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => {
  e.waitUntil(
    (async () => {
      for (const name of await caches.keys()) if (name.startsWith("live-") && name !== CACHE) await caches.delete(name);
      await self.clients.claim();
    })(),
  );
});

const good = (res) => res.ok && !res.redirected && res.type === "basic";

async function page(req) {
  const cache = await caches.open(CACHE);
  const key = new URL(req.url).pathname;
  try {
    const res = await fetch(req);
    if (good(res)) await cache.put(key, res.clone());
    return res;
  } catch (e) {
    const kept = await cache.match(key);
    if (kept) return kept;
    throw e;
  }
}

async function file(req) {
  const cache = await caches.open(CACHE);
  const kept = await cache.match(req);
  if (kept) return kept;
  const res = await fetch(req);
  if (good(res)) await cache.put(req, res.clone());
  return res;
}

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== self.location.origin) return;
  if (e.request.mode === "navigate" && SHELL.test(url.pathname)) e.respondWith(page(e.request));
  else if (url.pathname.startsWith("/_next/static/")) e.respondWith(file(e.request));
});

// The first visit loads its files before this worker exists, so the page lists them.
self.addEventListener("message", (e) => {
  const files = (e.data?.files ?? []).filter((f) => typeof f === "string" && f.startsWith("/_next/static/"));
  const shell = typeof e.data?.shell === "string" && SHELL.test(e.data.shell) ? e.data.shell : null;
  e.waitUntil(
    (async () => {
      const cache = await caches.open(CACHE);
      if (shell) await fetch(shell).then((res) => (good(res) ? cache.put(shell, res) : null)).catch(() => {});
      await Promise.all(files.map((f) => file(new Request(f)).catch(() => {})));
      const kept = (await cache.keys()).filter((r) => new URL(r.url).pathname.startsWith("/_next/static/"));
      for (const old of kept.slice(0, Math.max(0, kept.length - MAX_FILES))) await cache.delete(old);
      e.source?.postMessage({ kept: true });
    })(),
  );
});
