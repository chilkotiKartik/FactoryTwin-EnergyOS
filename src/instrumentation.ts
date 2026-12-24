/** Runs once when the Node.js server starts: check configuration and start background jobs. */
export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { checkEnv } = await import("./server/env");
  const { warnings } = checkEnv();
  for (const w of warnings) console.warn(`[energyos] ${w}`);
  // Serverless demo hosting (e.g. Vercel): the filesystem is ephemeral, so each
  // new server instance migrates and seeds its own SQLite file (synthetic demo
  // data only). Off unless ENERGYOS_DEMO_BOOTSTRAP=true.
  if (process.env.ENERGYOS_DEMO_BOOTSTRAP === "true") {
    const { databaseUrl } = await import("./db/client");
    const { runMigrations } = await import("./db/migrate");
    const { seedAll } = await import("./server/bootstrap");
    const url = databaseUrl();
    const t0 = Date.now();
    const { db, client } = await runMigrations(url);
    const res = await seedAll(db, { demoPassword: process.env.DEMO_PASSWORD ?? "energyos-demo", seedDemoUsers: (process.env.SEED_DEMO_USERS ?? "true") !== "false" });
    client.close();
    console.log(`[energyos] demo bootstrap: ${res.created ? "seeded" : "already present"} in ${Date.now() - t0} ms (${url})`);
  }
  if (process.env.ENERGYOS_JOBS === "false") return;
  const { startBackgroundJobs } = await import("./server/services/jobs");
  startBackgroundJobs();
}
