import { readdirSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { allowedPages, HOME, PLACES, whereAmI } from "@/lib/places";

const root = path.resolve(__dirname, "../../src/app/(app)");
const pages = (readdirSync(root, { recursive: true }) as string[])
  .map((f) => f.replaceAll("\\", "/"))
  .filter((f) => f.endsWith("page.tsx"))
  .map((f) => `/${f.replace(/\/?page\.tsx$/, "").replace(/\[[^\]]+\]/g, "abc")}`);

describe("places", () => {
  it("finds a place for every page in the portal except the foundry itself", () => {
    expect(pages.length).toBeGreaterThan(20);
    expect(pages.filter((p) => p !== HOME && !whereAmI(p))).toEqual([]);
    expect(whereAmI(HOME)).toBeNull();
  });
  it("picks the closest page, not the first that starts the same way", () => {
    expect(whereAmI("/reports/carbon")!.page.label).toBe("Carbon");
    expect(whereAmI("/verification/proof")!.page.label).toBe("Savings proof");
    expect(whereAmI("/verification/vr_1")!.page.label).toBe("Verification");
    expect(whereAmI("/heats/h_1")!.place.id).toBe("furnace");
    expect(whereAmI("/heatsink")).toBeNull();
  });
  it("lists each address once", () => {
    const all = PLACES.flatMap((p) => p.pages.map((x) => x.href));
    expect(new Set(all).size).toBe(all.length);
  });
  it("hides the audit log and the demo unless they are allowed", () => {
    const office = PLACES.find((p) => p.id === "office")!;
    const labels = (may: { audit: boolean; sim: boolean }) => allowedPages(office, may).map((p) => p.label);
    expect(labels({ audit: false, sim: false })).not.toContain("Audit log");
    expect(labels({ audit: false, sim: false })).not.toContain("Demo scenarios");
    expect(labels({ audit: true, sim: true })).toEqual(expect.arrayContaining(["Audit log", "Demo scenarios"]));
  });
});
