import { copyFileSync, existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { createClient, type Client, type InStatement } from "@libsql/client";
import { drizzle, type LibSQLDatabase } from "drizzle-orm/libsql";
import * as schema from "./schema";

export type DB = LibSQLDatabase<typeof schema>;

const globalForDb = globalThis as unknown as { __energyosDb?: { client: Client; db: DB; url: string } };

/**
 * DATABASE_URL wins. On Vercel without one, each server instance copies the
 * seed database built at deploy time into /tmp: a public demo whose changes
 * are not durable and reset on cold start. Set DATABASE_URL (plus
 * DATABASE_AUTH_TOKEN for a hosted libSQL/Turso database) for persistence.
 */
export function databaseUrl(): string {
  if (process.env.DATABASE_URL) return process.env.DATABASE_URL;
  if (process.env.VERCEL) return ephemeralCopyOfSeed();
  return "file:./data/energyos.db";
}

export function isEphemeralDemoDb(): boolean {
  return !process.env.DATABASE_URL && !!process.env.VERCEL;
}

/**
 * Key for signing demo sessions, created with the seed database at build time
 * (scripts/db-setup.ts). Null when the instances share one database, or if the
 * build did not create a key.
 */
export function demoSessionKey(): string | null {
  if (!isEphemeralDemoDb()) return null;
  try {
    const key = readFileSync(path.join(process.cwd(), "data", "session.key"), "utf8").trim();
    return key.length >= 32 ? key : null;
  } catch {
    return null;
  }
}

function ephemeralCopyOfSeed(): string {
  const target = "/tmp/energyos.db";
  if (!existsSync(target)) copyFileSync(path.join(process.cwd(), "data", "seed.db"), target);
  return `file:${target}`;
}

const WAIT_MS = 5000;

/**
 * SQLite lets one writer in at a time and the driver fails the second one straight away.
 * Worse, a connection whose BEGIN failed keeps its old view of the data and can never
 * write again. So writers in this process queue here and never meet. Another process,
 * such as a setup script, is covered by the driver's own `timeout`.
 */
function queueWriters(client: Client): Client {
  const { execute, transaction } = client;
  let last: Promise<void> = Promise.resolve();

  /** Resolves with a "done" function once every earlier writer has finished. */
  async function turn(): Promise<() => void> {
    const before = last;
    let done!: () => void;
    last = new Promise<void>((resolve) => (done = resolve));
    let timer: ReturnType<typeof setTimeout> | undefined;
    // A write on the outer connection inside a transaction would wait for itself. Give up instead.
    const tooLong = new Promise<"late">((resolve) => (timer = setTimeout(() => resolve("late"), WAIT_MS)));
    const outcome = await Promise.race([before, tooLong]);
    clearTimeout(timer);
    if (outcome === "late") {
      void before.then(done);
      throw new Error("The database is busy with another change. Try again.");
    }
    return done;
  }

  client.execute = (async (...a: Parameters<Client["execute"]>) => {
    const statement = a[0] as InStatement;
    const sql = typeof statement === "string" ? statement : statement.sql;
    if (/^\s*(select|pragma)\b/i.test(sql)) return execute.apply(client, a);
    const done = await turn();
    try {
      return await execute.apply(client, a);
    } finally {
      done();
    }
  }) as Client["execute"];

  client.transaction = (async (...a: Parameters<Client["transaction"]>) => {
    const done = await turn();
    try {
      const tx = await transaction.apply(client, a);
      const { commit, rollback, close } = tx;
      tx.commit = () => commit.call(tx).finally(done);
      tx.rollback = () => rollback.call(tx).finally(done);
      tx.close = () => {
        try {
          close.call(tx);
        } finally {
          done();
        }
      };
      return tx;
    } catch (e) {
      done();
      throw e;
    }
  }) as Client["transaction"];
  return client;
}

export function createDb(url: string): { client: Client; db: DB } {
  const local = url.startsWith("file:");
  const client = createClient({ url, authToken: process.env.DATABASE_AUTH_TOKEN || undefined, ...(local ? { timeout: WAIT_MS } : {}) });
  if (local) queueWriters(client);
  return { client, db: drizzle(client, { schema }) };
}

/** Process-wide connection (reused across hot reloads in development). */
export function getDb(): DB {
  const url = databaseUrl();
  if (!globalForDb.__energyosDb || globalForDb.__energyosDb.url !== url) {
    const { client, db } = createDb(url);
    globalForDb.__energyosDb = { client, db, url };
    void client.execute("PRAGMA foreign_keys = ON");
  }
  return globalForDb.__energyosDb.db;
}

/** The process-wide connection if it is already open; never opens one. */
export function existingDb(): DB | null {
  return globalForDb.__energyosDb?.db ?? null;
}

export function getClient(): Client {
  getDb();
  return globalForDb.__energyosDb!.client;
}
