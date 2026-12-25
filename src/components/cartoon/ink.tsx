import { useId } from "react";

/** The print colours: black ink, one orange, and a few flat tints, like an old plant safety poster. */
export const C = {
  ink: "#12181a",
  paper: "#fbfcf6",
  orange: "#ee5a1c",
  rust: "#b8420f",
  yellow: "#ffcf4a",
  steel: "#c4cfcc",
  steelDark: "#8b9b9a",
  teal: "#3d6672",
  skin: "#cf8f63",
  skinDark: "#a96a42",
  sand: "#e2c48f",
  sky: "#bfe0ea",
  blue: "#5f9fb8",
  haze: "#f6dcc0",
};

/**
 * A drawing. The filter shakes every line a little so nothing is ruler-straight.
 * Leave `label` out when the words next to the drawing already say it.
 */
export function Drawing({ viewBox, label, className, cover, children }: { viewBox: string; label?: string; className?: string; /** Fill the box and crop, standing on the bottom edge. */ cover?: boolean; children: React.ReactNode }) {
  const id = `ink${useId().replace(/[^a-z0-9]/gi, "")}`;
  return (
    <svg viewBox={viewBox} preserveAspectRatio={cover ? "xMidYMax slice" : undefined} className={className} role={label ? "img" : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <filter id={id} x="-5%" y="-5%" width="110%" height="110%">
        <feTurbulence type="fractalNoise" baseFrequency="0.022" numOctaves="2" seed="7" />
        <feDisplacementMap in="SourceGraphic" scale="5" xChannelSelector="R" yChannelSelector="G" />
      </filter>
      <g filter={`url(#${id})`} strokeLinecap="round" strokeLinejoin="round">
        {children}
      </g>
    </svg>
  );
}

/** A filled shape. The colour sits up and left of its black shape, so the line is heavy underneath and thin on top, like a brush. */
export function Shape({ d, fill, w = 5 }: { d: string; fill: string; w?: number }) {
  return (
    <>
      <path d={d} fill={C.ink} stroke={C.ink} strokeWidth={w * 1.7} />
      <path d={d} fill={fill} transform={`translate(${-w * 0.28} ${-w * 0.42})`} />
    </>
  );
}

export function Line({ d, w = 5, color = C.ink }: { d: string; w?: number; color?: string }) {
  return <path d={d} fill="none" stroke={color} strokeWidth={w} />;
}

export function Blob({ d, fill = C.ink }: { d: string; fill?: string }) {
  return <path d={d} fill={fill} />;
}

/** An arm or a leg: a thick bent tube. */
export function Limb({ d, fill, w = 26 }: { d: string; fill: string; w?: number }) {
  return (
    <>
      <path d={d} fill="none" stroke={C.ink} strokeWidth={w + 8} />
      <path d={d} fill="none" stroke={fill} strokeWidth={w} transform="translate(-1.2 -1.8)" />
    </>
  );
}

export function At({ x, y, s = 1, r = 0, flip, children }: { x: number; y: number; s?: number; r?: number; flip?: boolean; children: React.ReactNode }) {
  return <g transform={`translate(${x} ${y}) rotate(${r}) scale(${flip ? -s : s} ${s})`}>{children}</g>;
}

/** A work glove, palm to the left, thumb up. */
export function Glove({ x, y, r = 0, s = 1, fill = C.yellow, flip }: { x: number; y: number; r?: number; s?: number; fill?: string; flip?: boolean }) {
  return (
    <At x={x} y={y} r={r} s={s} flip={flip}>
      <Shape fill={fill} w={4.5} d="M-16 -13 C-8 -18 2 -18 6 -14 C4 -24 8 -33 15 -31 C22 -29 17 -17 20 -11 C34 -11 36 -4 31 -1 C36 3 33 9 28 9 C30 15 24 18 20 17 C10 21 -6 20 -16 13 Z" />
      <Line d="M18 -2 L29 -2 M17 8 L27 8" w={3} />
    </At>
  );
}

/** A closed hand, for hips and handles. */
export function Fist({ x, y, r = 0, s = 1, fill = C.yellow, flip }: { x: number; y: number; r?: number; s?: number; fill?: string; flip?: boolean }) {
  return (
    <At x={x} y={y} r={r} s={s} flip={flip}>
      <Shape fill={fill} w={4.5} d="M-18 -13 C-8 -20 14 -21 22 -14 C30 -8 30 10 22 16 C12 22 -8 20 -18 13 Z" />
      <Line d="M12 -8 L22 -7 M12 2 L24 2 M11 11 L21 11" w={3} />
    </At>
  );
}

export function Sweat({ x, y, s = 1, r = 0 }: { x: number; y: number; s?: number; r?: number }) {
  return (
    <At x={x} y={y} s={s} r={r}>
      <Shape fill={C.paper} w={3.5} d="M0 -13 C8 -2 10 5 6 10 C2 15 -6 14 -8 8 C-10 2 -5 -4 0 -13 Z" />
    </At>
  );
}
