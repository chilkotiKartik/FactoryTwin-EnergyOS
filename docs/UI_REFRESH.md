# UI refresh: "control room" theme

Design direction taken from the ui-ux-pro-max skill (`--design-system` for a real-time
industrial energy dashboard, variance 6 / motion 7 / density 8): dark tech base, glass
surfaces, status-green energy accent, Fira Sans + Fira Code, transform/opacity-only motion,
`prefers-reduced-motion` respected everywhere.

## What changed
- **Theme**: dark navy canvas with a slow-drifting aurora and an engineering grid behind
  everything; all colour tokens remapped in `globals.css`, semantic meaning unchanged
  (amber = warning/opportunity, teal = validated, red = critical, violet = simulation).
- **Glass panels** with a cursor-following edge light (`components/fx/spotlight.tsx`,
  one rAF-throttled listener for the whole app) and a green/cyan heading accent.
- **KPIs count up** from 0 when they scroll into view (`components/fx/count-up.tsx`),
  written straight to the DOM; screen readers and the final frame read the exact value.
- **Decision loop**: progress line glows with energy flowing along it, steps spring in,
  steps needing attention pulse, hover lifts each card.
- **Furnace power chart**: gradient, glowing trace that draws itself in, filled area,
  gradient heat blocks, glowing flagged heats and cursor dot, glass tooltip.
- **Other charts**: gradient bars (flagged heat glows amber), gradient area trend line,
  recommended schedule bars glow teal, tariff split bar grows in.
- **Shell**: glass sidebar with sliding gradient active indicator, live-status logo,
  "Advisory mode" card; glass top bar; pulsing simulation/notification badges; shimmering
  simulation banner.
- **Buttons**: energy-gradient primary with a light sweep on hover and press feedback;
  gradient amber/teal/red variants.
- **Login**: animated hero showing a furnace day (trace draws in, scan line sweeps,
  the holding heat glows), glass sign-in card.
- **Page entrance**: sections rise in with a short stagger on every page (CSS only).
- **Print**: print stylesheet restores a white, plain layout for reports.

No data, logic, routes or test IDs changed. Unit/integration (66) and e2e demo flow (9) pass.

## v2: multi-page structure

- **Public website** (`/`, `/platform`, `/architecture`) with its own navigation: hero, impact figures, problem, how it works, module grid, trust, product shots, a section per module, architecture layers, security and the API reference. Scroll-driven reveals (CSS only).
- **Dashboard split into three pages** with tabs: Overview, Energy & heats, Cost & savings; also listed in the sidebar.
- **REST API v1** for every main read: summary, daily series, heats, heat detail, anomalies, recommendations, current user.
- **3 new end-to-end tests** (public site, dashboard tabs, API auth and data); 12 e2e + 66 unit/integration pass.
