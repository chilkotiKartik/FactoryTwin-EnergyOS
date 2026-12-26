import { expect, test, type Browser, type Page } from "@playwright/test";

const PASSWORD = "energyos-demo";

async function signIn(browser: Browser, email: string, next = "") {
  const page = await (await browser.newContext({ viewport: { width: 393, height: 852 } })).newPage();
  await page.goto(`/login${next ? `?next=${next}` : ""}`);
  await page.fill("#email", email);
  await page.fill("#password", PASSWORD);
  await Promise.all([page.waitForURL((u) => u.pathname !== "/login"), page.getByRole("button", { name: "Sign in", exact: true }).click()]);
  return page;
}
const beat = (page: Page) => page.waitForTimeout(600);

test("three phones run one shift, through a lost signal, to a closed day", async ({ browser }) => {
  test.setTimeout(240_000);
  const owner = "owner@foundry-b.test";
  const furnace = await signIn(browser, owner, "/live/furnace");
  await expect(furnace).toHaveURL(/\/live\/furnace$/);
  await furnace.getByRole("link", { name: "Make today’s plan" }).click();
  await furnace.getByLabel("Heats", { exact: true }).fill("2");
  await furnace.getByLabel("Charge per heat (kg)").fill("500");
  await furnace.getByLabel("Order code").fill("PO-9");
  await furnace.getByLabel("Grade").fill("FG260");
  await furnace.getByRole("button", { name: "Create plan" }).click();
  await expect(furnace.getByTestId("live-result")).toContainText("The result appears here");

  await furnace.goto("/live/furnace");
  const moulding = await signIn(browser, owner, "/live/moulding");
  const supervisor = await signIn(browser, owner, "/live/supervisor");
  await expect(furnace.getByRole("button", { name: "Start heat 1" })).toBeVisible();
  await expect(furnace.getByText("These times are not an approved plan.")).toBeVisible();

  // A late mould, moved by the supervisor, reaches the furnace.
  await moulding.getByRole("button", { name: "It will be late" }).click();
  await moulding.getByRole("button", { name: /45 min/ }).click();
  await expect(furnace.getByText("Waiting for the supervisor")).toBeVisible({ timeout: 10_000 });
  const move = supervisor.getByRole("button", { name: /^Move to/ });
  const time = (await move.innerText()).match(/\d\d:\d\d/)![0];
  await move.click();
  await expect(furnace.locator(".head .big")).toContainText(time, { timeout: 10_000 });
  await furnace.getByRole("button", { name: "Start now anyway" }).click();
  await expect(moulding.locator(".belt")).toBeVisible();
  await expect(supervisor.locator(".head .big")).toHaveText("Heat 1 is melting", { timeout: 10_000 });

  // The signal drops. The furnace carries on and the others are told.
  await furnace.waitForTimeout(1500);
  await furnace.evaluate(() => navigator.serviceWorker.ready);
  await furnace.waitForFunction(async () => (await caches.open("live-1").then((c) => c.keys())).some((r) => r.url.endsWith("/live/furnace")));
  await expect(furnace.locator(".head .big")).toContainText("Ready at");
  // The rules refuse a pour in the very minute the heat started.
  await furnace.waitForTimeout(60_000 - (Date.now() % 60_000) + 500);
  await furnace.context().setOffline(true);
  // A reload can let one request out before the browser applies "offline" to the new page.
  await furnace.context().route("**/api/**", (r) => r.abort("internetdisconnected"));
  // A request already under way can still get through, so tap only once nothing does.
  await expect.poll(() => furnace.evaluate(() => fetch("/api/health", { cache: "no-store" }).then(() => "through", () => "lost"))).toBe("lost");
  const tappedAt = Date.now();
  await furnace.getByRole("button", { name: "Heat 1 is poured" }).click();
  await expect(furnace.locator(".moment")).toBeVisible();
  await expect(furnace.getByRole("button", { name: "Start heat 2" })).toBeVisible();
  await furnace.reload();
  await expect(furnace.getByRole("button", { name: "Start heat 2" })).toBeVisible();
  await expect(furnace.getByText(/No signal/).first()).toBeVisible();
  await expect(supervisor.getByText(/No signal from the furnace phone since/)).toBeVisible({ timeout: 90_000 });
  await expect(supervisor.locator(".head .big")).toHaveText("Heat 1 is melting");

  // Back online: it arrives once, with the time it was made.
  await furnace.context().unroute("**/api/**");
  await furnace.context().setOffline(false);
  await expect(supervisor.locator(".head .k")).toHaveText("1 of 2 poured", { timeout: 20_000 });
  await furnace.reload();
  await expect(furnace.getByRole("button", { name: "Start heat 2" })).toBeVisible();
  const state = await supervisor.evaluate(() => fetch("/api/live?after=0").then((r) => r.json()));
  const pours = state.events.filter((e: { kind: string }) => e.kind === "POUR");
  expect(pours).toHaveLength(1);
  expect(pours[0].atMin).toBe(Math.floor((tappedAt - state.plan.dayStart) / 60_000));

  // The rest is left out, the day is closed, and the office sees the result.
  await supervisor.getByRole("button", { name: "Leave heat 2 out" }).click();
  await beat(supervisor);
  await supervisor.getByRole("button", { name: "Yes, leave it out" }).click();
  await beat(supervisor);
  await supervisor.getByRole("button", { name: "Close the day" }).click();
  await beat(supervisor);
  await supervisor.getByRole("button", { name: "Yes, close it" }).click();
  await expect(supervisor.getByText("1 of 2 poured, 1 left out")).toBeVisible();
  await expect(furnace.getByText("The day is closed")).toBeVisible({ timeout: 15_000 });
  await supervisor.goto("/optimizer");
  await expect(supervisor.getByTestId("live-result")).toContainText("1 of 2 poured, 1 left out");
  await expect(supervisor.getByTestId("live-result")).toContainText("From taps, not fully metered");
  await supervisor.getByRole("link", { name: "New plan" }).click();
  await expect(supervisor.getByRole("button", { name: "Create plan" })).toBeVisible();
});

test("each crew lands on its own screen and cannot use the others", async ({ browser }) => {
  const operator = await signIn(browser, "operator@foundry-a.test");
  await expect(operator).toHaveURL(/\/live\/furnace$/);
  await expect(operator.getByText("There is no plan for today")).toBeVisible();
  await operator.getByRole("link", { name: "Try the practice shift" }).click();
  await expect(operator.getByText("Practice. Nothing here is saved.")).toBeVisible();

  const moulder = await signIn(browser, "moulding@foundry-a.test");
  await expect(moulder).toHaveURL(/\/live\/moulding$/);
  await expect(moulder.getByRole("button", { name: /^Start/ })).toHaveCount(0);
  await moulder.goto("/live/furnace");
  await expect(moulder).toHaveURL(/\/live\/moulding$/);

  // The page itself, which a phone may keep, names nobody and holds no plan.
  const html = await (await moulder.request.get("/live/moulding")).text();
  expect(html).not.toMatch(/Kiran|foundry-a|Foundry A/);
});

test("the sign-in page forgets the last person's day but keeps their unsent taps", async ({ page }) => {
  await page.goto("/login");
  await page.evaluate(() => {
    localStorage.setItem("live.day.1", "{}");
    localStorage.setItem("live.unsent.1", "[1]");
  });
  await page.reload();
  await expect.poll(() => page.evaluate(() => [localStorage.getItem("live.day.1"), localStorage.getItem("live.unsent.1")])).toEqual([null, "[1]"]);
});

test("a tap made for another factory is kept and named, never saved here", async ({ browser }) => {
  const page = await signIn(browser, "owner@foundry-b.test", "/live/furnace");
  const me = await page.evaluate(async () => (await (await fetch("/api/live")).json()).me);
  const tap = { id: "e2e-elsewhere-1", heatId: "h", kind: "START", at: Date.now(), value: null, undoes: null, source: "TAP" };
  const post = (factory: string) =>
    page.evaluate(async (body) => (await fetch("/api/live", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) })).status, { planId: "x", screen: null, after: 0, as: me.id, factory, taps: [tap] });
  expect(await post("another")).toBe(409);
  expect(await post(me.factory.id)).toBe(404);
  await page.evaluate((u) => localStorage.setItem("live.unsent.1", JSON.stringify([u])), { userId: me.id, userName: me.name, factoryId: "another", factoryName: "North Works", planId: "x", tap });
  await page.reload();
  await expect(page.getByText("1 tap is for North Works.")).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("live.unsent.1")!).length)).toBe(1);
});

test("sign-in only returns to the live pages", async ({ browser }) => {
  const page = await signIn(browser, "supervisor@foundry-a.test", encodeURIComponent("https://example.com/live"));
  await expect(page).toHaveURL(/\/dashboard$/);
});
