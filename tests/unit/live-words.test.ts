import { expect, test } from "vitest";
import { ALL_WORDS, CHECKED_LANGUAGES, LANGS, wordsFor } from "@/components/live/words";

test("every phrase exists in all three languages and uses the same facts", () => {
  for (const [key, f] of Object.entries(ALL_WORDS)) {
    const facts = Array.from({ length: f.length }, (_, i) => `<${i}>`);
    const three = (f as (...a: string[]) => string[])(...facts);
    expect(three, key).toHaveLength(LANGS.length);
    for (const text of three) {
      expect(text.trim(), key).not.toBe("");
      for (const fact of facts) expect(text, `${key}: ${text}`).toContain(fact);
    }
  }
});

test("only checked languages may be used in a working plant", () => {
  expect(CHECKED_LANGUAGES).toEqual(["en"]);
  expect(wordsFor("en").bStart(7)).toBe("Start heat 7");
  expect(wordsFor("mr").bStart(7)).toBe("हीट 7 सुरू करा");
});

test("nobody is called by name", () => {
  for (const f of Object.values(ALL_WORDS)) expect((f as (...a: string[]) => string[])("1", "2", "3", "4")[0]).not.toMatch(/Ravi|Sunil/);
});
