import * as T from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

import { wallShare } from "./wall";

type P3 = [number, number, number];

const flat = (color: number, o: T.MeshLambertMaterialParameters = {}) => new T.MeshLambertMaterial({ color, ...o });
const metal = (color: number, roughness: number, metalness: number) => new T.MeshStandardMaterial({ color, roughness, metalness });

export function materials() {
  return {
    green: flat(0x2f6f63),
    greenDark: flat(0x214f48),
    steel: metal(0x8d979c, 0.42, 0.75),
    dark: metal(0x2b3236, 0.6, 0.4),
    copper: metal(0xb8683c, 0.3, 0.9),
    lining: flat(0xe4ddcc),
    liningCut: flat(0xf3eee0, { side: T.DoubleSide }),
    yoke: metal(0x59646b, 0.5, 0.6),
    yellow: flat(0xe2b32c),
    concrete: flat(0xc3cbc8),
    bay: flat(0xaeb8b5),
    sand: flat(0xb79f78),
    sandDark: flat(0x4c443a),
    wall: flat(0xdde3e0),
    glass: flat(0xeaf6f8, { emissive: 0xcfe6ea, emissiveIntensity: 0.55 }),
    white: flat(0xf6f7f4),
    rust: flat(0x8a5b44),
    blue: flat(0x2d5f8f),
    molten: flat(0x2a0d04, { emissive: 0xff7a1c, emissiveIntensity: 1.5, side: T.DoubleSide }),
  };
}
type Mats = ReturnType<typeof materials>;

function mesh(g: T.BufferGeometry, m: T.Material, x = 0, y = 0, z = 0) {
  const o = new T.Mesh(g, m);
  o.position.set(x, y, z);
  o.castShadow = o.receiveShadow = true;
  return o;
}
const box = (w: number, h: number, d: number, m: T.Material, x: number, y: number, z: number, r = 0.015) => mesh(new RoundedBoxGeometry(w, h, d, 1, Math.min(r, w / 2.2, h / 2.2, d / 2.2)), m, x, y, z);
const cyl = (r: number, h: number, m: T.Material, x: number, y: number, z: number, n = 24, top = r) => mesh(new T.CylinderGeometry(top, r, h, n), m, x, y, z);

/** Many small parts of one material become one mesh, so the graphics chip draws them in one go. */
function pack(parts: T.Mesh[]) {
  const by = new Map<T.Material, T.BufferGeometry[]>();
  for (const o of parts) {
    o.updateMatrix();
    const g = (o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone()).applyMatrix4(o.matrix);
    o.geometry.dispose();
    const m = o.material as T.Material;
    const list = by.get(m);
    if (list) list.push(g);
    else by.set(m, [g]);
  }
  const out = new T.Group();
  for (const [m, gs] of by) {
    out.add(mesh(mergeGeometries(gs), m));
    gs.forEach((g) => g.dispose());
  }
  return out;
}

/** Everything with its own geometry under a group is thrown away before it is built again. */
export function wipe(q: T.Object3D) {
  q.traverse((o) => (o as T.Mesh).geometry?.dispose());
  q.clear();
}

/* ---------- the furnace ---------- */

const WALL = 0.165;
const IN = 0.42;
const H = 1.45;
const BASE = 0.2;
const OUT = IN + WALL;

const floorCurve = (y: number) => (y < 0.1 ? (0.1 - y) ** 2 * 9 : 0);
const inner = (y: number, left: number) => OUT - wallShare(y, left) * WALL;

function liningProfile(left: number): [number, number][] {
  const p: [number, number][] = [[0.0001, 0], [OUT, 0], [OUT, BASE + H]];
  for (let i = 30; i >= 0; i--) p.push([inner(i / 30, left) - floorCurve(i / 30), BASE + (i / 30) * H]);
  p.push([0.0001, BASE]);
  return p;
}
function metalProfile(left: number, level: number): [number, number][] {
  const p: [number, number][] = [[0.0001, BASE + 0.003]];
  for (let i = 0; i <= 24; i++) {
    const y = (i / 24) * level;
    p.push([inner(y, left) - 0.004 - floorCurve(y), BASE + 0.003 + y * H]);
  }
  p.push([0.0001, BASE + 0.003 + level * H + 0.02]);
  return p;
}

export interface FurnaceState {
  /** Share of the lining left at its thinnest point, 0 to 1. */
  left: number;
  level: number;
  /** How wide the furnace is cut open, in radians. */
  open: number;
}

export function buildFurnace(M: Mats, light: boolean) {
  const group = new T.Group();
  const coil = new T.Group();
  const lining = new T.Group();
  const melt = new T.Group();
  group.add(coil, lining, melt);
  const round = light ? 40 : 72;
  const lathe = (p: [number, number][], from: number, len: number) => new T.LatheGeometry(p.map(([x, y]) => new T.Vector2(x, y)), Math.max(12, Math.round((round * len) / 6.283)), from, len);
  const face = (p: [number, number][]) => new T.ShapeGeometry(new T.Shape(p.map(([x, y]) => new T.Vector2(x, y))));
  const cutCopper = M.copper.clone();
  cutCopper.side = T.DoubleSide;
  const dash = new T.LineDashedMaterial({ color: 0x1b2428, dashSize: 0.035, gapSize: 0.025 });
  const state: FurnaceState = { left: 1, level: 0.8, open: 0 };
  const built = { left: -1, level: -1, open: -1 };

  /** Rebuilds only the part that changed. True when the outline, and so the shadow, changed. */
  const build = () => {
    const newCut = state.open !== built.open;
    const newWall = newCut || state.left !== built.left;
    if (!newWall && state.level === built.level) return false;
    Object.assign(built, state);
    const { open, left, level } = state;
    const len = Math.PI * 2 - open;
    const s = Math.PI / 4 + open / 2;
    const cuts = open > 0.01 ? [s, s + len] : [];
    const turned = (phi: number) => {
      const f = new T.Group();
      f.rotation.y = phi - Math.PI / 2;
      return f;
    };
    const m = metalProfile(left, level);
    wipe(melt);
    melt.add(mesh(lathe(m, s, len), M.molten));
    for (const phi of cuts) {
      const f = turned(phi);
      f.add(mesh(face(m), M.molten, 0, 0, phi === s ? 0.002 : -0.002));
      melt.add(f);
    }
    if (newWall) {
      const p = liningProfile(left);
      wipe(lining);
      lining.add(mesh(lathe(p, s, len), M.lining));
      for (const phi of cuts) {
        const e = phi === s ? -1 : 1;
        const f = turned(phi);
        f.add(mesh(face(p), M.liningCut, 0, 0, e * -0.001));
        const asNew = liningProfile(1).slice(2, 33).map(([x, y]) => new T.Vector3(x, y, e * -0.006));
        const line = new T.Line(new T.BufferGeometry().setFromPoints(asNew), dash);
        line.computeLineDistances();
        f.add(line);
        lining.add(f);
      }
    }
    if (!newCut) return false;
    wipe(coil);
    const turns: T.BufferGeometry[] = [];
    for (let i = 0; i < 12; i++) {
      const c = new T.TorusGeometry(OUT + 0.075, 0.042, light ? 6 : 10, light ? 36 : 60, len);
      c.rotateX(Math.PI / 2);
      c.rotateY(-(Math.PI / 2 - s - len));
      c.translate(0, 0.27 + i * 0.112, 0);
      turns.push(c);
    }
    coil.add(mesh(mergeGeometries(turns), M.copper));
    const yokes: T.BufferGeometry[] = [];
    for (let i = 0; i < 10; i++) {
      const y = new RoundedBoxGeometry(0.16, 1.44, 0.13, 1, 0.01);
      y.translate(0, 0.89, OUT + 0.2);
      y.rotateY(s + ((i + 0.5) / 10) * len);
      yokes.push(y);
    }
    coil.add(mesh(mergeGeometries(yokes), M.yoke));
    for (const phi of cuts) {
      const holes: T.BufferGeometry[] = [];
      for (let i = 0; i < 12; i++) {
        const c = new T.RingGeometry(0.02, 0.042, 18);
        c.translate(OUT + 0.075, 0.27 + i * 0.112, 0);
        holes.push(c);
      }
      const f = turned(phi);
      f.add(mesh(mergeGeometries(holes), cutCopper));
      coil.add(f);
    }
    return true;
  };

  const W = 1.02;
  const parts: T.Mesh[] = [];
  for (const [x, z] of [[-W, -W], [W, -W], [-W, W]]) parts.push(box(0.13, 1.9, 0.13, M.green, x, 0.93, z));
  parts.push(box(2.2, 0.14, 0.16, M.green, 0, 0.05, -W), box(0.16, 0.14, 2.2, M.green, -W, 0.05, 0), box(2.2, 0.1, 0.14, M.green, 0, 1.82, -W), box(0.14, 0.1, 2.2, M.green, -W, 1.82, 0));
  for (let i = 0; i < 6; i++) parts.push(box(0.03, 1.5, 0.05, M.greenDark, -0.8 + i * 0.32, 0.95, -W - 0.02));
  parts.push(cyl(0.05, 0.9, M.steel, -W - 0.12, 0.7, -0.7, 16), cyl(0.075, 0.7, M.dark, -W - 0.12, 0.4, -0.7, 16));
  for (const z of [-0.35, -0.15]) {
    const path = new T.CatmullRomCurve3(([[-0.6, 0.4, z], [-1.25, 0.35, z], [-1.5, 0.1, z - 0.3], [-1.6, -0.15, z - 0.9]] as P3[]).map((v) => new T.Vector3(...v)));
    parts.push(mesh(new T.TubeGeometry(path, 24, 0.04, 10), M.dark));
  }
  const lid = new T.Group();
  lid.position.set(-0.95, 1.78, -0.95);
  lid.add(pack([cyl(0.6, 0.1, M.steel, 0.95, 0.06, 0.95, 40), cyl(0.5, 0.07, M.dark, 0.95, 0.14, 0.95, 40), box(1.4, 0.07, 0.09, M.yellow, 0.48, 0.23, 0.48)]));
  group.add(lid, pack(parts));
  const glow = new T.PointLight(0xff8a3a, 0, 5, 1.6);
  glow.position.set(0, 1.75, 0);
  group.add(glow);
  return { group, state, build, lid, glow };
}

/* ---------- the hall around it ---------- */

export const MOULD_SLOTS = 12;
export const slotX = (i: number) => 6.55 - i * 0.53;
export const FURNACE_AT: P3 = [-1.9, 0.68, -1.75];

export function buildHall(M: Mats, light: boolean) {
  const group = new T.Group();
  const p: T.Mesh[] = [];
  const floor = mesh(new T.PlaneGeometry(60, 60).rotateX(-Math.PI / 2), M.concrete);
  floor.castShadow = false;
  group.add(floor);

  // Walls, columns and windows
  p.push(box(17, 4.6, 0.2, M.wall, 0, 2.3, -4.6, 0.01), box(17, 0.9, 0.24, M.greenDark, 0, 0.45, -4.58, 0.01));
  for (let i = 0; i < 6; i++) {
    const x = -7.4 + i * 2.96;
    p.push(box(0.26, 4.9, 0.34, M.green, x, 2.45, -4.35));
    if (i === 5) break;
    p.push(box(2.1, 1.25, 0.06, M.glass, x + 1.48, 3.2, -4.47, 0.01), box(2.1, 0.05, 0.08, M.white, x + 1.48, 3.2, -4.44, 0.01));
    for (const k of [-0.5, 0, 0.5]) p.push(box(0.05, 1.25, 0.08, M.white, x + 1.48 + k * 1.05, 3.2, -4.44, 0.01));
  }
  // Crane beams
  p.push(box(17, 0.32, 0.2, M.yellow, 0, 4.55, -3.9), box(0.24, 0.24, 6.2, M.yellow, 0.35, 4.5, -1.1));
  // Painted walkway
  const lines: T.BufferGeometry[] = [];
  for (const [x, z, w, d] of [[0, 2.55, 15.5, 0.09], [0, 3.55, 15.5, 0.09], [-5.55, 0, 0.09, 5.1]]) {
    const l = new T.PlaneGeometry(w, d).rotateX(-Math.PI / 2);
    l.translate(x, 0.006, z);
    lines.push(l);
  }
  const paint = mesh(mergeGeometries(lines), M.yellow);
  paint.castShadow = false;
  group.add(paint);
  // Furnace platform, steps and rail
  p.push(box(4.3, 0.12, 3.5, M.steel, -1.9, 0.62, -1.75), box(4.3, 0.09, 0.14, M.yellow, -1.9, 0.62, 0.02));
  for (const x of [-3.9, -2.6, -1.2, 0.1]) for (const z of [-0.2, -3.3]) p.push(box(0.14, 0.6, 0.14, M.greenDark, x, 0.3, z));
  for (let i = 0; i < 4; i++) p.push(box(0.9, 0.05, 0.26, M.steel, 0.62, 0.52 - i * 0.14, -0.5 + i * 0.24));
  for (const x of [-4, -3.2, 0.2]) p.push(cyl(0.025, 0.9, M.yellow, x, 1.13, -3.42, 10));
  for (const y of [1.2, 1.56]) {
    const r = cyl(0.022, 4.2, M.yellow, -1.9, y, -3.42, 10);
    r.rotation.z = Math.PI / 2;
    p.push(r);
  }
  // Meter cabinets
  for (let i = 0; i < 3; i++) {
    const z = -3.6 + i * 0.86;
    p.push(box(0.62, 1.95, 0.82, i === 1 ? M.blue : M.bay, -4.9, 0.98, z, 0.03), box(0.02, 0.32, 0.46, M.dark, -4.58, 1.45, z), box(0.02, 0.5, 0.5, M.white, -4.585, 0.55, z));
  }
  // Roller line
  for (const z of [0.55, 1.25]) p.push(box(6.6, 0.12, 0.08, M.greenDark, 3.6, 0.42, z));
  for (let i = 0; i < 26; i++) {
    const r = cyl(0.045, 0.66, M.steel, 0.42 + i * 0.255, 0.45, 0.9, light ? 8 : 12);
    r.rotation.x = Math.PI / 2;
    p.push(r);
  }
  for (const x of [0.6, 2.6, 4.6, 6.6]) for (const z of [0.55, 1.25]) p.push(box(0.09, 0.4, 0.09, M.greenDark, x, 0.2, z));
  // Scrap bay
  p.push(box(3.4, 1, 0.16, M.bay, 5.2, 0.5, -3.95), box(0.16, 1, 2, M.bay, 3.5, 0.5, -3), box(0.16, 1, 2, M.bay, 5.2, 0.5, -3), box(0.16, 1, 2, M.bay, 6.9, 0.5, -3));
  // Planning board
  p.push(box(2.2, 1.25, 0.06, M.white, 2.96, 1.75, -4.4), box(2.3, 0.06, 0.1, M.dark, 2.96, 2.4, -4.4), box(2.3, 0.06, 0.1, M.dark, 2.96, 1.1, -4.4));
  for (let r = 0; r < 4; r++) for (let c = 0; c < 5; c++) if ((r * 7 + c * 3) % 5 < 4) p.push(box(0.3, 0.17, 0.02, [M.green, M.blue, M.yellow, M.green][r], 2.16 + c * 0.38 + r * 0.03, 2.2 - r * 0.27, -4.355, 0.004));
  group.add(pack(p));

  // Scrap: the same pile every time
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const piles: [number, T.Material, T.BufferGeometry][] = [
    [4.35, M.rust, new RoundedBoxGeometry(0.34, 0.05, 0.16, 1, 0.01)],
    [6.05, M.dark, new T.TorusGeometry(0.11, 0.035, light ? 4 : 6, light ? 8 : 12)],
  ];
  for (const [cx, m, geo] of piles) {
    const n = light ? 110 : 190;
    const im = new T.InstancedMesh(geo, m, n);
    const o = new T.Object3D();
    for (let i = 0; i < n; i++) {
      const r = Math.sqrt(rnd()) * 0.72;
      const a = rnd() * 6.283;
      o.position.set(cx + Math.cos(a) * r * 0.95, 0.06 + (1 - r / 0.75) * 0.85 * rnd() ** 0.45, -3.05 + Math.sin(a) * r);
      o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6);
      o.scale.setScalar(0.7 + rnd() * 0.7);
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
    }
    im.castShadow = im.receiveShadow = true;
    group.add(im);
  }

  // Mould sets on the line
  const proto = pack([box(0.44, 0.2, 0.5, M.rust, 0, 0.1, 0, 0.02), box(0.44, 0.2, 0.5, M.rust, 0, 0.31, 0, 0.02), box(0.38, 0.02, 0.44, M.sand, 0, 0.415, 0, 0.005), box(0.5, 0.03, 0.05, M.dark, 0, 0.205, 0.27)]);
  const moulds = Array.from({ length: MOULD_SLOTS }, (_, i) => {
    const g = new T.Group();
    g.add(proto.clone());
    const heat = M.sandDark.clone();
    heat.emissive.setHex(0xff6a1a);
    heat.emissiveIntensity = 0;
    g.add(mesh(new T.CylinderGeometry(0.05, 0.05, 0.02, 16), heat, 0.08, 0.43, 0.08));
    g.position.set(slotX(i), 0.5, 0.9);
    group.add(g);
    return { group: g, heat };
  });

  // Ladle on the hook
  const ladle = new T.Group();
  ladle.add(pack([cyl(0.3, 0.55, M.dark, 0, 0, 0, 32, 0.36), cyl(0.012, 3.2, M.steel, 0, 2.05, 0, 8), box(0.86, 0.07, 0.07, M.yellow, 0, 0.5, 0), box(0.05, 0.6, 0.05, M.yellow, -0.4, 0.2, 0), box(0.05, 0.6, 0.05, M.yellow, 0.4, 0.2, 0)]));
  const ladleMetal = mesh(new T.CylinderGeometry(0.31, 0.31, 0.02, 32), M.molten, 0, 0.24, 0);
  ladle.add(ladleMetal);
  ladle.position.set(0.35, 1.45, 0.9);
  group.add(ladle);
  return { group, moulds, ladle, ladleMetal };
}
