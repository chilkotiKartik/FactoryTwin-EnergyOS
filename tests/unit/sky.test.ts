import { describe, expect, it } from "vitest";
import { skyAt } from "@/components/recorder/sky";

const luminance = (rgb: number[]) => {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

describe("sky", () => {
  it("is light enough for black text at every minute of the day", () => {
    for (let m = 345; m <= 1080; m += 5) {
      const colours = [...skyAt(m).background.matchAll(/rgb\((\d+) (\d+) (\d+)\)/g)].map((c) => c.slice(1).map(Number));
      expect(colours).toHaveLength(2);
      for (const c of colours) expect((luminance(c) + 0.05) / (luminance([18, 24, 26]) + 0.05)).toBeGreaterThan(7);
    }
  });

  it("moves the sun from left to right, highest around midday", () => {
    const [morning, noon, evening] = [360, 720, 1070].map((m) => skyAt(m).sun);
    expect(morning.x).toBeLessThan(noon.x);
    expect(noon.x).toBeLessThan(evening.x);
    expect(noon.y).toBeLessThan(Math.min(morning.y, evening.y));
  });
});
