import "server-only";
import { NextResponse } from "next/server";
import { currentActor } from "@/server/auth/session-next";
import { AppError } from "@/server/errors";
import type { Actor } from "@/server/context";

const STATUS: Record<string, number> = { UNAUTHENTICATED: 401, FORBIDDEN: 403, VALIDATION: 400, NOT_FOUND: 404, CONFLICT: 409 };

/**
 * Shared wrapper for the read-only REST API (v1). Authenticates with the same
 * session cookie as the web app, scopes everything to the active factory via
 * the Actor (the tenant boundary), and maps domain errors to HTTP codes.
 */
export async function v1<T>(fn: (actor: Actor, url: URL) => Promise<T>, req: Request) {
  const actor = await currentActor();
  if (!actor) return NextResponse.json({ error: { code: "UNAUTHENTICATED", message: "Sign in first (session cookie)." } }, { status: 401 });
  try {
    const data = await fn(actor, new URL(req.url));
    return NextResponse.json(
      { data, meta: { apiVersion: "v1", factory: { id: actor.factory.id, name: actor.factory.name, simulation: actor.factory.isSimulation }, generatedAt: new Date().toISOString() } },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (e) {
    if (e instanceof AppError) return NextResponse.json({ error: { code: e.code, message: e.message } }, { status: STATUS[e.code] ?? 400 });
    console.error("[energyos] api v1 error", e);
    return NextResponse.json({ error: { code: "INTERNAL", message: "Internal error." } }, { status: 500 });
  }
}

export function intParam(url: URL, key: string, def: number) {
  const v = Number(url.searchParams.get(key));
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : def;
}

/** Endpoint catalogue: served at GET /api/v1 and rendered on the public API page. */
export const API_V1 = [
  { method: "GET", path: "/api/v1", summary: "This catalogue.", params: "" },
  { method: "GET", path: "/api/v1/me", summary: "Signed-in user, role, active factory and permissions.", params: "" },
  { method: "GET", path: "/api/v1/summary", summary: "Energy, tonnes, SEC, cost, holding, data quality and emissions for a period.", params: "from, to (YYYY-MM-DD; default: selected day)" },
  { method: "GET", path: "/api/v1/series", summary: "Daily kWh, tonnes, SEC and holding minutes.", params: "from, to (default: last 30 days)" },
  { method: "GET", path: "/api/v1/heats", summary: "Heat log with energy, variance and anomaly flag. Paginated.", params: "day, q, flagged=1, page, pageSize" },
  { method: "GET", path: "/api/v1/heats/:id", summary: "One heat with its trace analysis and explainable findings.", params: "" },
  { method: "GET", path: "/api/v1/anomalies", summary: "Flagged heats with explanation, evidence level and status.", params: "status=OPEN|ACKNOWLEDGED|RESOLVED" },
  { method: "GET", path: "/api/v1/recommendations", summary: "Schedule recommendations with status and decision record.", params: "" },
  { method: "POST", path: "/api/ingest", summary: "Meter data intake (Bearer meter token, JSON readings).", params: "body: { meterId, readings[] }" },
  { method: "GET", path: "/api/export/:kind", summary: "CSV export (heats, readings, …) for the active factory.", params: "from, to" },
  { method: "GET", path: "/api/health", summary: "Liveness and database check.", params: "" },
] as const;
