/**
 * Grid emission factors by Indian financial year (April to March), and the one
 * carbon figure this meter can support: electricity CO₂ of melting per tonne.
 */

export interface GridFactor {
  fy: string;
  from: string;
  to: string;
  kgPerKwh: number;
  source: string;
  url: string;
}

const V22 = "https://cea.nic.in/wp-content/uploads/baseline/2026/09/User_Guide__Version_22.0.pdf";
export const GRID_FACTORS: GridFactor[] = [
  { fy: "2023-24", from: "2023-04-01", to: "2024-03-31", kgPerKwh: 0.727, source: "CEA CO₂ Baseline Database v20.0", url: "https://cea.nic.in/wp-content/uploads/2021/03/User_Guide_Version_20.0.pdf" },
  { fy: "2024-25", from: "2024-04-01", to: "2025-03-31", kgPerKwh: 0.71, source: "CEA CO₂ Baseline Database v22.0", url: V22 },
  { fy: "2025-26", from: "2025-04-01", to: "2026-03-31", kgPerKwh: 0.675, source: "CEA CO₂ Baseline Database v22.0", url: V22 },
];

export const fiscalYear = (day: string): string => {
  const y = Number(day.slice(0, 4));
  const start = Number(day.slice(5, 7)) >= 4 ? y : y - 1;
  return `${start}-${String((start + 1) % 100).padStart(2, "0")}`;
};

/** The factor for a day: its own year when published, otherwise the nearest published year. */
export function gridFactor(day: string): { factor: GridFactor; exact: boolean } {
  const hit = GRID_FACTORS.find((f) => day >= f.from && day <= f.to);
  if (hit) return { factor: hit, exact: true };
  return { factor: day < GRID_FACTORS[0].from ? GRID_FACTORS[0] : GRID_FACTORS[GRID_FACTORS.length - 1], exact: false };
}

export interface CarbonRow {
  month: string;
  days: number;
  kwh: number;
  tonnesMelted: number;
  factor: GridFactor;
  exact: boolean;
  kgCo2: number;
  perTonneMelted: number | null;
  perTonneGood: number | null;
}

/** Monthly electricity CO₂. A good tonne is poured metal that ends up as an accepted casting. */
export function carbonByMonth(days: { day: string; kwh: number; tonnes: number }[], goodYieldPct: number | null): CarbonRow[] {
  const by = new Map<string, { days: number; kwh: number; tonnes: number }>();
  for (const d of days) {
    const m = d.day.slice(0, 7);
    const c = by.get(m) ?? { days: 0, kwh: 0, tonnes: 0 };
    by.set(m, { days: c.days + (d.tonnes > 0 ? 1 : 0), kwh: c.kwh + d.kwh, tonnes: c.tonnes + d.tonnes });
  }
  return [...by]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([month, v]) => {
      const { factor, exact } = gridFactor(`${month}-15`);
      const kgCo2 = v.kwh * factor.kgPerKwh;
      const perTonneMelted = v.tonnes > 0 ? kgCo2 / v.tonnes : null;
      return { month, days: v.days, kwh: v.kwh, tonnesMelted: v.tonnes, factor, exact, kgCo2, perTonneMelted, perTonneGood: perTonneMelted !== null && goodYieldPct ? perTonneMelted / (goodYieldPct / 100) : null };
    });
}
