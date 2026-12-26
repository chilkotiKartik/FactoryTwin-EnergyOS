# Deployment

EnergyOS is a standard Next.js Node server with a SQLite file. It needs a persistent disk, so use a VM, container host or PaaS with a volume (serverless platforms with an ephemeral filesystem are not suitable unless `DATABASE_URL` points to a hosted libSQL/Turso database).

## Vercel (public demo)

The `vercel-build` script migrates and seeds `data/seed.db` at deploy time and ships it with the server bundle. With no `DATABASE_URL` set, each server instance copies that file to `/tmp` on cold start. This is a **demo instance**: changes are not durable, reset whenever an instance restarts, and are not shared between instances (two pages can show different data if different instances answer). The banner says "public demo: changes reset".

Project environment variables: `COOKIE_SECURE="true"`, `SEED_DEMO_USERS="true"` and a non-default `DEMO_PASSWORD` (the start-up check refuses the published default over HTTPS). The password is read at build time for seeding and shown on the login page, so redeploy after changing it.

Demo sign-ins work on every instance: the session cookie is signed with a random key that `vercel-build` creates in `data/session.key` and ships with the server bundle only. Each new deployment gets a new key, so everyone signs in again. Signing out clears the cookie, but because instances share no data, a copied cookie could still work on another instance until it expires (12 hours at most). With `DATABASE_URL` set, the app uses ordinary database sessions instead.

Self-service sign-up (`/register`) is on unless `ALLOW_REGISTRATION="false"`. On Vercel the database is a per-instance copy in `/tmp`, so sandbox accounts created there exist only on the instance that created them and disappear when it is recycled; the sign-up page says so.

For persistence, create a hosted libSQL database (for example Turso), run `pnpm db:setup` against it once, and set `DATABASE_URL="libsql://…"` and `DATABASE_AUTH_TOKEN` in the Vercel project. No code change is needed.

`vercel.json` runs the server in Mumbai (`bom1`), near the foundries. Every page asks the database several times, so create the hosted database in the same region, or change `regions` to match it.

## Single server

```bash
pnpm install --frozen-lockfile
cp .env.example .env
# edit .env: DATABASE_URL to a path on the persistent volume,
# SEED_DEMO_USERS="false" for anything beyond a demo, COOKIE_SECURE="true" behind HTTPS
pnpm db:setup
pnpm build
pnpm start            # listens on :3000; put it behind a TLS reverse proxy (nginx, Caddy)
```

With `SEED_DEMO_USERS="false"` no logins are created; create the first owner account directly in the database or re-enable demo seeding on a private instance.

## Container

A `Dockerfile` is included. It runs as a non-root user, stores the database on the `/data` volume and has a health check.

```bash
docker build -t energyos .
docker volume create energyos
docker run --rm -v energyos:/data energyos pnpm db:setup     # migrations, once per release
docker run -d -p 3000:3000 -v energyos:/data energyos
```

Background analysis after meter ingest runs inside the server process, so run a single instance (or move the job to a shared queue first).

## Phones on the shop floor (live shift)

- Serve the app over HTTPS. Browsers only let a page open again without signal on HTTPS (or `localhost`). Without it, a phone still keeps unsent taps while the page stays open.
- Use one permanent database for all phones: the SQLite file on a single server, or a hosted libSQL database. The public Vercel demo has no shared database, so `/live` offers only the practice shift there.
- Give each person their own sign-in: Operator for the furnace, Moulding for the mould line, Supervisor for decisions. Open the page once with signal before relying on it without.
- Set each phone's clock to automatic. Taps keep the time they were made.

## Operations

- Health check: `GET /api/health`.
- Backups: copy the SQLite file (with `-wal`) while the app is stopped, or use `sqlite3 energyos.db ".backup backup.db"`.
- Schema changes: edit `src/db/schema.ts`, run `pnpm db:generate`, commit the migration; `pnpm db:setup` applies it.
- Meter connection: Factory settings → issue an ingest token → configure the gateway to `POST /api/ingest`. The endpoint only receives data.

## Serverless demo (Vercel)

For a public demo of the synthetic factory only. Each server instance creates and seeds its own SQLite file in `/tmp` on start, so data entered during a demo can reset when the platform starts a new instance. Use a VM or container with a volume (above) for anything real.

Environment variables:

```
DATABASE_URL=file:/tmp/energyos.db
ENERGYOS_DEMO_BOOTSTRAP=true   # migrate + seed on every cold start
ENERGYOS_JOBS=false            # no background timers on serverless
COOKIE_SECURE=true
DEMO_PASSWORD=<private value>  # required: the app refuses the default password over HTTPS
```

The sign-in page lists the demo accounts and this password, so use a value meant to be shared.
