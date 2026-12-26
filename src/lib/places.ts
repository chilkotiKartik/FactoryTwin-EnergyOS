/** The six places in the foundry. Every page of the portal belongs to exactly one. */
export type PlaceId = "furnace" | "moulding" | "scrap" | "meter" | "board" | "office";
export type PlacePage = { href: string; label: string; count?: "anomalies" | "approvals"; audit?: true; sim?: true };
export type Place = { id: PlaceId; label: string; short: string; pages: PlacePage[] };

export const HOME = "/dashboard";

export const PLACES: Place[] = [
  {
    id: "furnace",
    label: "Furnace",
    short: "Furnace",
    pages: [
      { href: "/lining", label: "Furnace lining" },
      { href: "/heats", label: "Heat log" },
      { href: "/anomalies", label: "Anomalies", count: "anomalies" },
      { href: "/dashboard/energy", label: "Energy & heats" },
    ],
  },
  {
    id: "moulding",
    label: "Moulding line",
    short: "Moulds",
    pages: [
      { href: "/shift", label: "Shift log" },
      { href: "/live", label: "Live shift" },
    ],
  },
  { id: "scrap", label: "Scrap bay", short: "Scrap", pages: [{ href: "/charge", label: "Charge mix" }] },
  {
    id: "meter",
    label: "Meter and bill",
    short: "Meter",
    pages: [
      { href: "/bill", label: "Electricity bill" },
      { href: "/meters", label: "Meter data" },
      { href: "/dashboard/cost", label: "Cost & savings" },
      { href: "/tariffs", label: "Tariffs" },
      { href: "/reports/carbon", label: "Carbon" },
    ],
  },
  {
    id: "board",
    label: "Planning board",
    short: "Board",
    pages: [
      { href: "/optimizer", label: "Schedule" },
      { href: "/optimizer/stress", label: "Stress test" },
      { href: "/recommendations", label: "Approvals", count: "approvals" },
      { href: "/verification", label: "Verification" },
      { href: "/verification/proof", label: "Savings proof" },
    ],
  },
  {
    id: "office",
    label: "Office",
    short: "More",
    pages: [
      { href: "/reports", label: "Reports" },
      { href: "/reports/daily", label: "Daily report" },
      { href: "/audit", label: "Audit log", audit: true },
      { href: "/evidence", label: "Evidence" },
      { href: "/settings", label: "Settings" },
      { href: "/demo", label: "Demo scenarios", sim: true },
      { href: "/account", label: "Account" },
    ],
  },
];

const under = (path: string, href: string) => path === href || path.startsWith(`${href}/`);

/** The page an address belongs to: the longest match, so /reports/carbon is Carbon and not Reports. */
export function whereAmI(path: string): { place: Place; page: PlacePage } | null {
  let best: { place: Place; page: PlacePage } | null = null;
  for (const place of PLACES) for (const page of place.pages) if (under(path, page.href) && (!best || page.href.length > best.page.href.length)) best = { place, page };
  return best;
}

export function allowedPages(place: Place, may: { audit: boolean; sim: boolean }): PlacePage[] {
  return place.pages.filter((p) => (!p.audit || may.audit) && (!p.sim || may.sim));
}
