# The interface

The app is read on a shop floor, often in daylight and often on a phone. It should say what
happened, in ordinary words, and then show the evidence.

## The idea
Older plants log furnace power on a paper chart recorder: a pen draws on a gridded roll with feed
holes along its edges. That is the main picture in the app (`src/components/recorder`). The front
page and the dashboard use the same paper, set in a dark frame like a control cabinet.
- The pen shows the time, what the furnace is doing, and the energy and cost so far. Drag it, use the
  arrow keys, or press "Play the day".
- The front page draws the optimiser's own sample day, worked out when the page loads. "Planned"
  slides the heats to their cheaper times.
- The dashboard draws real rows from the meter table. A missing reading leaves a blank, never a join.

## The cartoons
The public pages are drawn like old plant safety posters: black ink, flat colours, big noses.
- All drawings are our own SVG code in `src/components/cartoon`. No stock art and no generated images.
- The furnace has four moods: melting, holding, empty and pouring. On the front page a 3D version follows the pen.
- `Shape` puts the colour slightly off its black outline, and `Drawing` shakes the lines, so nothing looks ruler-drawn.
- Poster lettering (`.poster`, Londrina Solid) is for public pages and the "not found" page. The app itself stays plain.
- Times and costs in the comic come from `src/domain/sample-day.ts`. Don't type them in by hand.
- Pages: `/` home, `/comic`, `/people`, `/posters` (each prints on A4), `/words`, `/questions`.
- Studied, not copied: National Safety Council workplace posters from the 1950s and 60s.

## The front page: one foundry, one day
The chart's pen moves the whole picture: the sky, the sun, the shadows, the furnace, the wall clock and meter, and a pile with one casting for each heat poured.
- **Orange is for hot metal** (and the waiting marked on the chart). Backgrounds are sky, paper or pale steel; the mould is blue; gloves are yellow. Don't use orange as a page background.
- `recorder/sky.ts` has the sky colours by time of day. They must stay light enough for black text; a unit test checks this.
- `recorder/hero-day.tsx` works out the moment and passes it to the scene. When played, the day slows down around each pour.
- `scene3d/toys.ts` builds the cast, `plant.ts` the island and building, `stage.ts` the light, camera and acting. All from simple shapes: no model files or bought assets.
- `live-scene.tsx` puts the 3D on top of a drawing. The drawing stays if there is no graphics card, with data saver on, after an error, and on paper.
- three.js (MIT) is fetched only when the scene is near the screen and the machine can run it. Drawing stops when it is out of sight, and it uses fewer pixels on slow machines.
- With 3D, the day plays once by itself. People who ask for less motion get a still picture that follows the pen. Everyone else gets a pause button.
- Posters lean towards the mouse (`.tilt`) and comic panels stand up as they scroll in (`.panel-in`). Both are plain CSS. The app's working pages don't move.

## Rules
- **Lead with a sentence.** The dashboard heading is written from the day's records
  (`src/domain/day-summary.ts`), for example "Heat 7 waited 45 minutes for its mould". The plan
  panel does the same (`src/domain/plan-status.ts`). Both are plain functions with unit tests.
- **Orange means holding, or more energy than expected.** Nothing else uses it. Holding is also
  hatched, so it can be told apart without colour.
- **Flat.** Light pages in a dark frame. No glow, glass or entrance animations. Things move only when
  someone asks: playing the day, switching the plan, opening a menu. With reduced motion set, they go
  straight to the result.
- **Wide letters** (`.wide`) are for page headings and lead figures only.
- **Ordinary words.** Sentence case everywhere. Stored codes such as `NO_METER_DATA` go through
  `plain()` in `src/lib/format.ts` before they are shown.
- **Say when data is simulated.** One line at the top of every page in a simulation factory, and a
  label beside figures that need it. Exports keep their full warning.

## Where things are
- Colours and type sizes: tokens at the top of `src/app/globals.css`. Use the tokens, not hex values.
- Typeface: Anek Latin, loaded in `src/app/layout.tsx`.
- Shared parts: `src/components/ui`. Menu and top bar: `src/components/shell`.
- Chart drawing and running totals: `src/domain/day-trace.ts`, with unit tests.
- Dashboard parts: `src/components/dashboard` (`furnace-strip`, `figures`, `heat-table`).

## Checks
Text contrast is at least 4.5:1. No page scrolls sideways at 393 px. Controls show a visible focus ring.
