/** Where the view stands for each place: what it looks at, turn, height angle and distance. */
export type ViewName = "home" | "furnace" | "moulding" | "scrap" | "meter" | "board" | "cut";
export type Spot = Exclude<ViewName, "home" | "cut">;

export const VIEWS: Record<ViewName, [[number, number, number], number, number, number]> = {
  home: [[0.9, 1.5, -1.2], 0.16, 0.36, 15.6],
  furnace: [[-1.9, 1.6, -1.75], 0.72, 0.42, 6.4],
  moulding: [[4.6, 0.6, 0.8], 0.2, 0.5, 7.4],
  scrap: [[5.2, 0.6, -3], 0.1, 0.5, 6],
  meter: [[-4.7, 1, -2.8], 0.62, 0.14, 4],
  board: [[2.96, 1.75, -4.4], 0.02, 0.08, 4.9],
  cut: [[0, 0.93, 0], 0.79, 0.2, 6.2],
};

export const SPOTS: { id: Spot; label: string; pin: [number, number, number] }[] = [
  { id: "furnace", label: "Furnace", pin: [-1.9, 2.75, -1.75] },
  { id: "moulding", label: "Moulding line", pin: [3.6, 0.6, 0.9] },
  { id: "scrap", label: "Scrap bay", pin: [5.9, 1.05, -3] },
  { id: "meter", label: "Meter and bill", pin: [-4.9, 2.05, -2.7] },
  { id: "board", label: "Planning board", pin: [2.96, 2.42, -4.3] },
];

export const isSpot = (v: string | null): v is Spot => SPOTS.some((s) => s.id === v);

/** Remembers on this device whether someone wants the 3D or the list. */
export const VIEW_COOKIE = "ft_view";
