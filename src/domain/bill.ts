/**
 * A high-tension electricity bill, line by line, and the maximum demand behind it.
 *
 * Defaults follow MSEDCL HT-I(A) at 11–33 kV for FY 2026-27 (MERC Case 75 of 2025 and
 * Case 217 of 2024). The tests recalculate two bills MSEDCL published, to the paisa.
 * Two lines are not covered by a published bill: the charge above contract demand and
 * the load-factor rebate. They follow the order's text only.
 */

export interface BillZone {
  label: string;
  startMin: number;
  endMin: number;
  /** Change to the energy charge, percent. April to September, and October to March. */
  summerPct: number;
  winterPct: number;
}

export interface BillConfig {
  contractKva: number;
  powerFactor: number;
  /** Everything except the furnace: a steady load on production days. */
  otherKva: number;
  otherFromMin: number;
  otherToMin: number;
  demandRate: number; // ₹ per kVA per month
  energyRate: number; // ₹ per kVAh
  wheelingRate: number;
  fuelRate: number;
  dutyPct: number;
  saleTaxRate: number; // ₹ per kWh
  floorPct: number; // billing demand is at least this share of contract demand
  excessPct: number; // extra charge on kVA above contract, percent of the demand rate
  dutyOnExcess: boolean;
  singleShift: boolean; // declared single shift: demand charged at 60%
  windowMin: number;
  stepMin: number;
  demandFromMin: number;
  demandToMin: number;
  zones: BillZone[];
  source: string;
}

export const DEFAULT_BILL_CONFIG: BillConfig = {
  contractKva: 700,
  powerFactor: 0.96,
  otherKva: 80,
  otherFromMin: 360,
  otherToMin: 1320,
  demandRate: 650,
  energyRate: 8.44,
  wheelingRate: 0.81,
  fuelRate: 0.45,
  dutyPct: 7.5,
  saleTaxRate: 0.279,
  floorPct: 75,
  excessPct: 150,
  dutyOnExcess: false,
  singleShift: false,
  windowMin: 30,
  stepMin: 30,
  demandFromMin: 360,
  demandToMin: 1440,
  zones: [
    { label: "Solar hours", startMin: 540, endMin: 1020, summerPct: -15, winterPct: -25 },
    { label: "Evening peak", startMin: 1020, endMin: 1440, summerPct: 25, winterPct: 25 },
  ],
  source: "MSEDCL HT-I(A), 11–33 kV, FY 2026-27: MERC Case 75 of 2025 (25 Mar 2026) and Case 217 of 2024. Fuel charge as billed for Nov 2026.",
};

export interface BillUsage {
  /** YYYY-MM. */
  month: string;
  kwh: number;
  kvah: number;
  /** kVAh inside each of config.zones, same order. */
  zoneKvah: number[];
  /** Highest demand recorded in the hours that count. */
  mdKva: number;
}

export interface BillLine {
  id: string;
  label: string;
  how: string;
  amount: number; // ₹
}

export interface Bill {
  lines: BillLine[];
  total: number;
  billingKva: number;
  floorKva: number;
  excessKva: number;
  loadFactorPct: number;
  perKwh: number | null;
  /** ₹ a month for one more kVA of peak at this point. */
  nextKva: number;
}

const r2 = (v: number) => Math.round((v + Number.EPSILON * Math.sign(v)) * 100) / 100;
const pos = (v: number) => Math.max(0, v);
const n = (v: number, d = 0) => v.toLocaleString("en-IN", { maximumFractionDigits: d });

export function daysInMonth(month: string): number {
  const [y, m] = month.split("-").map(Number);
  return new Date(Date.UTC(y, m, 0)).getUTCDate();
}
export const isWinter = (month: string) => {
  const m = Number(month.slice(5, 7));
  return m >= 10 || m <= 3;
};

export function computeBill(c: BillConfig, u: BillUsage): Bill {
  const floorKva = (c.floorPct / 100) * c.contractKva;
  const billingKva = Math.round(Math.max(u.mdKva, floorKva));
  const shift = c.singleShift ? 0.6 : 1;
  const excessKva = pos(u.mdKva - c.contractKva);
  const winter = isWinter(u.month);
  const demand = r2(billingKva * c.demandRate * shift);
  const energy = r2(u.kvah * c.energyRate);
  const wheeling = r2(u.kvah * c.wheelingRate);
  const tod = c.zones.map((z, i) => ({ z, pct: winter ? z.winterPct : z.summerPct, kvah: u.zoneKvah[i] ?? 0 }));
  const todTotal = r2(tod.reduce((s, t) => s + (t.pct / 100) * c.energyRate * t.kvah, 0));
  const fuel = r2(u.kvah * c.fuelRate);
  const base = r2(demand + energy + wheeling + todTotal + fuel);
  const excess = r2((excessKva * c.demandRate * c.excessPct) / 100);
  const duty = r2((c.dutyPct / 100) * (base + (c.dutyOnExcess ? excess : 0)));
  const saleTax = r2(u.kwh * c.saleTaxRate);
  const bulk = r2(0.07 * pos(Math.min(u.kvah, 1e6) - 1e5) + 0.09 * pos(Math.min(u.kvah, 5e6) - 1e6) + 0.11 * pos(u.kvah - 5e6));
  const loadFactorPct = c.contractKva > 0 ? (100 * u.kvah) / (c.contractKva * daysInMonth(u.month) * 24) : 0;
  const lfPct = excessKva > 0 ? 0 : Math.min(15, 0.75 * pos(Math.min(loadFactorPct, 85) - 75) + pos(loadFactorPct - 85));
  const lf = r2((energy * lfPct) / 100);
  const lines: BillLine[] = [
    {
      id: "demand",
      label: "Demand charge",
      how: `${n(billingKva)} kVA × ₹${c.demandRate}${c.singleShift ? " × 60% (single shift)" : ""}. ${u.mdKva >= floorKva ? "Set by your highest demand." : `Set by the ${c.floorPct}% minimum, not by your highest demand of ${n(u.mdKva)} kVA.`}`,
      amount: demand,
    },
    { id: "energy", label: "Energy charge", how: `${n(u.kvah)} kVAh × ₹${c.energyRate}`, amount: energy },
    { id: "wheeling", label: "Wheeling charge", how: `${n(u.kvah)} kVAh × ₹${c.wheelingRate}`, amount: wheeling },
    { id: "tod", label: "Time-of-day adjustment", how: tod.map((t) => `${t.z.label} ${n(t.kvah)} kVAh at ${t.pct > 0 ? "+" : ""}${t.pct}%`).join(", ") || "No zones set", amount: todTotal },
    { id: "fuel", label: "Fuel adjustment", how: `${n(u.kvah)} kVAh × ₹${c.fuelRate}. Changes every month.`, amount: fuel },
    { id: "excess", label: "Above contract demand", how: excessKva > 0 ? `${n(excessKva, 1)} kVA × ₹${c.demandRate} × ${c.excessPct}%` : "Demand stayed within the contract", amount: excess },
    { id: "duty", label: "Electricity duty", how: `${c.dutyPct}% of the charges${c.dutyOnExcess ? "" : ", not counting any excess-demand charge"}`, amount: duty },
    { id: "saletax", label: "Tax on sale", how: `${n(u.kwh)} kWh × ₹${c.saleTaxRate}`, amount: saleTax },
    { id: "bulk", label: "Bulk-use rebate", how: u.kvah > 1e5 ? "On use above 1 lakh kVAh" : "Starts above 1 lakh kVAh", amount: -bulk },
    { id: "loadfactor", label: "Load-factor rebate", how: `Load factor ${loadFactorPct.toFixed(1)}%. Starts above 75%.`, amount: -lf },
  ];
  const total = r2(lines.reduce((s, l) => s + l.amount, 0));
  const dutyUp = 1 + c.dutyPct / 100;
  return {
    lines,
    total,
    billingKva,
    floorKva,
    excessKva,
    loadFactorPct,
    perKwh: u.kwh > 0 ? total / u.kwh : null,
    nextKva: u.mdKva < floorKva ? 0 : c.demandRate * shift * dutyUp + (u.mdKva >= c.contractKva ? (c.demandRate * c.excessPct * (c.dutyOnExcess ? dutyUp : 1)) / 100 : 0),
  };
}

export interface DemandWindow {
  day: string;
  startMin: number;
  kva: number;
}

/**
 * Demand per window for one day, from energy per local minute (kWh, 1440 long).
 * The other load is added arithmetically, which can only overstate the peak.
 */
export function dayDemand(c: BillConfig, day: string, minuteKwh: ArrayLike<number>, working: boolean): DemandWindow[] {
  const cum = new Float64Array(1441);
  for (let m = 0; m < 1440; m++) {
    const other = working && m >= c.otherFromMin && m < c.otherToMin ? c.otherKva / 60 : 0;
    cum[m + 1] = cum[m] + (minuteKwh[m] ?? 0) / c.powerFactor + other;
  }
  const out: DemandWindow[] = [];
  for (let m = c.demandFromMin; m + c.windowMin <= c.demandToMin; m += c.stepMin) out.push({ day, startMin: m, kva: ((cum[m + c.windowMin] - cum[m]) * 60) / c.windowMin });
  return out;
}

const inZone = (z: BillZone, m: number) => (z.startMin < z.endMin ? m >= z.startMin && m < z.endMin : m >= z.startMin || m < z.endMin);

/** kWh and kVAh for a day, split into the bill's zones, including the other load. */
export function dayUsage(c: BillConfig, minuteKwh: ArrayLike<number>, working: boolean) {
  let kwh = 0;
  const zones = c.zones.map(() => 0);
  let kvah = 0;
  for (let m = 0; m < 1440; m++) {
    const other = working && m >= c.otherFromMin && m < c.otherToMin ? c.otherKva / 60 : 0;
    const k = (minuteKwh[m] ?? 0) + other * c.powerFactor;
    const a = k / c.powerFactor;
    kwh += k;
    kvah += a;
    c.zones.forEach((z, i) => {
      if (inZone(z, m)) zones[i] += a;
    });
  }
  return { kwh, kvah, zoneKvah: zones };
}

export interface WhatIf {
  contractKva: number;
  powerFactor: number;
  /** kVA taken off the highest demand. */
  peakCutKva: number;
  /** Percent of the most expensive zone's use moved to the cheapest zone. */
  shiftPct: number;
}

/** The same month with a different contract, power factor, peak or timing. Production is unchanged. */
export function whatIf(c: BillConfig, u: BillUsage, w: WhatIf): Bill {
  const k = c.powerFactor / w.powerFactor;
  const pct = (z: BillZone) => (isWinter(u.month) ? z.winterPct : z.summerPct);
  const zoneKvah = u.zoneKvah.map((v) => v * k);
  if (c.zones.length > 1) {
    const order = c.zones.map((_, i) => i).sort((a, b) => pct(c.zones[a]) - pct(c.zones[b]));
    const from = order[order.length - 1];
    const moved = (zoneKvah[from] * w.shiftPct) / 100;
    zoneKvah[from] -= moved;
    zoneKvah[order[0]] += moved;
  }
  return computeBill({ ...c, contractKva: w.contractKva, powerFactor: w.powerFactor }, { ...u, kvah: u.kvah * k, zoneKvah, mdKva: pos(u.mdKva * k - w.peakCutKva) });
}

/** Contract demand with the lowest bill for these monthly peaks, in steps of 5 kVA. */
export function bestContract(c: BillConfig, months: BillUsage[]): { contractKva: number; yearlySaving: number } | null {
  if (!months.length) return null;
  const cost = (kva: number) => months.reduce((s, u) => s + computeBill({ ...c, contractKva: kva }, u).total, 0) / months.length;
  const top = Math.max(c.contractKva, ...months.map((m) => m.mdKva)) * 1.4;
  let best = c.contractKva;
  let low = cost(best);
  for (let k = 50; k <= top; k += 5) {
    const v = cost(k);
    if (v < low - 0.01) {
      low = v;
      best = k;
    }
  }
  return { contractKva: best, yearlySaving: (cost(c.contractKva) - low) * 12 };
}
