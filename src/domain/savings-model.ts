/**
 * Regression-adjusted savings (IPMVP Option B style, "avoided energy").
 *
 * A baseline model is fitted on the days before a change:
 *
 *   daily kWh = b0 + b1·tonnes [+ b2·holding minutes] [+ b3·cold starts]
 *
 * and then answers "what would these later days have used without the change?".
 *
 *   saving = Σ predicted − Σ actual + Σ adjustments
 *
 * The interval includes the scatter of single days, the uncertainty of the
 * fitted coefficients, and a correction for days that resemble the day before.
 */

export const DRIVERS = ["tonnes", "holdingMinutes", "coldStarts"] as const;
export type Driver = (typeof DRIVERS)[number];

export const DRIVER_LABEL: Record<Driver, string> = {
  tonnes: "Metal poured (t)",
  holdingMinutes: "Holding (min)",
  coldStarts: "Cold starts",
};

export interface DayRecord {
  day: string;
  kwh: number;
  tonnes: number;
  holdingMinutes: number;
  coldStarts: number;
}

export interface BaselineModel {
  drivers: Driver[];
  /** Intercept first, then one coefficient per driver. */
  coefficients: number[];
  /** (X'X)⁻¹, kept so later predictions carry the coefficients' own uncertainty. */
  covariance: number[][];
  n: number;
  r2: number | null;
  /** Residual standard error, kWh per day. */
  se: number;
  cvRmsePct: number;
  /** t statistic per coefficient, in the same order. */
  tStats: (number | null)[];
  /** Lag-1 autocorrelation of the residuals, 0 when negative. */
  rho: number;
  effectiveN: number;
  /** Observed range of each driver in the baseline. */
  ranges: Partial<Record<Driver, { min: number; max: number }>>;
  /** Drivers asked for but left out because they never varied. */
  dropped: Driver[];
}

export type FitResult = { ok: true; model: BaselineModel } | { ok: false; reason: string };

/** A judgement, not a published limit: no standard sets a minimum number of daily points. */
export const MIN_BASELINE_DAYS = 10;
export const SUGGESTED_BASELINE_DAYS = 20;

function invert(A: number[][]): number[][] | null {
  const n = A.length;
  const scale = A.map((r, i) => Math.sqrt(Math.abs(r[i])) || 1);
  // Scale to a unit diagonal first: tonnes and minutes differ by orders of magnitude.
  const M = A.map((r, i) => [...r.map((v, j) => v / (scale[i] * scale[j])), ...r.map((_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let piv = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(M[r][c]) > Math.abs(M[piv][c])) piv = r;
    if (Math.abs(M[piv][c]) < 1e-9) return null;
    [M[c], M[piv]] = [M[piv], M[c]];
    const d = M[c][c];
    for (let k = 0; k < 2 * n; k++) M[c][k] /= d;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = M[r][c];
      for (let k = 0; k < 2 * n; k++) M[r][k] -= f * M[c][k];
    }
  }
  return M.map((r, i) => r.slice(n).map((v, j) => v / (scale[i] * scale[j])));
}

const row = (d: DayRecord, drivers: Driver[]) => [1, ...drivers.map((k) => d[k])];
const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);

export function usableDays(days: DayRecord[]): DayRecord[] {
  return days
    .filter((d) => d.tonnes > 0 && d.kwh > 0 && [d.kwh, d.tonnes, d.holdingMinutes, d.coldStarts].every(Number.isFinite))
    .sort((a, b) => a.day.localeCompare(b.day));
}

export function fitBaseline(days: DayRecord[], wanted: Driver[]): FitResult {
  const rows = usableDays(days);
  if (rows.length < MIN_BASELINE_DAYS) return { ok: false, reason: `The baseline has ${rows.length} production ${rows.length === 1 ? "day" : "days"} with energy and poured metal. At least ${MIN_BASELINE_DAYS} are needed.` };
  const ranges: BaselineModel["ranges"] = {};
  const drivers: Driver[] = [];
  const dropped: Driver[] = [];
  for (const k of DRIVERS) {
    if (!wanted.includes(k)) continue;
    const v = rows.map((r) => r[k]);
    const min = Math.min(...v);
    const max = Math.max(...v);
    if (max - min <= 1e-9 * Math.max(1, Math.abs(max))) dropped.push(k);
    else {
      drivers.push(k);
      ranges[k] = { min, max };
    }
  }
  if (!drivers.length) return { ok: false, reason: "Nothing in the baseline varies from day to day, so its energy cannot be linked to production." };
  const X = rows.map((r) => row(r, drivers));
  const y = rows.map((r) => r.kwh);
  const p = drivers.length + 1;
  const XtX = Array.from({ length: p }, (_, a) => Array.from({ length: p }, (_, b) => X.reduce((s, x) => s + x[a] * x[b], 0)));
  const inv = invert(XtX);
  if (!inv) return { ok: false, reason: "The chosen drivers move together, so their effects cannot be told apart. Use fewer drivers." };
  const Xty = Array.from({ length: p }, (_, a) => X.reduce((s, x, i) => s + x[a] * y[i], 0));
  const beta = inv.map((r) => dot(r, Xty));
  const e = X.map((x, i) => y[i] - dot(x, beta));
  const mean = y.reduce((s, v) => s + v, 0) / y.length;
  const ssRes = e.reduce((s, v) => s + v * v, 0);
  const ssTot = y.reduce((s, v) => s + (v - mean) ** 2, 0);
  const n = rows.length;
  const se = Math.sqrt(ssRes / (n - p));
  const lag = e.slice(1).reduce((s, v, i) => s + v * e[i], 0);
  const rho = ssRes > 1e-9 ? Math.min(0.95, Math.max(0, lag / ssRes)) : 0;
  return {
    ok: true,
    model: {
      drivers,
      coefficients: beta,
      covariance: inv,
      n,
      r2: ssTot > 0 ? 1 - ssRes / ssTot : null,
      se,
      cvRmsePct: (100 * se) / mean,
      tStats: beta.map((b, i) => (se > 1e-9 ? b / (se * Math.sqrt(inv[i][i])) : null)),
      rho,
      effectiveN: Math.min(n, Math.max(p + 1, (n * (1 - rho)) / (1 + rho))),
      ranges,
      dropped,
    },
  };
}

export const predictDay = (m: BaselineModel, d: DayRecord) => dot(row(d, m.drivers), m.coefficients);

/** Two-sided Student t quantile from the normal quantile z (Cornish–Fisher expansion). */
export function studentT(z: number, df: number): number {
  const d = Math.max(1, df);
  return z + (z ** 3 + z) / (4 * d) + (5 * z ** 5 + 16 * z ** 3 + 3 * z) / (96 * d * d) + (3 * z ** 7 + 19 * z ** 5 + 17 * z ** 3 - 15 * z) / (384 * d ** 3);
}
const Z68 = 0.99445788;
const Z90 = 1.64485363;

export interface Adjustment {
  day: string;
  /** Positive when the event used energy that has nothing to do with the change. */
  kwh: number;
}

export interface SavingsDay extends DayRecord {
  predictedKwh: number;
  adjustmentKwh: number;
  savingKwh: number;
  cumulativeKwh: number;
  /** Drivers outside 90% of the baseline minimum to 110% of its maximum. */
  outside: Driver[];
}

export interface SavingsCheck {
  id: string;
  label: string;
  pass: boolean;
  detail: string;
}

export interface AdjustedSavings {
  days: SavingsDay[];
  predictedKwh: number;
  actualKwh: number;
  adjustmentKwh: number;
  savingKwh: number;
  savingPct: number;
  /** Standard error of the total saving, kWh. */
  standardErrorKwh: number;
  low90Kwh: number;
  high90Kwh: number;
  /** Half-width at 68% confidence as a share of the saving; null when nothing was saved. */
  uncertaintyPct: number | null;
  checks: SavingsCheck[];
  verdict: "PROVEN" | "NOT_PROVEN" | "WORSE";
}

export function adjustedSavings(model: BaselineModel, reporting: DayRecord[], adjustments: Adjustment[] = []): AdjustedSavings | null {
  const rows = usableDays(reporting);
  if (!rows.length) return null;
  let cumulative = 0;
  const days = rows.map((d): SavingsDay => {
    const predictedKwh = predictDay(model, d);
    const adjustmentKwh = adjustments.filter((a) => a.day === d.day).reduce((s, a) => s + a.kwh, 0);
    const savingKwh = predictedKwh - d.kwh + adjustmentKwh;
    cumulative += savingKwh;
    const outside = model.drivers.filter((k) => {
      const r = model.ranges[k]!;
      return d[k] < 0.9 * r.min || d[k] > 1.1 * r.max;
    });
    return { ...d, predictedKwh, adjustmentKwh, savingKwh, cumulativeKwh: cumulative, outside };
  });
  const sum = (f: (d: SavingsDay) => number) => days.reduce((s, d) => s + f(d), 0);
  const m = days.length;
  const g = days.map((d) => row(d, model.drivers)).reduce((a, x) => a.map((v, i) => v + x[i]));
  const fromCoefficients = dot(g, model.covariance.map((r) => dot(r, g)));
  const standardErrorKwh = model.se * Math.sqrt(fromCoefficients + m) * Math.sqrt(model.n / model.effectiveN);
  const df = model.effectiveN - model.coefficients.length;
  const predictedKwh = sum((d) => d.predictedKwh);
  const savingKwh = sum((d) => d.savingKwh);
  const half90 = studentT(Z90, df) * standardErrorKwh;
  const uncertaintyPct = savingKwh > 0 ? (100 * studentT(Z68, df) * standardErrorKwh) / savingKwh : null;
  const low90Kwh = savingKwh - half90;
  const high90Kwh = savingKwh + half90;

  const slopes = model.tStats.slice(1);
  const weak = model.drivers.filter((_, i) => slopes[i] !== null && Math.abs(slopes[i]!) < 2);
  const outside = days.filter((d) => d.outside.length);
  const checks: SavingsCheck[] = [
    {
      id: "scatter",
      label: "Baseline scatter below 20%",
      pass: model.cvRmsePct < 20,
      detail: `A baseline day typically lands within ${model.cvRmsePct.toFixed(1)}% of the model.`,
    },
    {
      id: "drivers",
      label: "Every driver clearly affects energy",
      pass: weak.length === 0,
      detail: weak.length ? `Weak link: ${weak.map((k) => DRIVER_LABEL[k]).join(", ")}. Its t statistic is below 2.` : "Every t statistic is 2 or more.",
    },
    {
      id: "range",
      label: "Days are like the baseline",
      pass: outside.length === 0,
      detail: outside.length
        ? `${outside.length} of ${m} days fall outside the baseline's range (${outside.map((d) => d.day).slice(0, 3).join(", ")}${outside.length > 3 ? "…" : ""}).`
        : "Production on every day is within the range the baseline covers.",
    },
    {
      id: "uncertainty",
      label: "Uncertainty below half the saving",
      pass: uncertaintyPct !== null && uncertaintyPct < 50,
      detail: uncertaintyPct === null ? "No saving to measure." : `±${uncertaintyPct.toFixed(0)}% of the saving, at 68% confidence.`,
    },
    {
      id: "significant",
      label: "Saving is larger than chance",
      pass: low90Kwh > 0,
      detail: low90Kwh > 0 ? "The whole 90% range is above zero." : "The 90% range includes zero or a loss.",
    },
  ];
  return {
    days,
    predictedKwh,
    actualKwh: sum((d) => d.kwh),
    adjustmentKwh: sum((d) => d.adjustmentKwh),
    savingKwh,
    savingPct: predictedKwh > 0 ? (100 * savingKwh) / predictedKwh : 0,
    standardErrorKwh,
    low90Kwh,
    high90Kwh,
    uncertaintyPct,
    checks,
    verdict: high90Kwh < 0 ? "WORSE" : checks.every((c) => c.pass) ? "PROVEN" : "NOT_PROVEN",
  };
}

/**
 * Production days needed in total for the uncertainty to fall below half the
 * saving, if later days save as much as these did. Null when nothing was saved
 * or more than a year would be needed.
 */
export function daysNeeded(model: BaselineModel, r: AdjustedSavings): number | null {
  if (r.savingKwh <= 0) return null;
  const perDay = r.savingKwh / r.days.length;
  const mean = r.days
    .map((d) => row(d, model.drivers))
    .reduce((a, x) => a.map((v, i) => v + x[i]))
    .map((v) => v / r.days.length);
  const unit = dot(mean, model.covariance.map((c) => dot(c, mean)));
  const df = model.effectiveN - model.coefficients.length;
  const k = studentT(Z68, df) * model.se * Math.sqrt(model.n / model.effectiveN);
  for (let m = 1; m <= 365; m++) if ((k * Math.sqrt(unit * m * m + m)) / (perDay * m) < 0.5) return m;
  return null;
}
