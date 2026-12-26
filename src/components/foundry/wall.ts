/**
 * Share of the lining left at height y (0 the floor of the pot, 1 the rim), when `left` remains at the thinnest point.
 * Wear is greatest at the slag line. The shape between the points is an illustration.
 */
export const wallShare = (y: number, left: number) => 1 - (1 - left) * (0.34 + 0.66 * Math.exp(-(((y - 0.74) / 0.15) ** 2)));
