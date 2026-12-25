/** The colour of the sky through the working day. Always light enough for black text. */
const STOPS: [number, string, string][] = [
  [345, "#a9bfd6", "#f6dfca"],
  [450, "#a8d0e4", "#f1f1e4"],
  [600, "#98d0e8", "#e6f4f1"],
  [780, "#8dcdea", "#e0f3f5"],
  [960, "#a4d0df", "#f6eed6"],
  [1080, "#b5b9d3", "#f8d9bd"],
];

const channels = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const mix = (a: string, b: string, k: number) => {
  const [p, q] = [channels(a), channels(b)];
  return `rgb(${p.map((v, i) => Math.round(v + (q[i] - v) * k)).join(" ")})`;
};

export function skyAt(minute: number) {
  const next = Math.max(1, STOPS.findIndex(([m]) => m >= minute) === -1 ? STOPS.length - 1 : STOPS.findIndex(([m]) => m >= minute));
  const [m0, top0, low0] = STOPS[next - 1];
  const [m1, top1, low1] = STOPS[next];
  const k = Math.min(1, Math.max(0, (minute - m0) / (m1 - m0)));
  const day = Math.min(1, Math.max(0, (minute - 330) / 780));
  return {
    background: `linear-gradient(${mix(top0, top1, k)}, ${mix(low0, low1, k)} 88%)`,
    /** Where the sun is: a low arc over the plant, as a share of the scene. */
    sun: { x: 7 + day * 86, y: 60 - Math.sin(day * Math.PI) * 47 },
  };
}
