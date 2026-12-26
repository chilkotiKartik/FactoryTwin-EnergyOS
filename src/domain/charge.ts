/**
 * Charge mix for an iron melt: what the scrap will give, and what to add to reach the grade.
 *
 *   base %     = Σ (kg · yield · element%) / Σ (kg · yield)
 *   addition   = (target% − base%) · liquid kg / (content% · recovery)
 *   CE         = C + (Si + P) / 3
 *
 * This is the hand calculation used in foundry guides. Compositions are typical values
 * until the user enters their own test certificates, and the spectrometer always decides.
 */

export const ELEMENTS = ["C", "Si", "Mn", "S", "P"] as const;
export type Element = (typeof ELEMENTS)[number];
export type Composition = Record<Element, number>;

export interface Material extends Composition {
  id: string;
  name: string;
  /** Share of the charged weight that becomes liquid metal, percent. */
  yieldPct: number;
  /** ₹ per kg, or null when nobody has entered one. */
  price: number | null;
  /** Largest share of the charge this material may be, percent. */
  maxPct: number;
}

export interface Additive {
  id: string;
  name: string;
  element: "C" | "Si" | "Mn";
  contentPct: number;
  recoveryPct: number;
  price: number | null;
}

export interface GradeTarget {
  id: string;
  name: string;
  min: Partial<Composition>;
  max: Partial<Composition>;
  aim: { C: number; Si: number; Mn: number };
  /** Silicon that arrives later with the magnesium treatment, percent. The furnace must be lower by this. */
  siLater: number;
  note: string;
}

export interface ChargeSettings {
  materials: Material[];
  additives: Additive[];
  meltLossPct: { C: number; Si: number; Mn: number };
  source: string;
}

export const DEFAULT_CHARGE: ChargeSettings = {
  materials: [
    { id: "steel", name: "Steel scrap", C: 0.1, Si: 0.1, Mn: 0.3, S: 0.02, P: 0.03, yieldPct: 97, price: null, maxPct: 60 },
    { id: "returns", name: "Own returns (grey)", C: 3.2, Si: 1.7, Mn: 0.7, S: 0.08, P: 0.1, yieldPct: 96, price: null, maxPct: 50 },
    { id: "pig", name: "Pig iron", C: 4, Si: 1.5, Mn: 0.7, S: 0.04, P: 0.05, yieldPct: 98, price: null, maxPct: 40 },
    { id: "cast", name: "Bought cast-iron scrap", C: 3.3, Si: 2.2, Mn: 0.65, S: 0.15, P: 0.3, yieldPct: 94, price: null, maxPct: 30 },
  ],
  additives: [
    { id: "carb", name: "Carburiser", element: "C", contentPct: 98, recoveryPct: 85, price: null },
    { id: "fesi", name: "Ferro-silicon 75", element: "Si", contentPct: 75, recoveryPct: 90, price: null },
    { id: "femn", name: "Ferro-manganese 75", element: "Mn", contentPct: 75, recoveryPct: 92, price: null },
  ],
  meltLossPct: { C: 0, Si: 0, Mn: 0 },
  source: "Typical values from foundry handbooks. Replace with your own scrap analysis and supplier certificates.",
};

export const GRADES: GradeTarget[] = [
  {
    id: "FG260",
    name: "FG260 grey iron",
    min: { C: 3.1, Si: 1.6, Mn: 0.6, S: 0.06 },
    max: { C: 3.4, Si: 2.1, Mn: 0.8, S: 0.12, P: 0.15 },
    aim: { C: 3.2, Si: 1.9, Mn: 0.7 },
    siLater: 0,
    note: "Typical range. The right carbon equivalent depends on the casting's wall thickness.",
  },
  {
    id: "SG500",
    name: "SG500/7 ductile iron",
    min: { C: 3.5, Si: 2.2 },
    max: { C: 3.6, Si: 2.5, Mn: 0.35, S: 0.02, P: 0.05 },
    aim: { C: 3.55, Si: 2.35, Mn: 0.25 },
    siLater: 1,
    note: "Typical final range for 13–25 mm walls. Magnesium treatment and inoculation add silicon after the furnace. Residual magnesium of 0.03–0.06% is checked separately.",
  },
];

export interface ChargeLine {
  materialId: string;
  kg: number;
}

export interface Addition {
  additive: Additive;
  kg: number;
}

export interface ChemistryCheck {
  element: Element;
  base: number;
  /** After additions, before any treatment. */
  final: number;
  min: number | null;
  max: number | null;
  status: "OK" | "LOW" | "HIGH";
  advice: string;
}

export interface ChargeResult {
  chargedKg: number;
  liquidKg: number;
  additions: Addition[];
  chemistry: ChemistryCheck[];
  ce: number;
  liquidusCe: number;
  /** Manganese needed to tie up the sulphur in grey iron: 1.7·S + 0.3. */
  mnForSulphur: number;
  ok: boolean;
  /** ₹ for the whole charge, null when any used item has no price. */
  cost: number | null;
  costPerTonne: number | null;
}

const LOSS = (s: ChargeSettings, e: Element) => 1 - (e === "C" || e === "Si" || e === "Mn" ? s.meltLossPct[e] : 0) / 100;

export function computeCharge(settings: ChargeSettings, target: GradeTarget, lines: ChargeLine[]): ChargeResult | null {
  const used = lines.map((l) => ({ kg: l.kg, m: settings.materials.find((m) => m.id === l.materialId) })).filter((l): l is { kg: number; m: Material } => Boolean(l.m) && l.kg > 0);
  const chargedKg = used.reduce((s, l) => s + l.kg, 0);
  const liquidKg = used.reduce((s, l) => s + (l.kg * l.m.yieldPct) / 100, 0);
  if (liquidKg <= 0) return null;
  const base = Object.fromEntries(ELEMENTS.map((e) => [e, (used.reduce((s, l) => s + ((l.kg * l.m.yieldPct) / 100) * l.m[e], 0) / liquidKg) * LOSS(settings, e)])) as Composition;
  const aim: Record<"C" | "Si" | "Mn", number> = { ...target.aim, Si: target.aim.Si - target.siLater };
  const additions: Addition[] = [];
  const final = { ...base };
  for (const a of settings.additives) {
    const gap = aim[a.element] - base[a.element];
    if (gap <= 0.005) continue;
    additions.push({ additive: a, kg: (gap * liquidKg) / 100 / ((a.contentPct / 100) * (a.recoveryPct / 100)) });
    final[a.element] = aim[a.element];
  }
  const EPS = 0.005;
  const chemistry = ELEMENTS.map((e): ChemistryCheck => {
    const shift = e === "Si" ? target.siLater : 0;
    const lo = target.min[e];
    const hi = target.max[e];
    const min = lo === undefined ? null : lo - shift;
    const max = hi === undefined ? null : hi - shift;
    const status = max !== null && final[e] > max + EPS ? "HIGH" : min !== null && final[e] < min - EPS ? "LOW" : "OK";
    const advice =
      status === "HIGH"
        ? e === "S" || e === "P"
          ? "Nothing added to the furnace removes this. Use less of the scrap that carries it."
          : "Already too high before additions. Use more steel scrap to dilute it."
        : status === "LOW"
          ? e === "S"
            ? "Low sulphur makes grey iron harder to inoculate. Iron sulphide is the usual correction."
            : "No additive is set up for this element."
          : "";
    return { element: e, base: base[e], final: final[e], min, max, status, advice };
  });
  const siAtPour = final.Si + target.siLater;
  const prices = [...used.map((l) => (l.m.price === null ? null : l.kg * l.m.price)), ...additions.map((a) => (a.additive.price === null ? null : a.kg * a.additive.price))];
  const cost = prices.some((p) => p === null) ? null : prices.reduce<number>((s, p) => s + p!, 0);
  return {
    chargedKg,
    liquidKg,
    additions,
    chemistry,
    ce: final.C + (siAtPour + final.P) / 3,
    liquidusCe: final.C + siAtPour / 4 + final.P / 2,
    mnForSulphur: 1.7 * final.S + 0.3,
    ok: chemistry.every((c) => c.status === "OK"),
    cost,
    costPerTonne: cost === null ? null : (cost * 1000) / liquidKg,
  };
}

/**
 * Cheapest mix on a 5% grid that reaches the grade, additions included. Every
 * combination within each material's limit is tried, so nothing on the grid is missed.
 */
export function cheapestMix(settings: ChargeSettings, target: GradeTarget, chargeKg: number): { lines: ChargeLine[]; result: ChargeResult; tried: number } | null {
  const mats = settings.materials.filter((m) => m.price !== null && m.maxPct > 0).slice(0, 6);
  if (!mats.length || settings.additives.some((a) => a.price === null)) return null;
  let best: { lines: ChargeLine[]; result: ChargeResult } | null = null;
  let tried = 0;
  const step = (i: number, left: number, acc: ChargeLine[]) => {
    const m = mats[i];
    const cap = Math.min(left, Math.floor(m.maxPct / 5) * 5);
    if (i === mats.length - 1) {
      if (left > cap) return;
      const lines = [...acc, { materialId: m.id, kg: (left / 100) * chargeKg }].filter((l) => l.kg > 0);
      const result = computeCharge(settings, target, lines);
      tried++;
      if (result?.ok && result.costPerTonne !== null && (!best || result.costPerTonne < best.result.costPerTonne! - 1e-6)) best = { lines, result };
      return;
    }
    for (let p = 0; p <= cap; p += 5) step(i + 1, left - p, [...acc, { materialId: m.id, kg: (p / 100) * chargeKg }]);
  };
  step(0, 100, []);
  return best ? { ...(best as { lines: ChargeLine[]; result: ChargeResult }), tried } : null;
}
