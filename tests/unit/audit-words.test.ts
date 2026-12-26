import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { auditActions, auditSentence } from "@/lib/audit-words";

describe("audit sentences", () => {
  it("has words for every event the server records", () => {
    const dir = path.resolve(__dirname, "../../src/server");
    const found = new Set<string>();
    for (const f of readdirSync(dir, { recursive: true }) as string[]) {
      if (!f.endsWith(".ts")) continue;
      for (const call of readFileSync(path.join(dir, f), "utf8").matchAll(/\baudit\((?:db|tx)[^;]*?\);/g)) for (const a of call[0].matchAll(/"([a-z_]+\.[a-z_]+)"/g)) found.add(a[1]);
    }
    expect(found.size).toBeGreaterThan(35);
    expect([...found].filter((a) => !auditActions.includes(a))).toEqual([]);
  });
  it("names an unknown event instead of hiding it", () => {
    expect(auditSentence("Asha", "heat.create")).toBe("Asha logged a heat");
    expect(auditSentence(null, "robot.arm_moved")).toBe("The system recorded “robot arm moved”");
  });
});
