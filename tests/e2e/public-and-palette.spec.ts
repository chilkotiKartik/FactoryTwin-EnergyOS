import { expect, test } from "@playwright/test";

test.describe.configure({ mode: "serial" });

test("landing simulator recomputes and shows infeasibility honestly", async ({ page }) => {
  await page.goto("/");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  const sim = page.getByTestId("shift-simulator");
  await expect(sim.getByText(/Simulated · deck assumptions/)).toBeVisible();
  const cost = sim.getByTestId("sim-cost");
  const before = await cost.textContent();
  await sim.getByLabel("Solar-hours discount").fill("0.4");
  await expect(cost).not.toHaveText(before ?? "");
  await sim.getByLabel("Dispatch cut-off").fill(String(15 * 60));
  await expect(sim.getByTestId("sim-infeasible")).toBeVisible();
  await sim.getByRole("button", { name: "Reset" }).click();
  await expect(cost).toHaveText(before ?? "");
});

test("how it works loads", async ({ page }) => {
  await page.goto("/how-it-works");
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await expect(page.locator("text=NaN")).toHaveCount(0);
});

test("sign-up creates a private sandbox and the palette navigates", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/register");
  await page.fill("#name", "Test Visitor");
  await page.fill("#email", `visitor-${Date.now()}@example.test`);
  await page.fill("#password", "a-long-test-password");
  await page.fill("#factoryName", "E2E Castings");
  await Promise.all([page.waitForURL("**/dashboard**", { timeout: 60_000 }), page.click("button[type=submit]")]);
  await expect(page.getByText("Your sandbox factory is ready")).toBeVisible();
  await expect(page.locator("#factory-select")).toContainText("E2E Castings (synthetic sandbox)");
  await expect(page.getByTestId("data-mode")).toHaveText(/simulation/i);

  await page.keyboard.press("Control+k");
  const palette = page.getByTestId("command-palette");
  await expect(palette).toBeVisible();
  await page.keyboard.type("tariff");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/tariffs");
  await expect(palette).toBeHidden();

  // A sandbox owner can open heats from the palette, too.
  await page.getByRole("button", { name: "Open command palette" }).click();
  await page.keyboard.type("H07");
  await page.keyboard.press("Enter");
  await page.waitForURL("**/heats/**");
});

test("duplicate sign-up does not reveal the account", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/register");
  await page.fill("#name", "Someone");
  await page.fill("#email", "supervisor@foundry-a.test");
  await page.fill("#password", "a-long-test-password");
  await page.fill("#factoryName", "Copy Castings");
  await page.click("button[type=submit]");
  await expect(page.getByText(/couldn't create an account with that email/)).toBeVisible();
  await expect(page).toHaveURL(/\/register/);
});

test("energy window inspector measures a dragged range", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.fill("#email", "supervisor@foundry-a.test");
  await page.fill("#password", "energyos-demo");
  await Promise.all([page.waitForURL("**/dashboard"), page.click("button[type=submit]")]);
  await page.goto("/dashboard/energy");
  const svg = page.getByTestId("energy-timeline").first();
  await svg.scrollIntoViewIfNeeded();
  const box = (await svg.boundingBox())!;
  const y = box.y + box.height * 0.3;
  await page.mouse.move(box.x + box.width * 0.3, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, y, { steps: 6 });
  await page.mouse.up();
  const stats = page.getByTestId("window-stats");
  await expect(stats).toBeVisible();
  await expect(stats).toContainText("kWh");
  await expect(stats).not.toContainText("NaN");
  await page.keyboard.press("Escape");
  await expect(stats).toBeHidden();
});

test("animations stop under reduced motion and figures settle on real values", async ({ browser }) => {
  const ctx = await browser.newContext({ reducedMotion: "reduce" });
  const page = await ctx.newPage();
  await page.goto("/");
  const endless = await page.evaluate(() => document.getAnimations().filter((a) => a.effect?.getComputedTiming().iterations === Infinity).length);
  expect(endless).toBe(0);
  await expect(page.getByText("−3.4%").first()).toBeVisible();
  await ctx.close();
});

test("one-click demo role signs in", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/login");
  await Promise.all([page.waitForURL("**/live/furnace"), page.getByRole("button", { name: /Sign in as .*Operator/ }).click()]);
  await page.goto("/dashboard");
  await expect(page.getByTestId("day-headline")).toBeVisible();
});

test("sign out from the account menu, then sign in as a different role", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/login");
  await Promise.all([page.waitForURL("**/dashboard"), page.getByRole("button", { name: /Sign in as .*Supervisor/ }).click()]);
  await expect(page.getByTestId("current-role")).toHaveText("Supervisor");
  await page.getByRole("button", { name: "Account menu" }).click();
  await Promise.all([page.waitForURL("**/login"), page.getByRole("menuitem", { name: "Sign out" }).click()]);
  await Promise.all([page.waitForURL("**/dashboard"), page.getByRole("button", { name: /Sign in as .*Analyst/ }).click()]);
  await expect(page.getByTestId("current-role")).toHaveText("Analyst");
  // Visiting /login while signed in says who you are and offers to switch.
  await page.goto("/login");
  await expect(page.getByText("Already signed in")).toBeVisible();
  await Promise.all([page.waitForURL("**/login"), page.getByRole("button", { name: "Sign out and use another account" }).click()]);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("sign out from the command palette", async ({ page }) => {
  await page.context().clearCookies();
  await page.goto("/login");
  await Promise.all([page.waitForURL("**/live/furnace"), page.getByRole("button", { name: /Sign in as .*Operator/ }).click()]);
  await page.goto("/dashboard");
  await page.keyboard.press("Control+k");
  await page.keyboard.type("sign out");
  await Promise.all([page.waitForURL("**/login"), page.keyboard.press("Enter")]);
  await expect(page.getByRole("heading", { name: "Sign in" })).toBeVisible();
});

test("the sample day on the front page can be read, re-planned and played", async ({ page }) => {
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.goto("/");
  const day = page.getByTestId("hero-day");
  const pen = day.getByRole("slider", { name: "Time of day" });
  await expect(day.getByText("Heat 7, holding, 60 kW")).toBeVisible();

  // The arrow keys move the pen a minute at a time.
  // The first press also stops the day, which starts playing by itself once the 3D is ready.
  await pen.focus();
  await expect(async () => {
    await page.keyboard.press("ArrowRight");
    const before = Number(await pen.inputValue());
    await page.keyboard.press("ArrowRight");
    await expect(pen).toHaveValue(String(before + 1), { timeout: 1000 });
  }).toPass();

  // The plan removes the waiting, and going back restores it.
  await day.getByRole("button", { name: "Planned" }).click();
  await expect(day.getByText("0 min", { exact: true })).toBeVisible();
  await expect(day.getByRole("listitem").nth(6)).toContainText("Heat 7, 13:25 to 14:00, held 0 minutes");
  await day.getByRole("button", { name: "As it ran" }).click();
  await expect(day.getByText("138 min", { exact: true })).toBeVisible();

  await day.getByRole("button", { name: "Play the day" }).click();
  await expect(day.getByRole("button", { name: "Pause", exact: true })).toBeVisible();
  // It starts again from the morning, and the pen keeps moving.
  const early = Number(await pen.inputValue());
  expect(early).toBeLessThan(720);
  await expect.poll(async () => Number(await pen.inputValue())).toBeGreaterThan(early);
  await day.getByRole("button", { name: "Pause", exact: true }).click();
  await expect(day.getByRole("button", { name: "Play the day" })).toBeVisible();
});

test("the furnace on the front page changes mood with the pen", async ({ page }) => {
  await page.goto("/");
  const day = page.getByTestId("hero-day");
  const mood = day.getByTestId("furnace-mood");
  const pen = day.getByRole("slider", { name: "Time of day" });
  await expect(mood).toHaveAttribute("data-mood", "hold");
  await pen.fill("720");
  await expect(mood).toHaveAttribute("data-mood", "melt");
  await pen.fill("350");
  await expect(mood).toHaveAttribute("data-mood", "empty");
});

test("the comic, the crew and the questions tell the same story as the app", async ({ page }) => {
  await page.goto("/comic");
  const comic = page.getByTestId("comic");
  await expect(comic.getByRole("listitem")).toHaveCount(10);
  await expect(comic).toContainText("Poured at last. The metal waited 45 minutes.");
  await expect(comic).toContainText("the day costs ₹2,088 less");

  await page.getByRole("navigation", { name: "Main" }).getByRole("link", { name: "Who uses it" }).click();
  await page.waitForURL("**/people");
  await expect(page.getByRole("row", { name: /Approve a plan/ }).getByRole("cell")).toHaveText(["No", "No", "Yes", "Yes"]);

  await page.getByRole("navigation", { name: "All pages" }).getByRole("link", { name: "Foundry words" }).click();
  await page.waitForURL("**/words");
  await page.goto("/questions");
  await expect(page.getByText("Are the savings on this site real?")).toBeVisible();
});

test("printing a poster prints only that poster", async ({ page }) => {
  // Stand in for the print dialog: record which posters would reach the paper.
  await page.addInitScript(() => {
    window.print = () => {
      const w = window as unknown as { hiddenOnPaper: number };
      w.hiddenOnPaper = [...document.querySelectorAll("main li")].filter((li) => li.className.includes("print:hidden")).length;
    };
  });
  await page.goto("/posters");
  await page.getByRole("button", { name: "Print the poster: Mould first, then melt" }).click();
  expect(await page.evaluate(() => (window as unknown as { hiddenOnPaper: number }).hiddenOnPaper)).toBe(5);
  await expect(page.getByRole("heading", { level: 2 })).toHaveCount(6);
});

test("a missing page says so and leads back", async ({ page }) => {
  const res = await page.goto("/no-such-page");
  expect(res?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Nothing melting here" })).toBeVisible();
  await expect(page.getByRole("link", { name: "Home page" })).toBeVisible();
});

test.describe("the 3D cartoon", () => {
  /** Test machines have no graphics card, so let the page use the slow software renderer it normally refuses. */
  const allowSoftware3d = () => {
    const real = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, opts?: object) {
      return real.call(this, type, { ...opts, failIfMajorPerformanceCaveat: false });
    } as typeof real;
  };

  test("plays, and can be paused", async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 852 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    const problems: string[] = [];
    page.on("console", (m) => m.type() === "error" && problems.push(m.text()));
    await page.addInitScript(allowSoftware3d);
    await page.goto("/");
    await expect(page.getByTestId("scene")).toHaveAttribute("data-scene", "live", { timeout: 30_000 });
    // The day starts by itself, and pausing the cartoon stops the clock as well.
    await expect(page.getByTestId("hero-day").getByRole("button", { name: "Pause", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Pause the cartoon" }).click();
    await expect(page.getByTestId("hero-day").getByRole("button", { name: "Play the day" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Play the cartoon" })).toBeVisible();
    expect(problems).toEqual([]);
  });

  test("holds still for people who ask for less motion", async ({ page }) => {
    await page.setViewportSize({ width: 393, height: 852 });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.addInitScript(allowSoftware3d);
    await page.goto("/");
    await expect(page.getByTestId("scene")).toHaveAttribute("data-scene", "still", { timeout: 30_000 });
    await expect(page.getByRole("button", { name: /the cartoon/ })).toHaveCount(0);
  });

  test("leaves the drawing in place, and fetches nothing, where 3D can't run", async ({ page }) => {
    await page.addInitScript(() => {
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, type: string, opts?: object) {
        (window as unknown as { asked3d?: boolean }).asked3d ||= type === "webgl2";
        return type === "webgl2" ? null : real.call(this, type, opts);
      } as typeof real;
    });
    await page.goto("/");
    await page.waitForFunction(() => (window as unknown as { asked3d?: boolean }).asked3d);
    await expect(page.getByTestId("scene")).toHaveAttribute("data-scene", "drawing");
    await expect(page.getByRole("img", { name: /^Cartoon: a furnace full of hot metal/ })).toBeVisible();
  });
});
