import { expect, test, type Page } from "@playwright/test";

const SIZES = [
  { width: 360, height: 640 },
  { width: 393, height: 852 },
  { width: 1360, height: 960 },
];
const NAMES = ["Furnace", "Moulding", "Supervisor"] as const;
type Name = (typeof NAMES)[number];

async function open(page: Page) {
  await page.goto("/login?next=/live/practice");
  await page.fill("#email", "supervisor@foundry-a.test");
  await page.fill("#password", "energyos-demo");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.waitForURL((u) => u.pathname === "/live/practice");
  await page.evaluate(() => document.fonts.ready);
}

/** A second tap within half a second is taken as a double tap, so a person's pace is needed. */
const beat = (page: Page) => page.waitForTimeout(600);

async function phone(page: Page, name: Name) {
  const tab = page.locator(".tabs").getByRole("button", { name });
  if (await tab.isVisible()) await tab.click();
  return page.getByRole("region", { name: `${name} phone` });
}

/** Sideways scroll, text too small, targets too small, low contrast, or text cut off. */
async function faults(page: Page) {
  return page.evaluate(() => {
    const out: string[] = [];
    const root = document.querySelector(".live")!;
    if (document.documentElement.scrollWidth > innerWidth) out.push(`page is ${document.documentElement.scrollWidth}px wide`);
    const lum = (c: number[]) => {
      const [r, g, b] = c.map((v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    };
    const rgb = (s: string) => (s.match(/[\d.]+/g) ?? []).map(Number);
    const shown = (e: Element) => {
      const r = e.getBoundingClientRect();
      return r.width > 1 && r.height > 1 && getComputedStyle(e).visibility !== "hidden";
    };
    for (const e of root.querySelectorAll<HTMLElement | SVGElement>("*")) {
      const own = [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim());
      if (!shown(e)) continue;
      const what = `${e.tagName} "${e.textContent!.trim().slice(0, 30)}"`;
      if (e.matches("button,a,[role=button]")) {
        const r = e.getBoundingClientRect();
        if (r.height < 43.5 || r.width < 43.5) out.push(`${what} is ${Math.round(r.width)}x${Math.round(r.height)}`);
      }
      if (!own || e.closest("[aria-hidden=true]") || e.classList.contains("sr-only")) continue;
      const cs = getComputedStyle(e);
      const svg = e.closest("svg");
      const scale = e instanceof SVGElement && svg?.viewBox.baseVal.width ? svg.getBoundingClientRect().width / svg.viewBox.baseVal.width : 1;
      const size = parseFloat(cs.fontSize) * scale;
      if (size < 14.9) out.push(`${what} is ${size.toFixed(1)}px`);
      if (e instanceof SVGElement || e.matches(":disabled")) continue;
      if (e.scrollWidth > e.clientWidth + 2 && cs.display !== "inline") out.push(`${what} is cut off`);
      let bg = [255, 255, 255];
      for (let p: Element | null = e; p; p = p.parentElement) {
        const c = rgb(getComputedStyle(p).backgroundColor);
        if (c.length === 3 || c[3] === 1) {
          bg = c.slice(0, 3);
          break;
        }
      }
      const [a, b] = [lum(rgb(cs.color).slice(0, 3)), lum(bg)].sort((x, y) => y - x);
      const ratio = (a + 0.05) / (b + 0.05);
      if (ratio < 4.5) out.push(`${what} contrast ${ratio.toFixed(2)}`);
    }
    for (const f of root.querySelectorAll<HTMLElement>(".foot")) {
      const box = f.closest(".phone")!.getBoundingClientRect();
      if (shown(f) && f.getBoundingClientRect().bottom > box.bottom + 1) out.push("the buttons fall off the phone");
    }
    const heads = [...root.querySelectorAll(".head .big")].filter(shown).length;
    if (heads !== (innerWidth > 1080 ? 3 : 1)) out.push(`${heads} headings can be seen`);
    for (const m of root.querySelectorAll<HTMLElement>(".mid")) if (shown(m) && m.clientHeight < 90) out.push(`only ${m.clientHeight}px left for the picture`);
    return out;
  });
}

async function look(page: Page, step: string) {
  for (const n of NAMES) {
    await phone(page, n);
    await page.waitForTimeout(550);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${page.viewportSize()!.width}-${step}-${n}.png` });
    expect.soft(await faults(page), `${step}, ${n}`).toEqual([]);
    if (page.viewportSize()!.width > 1080 && !process.env.SHOTS) break;
  }
}

for (const size of SIZES) {
  test(`a late mould, moved, at ${size.width}x${size.height}`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (m) => m.type() === "error" && errors.push(m.text()));
    page.on("pageerror", (e) => errors.push(String(e)));
    await page.setViewportSize(size);
    await open(page);
    await expect(page.getByText("Practice. Nothing here is saved.")).toBeVisible();
    await expect(page.locator(".clock")).toHaveText("11:40");
    await look(page, "1-start");
    await expect((await phone(page, "Supervisor")).locator(".cur")).toBeInViewport({ ratio: 0.9 });

    let m = await phone(page, "Moulding");
    await m.getByRole("button", { name: "It will be late" }).click();
    await look(page, "2-how-late");
    m = await phone(page, "Moulding");
    await m.getByRole("button", { name: /45 min/ }).click();
    await look(page, "3-asked");

    let s = await phone(page, "Supervisor");
    await expect(s.getByRole("button", { name: "Move to 12:33" })).toBeVisible();
    await expect(s.getByRole("button", { name: "Keep 11:48" })).toBeVisible();
    await expect(s).toContainText("₹288");
    await expect(s).toContainText("The day ends at 16:53 either way.");
    let f = await phone(page, "Furnace");
    await expect(f).toContainText("Waiting for the supervisor");
    await expect(f.getByRole("button", { name: "Start heat 7" })).toHaveCount(0);

    s = await phone(page, "Supervisor");
    await s.getByRole("button", { name: "Move to 12:33" }).click();
    await look(page, "4-moved");
    f = await phone(page, "Furnace");
    await expect(f).toContainText("12:33");
    await page.getByRole("button", { name: "Move on to 12:33" }).click();
    await f.getByRole("button", { name: "Start heat 7" }).click();
    await look(page, "5-melting");
    await page.getByRole("button", { name: "Move on to 13:08" }).click();
    m = await phone(page, "Moulding");
    await m.getByRole("button", { name: "Mould 7 is ready" }).click();
    await look(page, "6-ready");
    f = await phone(page, "Furnace");
    await f.getByRole("button", { name: "Heat 7 is poured" }).click();
    await expect(f.locator(".moment")).toContainText("13:08");
    await page.waitForTimeout(900);
    if (process.env.SHOTS) await page.screenshot({ path: `${process.env.SHOTS}/${size.width}-7-pour.png` });
    // It also goes away by itself, which on a busy computer can happen before this tap.
    await f.locator(".moment").click({ timeout: 3000 }).catch(() => {});
    await expect(f.locator(".moment")).toHaveCount(0);
    await look(page, "8-poured");
    await page.getByRole("button", { name: "Finish the day", exact: true }).click();
    await look(page, "9-done");
    await expect(page.getByText("No mould was reported late.")).toHaveCount(0);
    s = await phone(page, "Supervisor");
    await s.getByRole("button", { name: "Close the day" }).click();
    await beat(page);
    await s.getByRole("button", { name: "Yes, close it" }).click();
    await expect(s).toContainText("12 of 12 poured");
    await expect(s).toContainText("Sample data, not a real result.");
    await look(page, "10-closed");
    expect(errors).toEqual([]);
  });
}

test("keeping the time makes the metal wait 45 minutes, and a tap can be undone", async ({ page }) => {
  await page.setViewportSize(SIZES[1]);
  await open(page);
  let m = await phone(page, "Moulding");
  await m.getByRole("button", { name: "It will be late" }).click();
  await m.getByRole("button", { name: /45 min/ }).click();
  await beat(page);
  await m.getByRole("button", { name: "Undo my last tap" }).click();
  await expect(m).toContainText("Needed at 12:23");
  await beat(page);
  await m.getByRole("button", { name: "It will be late" }).click();
  await m.getByRole("button", { name: /45 min/ }).click();
  const s = await phone(page, "Supervisor");
  await s.getByRole("button", { name: "Keep 11:48" }).click();
  await page.getByRole("button", { name: "Move on to 11:48" }).click();
  const f = await phone(page, "Furnace");
  await f.getByRole("button", { name: "Start heat 7" }).click();
  await page.getByRole("button", { name: "Move on to 12:23" }).click();
  await page.getByRole("button", { name: "Move on to 13:08" }).click();
  await expect(f).toContainText("Waiting 45 min");
  await expect(f).toContainText("₹288");
  await look(page, "keep-hot");
  m = await phone(page, "Moulding");
  await m.getByRole("button", { name: "Mould 7 is ready" }).click();
  await (await phone(page, "Furnace")).getByRole("button", { name: "Heat 7 is poured" }).click();
  await expect(f.locator(".moment")).toContainText("It waited 45 min.");
});

test("without signal the furnace keeps working and the others are told", async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page);
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Cut the furnace signal" }).click();
  const f = await phone(page, "Furnace");
  await expect(f).toContainText("No signal");
  await f.getByRole("button", { name: "Start heat 7" }).click();
  await expect(f).toContainText("Heat 7 is melting");
  const s = await phone(page, "Supervisor");
  await expect(s).toContainText("No signal from the furnace phone since 11:40.");
  await expect(s).not.toContainText("Heat 7 is melting");
  await page.getByRole("button", { name: "Less" }).click();
  await look(page, "no-signal");
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "Bring the signal back" }).click();
  await expect(s).toContainText("Heat 7 is melting");
});

test("Marathi and Hindi are marked as drafts, and a heat is left out only after a second yes", async ({ page }) => {
  await page.setViewportSize(SIZES[0]);
  await open(page);
  for (const name of ["मराठी", "हिन्दी"]) {
    await page.getByRole("button", { name: "More" }).click();
    await page.getByRole("button", { name }).click();
    await page.getByRole("button", { name: "Less" }).click();
    await expect(page.getByText("Draft wording. Not checked by a native speaker.")).toBeVisible();
    await look(page, name === "मराठी" ? "marathi" : "hindi");
  }
  await page.getByRole("button", { name: "More" }).click();
  await page.getByRole("button", { name: "English" }).click();
  await page.getByRole("button", { name: "Less" }).click();
  const s = await phone(page, "Supervisor");
  await s.getByRole("button", { name: "Leave heat 7 out" }).click();
  await beat(page);
  await s.getByRole("button", { name: "Yes, leave it out" }).click();
  await expect(s).toContainText("Heat 8");
});
