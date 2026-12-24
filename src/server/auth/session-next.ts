import "server-only";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { cache } from "react";
import { eq } from "drizzle-orm";
import { demoSessionKey, getDb } from "@/db/client";
import { sessions } from "@/db/schema";
import { resolveActor, sessionFromToken, SESSION_TTL_MS, type Actor } from "../context";
import { hashToken, newToken } from "./password";
import { SignedSessions } from "./signed-session";

export const SESSION_COOKIE = "energyos_session";

const globalForSessions = globalThis as unknown as { __energyosSignedSessions?: SignedSessions | null };

/** Signed sessions on the public Vercel demo, else null. One per process, like the database connection. */
function signedSessions(): SignedSessions | null {
  if (globalForSessions.__energyosSignedSessions === undefined) {
    const key = demoSessionKey();
    globalForSessions.__energyosSignedSessions = key ? new SignedSessions(key) : null;
  }
  return globalForSessions.__energyosSignedSessions;
}

function cookieOptions(expiresAt = Date.now() + SESSION_TTL_MS) {
  return {
    httpOnly: true,
    sameSite: "lax" as const,
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: Math.max(0, Math.floor((expiresAt - Date.now()) / 1000)),
  };
}

export async function startSession(userId: string) {
  const db = getDb();
  const signed = signedSessions();
  if (signed) {
    (await cookies()).set(SESSION_COOKIE, await signed.start(db, userId), cookieOptions());
    return;
  }
  const token = newToken();
  await db.insert(sessions).values({ id: hashToken(token), userId, expiresAt: Date.now() + SESSION_TTL_MS });
  (await cookies()).set(SESSION_COOKIE, token, cookieOptions());
}

export async function endSession() {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (token) {
    const signed = signedSessions();
    if (signed) await signed.end(getDb(), token);
    else await getDb().delete(sessions).where(eq(sessions.id, hashToken(token)));
  }
  jar.delete(SESSION_COOKIE);
}

/** The signed-in actor for this request, or null. Memoised per request. */
export const currentActor = cache(async (): Promise<Actor | null> => {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const db = getDb();
  const signed = signedSessions();
  const s = signed ? await signed.find(db, token) : await sessionFromToken(db, token);
  if (!s) return null;
  try {
    return await resolveActor(db, s.user.id, s.session.activeFactoryId);
  } catch {
    return null;
  }
});

export async function requireActor(): Promise<Actor> {
  const a = await currentActor();
  if (!a) redirect("/login");
  return a;
}

/** Hash (database id) of this request's session, or null. */
export async function currentSessionId(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? hashToken(token) : null;
}

export async function setActiveFactory(factoryId: string) {
  const jar = await cookies();
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return;
  const signed = signedSessions();
  if (signed) {
    // The chosen factory travels in the token, so other instances see it too.
    const s = await signed.find(getDb(), token);
    const next = s && (await signed.switchFactory(getDb(), token, factoryId));
    if (next) jar.set(SESSION_COOKIE, next, cookieOptions(s.session.expiresAt));
    return;
  }
  await getDb().update(sessions).set({ activeFactoryId: factoryId }).where(eq(sessions.id, hashToken(token)));
}
