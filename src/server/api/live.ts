import "server-only";
import { NextResponse } from "next/server";
import { currentActor } from "@/server/auth/session-next";
import type { Actor } from "@/server/context";
import { AppError } from "@/server/errors";

const STATUS: Partial<Record<AppError["code"], number>> = { UNAUTHENTICATED: 401, FORBIDDEN: 403, VALIDATION: 400, NOT_FOUND: 404, CONFLICT: 409 };
const headers = { "cache-control": "no-store" };
const fail = (status: number, code: string, message: string) => NextResponse.json({ error: { code, message } }, { status, headers });

/** Shared by the live shift routes: who is asking, same-site JSON only for writes, errors as plain sentences. */
export async function liveJson<T>(req: Request, fn: (actor: Actor, body: unknown) => Promise<T>) {
  const write = req.method !== "GET";
  if (write && req.headers.get("sec-fetch-site") === "cross-site") return fail(403, "FORBIDDEN", "This has to come from the app itself.");
  const actor = await currentActor();
  if (!actor) return fail(401, "UNAUTHENTICATED", "Sign in first.");
  if (actor.mustChangePassword) return fail(403, "FORBIDDEN", "Set your own password first.");
  let body: unknown = null;
  if (write) {
    if (!req.headers.get("content-type")?.startsWith("application/json")) return fail(400, "VALIDATION", "Send JSON.");
    try {
      body = await req.json();
    } catch {
      return fail(400, "VALIDATION", "Send JSON.");
    }
  }
  try {
    return NextResponse.json(await fn(actor, body), { headers });
  } catch (e) {
    if (e instanceof AppError) return fail(STATUS[e.code] ?? 400, e.code, e.message);
    console.error("[energyos] live error", e);
    return fail(500, "INTERNAL", "The server had a problem. Nothing is lost; try again.");
  }
}
