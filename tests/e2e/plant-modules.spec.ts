import { expect, test, type Page } from "@playwright/test";

const PASSWORD = "energyos-demo";
async function login(page: Page, who: string) {
  await page.context().clearCookies();
  await page.goto("/login");
  await page.fill("#email", `${who}@foundry-a.test`);
  await page.fill("#password", PASSWORD);
  await Promise.all([page.waitForURL(/\/(dashboard|live\/furnace)$/), page.click("button[type=submit]")]);
}
const rupees = async (page: Page, id: string) => Number((await page.getByTestId(id).innerText()).replace(/[^\d.]/g, ""));

test.describe.configure({ mode: "serial" });

test("bill: sliders change the total, new rates are saved, and the real bill is compared", async ({ page }) => {
  await login(page, "analyst");
  await page.getByRole("navigation", { name: "Places" }).getByRole("link", { name: "Meter and bill" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Electricity bill" })).toBeVisible();
  const total = await rupees(page, "bill-total");
  expect(total).toBeGreaterThan(500000);
  expect(await rupees(page, "what-if-total")).toBe(total);
  await page.getByLabel("Move evening use to solar hours").fill("50");
  expect(await rupees(page, "what-if-total")).toBeLessThan(total);
  await page.getByRole("button", { name: "Edit rates" }).click();
  await page.getByLabel("Contract demand (kVA)").fill("600");
  await page.getByRole("button", { name: "Save rates" }).click();
  await expect(page.getByText(/kVA over contract\. Every kVA/)).toBeVisible();
  expect(await rupees(page, "bill-total")).toBeGreaterThan(total);
  await page.getByLabel("Bill total (₹)").fill("1500000");
  await page.getByRole("button", { name: "Save bill" }).click();
  await expect(page.getByTestId("bill-variance")).toContainText("%");
});

test("charge: cheapest mix reaches the grade, and is saved and loaded", async ({ page }) => {
  await login(page, "analyst");
  await page.goto("/charge");
  const before = await rupees(page, "cost-per-tonne");
  await page.getByTestId("cheapest").click();
  await expect(page.getByText("Reaches the grade")).toBeVisible();
  expect(await rupees(page, "cost-per-tonne")).toBeLessThan(before);
  await page.getByLabel("Save this mix as").fill("Cheapest FG260");
  await page.getByRole("button", { name: "Save mix" }).click();
  const row = page.locator("tr", { hasText: "Cheapest FG260" });
  await expect(row).toBeVisible();
  await page.getByLabel(/^Steel scrap/).fill("500");
  await row.getByRole("button", { name: "Load" }).click();
  await expect(page.getByLabel(/^Steel scrap/)).not.toHaveValue("500");
});

test("lining: a check updates the estimate, and thicker than last time is refused", async ({ page }) => {
  await login(page, "operator");
  await page.goto("/lining");
  await expect(page.getByTestId("lining-heats")).toHaveText("156");
  const left = await page.getByTestId("heats-left").innerText();
  await page.getByLabel("Thinnest reading (mm)").fill("70");
  await page.getByLabel("Where").fill("Slag line");
  await page.getByRole("button", { name: "Record check" }).click();
  await expect(page.getByText(/does not grow back/)).toBeVisible();
  await page.getByLabel("Thinnest reading (mm)").fill("50");
  await page.getByRole("button", { name: "Record check" }).click();
  await expect(page.getByTestId("heats-left")).not.toHaveText(left);
  await expect(page.getByRole("button", { name: "Record removal" })).toHaveCount(0);
});

test("shift log: explain a wait, sign the handover, and someone else accepts it", async ({ page }) => {
  await login(page, "operator");
  await page.goto("/shift?day=2026-10-20&shift=A");
  const items = page.getByTestId("unexplained").locator("[data-open]");
  await expect(items.first()).toBeVisible();
  const n = await items.count();
  expect(n).toBeGreaterThan(1);
  await items.first().getByRole("combobox").selectOption("MOULD_NOT_READY");
  await items.first().getByRole("button", { name: "Save" }).click();
  await expect(items).toHaveCount(n - 1);
  const form = page.getByTestId("handover-form");
  await form.getByRole("button", { name: "Sign and hand over" }).click();
  await expect(page.getByText(/Still to answer/)).toBeVisible();
  for (const label of await form.getByText("Normal", { exact: true }).all()) await label.click();
  await form.getByText("Needs attention").first().click();
  await form.getByLabel("Metal in the furnace note").fill("200 kg heel, 1,450 °C");
  await form.getByRole("button", { name: "Sign and hand over" }).click();
  await expect(page.getByText("Waiting for the next shift.", { exact: false })).toBeVisible();
  await login(page, "supervisor");
  await page.goto("/shift?day=2026-10-20&shift=A");
  await page.getByRole("button", { name: "I accept this shift" }).first().click();
  await expect(page.getByText(/Accepted by/)).toBeVisible();
});

test("stress test: runs on the recommended schedule and prices slack", async ({ page }) => {
  await login(page, "supervisor");
  await page.goto("/optimizer");
  await page.getByRole("button", { name: /run optimiser/i }).click();
  await expect(page.getByText(/Recommendation v\d+ ready for review/).first()).toBeVisible({ timeout: 60_000 });
  await page.getByRole("link", { name: "What if moulds are late?" }).click();
  await expect(page.getByTestId("tolerance")).toBeVisible();
  await expect(page.getByRole("cell", { name: "20 min of slack" })).toBeVisible();
});

test("carbon: yield gives a per-good-tonne figure", async ({ page }) => {
  await login(page, "analyst");
  await page.goto("/reports/carbon");
  await page.getByLabel(/Good castings/).fill("60");
  await page.getByRole("button", { name: "Save yield" }).click();
  await expect(page.getByRole("columnheader", { name: "kg per t good" })).toBeVisible();
});

test("savings proof: a trial is simulated, proven, and signed by a second person", async ({ page }) => {
  await login(page, "supervisor");
  await page.goto("/verification/proof");
  await expect(page.getByTestId("study-sentence")).toContainText(/no saving to report|Do not report/);
  await page.getByTestId("simulate-trial").click();
  await page.waitForURL(/from=2026-10-22/, { timeout: 60_000 });
  await page.getByLabel("Title").fill("Just-in-time starts");
  await page.getByLabel("What changed in the plant").fill("Each heat starts so it is ready with its mould.");
  await page.getByRole("button", { name: "Create study" }).click();
  await page.waitForURL(/study=/);
  await expect(page.getByText("Saving proven")).toBeVisible();
  await expect(page.getByText(/other than you/)).toBeVisible();
  const url = page.url();
  await login(page, "owner");
  await page.goto(url);
  page.once("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "Check and sign" }).click();
  await expect(page.getByText(/These figures are frozen/)).toBeVisible();
});
