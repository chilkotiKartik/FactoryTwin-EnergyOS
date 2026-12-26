import { expect, test, type Page } from "@playwright/test";
import path from "node:path";

const PASSWORD = "energyos-demo";

async function login(page: Page, email: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await Promise.all([page.waitForURL(/\/(dashboard|live\/furnace)$/), page.click("button[type=submit]")]);
}

test.describe.configure({ mode: "serial" });

test("wrong password is refused", async ({ page }) => {
  await page.goto("/login");
  await page.fill("#email", "supervisor@foundry-a.test");
  await page.fill("#password", "not-the-password");
  await page.click("button[type=submit]");
  await expect(page.getByRole("alert").filter({ hasText: "Email or password is incorrect" })).toBeVisible();
  await expect(page).toHaveURL(/\/login/);
});

test("unauthenticated users are sent to login", async ({ page }) => {
  await page.goto("/optimizer");
  await expect(page).toHaveURL(/\/login/);
});

test("supervisor loads the holding-anomaly scenario", async ({ page }) => {
  await login(page, "supervisor@foundry-a.test");
  await expect(page.getByTestId("data-mode")).toHaveText(/simulation/i);
  await expect(page.getByRole("note").filter({ hasText: "Demo with simulated data" })).toBeVisible();
  await page.goto("/demo");
  await page.getByTestId("load-holding-anomaly").click();
  await page.getByTestId("confirm-reset").click();
  await page.waitForURL("**/dashboard", { timeout: 60_000 });
});

test("dashboard and anomaly explain Heat 07", async ({ page }) => {
  await login(page, "analyst@foundry-a.test");
  await page.goto("/dashboard?day=2026-10-20");
  await expect(page.getByRole("heading", { level: 1, name: "Heat 7 waited 45 minutes for its mould" })).toBeVisible();
  await page.goto("/anomalies");
  const row = page.getByTestId("case-H07").first();
  await expect(row).toContainText("High");
  await row.getByRole("link", { name: "Heat 7" }).click();
  await expect(page.getByText(/mould set 7/i).first()).toBeVisible();
});

test("analyst runs the optimiser but cannot approve", async ({ page }) => {
  await login(page, "analyst@foundry-a.test");
  await page.goto("/optimizer");
  await page.getByRole("button", { name: /run optimiser/i }).click();
  await expect(page.getByText(/Recommendation v\d+ ready for review/).first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole("link", { name: /review recommendation/i }).first().click();
  await expect(page.getByRole("heading", { name: /Schedule recommendation v\d+/ })).toBeVisible();
  await expect(page.getByTestId("approve")).toHaveCount(0);
  await expect(page.getByText(/cannot approve or reject/)).toBeVisible();
});

test("sandbox drops old times when inputs change and only exports a labelled feasible draft", async ({ page }) => {
  await login(page, "analyst@foundry-a.test");
  await page.goto("/optimizer");
  const csv = page.getByRole("button", { name: "What-if CSV" });
  const optimum = page.getByRole("button", { name: "Optimum" });
  const shift = page.getByRole("button", { name: "+30m", exact: true });
  await expect(optimum).toBeVisible();
  const download = page.waitForEvent("download");
  await csv.click();
  expect((await download).suggestedFilename()).toContain("NOT-APPROVED");

  await shift.click();
  await expect(page.getByText("+30 min shift")).toBeVisible();
  await page.getByRole("button", { name: /run optimiser/i }).click();
  await expect(page.getByText("Original alignment")).toBeVisible({ timeout: 60_000 });

  for (let i = 0; i < 20; i++) await shift.click();
  await expect(csv).toBeDisabled();
});

test("tariff presets load as assumptions", async ({ page }) => {
  await login(page, "analyst@foundry-a.test");
  await page.goto("/tariffs");
  await page.getByRole("button", { name: /MSEDCL HT-I/ }).click();
  await expect(page.getByLabel("Evidence")).toHaveValue("ASSUMPTION");
  await expect(page.getByLabel(/^Source/)).toHaveValue(/NOT checked/);
});

test("supervisor approves, records the outcome and saves a verification report", async ({ page }) => {
  await login(page, "supervisor@foundry-a.test");
  await page.goto("/recommendations");
  await page.locator("li", { hasText: "Awaiting decision" }).getByRole("link").first().click();
  await page.getByTestId("approve").click();
  await page.getByTestId("confirm-decision").click();
  await expect(page.getByTestId("decision-record")).toContainText("Approved by");
  await page.goto("/verification");
  await page.getByTestId("record-outcome").click();
  await page.waitForURL(/comparison=2026-10-21/, { timeout: 60_000 });
  await expect(page.getByText("SEC change (per tonne)")).toBeVisible();
  await page.getByTestId("save-report").click();
  await page.waitForURL(/\/verification\/ver_/);
  await expect(page.getByText("SIMULATED").first()).toBeVisible();
});

test("CSV import previews errors and stores only valid rows", async ({ page }) => {
  await login(page, "analyst@foundry-a.test");
  await page.goto("/meters");
  const preview = page.getByTestId("csv-preview");
  const sample = path.resolve("public/samples/meter-sample-with-errors.csv");
  // Picked once, straight away: a file chosen before the page is ready must not be lost.
  await page.setInputFiles("#csv-file", sample);
  await expect(preview).toBeVisible();
  // The same file again, as after correcting it, is read again.
  const again = page.waitForRequest((r) => r.method() === "POST" && r.url().includes("/meters"));
  await page.setInputFiles("#csv-file", sample);
  await again;
  await expect(preview).toBeVisible();
  await expect(preview).toContainText("Reject: 5");
  await expect(preview).toContainText("Duplicate in file: 1");
  await page.getByTestId("csv-commit").click();
  await expect(page.locator("tr", { hasText: "meter-sample-with-errors.csv" })).toBeVisible();
});

test("operator sees no approval controls and can open the heat log", async ({ page }) => {
  await login(page, "operator@foundry-a.test");
  await expect(page).toHaveURL(/\/live\/furnace$/);
  await page.goto("/dashboard");
  await expect(page.getByTestId("current-role")).toHaveText(/operator/i);
  await page.goto("/heats");
  await expect(page.getByRole("button", { name: /log heat/i })).toBeVisible();
  await page.goto("/recommendations");
  await page.locator("main li").first().getByRole("link").first().click();
  await expect(page.getByRole("heading", { name: /Schedule recommendation v\d+/ })).toBeVisible();
  await expect(page.getByTestId("approve")).toHaveCount(0);
});

test("phone width has no horizontal page scroll", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await login(page, "supervisor@foundry-a.test");
  for (const p of ["/dashboard", "/optimizer", "/heats"]) {
    await page.goto(p, { waitUntil: "networkidle" });
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(overflow, p).toBeLessThanOrEqual(1);
  }
});

test("owner verifies the audit chain, sees team and alerts, and pages carry a nonce CSP", async ({ page }) => {
  const errors: string[] = [];
  page.on("console", (m) => {
    if (m.type() === "error" && /Content Security Policy/i.test(m.text())) errors.push(m.text());
  });
  await login(page, "owner@foundry-a.test");
  const res = await page.goto("/audit");
  expect(res!.headers()["content-security-policy"]).toMatch(/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
  await page.getByRole("button", { name: "Verify integrity" }).click();
  await expect(page.getByRole("status").filter({ hasText: /verified/ })).toBeVisible();
  await page.goto("/settings");
  await expect(page.getByText("Add a member")).toBeVisible();
  await expect(page.getByLabel("Webhook URL")).toBeVisible();
  await page.goto("/account");
  await expect(page.getByRole("button", { name: "Change password" })).toBeVisible();
  expect(errors).toEqual([]);
});

test("public site has separate overview, platform and architecture pages", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "Don't keep hot metal waiting", level: 1 })).toBeVisible();
  await page.getByRole("navigation", { name: "All pages" }).getByRole("link", { name: "Every part of the app" }).click();
  await expect(page).toHaveURL(/\/platform$/);
  await expect(page.getByRole("heading", { name: /eight modules/i })).toBeVisible();
  await page.getByRole("navigation", { name: "All pages" }).getByRole("link", { name: /architecture/i }).click();
  await expect(page.getByText("/api/v1/summary").first()).toBeVisible();
});

test("dashboard is split into overview, energy and cost pages", async ({ page }) => {
  await login(page, "supervisor@foundry-a.test");
  const places = page.getByRole("navigation", { name: "Places" });
  await places.getByRole("link", { name: "Furnace" }).click();
  await page.getByRole("navigation", { name: "Furnace pages" }).getByRole("link", { name: /energy & heats/i }).click();
  await expect(page).toHaveURL(/\/dashboard\/energy/);
  await expect(page.getByText("Furnace power and heats")).toBeVisible();
  await places.getByRole("link", { name: "Meter and bill" }).click();
  await page.getByRole("navigation", { name: "Meter and bill pages" }).getByRole("link", { name: /cost & savings/i }).click();
  await expect(page).toHaveURL(/\/dashboard\/cost/);
  await expect(page.getByText("Cost by tariff window")).toBeVisible();
});

test("REST API v1 requires a session and returns factory-scoped JSON", async ({ page, request }) => {
  const cat = await request.get("/api/v1");
  expect(cat.ok()).toBeTruthy();
  expect((await cat.json()).endpoints.length).toBeGreaterThan(5);
  const anon = await request.get("/api/v1/summary", { headers: { cookie: "" } });
  expect(anon.status()).toBe(401);
  await login(page, "analyst@foundry-a.test");
  const me = await page.request.get("/api/v1/me");
  expect((await me.json()).data.user.role).toBe("ANALYST");
  const sum = await page.request.get("/api/v1/summary?from=2026-10-20&to=2026-10-20");
  const body = await sum.json();
  expect(body.data.tonnesPoured).toBeCloseTo(6, 1);
  expect(body.meta.factory.simulation).toBe(true);
  const heats = await page.request.get("/api/v1/heats?day=2026-10-20&flagged=1");
  expect((await heats.json()).data.rows.some((h: { heatNo: string }) => h.heatNo === "H07")).toBeTruthy();
  const bad = await page.request.get("/api/v1/summary?from=2026-13-40");
  expect(bad.status()).toBe(400);
});

test("sandbox hides the old recommendation after plan inputs change", async ({ page }) => {
  await login(page, "analyst@foundry-a.test");
  await page.goto("/optimizer");
  await page.getByRole("button", { name: /run optimiser/i }).click();
  const optimum = page.getByRole("button", { name: "Optimum" });
  await expect(optimum).toBeVisible({ timeout: 60_000 });
  await expect(page.getByText("optimal for current inputs")).toBeVisible({ timeout: 60_000 });
  await page.getByLabel("Current practice start HH:MM").fill("06:30");
  await page.getByRole("button", { name: "Save plan inputs" }).click();
  await expect(page.getByText(/its recommended times are not shown here/)).toBeVisible();
  await expect(optimum).toHaveCount(0);
});

test("changing the day moves the furnace chart to that day", async ({ page }) => {
  await login(page, "analyst@foundry-a.test");
  const pen = page.getByTestId("furnace-strip").getByRole("slider", { name: "Time of day" });
  const days = await page.locator("#day-select option").evaluateAll((o) => o.map((x) => (x as HTMLOptionElement).value));
  await page.selectOption("#day-select", days.find((d) => d.endsWith("-10-20"))!);
  await expect(page.getByTestId("day-headline")).toContainText("Heat 7 waited 45 minutes");
  await expect(pen).toHaveAttribute("aria-valuetext", /Heat 7, holding/);
});

test("a form waits for its page to load, so a password never lands in the address bar", async ({ page }) => {
  await login(page, "analyst@foundry-a.test");
  let release = () => {};
  const loaded = new Promise<void>((resolve) => (release = resolve));
  await page.route("**/_next/static/**/*.js", async (r) => {
    await loaded;
    await r.continue();
  });
  await page.goto("/account", { waitUntil: "commit" });
  await expect(page.locator("#current")).toBeVisible();
  await expect(page.locator("#current")).toBeDisabled();
  await expect(page.getByRole("button", { name: "Change password" })).toBeDisabled();
  release();
  await expect(page.locator("#current")).toBeEnabled();
  await page.locator("#current").fill("wrong-password");
  await page.locator("#next").fill("another-one-1");
  await page.locator("#confirm").fill("not-the-same-1");
  await page.getByRole("button", { name: "Change password" }).click();
  await expect(page.getByText("The passwords do not match.")).toBeVisible();
  expect(new URL(page.url()).search).toBe("");
});

test("the machine across a page turns into 3D, and the furnace drawing answers the slider", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await login(page, "analyst@foundry-a.test");
  await page.goto("/heats");
  await expect(page.getByRole("img", { name: /H\d+: power over \d+ minutes/ }).first()).toBeVisible();
  await page.getByRole("button", { name: "Turn it in 3D" }).click();
  await expect(page.getByText(/Drag to turn it|This device cannot show 3D/)).toBeVisible({ timeout: 30_000 });
  await page.goto("/lining");
  const heat = page.getByRole("slider", { name: /Heat number/ });
  await expect(heat).toBeEnabled();
  await heat.fill("0");
  await expect(page.getByText(/^After 0 heats, /)).toBeVisible();
  await page.goto("/meters");
  await page.getByRole("link", { name: /October, .* kWh/ }).first().click();
  await expect(page).toHaveURL(/\/meters\?day=2026-10-/);
  expect(errors).toEqual([]);
});

test("the home page prints its figures even when the 3D view is showing", async ({ page }) => {
  await login(page, "analyst@foundry-a.test");
  await page.goto("/dashboard");
  const figures = page.getByRole("heading", { name: "The day in figures" });
  await page.emulateMedia({ media: "print" });
  await expect(figures).toBeVisible();
  await expect(page.locator(".f-stage")).toBeHidden();
});
