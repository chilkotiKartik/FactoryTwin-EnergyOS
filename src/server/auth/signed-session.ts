import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { eq } from "drizzle-orm";
import type { DB } from "@/db/client";
import { sessions, users } from "@/db/schema";
import { sessionFromToken, SESSION_TTL_MS } from "../context";
import { hashToken } from "./password";

/**
 * Sessions for the public Vercel demo, where every server instance has its own
 * copy of the database. A session row written by one instance is unknown to the
 * others, so here the cookie itself says who is signed in, protected by an HMAC.
 * An instance that has not seen the token checks the signature and then stores
 * the session in its own database, so everything else works as usual.
 *
 * Signing out, a password reset or disabling an account ends the session on the
 * instance that handled it. Other instances cannot know, so a copied cookie
 * could work there until it expires. Deployments with one shared database do
 * not use this: they keep random tokens that only the database can resolve.
 */
const PREFIX = "s1";

export interface SignedSession {
  userId: string;
  factoryId: string | null;
  expiresAt: number;
}

function sign(body: string, key: string): Buffer {
  return createHmac("sha256", key).update(body).digest();
}

export function createSignedToken(s: SignedSession, key: string): string {
  const payload = JSON.stringify([s.userId, s.factoryId, s.expiresAt, randomBytes(12).toString("base64url")]);
  const body = `${PREFIX}.${Buffer.from(payload).toString("base64url")}`;
  return `${body}.${sign(body, key).toString("base64url")}`;
}

/** The session in a token with a valid signature that has not expired, or null. */
export function readSignedToken(token: string | undefined | null, key: string): SignedSession | null {
  if (!token || token.length > 512) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== PREFIX) return null;
  const expected = sign(`${parts[0]}.${parts[1]}`, key);
  const given = Buffer.from(parts[2], "base64url");
  if (given.length !== expected.length || !timingSafeEqual(given, expected)) return null;
  try {
    const [userId, factoryId, expiresAt] = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as [string, string | null, number];
    // The lifetime is capped as well, so a token can never outlive a normal session.
    if (typeof expiresAt !== "number" || expiresAt <= Date.now() || expiresAt > Date.now() + SESSION_TTL_MS + 60_000) return null;
    return { userId, factoryId, expiresAt };
  } catch {
    return null;
  }
}

/** One server instance's view of signed sessions. */
export class SignedSessions {
  /** Tokens this instance has stored or ended, by hash. A known token without a row was ended here. */
  private known = new Map<string, number>();

  constructor(private readonly key: string) {}

  private remember(token: string, expiresAt: number) {
    if (this.known.size > 10_000) for (const [k, exp] of this.known) if (exp < Date.now()) this.known.delete(k);
    this.known.set(hashToken(token), expiresAt);
  }

  private async store(db: DB, token: string, s: SignedSession) {
    await db
      .insert(sessions)
      .values({ id: hashToken(token), userId: s.userId, activeFactoryId: s.factoryId, expiresAt: s.expiresAt })
      .onConflictDoNothing();
    this.remember(token, s.expiresAt);
  }

  async start(db: DB, userId: string, factoryId: string | null = null, expiresAt = Date.now() + SESSION_TTL_MS): Promise<string> {
    const s = { userId, factoryId, expiresAt };
    const token = createSignedToken(s, this.key);
    await this.store(db, token, s);
    return token;
  }

  async find(db: DB, token: string | undefined | null) {
    const row = await sessionFromToken(db, token);
    if (row || !token) return row;
    const s = readSignedToken(token, this.key);
    if (!s) return null;
    if (!this.known.has(hashToken(token))) {
      // An account registered on another instance does not exist here.
      const user = await db.query.users.findFirst({ where: eq(users.id, s.userId) });
      if (!user || user.disabled) return null;
      await this.store(db, token, s);
    }
    // For a known token this finds the row if a parallel request has just stored it.
    return sessionFromToken(db, token);
  }

  async end(db: DB, token: string) {
    await db.delete(sessions).where(eq(sessions.id, hashToken(token)));
    const s = readSignedToken(token, this.key);
    if (s) this.remember(token, s.expiresAt);
  }

  /** A replacement token for another factory, with the same expiry. The caller checks membership. */
  async switchFactory(db: DB, token: string, factoryId: string): Promise<string | null> {
    const found = await this.find(db, token);
    if (!found) return null;
    const next = await this.start(db, found.user.id, factoryId, found.session.expiresAt);
    await this.end(db, token);
    return next;
  }
}
