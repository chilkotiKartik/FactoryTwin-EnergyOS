import { describe, expect, it } from "vitest";
import { evaluateSchedule, optimise } from "@/domain/optimizer";
import { buildWhatIfCsv, WHAT_IF_STATUS } from "@/lib/what-if-csv";
import { deckInput } from "../helpers/optimizer-input";

const opts = { planDate: "2026-10-21", isSimulation: true };

describe("what-if CSV", () => {
  it("marks the file, header and every row as an unapproved simulation", () => {
    const { filename, csv } = buildWhatIfCsv(optimise(deckInput()).recommended!, opts);
    expect(filename).toContain("NOT-APPROVED");
    expect(csv).toContain("# Data mode: SIMULATION");
    const rows = csv.trim().split("\n").filter((l) => !l.startsWith("#")).slice(1);
    expect(rows).toHaveLength(12);
    for (const r of rows) expect(r.startsWith(`${WHAT_IF_STATUS},SIMULATION,`)).toBe(true);
  });
  it("does not label real factory data as a simulation", () => {
    expect(buildWhatIfCsv(optimise(deckInput()).recommended!, { ...opts, isSimulation: false }).csv).not.toContain("SIMULATION");
  });
  it("refuses an infeasible schedule", () => {
    const input = deckInput();
    expect(() => buildWhatIfCsv(evaluateSchedule(input, input.heats.map(() => 600)), opts)).toThrow(/hard constraint/);
  });
  it("escapes heat labels", () => {
    const ev = optimise(deckInput()).recommended!;
    ev.items[0].label = '=H01,"x"';
    expect(buildWhatIfCsv(ev, opts).csv).toContain(`"'=H01,""x"""`);
  });
});
