/**
 * Browser tests, one suite at a time. Each run starts its own server on a freshly seeded database
 * (see playwright.config.ts), so what one suite records cannot change what the next one expects.
 *   pnpm test:e2e              every suite
 *   pnpm test:e2e live         suites whose name contains "live"
 */
import { spawnSync } from "node:child_process";
import { readdirSync } from "node:fs";

const [only = ""] = process.argv.slice(2);
const suites = readdirSync("tests/e2e").filter((f) => f.endsWith(".spec.ts") && f.includes(only)).sort();
if (!suites.length) {
  console.error(`No browser suite matches "${only}".`);
  process.exit(1);
}
const failed = suites.filter((f) => {
  console.log(`\n${f}`);
  const name = f.replace(".spec.ts", "");
  // The slash keeps "live.spec.ts" from also matching another suite's name.
  return spawnSync("pnpm", ["exec", "playwright", "test", `e2e/${f}`, `--output=test-results/${name}`], { stdio: "inherit", shell: process.platform === "win32" }).status !== 0;
});
if (failed.length) console.error(`\nFailed: ${failed.join(", ")}`);
process.exit(failed.length ? 1 : 0);
