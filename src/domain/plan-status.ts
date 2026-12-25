/** Where the latest production plan stands, in words, from its stored records. */
export interface PlanRecords {
  plan: { heats: number; startMin: number | null } | null;
  run: { status: "OPTIMAL" | "INFEASIBLE" | "PAUSED_DATA_QUALITY" | string; costChangePct: number | null } | null;
  recommendation: { id: string; version: number; status: string } | null;
  decidedBy: string | null;
  outcomeDay: string | null;
  report: { id: string; secChangePct: number | null; evidence: string } | null;
}

export interface PlanStatus {
  text: string;
  action: { label: string; href: string; primary: boolean };
  decision: { text: string; href: string | null };
  result: { text: string; href: string | null };
}

const clock = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(Math.round(m) % 60).padStart(2, "0")}`;
const share = (v: number) => `${Math.abs(v).toFixed(1)}%`;

export function planStatus(r: PlanRecords): PlanStatus {
  return { ...nextStep(r), decision: decision(r.recommendation, r.decidedBy), result: result(r) };
}

const schedule = (label: string, primary = false) => ({ label, href: "/optimizer", primary });

function nextStep({ plan, run, recommendation: rec }: PlanRecords): Pick<PlanStatus, "text" | "action"> {
  if (!plan) return { text: "There is no production plan yet. A plan lists the heats to melt and when their moulds will be ready.", action: schedule("Open the schedule") };
  const size = `${plan.heats} ${plan.heats === 1 ? "heat is" : "heats are"} planned${plan.startMin !== null ? `, starting at ${clock(plan.startMin)}` : ""}.`;
  if (rec?.status === "STALE" || rec?.status === "SUPERSEDED") return { text: `${size} The plan changed after the last check, so that result no longer applies.`, action: schedule("Check the schedule again", true) };
  if (!run) return { text: `${size} Check whether different start times would cost less.`, action: schedule("Find a cheaper schedule", true) };
  if (run.status === "PAUSED_DATA_QUALITY") return { text: `${size} The last check stopped because too many meter readings were missing.`, action: schedule("See what is missing") };
  if (run.status !== "OPTIMAL") return { text: `${size} The last check found no schedule that fits every limit.`, action: schedule("See which limits clash") };
  const c = run.costChangePct;
  const saves = c !== null && c <= -0.05;
  const found = saves ? `Different start times would cost ${share(c)} less, according to the model.` : "The model found no cheaper start times than the current ones.";
  if (rec?.status === "PENDING") return { text: `${size} ${found} A supervisor has to decide.`, action: { label: "Review the new schedule", href: `/recommendations/${rec.id}`, primary: true } };
  if (rec?.status === "APPROVED") return { text: `${size} ${found} The new schedule is approved.`, action: { label: "See the approved schedule", href: `/recommendations/${rec.id}`, primary: false } };
  if (rec?.status === "REJECTED") return { text: `${size} ${found} It was rejected, so the current start times stay.`, action: schedule("Open the schedule") };
  return { text: `${size} ${found}`, action: schedule("Open the schedule") };
}

function decision(rec: PlanRecords["recommendation"], by: string | null): PlanStatus["decision"] {
  if (!rec) return { text: "Nothing waiting", href: null };
  const href = `/recommendations/${rec.id}`;
  const who = by ? ` by ${by}` : "";
  if (rec.status === "PENDING") return { text: `Version ${rec.version} is waiting`, href };
  if (rec.status === "APPROVED") return { text: `Approved${who}`, href };
  if (rec.status === "REJECTED") return { text: `Rejected${who}`, href };
  return { text: "Out of date", href };
}

function result({ report, outcomeDay }: PlanRecords): PlanStatus["result"] {
  if (report) {
    const c = report.secChangePct;
    const label = report.evidence === "MEASURED" ? "" : ` (${report.evidence.replace(/_/g, " ").toLowerCase()})`;
    const text = c === null ? "Report saved" : Math.abs(c) < 0.05 ? "No change in energy per tonne" : `${share(c)} ${c < 0 ? "less" : "more"} energy per tonne`;
    return { text: text + label, href: `/verification/${report.id}` };
  }
  return outcomeDay ? { text: "Recorded, not compared yet", href: "/verification" } : { text: "None recorded yet", href: null };
}
