# The interface

The app is read on a shop floor, often in daylight and often on a phone. It should say what
happened, in ordinary words, and then show the evidence.

## Rules
- **Lead with a sentence.** The dashboard heading is written from the day's records
  (`src/domain/day-summary.ts`), for example "Heat 7 waited 45 minutes for its mould". The plan
  panel does the same (`src/domain/plan-status.ts`). Both are plain functions with unit tests.
- **Orange means holding, or more energy than expected.** Nothing else uses it. Holding is also
  hatched, so it can be told apart without colour.
- **Flat and light.** No glow, glass, gradients or entrance animations. The only motion is a short
  fade on menus and dialogs, and it stops when the device asks for reduced motion.
- **Ordinary words.** Sentence case everywhere. Stored codes such as `NO_METER_DATA` go through
  `plain()` in `src/lib/format.ts` before they are shown.
- **Say when data is simulated.** One line at the top of every page in a simulation factory, and a
  label beside figures that need it. Exports keep their full warning.

## Where things are
- Colours and type sizes: tokens at the top of `src/app/globals.css`. Use the tokens, not hex values.
- Typeface: Anek Latin, loaded in `src/app/layout.tsx`.
- Shared parts: `src/components/ui`. Menu and top bar: `src/components/shell`.
- Dashboard parts: `src/components/dashboard` (`furnace-strip`, `figures`, `heat-table`).

## Checks
Text contrast is at least 4.5:1. No page scrolls sideways at 393 px. Controls show a visible focus ring.
