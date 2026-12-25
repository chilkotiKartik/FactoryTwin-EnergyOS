import { describe, expect, it } from "vitest";
import { planStatus, type PlanRecords } from "@/domain/plan-status";

const base: PlanRecords = { plan: { heats: 12, startMin: 360 }, run: null, recommendation: null, decidedBy: null, outcomeDay: null, report: null };
const optimal = { status: "OPTIMAL", costChangePct: -7.42 };
const rec = (status: string) => ({ id: "r1", version: 2, status });

describe("plan status", () => {
  it("offers a check before one has run", () => {
    const s = planStatus(base);
    expect(s.text).toBe("12 heats are planned, starting at 06:00. Check whether different start times would cost less.");
    expect(s.action).toEqual({ label: "Find a cheaper schedule", href: "/optimizer", primary: true });
    expect(s.decision).toEqual({ text: "Nothing waiting", href: null });
    expect(s.result).toEqual({ text: "None recorded yet", href: null });
  });

  it("sends a waiting recommendation to its review page", () => {
    const s = planStatus({ ...base, run: optimal, recommendation: rec("PENDING") });
    expect(s.text).toContain("would cost 7.4% less, according to the model");
    expect(s.action.href).toBe("/recommendations/r1");
    expect(s.decision.text).toBe("Version 2 is waiting");
  });

  it("reports decisions with the person's name", () => {
    expect(planStatus({ ...base, run: optimal, recommendation: rec("APPROVED"), decidedBy: "Ravi Patil" }).decision.text).toBe("Approved by Ravi Patil");
    const no = planStatus({ ...base, run: optimal, recommendation: rec("REJECTED"), decidedBy: "Ravi Patil" });
    expect(no.decision.text).toBe("Rejected by Ravi Patil");
    expect(no.text).toContain("the current start times stay");
  });

  it("does not present an outdated result", () => {
    const s = planStatus({ ...base, run: optimal, recommendation: rec("STALE") });
    expect(s.text).not.toContain("7.4%");
    expect(s.decision.text).toBe("Out of date");
  });

  it("explains runs that gave no schedule, and never claims a saving there is not", () => {
    expect(planStatus({ ...base, run: { status: "INFEASIBLE", costChangePct: null } }).text).toContain("no schedule that fits every limit");
    expect(planStatus({ ...base, run: { status: "PAUSED_DATA_QUALITY", costChangePct: null } }).text).toContain("meter readings were missing");
    expect(planStatus({ ...base, run: { status: "OPTIMAL", costChangePct: 0 } }).text).toContain("no cheaper start times");
    expect(planStatus({ ...base, plan: null }).text).toContain("no production plan yet");
  });

  it("labels results that were not measured", () => {
    const report = (secChangePct: number | null, evidence: string) => planStatus({ ...base, report: { id: "v1", secChangePct, evidence } }).result.text;
    expect(report(-3.41, "SIMULATED")).toBe("3.4% less energy per tonne (simulated)");
    expect(report(1.2, "MEASURED")).toBe("1.2% more energy per tonne");
    expect(planStatus({ ...base, outcomeDay: "2026-10-21" }).result.text).toBe("Recorded, not compared yet");
  });
});
