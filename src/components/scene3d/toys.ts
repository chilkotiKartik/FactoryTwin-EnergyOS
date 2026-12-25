import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";

/** The cast of the cartoons, built as painted toys with an ink line around them. */
export const PAINT = {
  ink: 0x12181a,
  paper: 0xffffff,
  orange: 0xf04a0c,
  yellow: 0xffc62e,
  steel: 0xb9c7c4,
  steelDark: 0x7f9190,
  teal: 0x2f5f6d,
  blue: 0x4f97b3,
  copper: 0xe07a3c,
  skin: 0xcf8450,
  sand: 0xdcb87a,
};

const V = THREE.Vector3;
export const damp = THREE.MathUtils.damp;
export const smooth = (t: number, a: number, b: number) => THREE.MathUtils.smoothstep(t, a, b);

/* ---------- paint and ink ---------- */

export const paint = (color: number, over: THREE.MeshPhysicalMaterialParameters = {}) =>
  new THREE.MeshPhysicalMaterial({ color, roughness: 0.46, clearcoat: 0.55, clearcoatRoughness: 0.28, envMapIntensity: 0.6, ...over });

const inkLine = (width: number) => {
  const m = new THREE.MeshBasicMaterial({ color: PAINT.ink, side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace("#include <begin_vertex>", `vec3 transformed = position + normalize(normal) * ${width.toFixed(4)};`);
  };
  m.customProgramCacheKey = () => `ink${width}`;
  return m;
};
const INK = new Map<number, THREE.Material>();
const inkOf = (w: number) => {
  if (!INK.has(w)) INK.set(w, inkLine(w));
  return INK.get(w)!;
};

/** A painted part with a black line around it (a slightly larger shell, seen from inside). */
export function part(geo: THREE.BufferGeometry, mat: THREE.Material, line = 0.032) {
  const m = new THREE.Mesh(geo, mat);
  m.castShadow = true;
  m.receiveShadow = true;
  if (line) {
    const shell = new THREE.Mesh(geo, inkOf(line));
    shell.raycast = () => {};
    m.add(shell);
  }
  return m;
}

/** An ellipsoid whose normals are right, so the ink line stays even. */
function scaledSphere(rx: number, ry: number, rz: number, w: number, h: number) {
  const g = new THREE.SphereGeometry(1, w, h);
  const p = g.attributes.position;
  const n = g.attributes.normal;
  const v = new V();
  for (let i = 0; i < p.count; i++) {
    v.set(p.getX(i) / rx, p.getY(i) / ry, p.getZ(i) / rz).normalize();
    n.setXYZ(i, v.x, v.y, v.z);
    p.setXYZ(i, p.getX(i) * rx, p.getY(i) * ry, p.getZ(i) * rz);
  }
  return g;
}

const lathe = (pts: [number, number][], seg = 56) => new THREE.LatheGeometry(new THREE.SplineCurve(pts.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(40), seg);
const pill = (r: number, len: number) => new THREE.CapsuleGeometry(r, len, 8, 16);

/** Bends a flat shape round a cylinder of radius r, so mouths sit on the curved front. */
function wrapped(geo: THREE.BufferGeometry, r: number) {
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.sqrt(Math.max(0, r * r - p.getX(i) ** 2)) - r);
  geo.computeVertexNormals();
  return geo;
}

/* ---------- moving parts ---------- */

/** A rubber limb between two points that is bent through a third. Rewritten in place each frame. */
export class Noodle {
  readonly mesh: THREE.Mesh;
  readonly a = new V();
  readonly b = new V();
  readonly via = new V();
  private readonly n = 14;
  private readonly r = 10;
  private readonly curve = new THREE.QuadraticBezierCurve3(this.a, this.via, this.b);

  constructor(color: number, private readonly radius: number) {
    const g = new THREE.BufferGeometry();
    const count = (this.n + 1) * (this.r + 1);
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    const idx: number[] = [];
    for (let i = 0; i < this.n; i++)
      for (let j = 0; j < this.r; j++) {
        const p = i * (this.r + 1) + j;
        const q = p + this.r + 1;
        idx.push(p, p + 1, q, q, p + 1, q + 1);
      }
    g.setIndex(idx);
    this.mesh = part(g, paint(color));
    this.mesh.frustumCulled = false;
    (this.mesh.children[0] as THREE.Mesh).frustumCulled = false;
  }

  update() {
    const pos = this.mesh.geometry.attributes.position as THREE.BufferAttribute;
    const nor = this.mesh.geometry.attributes.normal as THREE.BufferAttribute;
    const c = new V();
    const t = new V();
    const side = new V();
    const up = new V();
    const dir = new V();
    for (let i = 0; i <= this.n; i++) {
      this.curve.getPoint(i / this.n, c);
      this.curve.getTangent(i / this.n, t);
      side.set(0, 0, 1).addScaledVector(t, -t.z).normalize();
      up.crossVectors(t, side);
      for (let j = 0; j <= this.r; j++) {
        const ang = (j / this.r) * Math.PI * 2;
        dir.copy(side).multiplyScalar(Math.cos(ang)).addScaledVector(up, Math.sin(ang));
        const k = i * (this.r + 1) + j;
        nor.setXYZ(k, dir.x, dir.y, dir.z);
        pos.setXYZ(k, c.x + dir.x * this.radius, c.y + dir.y * this.radius, c.z + dir.z * this.radius);
      }
    }
    pos.needsUpdate = true;
    nor.needsUpdate = true;
  }
}

/** A glove. `side` is 1 for a hand whose thumb points to +x. */
export function hand(color: number, side: 1 | -1, size = 1) {
  const g = new THREE.Group();
  const m = paint(color);
  g.add(part(scaledSphere(0.2, 0.19, 0.16, 24, 18), m));
  [-0.11, 0, 0.11].forEach((x, i) => {
    const f = part(pill(0.066, 0.11), m, 0.026);
    f.position.set(x * 0.95, 0.2 - Math.abs(i - 1) * 0.02, 0);
    f.rotation.z = -x * 1.6;
    g.add(f);
  });
  const th = part(pill(0.066, 0.1), m, 0.026);
  th.position.set(side * 0.21, 0.04, 0.02);
  th.rotation.z = -side * 0.95;
  g.add(th);
  g.scale.setScalar(size);
  return g;
}

function boot() {
  const g = new THREE.Group();
  const m = paint(0x1c2427, { roughness: 0.35 });
  const toe = part(scaledSphere(0.26, 0.2, 0.4, 24, 16), m);
  toe.position.set(0, 0.15, 0.16);
  const cuff = part(new THREE.CylinderGeometry(0.17, 0.19, 0.26, 20), m, 0);
  cuff.position.y = 0.26;
  const sole = part(new RoundedBoxGeometry(0.46, 0.08, 0.8, 3, 0.04), paint(PAINT.ink), 0);
  sole.position.set(0, 0.04, 0.14);
  g.add(toe, cuff, sole);
  return g;
}

/** An eye with a pupil that can look around and a lid that can close. */
export class Eye {
  readonly group = new THREE.Group();
  private readonly pupil: THREE.Mesh;
  private readonly lid: THREE.Mesh;

  constructor(w: number, h: number, lidColor: number) {
    this.group.scale.set(w, h, w * 0.62);
    const white = part(new THREE.SphereGeometry(1, 28, 20), paint(0xfffef8, { roughness: 0.2, clearcoat: 1 }), 0.12);
    white.castShadow = false;
    this.pupil = new THREE.Mesh(new THREE.SphereGeometry(0.4, 20, 16), paint(PAINT.ink, { roughness: 0.12, clearcoat: 1 }));
    this.pupil.scale.set(1, 1.15, 0.4);
    const shine = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), new THREE.MeshBasicMaterial({ color: 0xffffff }));
    shine.position.set(0.14, 0.17, 0.33);
    this.pupil.add(shine);
    this.lid = new THREE.Mesh(new THREE.SphereGeometry(1.09, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2), paint(lidColor, { side: THREE.DoubleSide }));
    const edge = new THREE.Mesh(new THREE.TorusGeometry(1.09, 0.055, 8, 36), new THREE.MeshBasicMaterial({ color: PAINT.ink }));
    edge.rotation.x = Math.PI / 2;
    this.lid.add(edge);
    this.group.add(white, this.pupil, this.lid);
    this.set(0, 0, 0);
  }

  /** x and y from -1 to 1. `lid`: 0 open, 0.5 half shut, 1 closed. */
  set(x: number, y: number, lid: number) {
    const ax = x * 0.5;
    const ay = y * 0.42;
    this.pupil.position.set(Math.sin(ax) * 0.95, Math.sin(ay) * 0.95, Math.cos(ax) * Math.cos(ay) * 0.93);
    this.pupil.rotation.set(-ay, ax, 0);
    this.lid.rotation.x = -1.65 + lid * 2.68;
    this.lid.visible = lid > 0.04;
    this.pupil.visible = lid < 0.85;
  }
}

/* ---------- molten metal ---------- */

const MOLTEN = {
  vertexShader: `varying vec2 vUv; varying vec3 vP; void main(){ vUv=uv; vP=position; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
  fragmentShader: `
    uniform float uTime; uniform float uHeat; uniform float uFlow; uniform float uFrom; uniform float uTo; varying vec2 vUv; varying vec3 vP;
    float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
    float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
    float fbm(vec2 p){ return n(p)*.55+n(p*2.1+7.)*.3+n(p*4.3+3.)*.15; }
    void main(){
      if(uFlow>.5 && (vUv.x<uFrom || vUv.x>uTo)) discard;
      vec2 p = uFlow>.5 ? vec2(vUv.x*5.-uTime*3.2, vUv.y*4.) : vP.xz*1.7+vec2(uTime*.16,-uTime*.11);
      float k = fbm(p+fbm(p*1.3+uTime*.12)*1.5);
      vec3 c = mix(vec3(1.,.24,.02), vec3(1.,.62,.08), smoothstep(.28,.52,k));
      c = mix(c, vec3(1.,.95,.62), smoothstep(.52,.74,k));
      gl_FragColor = vec4(c*(.62+uHeat*.5),1.);
      #include <colorspace_fragment>
    }`,
};
export const molten = (flow = false) =>
  new THREE.ShaderMaterial({ ...MOLTEN, uniforms: { uTime: { value: 0 }, uHeat: { value: 1 }, uFlow: { value: flow ? 1 : 0 }, uFrom: { value: 0 }, uTo: { value: 0 } } });

/* ---------- the furnace ---------- */

export interface FurnaceAim {
  /** 0 to 1: flames above the rim. */
  flame: number;
  /** 0 to 1: how full of metal it is. */
  fill: number;
  /** 0 open, 0.5 half shut, 1 closed. */
  lid: number;
  look: [number, number];
  mouth: "grin" | "flat" | "sleep";
  arms: "up" | "hips" | "down" | "point";
  /** Radians. Positive leans towards the spout. */
  tilt: number;
}

const ARM = {
  // elbow and hand on the spout side; the other side is mirrored.
  up: [1.95, 1.55, 1.72, 2.62],
  hips: [2.2, 1.75, 1.13, 0.98],
  down: [1.62, 1.3, 1.5, 0.72],
  point: [1.7, 1.3, 2.05, 1.85],
} as const;

export class FurnaceToy {
  readonly root = new THREE.Group();
  /** Where the metal leaves the spout, in the tilting part. */
  readonly spout = new THREE.Object3D();
  readonly light = new THREE.PointLight(0xff7a22, 0, 9, 1.6);
  private readonly pot = new THREE.Group();
  private readonly eyes = [new Eye(0.33, 0.42, PAINT.steelDark), new Eye(0.33, 0.42, PAINT.steelDark)];
  private readonly brows: THREE.Mesh[] = [];
  private readonly mouths: Record<FurnaceAim["mouth"], THREE.Object3D>;
  private readonly metal: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  private readonly flames: THREE.Group[] = [];
  private readonly arms = [new Noodle(PAINT.steelDark, 0.1), new Noodle(PAINT.steelDark, 0.1)];
  private readonly hands = [hand(PAINT.yellow, 1, 1.12), hand(PAINT.yellow, -1, 1.12)];
  private readonly boots = [boot(), boot()];
  private readonly legs = [new Noodle(PAINT.teal, 0.15), new Noodle(PAINT.teal, 0.15)];
  private readonly coil = paint(PAINT.copper, { metalness: 0.75, roughness: 0.28, emissive: 0xff4a08, emissiveIntensity: 0 });
  private now = { flame: 0, fill: 1, lid: 0.5, x: 0, y: 0, tilt: 0, arm: [2.2, 1.75, 1.13, 0.98] };
  aim: FurnaceAim = { flame: 0, fill: 1, lid: 0.5, look: [0, 0], mouth: "flat", arms: "hips", tilt: 0 };

  constructor() {
    const steel = paint(PAINT.steel, { metalness: 0.12, roughness: 0.4 });
    const body = part(lathe([[0.02, 0.5], [0.5, 0.5], [0.78, 0.56], [0.94, 0.8], [1.06, 1.4], [1.13, 2.05], [1.14, 2.36]]), steel, 0.04);
    const rim = part(new THREE.TorusGeometry(1.15, 0.165, 20, 64).rotateX(Math.PI / 2), paint(PAINT.teal), 0.04);
    rim.position.y = 2.42;
    const lip = part(scaledSphere(0.42, 0.14, 0.34, 28, 18), paint(PAINT.teal), 0.04);
    lip.position.set(1.36, 2.47, 0);
    lip.rotation.z = 0.3;
    this.spout.position.set(1.72, 2.62, 0);
    const wall = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.95, 0.7, 48, 1, true), paint(0x3a2620, { side: THREE.BackSide, clearcoat: 0 }));
    wall.position.y = 2.1;
    this.metal = new THREE.Mesh(new THREE.CircleGeometry(1.06, 56).rotateX(-Math.PI / 2), molten());
    this.pot.add(body, rim, lip, wall, this.metal, this.spout, this.light);
    this.light.position.set(0, 3.1, 0.7);

    [[0.955, 0.8], [1.0, 1.0]].forEach(([r, y]) => {
      const c = part(new THREE.TorusGeometry(r, 0.066, 14, 64).rotateX(Math.PI / 2), this.coil, 0.024);
      c.position.y = y;
      this.pot.add(c);
    });

    this.eyes.forEach((e, i) => {
      const s = i ? 1 : -1;
      e.group.position.set(s * 0.345, 1.78, 0.98);
      e.group.rotation.set(-0.08, s * 0.27, 0);
      this.pot.add(e.group);
      const b = new THREE.Mesh(pill(0.052, 0.3).rotateZ(Math.PI / 2), paint(PAINT.ink));
      b.position.set(s * 0.37, 2.2, 1.13);
      this.brows.push(b);
      this.pot.add(b);
    });
    this.mouths = this.buildMouths();
    Object.values(this.mouths).forEach((m) => this.pot.add(m));

    [[-0.62, 0.1, 0.72], [-0.24, 0.28, 1.05], [0.12, -0.05, 1.32], [0.45, 0.24, 1.0], [0.72, 0, 0.66], [-0.36, -0.42, 0.9], [0.3, -0.45, 0.95]].forEach(([x, z, s], i) => {
      const f = new THREE.Group();
      const shape = (k: number): [number, number][] => [[0.02, 0], [0.24 * k, 0.05 * k], [0.34 * k, 0.34 * k], [0.23 * k, 0.72 * k], [0.08 * k, 1.1 * k], [0.005, 1.34 * k]];
      const outer = part(lathe(shape(1), 24), new THREE.MeshBasicMaterial({ color: 0xff9410, toneMapped: false }), 0.035);
      const inner = new THREE.Mesh(lathe(shape(0.62), 20), new THREE.MeshBasicMaterial({ color: 0xffe04a, toneMapped: false }));
      inner.position.z = 0.21;
      outer.castShadow = false;
      f.add(outer, inner);
      f.position.set(x, 2.3, z);
      f.userData = { size: s, seed: i * 1.7 };
      this.flames.push(f);
      this.pot.add(f);
    });

    this.root.add(this.pot);
    [-1, 1].forEach((s, i) => {
      this.boots[i].position.set(s * 0.47, 0, 0.05);
      this.boots[i].rotation.y = s * 0.28;
      this.root.add(this.legs[i].mesh, this.boots[i]);
      this.pot.add(this.arms[i].mesh, this.hands[i]);
    });
  }

  private buildMouths() {
    const ink = paint(PAINT.ink, { roughness: 0.3 });
    const R = 1.03;
    const tube = (pts: [number, number][], r = 0.042) => {
      const c = new THREE.CatmullRomCurve3(pts.map(([x, y]) => new V(x, y, Math.sqrt(R * R - x * x) + 0.02)));
      return new THREE.Mesh(new THREE.TubeGeometry(c, 40, r, 10), ink);
    };
    const grin = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(-0.44, 0.14);
    s.quadraticCurveTo(0, -0.02, 0.44, 0.14);
    s.quadraticCurveTo(0.4, -0.36, 0, -0.38);
    s.quadraticCurveTo(-0.4, -0.36, -0.44, 0.14);
    const face = (shape: THREE.Shape, z: number, m: THREE.Material) => {
      const mesh = new THREE.Mesh(wrapped(new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false, curveSegments: 24 }), R), m);
      mesh.position.z = R + z;
      return mesh;
    };
    grin.add(face(s, -0.01, paint(0x7d1f0e, { roughness: 0.5 })));
    const teeth = new THREE.Shape();
    teeth.moveTo(-0.4, 0.105);
    teeth.quadraticCurveTo(0, -0.045, 0.4, 0.105);
    teeth.quadraticCurveTo(0.38, 0, 0.32, -0.05);
    teeth.quadraticCurveTo(0, -0.16, -0.32, -0.05);
    teeth.quadraticCurveTo(-0.38, 0, -0.4, 0.105);
    grin.add(face(teeth, 0.02, paint(0xfffef8, { roughness: 0.2 })));
    grin.add(tube([[-0.45, 0.15], [-0.22, 0.075], [0, 0.055], [0.22, 0.075], [0.45, 0.15]], 0.034), tube([[-0.44, 0.13], [-0.36, -0.18], [-0.16, -0.36], [0.16, -0.36], [0.36, -0.18], [0.44, 0.13]], 0.034));
    const flat = tube([[-0.3, -0.05], [-0.18, 0.02], [-0.06, -0.05], [0.06, 0.02], [0.18, -0.05], [0.3, 0.01]]);
    const sleep = part(new THREE.TorusGeometry(0.09, 0.04, 12, 28), ink, 0);
    sleep.position.z = R + 0.02;
    [grin, flat, sleep].forEach((m) => (m.position.y = 1.32));
    return { grin, flat, sleep };
  }

  update(t: number, dt: number) {
    const { now, aim } = this;
    now.flame = damp(now.flame, aim.flame, 5, dt);
    now.fill = damp(now.fill, aim.fill, 6, dt);
    now.lid = damp(now.lid, aim.lid, 9, dt);
    now.x = damp(now.x, aim.look[0], 7, dt);
    now.y = damp(now.y, aim.look[1], 7, dt);
    now.tilt = damp(now.tilt, aim.tilt, 8, dt);
    const lively = now.flame;
    // Squash and stretch: bouncing while it melts, slow breathing while it waits.
    const beat = lively > 0.05 ? Math.sin(t * 9) * 0.022 * lively : Math.sin(t * 1.7) * 0.01;
    this.pot.scale.set(1 - beat * 0.7, 1 + beat, 1 - beat * 0.7);
    this.pot.rotation.z = -now.tilt + Math.sin(t * 4.5) * 0.025 * lively;
    // It stands on tiptoe to pour, so the spout stays above the mould.
    this.pot.position.set(now.tilt * -1.1, now.tilt * 2.54, 0);
    this.legs.forEach((n, i) => {
      const s = i ? 1 : -1;
      n.a.set(s * 0.45, 0.72, 0).applyEuler(this.pot.rotation).add(this.pot.position);
      n.b.set(s * 0.47, 0.22, 0.02);
      n.via.set(s * 0.52 - now.tilt * 0.5, (n.a.y + n.b.y) / 2, 0.05);
      n.update();
    });

    const blink = aim.lid < 0.9 && t % 3.7 < 0.13 ? 1 : 0;
    this.eyes.forEach((e) => e.set(now.x, now.y, Math.max(now.lid, blink)));
    const cross = aim.mouth === "flat" ? 1 : 0;
    this.brows.forEach((b, i) => {
      const s = i ? 1 : -1;
      b.rotation.z = damp(b.rotation.z, s * (cross ? 0.02 : -0.28), 6, dt);
      b.position.y = damp(b.position.y, cross ? 2.13 : 2.21 + 0.03 * Math.sin(t * 9) * lively, 6, dt);
      b.visible = aim.mouth !== "sleep";
    });
    (Object.keys(this.mouths) as FurnaceAim["mouth"][]).forEach((k) => {
      const m = this.mouths[k];
      const to = damp(m.scale.x, k === aim.mouth ? 1 : 0.001, 14, dt);
      m.scale.set(to, to, 1);
      m.visible = to > 0.05;
    });

    this.metal.position.y = 1.86 + now.fill * 0.5;
    this.metal.material.uniforms.uTime.value = t;
    this.metal.material.uniforms.uHeat.value = 0.75 + lively * 0.25;
    this.metal.visible = now.fill > 0.03;
    this.light.intensity = now.fill * (7 + lively * 16 + Math.sin(t * 13) * 1.2);
    this.coil.emissiveIntensity = damp(this.coil.emissiveIntensity, lively * 0.9 + 0.08 * now.fill, 5, dt);
    this.flames.forEach((f) => {
      const { size, seed } = f.userData as { size: number; seed: number };
      const lick = 1 + Math.sin(t * 8 + seed * 3) * 0.13 + Math.sin(t * 13.7 + seed) * 0.08;
      const w = Math.max(0.001, size * now.flame);
      f.scale.set(w * (2 - lick) * 0.98, w * lick, w);
      f.rotation.z = Math.sin(t * 5 + seed) * 0.12;
      f.visible = now.flame > 0.02;
    });

    const arm = ARM[aim.arms];
    for (let k = 0; k < 4; k++) now.arm[k] = damp(now.arm[k], arm[k], 7, dt);
    const wave = aim.arms === "up" ? Math.sin(t * 9) * 0.1 : 0;
    this.arms.forEach((n, i) => {
      const s = i ? 1 : -1;
      const other = aim.arms === "point" && !i;
      const [ex, ey, hx, hy] = other ? ARM.down : now.arm;
      n.a.set(s * 1.04, 1.68, 0.12);
      n.via.set(s * ex, ey, 0.2);
      n.b.set(s * hx, hy + wave * s, aim.arms === "hips" ? 0.5 : 0.25);
      n.update();
      this.hands[i].position.copy(n.b);
      const up = Math.atan2(n.b.x - n.via.x, n.b.y - n.via.y);
      this.hands[i].rotation.set(0, 0, -up);
    });
    // A bored furnace taps its foot.
    const tap = cross ? Math.max(0, Math.sin(t * 6.5)) * 0.32 : 0;
    this.boots[1].rotation.x = -tap;
  }
}

/* ---------- the mould ---------- */

function grain() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d")!;
  const img = g.createImageData(256, 256);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 120 + Math.random() * 135;
    img.data.set([v, v, v, 255], i);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

export class MouldToy {
  readonly root = new THREE.Group();
  /** The hole on top that the metal goes into. */
  readonly sprue = new THREE.Object3D();
  private readonly box = new THREE.Group();
  private readonly eyes = [new Eye(0.23, 0.28, PAINT.sand), new Eye(0.23, 0.28, PAINT.sand)];
  private readonly shout: THREE.Object3D;
  private readonly smile: THREE.Object3D;
  private readonly legs = [new Noodle(PAINT.sand, 0.085), new Noodle(PAINT.sand, 0.085)];
  private readonly arms = [new Noodle(PAINT.sand, 0.08), new Noodle(PAINT.sand, 0.08)];
  private readonly boots = [boot(), boot()];
  private readonly hands = [hand(PAINT.paper, 1, 0.92), hand(PAINT.paper, -1, 0.92)];
  private readonly plug: THREE.Mesh<THREE.CircleGeometry, THREE.ShaderMaterial>;
  /** 0 standing, 1 running. */
  run = 0;
  /** 0 to 1: how much metal it holds. */
  fill = 0;
  facing = -1;

  constructor() {
    const sand = paint(PAINT.sand, { roughness: 0.95, clearcoat: 0, bumpMap: grain(), bumpScale: 1.6 });
    const drag = part(new RoundedBoxGeometry(1.6, 0.78, 1.1, 5, 0.09), paint(PAINT.blue), 0.036);
    drag.position.y = 0.4;
    const cope = part(new RoundedBoxGeometry(1.46, 0.72, 1.0, 5, 0.1), sand, 0.036);
    cope.position.y = 1.12;
    const seam = new THREE.Mesh(new RoundedBoxGeometry(1.66, 0.09, 1.16, 3, 0.04), paint(PAINT.ink));
    seam.position.y = 0.79;
    const cup = part(new THREE.TorusGeometry(0.2, 0.075, 14, 32).rotateX(Math.PI / 2), paint(PAINT.ink), 0);
    cup.position.y = 1.5;
    this.plug = new THREE.Mesh(new THREE.CircleGeometry(0.19, 28).rotateX(-Math.PI / 2), molten());
    this.plug.position.y = 1.5;
    this.sprue.position.y = 1.52;
    this.box.add(drag, cope, seam, cup, this.plug, this.sprue);
    [-0.68, 0.68].forEach((x) => {
      const pin = part(new THREE.CylinderGeometry(0.05, 0.05, 0.3, 14), paint(PAINT.steelDark, { metalness: 0.7, roughness: 0.3 }), 0.02);
      pin.position.set(x, 0.84, 0.5);
      this.box.add(pin);
    });
    this.eyes.forEach((e, i) => {
      e.group.position.set((i ? 1 : -1) * 0.25, 1.14, 0.5);
      this.box.add(e.group);
    });
    const ink = paint(PAINT.ink, { roughness: 0.3 });
    this.shout = new THREE.Mesh(scaledSphere(0.19, 0.15, 0.05, 24, 16), ink);
    this.shout.position.set(0, 0.44, 0.56);
    const tongue = new THREE.Mesh(scaledSphere(0.12, 0.06, 0.03, 18, 12), paint(PAINT.orange));
    tongue.position.set(0, -0.07, 0.035);
    this.shout.add(tongue);
    this.smile = new THREE.Mesh(new THREE.TorusGeometry(0.25, 0.034, 10, 32, Math.PI * 0.8).rotateZ(Math.PI * 1.1), ink);
    this.smile.position.set(0, 0.56, 0.565);
    this.box.add(this.shout, this.smile);
    this.root.add(this.box);
    [0, 1].forEach((i) => this.root.add(this.legs[i].mesh, this.boots[i], this.arms[i].mesh, this.hands[i]));
  }

  update(t: number, look: [number, number]) {
    const r = this.run;
    const step = t * 13;
    const hop = Math.abs(Math.sin(step)) * 0.16 * r;
    this.box.position.y = 0.5 + hop;
    this.box.rotation.z = this.facing * -0.13 * r + Math.sin(step) * 0.05 * r;
    this.box.scale.y = 1 + Math.sin(t * 2.3) * 0.008 + Math.cos(step * 2) * 0.03 * r;
    const wide = r < 0.4;
    this.eyes.forEach((e) => e.set(look[0], look[1], t % 4.3 < 0.12 ? 1 : 0));
    this.shout.visible = !wide;
    this.smile.visible = wide;
    this.plug.material.uniforms.uTime.value = t;
    this.plug.material.uniforms.uHeat.value = 1;
    this.plug.visible = this.fill > 0.02;
    this.plug.position.y = 1.42 + this.fill * 0.09;
    this.legs.forEach((n, i) => {
      const s = i ? 1 : -1;
      const swing = Math.sin(step + (i ? Math.PI : 0)) * r;
      const lift = Math.max(0, Math.cos(step + (i ? Math.PI : 0))) * 0.42 * r;
      n.a.set(s * 0.36, 0.56 + hop, 0);
      n.b.set(s * 0.36 * (1 - r * 0.7) + swing * 0.62 * -this.facing, 0.26 + lift, s * 0.12 * r);
      n.via.set((n.a.x + n.b.x) / 2 + this.facing * 0.2 * r, (n.a.y + n.b.y) / 2, 0.1);
      n.update();
      this.boots[i].position.set(n.b.x, n.b.y - 0.26, n.b.z);
      this.boots[i].rotation.set(lift * 1.2, this.facing * r * 1.25 + s * 0.25 * (1 - r), 0);
      this.boots[i].scale.setScalar(0.92);
    });
    this.arms.forEach((n, i) => {
      const s = i ? 1 : -1;
      const flap = Math.sin(step + i * 2.2) * 0.26 * r;
      const cheer = this.fill * (1 - r);
      n.a.set(s * 0.8, 0.98 + hop, 0.05);
      n.via.set(s * (1.22 + 0.1 * r), 0.9 + 0.35 * r + hop + cheer * 0.2, 0.2);
      n.b.set(s * (1.08 + 0.22 * r), 0.55 + r * 1.2 + flap + hop + cheer * 1.2 + Math.sin(t * 10 + i) * 0.06 * cheer, 0.25);
      n.update();
      this.hands[i].position.copy(n.b);
      this.hands[i].rotation.z = -Math.atan2(n.b.x - n.via.x, n.b.y - n.via.y);
    });
  }
}

/* ---------- the supervisor ---------- */

export class SupervisorToy {
  readonly root = new THREE.Group();
  private readonly head = new THREE.Group();
  private readonly torso = new THREE.Group();
  private readonly eyes = [new Eye(0.15, 0.19, PAINT.skin), new Eye(0.15, 0.19, PAINT.skin)];
  private readonly arms = [new Noodle(PAINT.paper, 0.135), new Noodle(PAINT.paper, 0.135)];
  private readonly hands = [hand(PAINT.skin, 1, 0.86), hand(PAINT.skin, -1, 0.86)];
  private readonly boots = [boot(), boot()];
  private readonly watch = new THREE.Group();
  private readonly tache = new THREE.Group();
  /** 0 looking at the watch, 1 happy with both hands up. */
  cheer = 0;
  private c = 0;

  constructor() {
    const shirt = paint(PAINT.paper);
    const skin = paint(PAINT.skin, { roughness: 0.55 });
    this.torso.add(part(lathe([[0.02, 0], [0.42, 0], [0.5, 0.12], [0.5, 0.6], [0.46, 1.0], [0.3, 1.3], [0.16, 1.4], [0.02, 1.42]]), shirt, 0.034));
    const placket = new THREE.Mesh(new RoundedBoxGeometry(0.03, 1.0, 0.03, 2, 0.01), paint(PAINT.ink));
    placket.position.set(0, 0.6, 0.5);
    const pocket = part(new RoundedBoxGeometry(0.2, 0.2, 0.05, 3, 0.02), shirt, 0.016);
    pocket.position.set(0.24, 0.78, 0.43);
    pocket.rotation.y = 0.45;
    const pen = part(pill(0.02, 0.14), paint(PAINT.orange), 0.01);
    pen.position.set(0.25, 0.9, 0.45);
    this.torso.add(placket, pocket, pen);
    this.torso.position.y = 1.0;

    const face = part(scaledSphere(0.45, 0.5, 0.43, 36, 26), skin, 0.034);
    face.position.y = 0.42;
    const nose = part(scaledSphere(0.14, 0.13, 0.2, 24, 18), skin, 0.024);
    nose.position.set(0, 0.37, 0.5);
    const neck = part(new THREE.CylinderGeometry(0.17, 0.2, 0.3, 20), skin, 0);
    neck.position.y = -0.05;
    [-1, 1].forEach((s, i) => {
      const ear = part(scaledSphere(0.08, 0.12, 0.07, 16, 12), skin, 0.022);
      ear.position.set(s * 0.46, 0.4, 0);
      this.eyes[i].group.position.set(s * 0.165, 0.52, 0.37);
      this.eyes[i].group.rotation.y = s * 0.24;
      const half = part(scaledSphere(0.2, 0.085, 0.08, 20, 14), paint(PAINT.ink), 0);
      half.position.set(s * 0.15, 0, 0);
      half.rotation.z = -s * 0.28;
      this.tache.add(half);
      const brow = new THREE.Mesh(pill(0.03, 0.16).rotateZ(Math.PI / 2), paint(PAINT.ink));
      brow.position.set(s * 0.17, 0.72, 0.39);
      brow.rotation.z = -s * 0.22;
      this.head.add(ear, this.eyes[i].group, brow);
    });
    this.tache.position.set(0, 0.23, 0.44);
    const hat = part(new THREE.SphereGeometry(0.53, 40, 20, 0, Math.PI * 2, 0, Math.PI / 2), paint(PAINT.yellow, { clearcoat: 1, roughness: 0.25 }), 0.034);
    hat.position.y = 0.66;
    const brim = part(new THREE.CylinderGeometry(0.58, 0.6, 0.055, 48), paint(PAINT.yellow, { clearcoat: 1, roughness: 0.25 }), 0.03);
    brim.position.set(0, 0.67, 0.05);
    const peak = part(scaledSphere(0.4, 0.035, 0.28, 28, 12), paint(PAINT.yellow, { clearcoat: 1, roughness: 0.25 }), 0.028);
    peak.position.set(0, 0.67, 0.5);
    peak.rotation.x = 0.16;
    [-0.15, 0, 0.15].forEach((x) => {
      const ridge = new THREE.Mesh(new THREE.TorusGeometry(Math.sqrt(0.53 ** 2 - x * x) + 0.005, 0.028, 10, 36, Math.PI * 0.86).rotateY(Math.PI / 2), paint(PAINT.yellow, { clearcoat: 1, roughness: 0.25 }));
      ridge.position.set(x, 0.66, 0);
      ridge.rotation.x = -0.2;
      this.head.add(ridge);
    });
    this.head.add(face, nose, neck, this.tache, hat, brim, peak);
    this.head.position.y = 2.42;

    const strap = part(new THREE.TorusGeometry(0.15, 0.045, 10, 28), paint(PAINT.ink), 0);
    const dial = part(new THREE.CylinderGeometry(0.12, 0.12, 0.06, 28).rotateX(Math.PI / 2), paint(PAINT.yellow), 0.02);
    dial.position.z = 0.16;
    this.watch.add(strap, dial);

    this.root.add(this.torso, this.head, this.watch);
    [-1, 1].forEach((s, i) => {
      const leg = part(new THREE.CylinderGeometry(0.21, 0.2, 0.95, 22), paint(PAINT.teal), 0.034);
      leg.position.set(s * 0.23, 0.68, 0);
      this.boots[i].position.set(s * 0.25, 0, 0.02);
      this.boots[i].rotation.y = s * 0.3;
      this.root.add(leg, this.boots[i], this.arms[i].mesh, this.hands[i]);
    });
  }

  update(t: number, dt: number) {
    this.c = damp(this.c, this.cheer, 5, dt);
    const c = this.c;
    const breathe = Math.sin(t * 2) * 0.012;
    this.torso.scale.set(1, 1 + breathe, 1);
    this.head.position.y = 2.42 + breathe * 1.3 + Math.abs(Math.sin(t * 6)) * 0.07 * c;
    // Down at the watch, then up at the clock, then down again.
    const glance = t % 4 > 2.6 ? 1 : 0;
    this.head.rotation.x = damp(this.head.rotation.x, c > 0.5 ? -0.08 : glance ? -0.1 : 0.12, 6, dt);
    this.head.rotation.y = damp(this.head.rotation.y, c > 0.5 ? -0.5 : glance ? -0.62 : -0.12, 6, dt);
    const lid = t % 3.1 < 0.12 ? 1 : c > 0.5 ? 0 : 0.28;
    this.eyes.forEach((e) => e.set(-0.25, glance || c > 0.5 ? 0.1 : -0.7, lid));
    this.tache.rotation.z = Math.sin(t * 7) * 0.04 * (1 - c);
    const wag = Math.sin(t * 9) * 0.09 * c;
    // The arm with the watch comes across the chest.
    const w = this.arms[1];
    w.a.set(0.42, 2.12, 0.05);
    w.via.set(0.95, 1.5 + c * 0.75, 0.45);
    w.b.set(0.12 + c * 0.88, 1.72 + c * 1.0 + wag, 0.72 - c * 0.4);
    const o = this.arms[0];
    o.a.set(-0.42, 2.12, 0.05);
    o.via.set(-1.0, 1.55 + c * 0.7, 0.1);
    o.b.set(-0.52 - c * 0.46, 1.22 + c * 1.5 - wag, 0.32);
    this.arms.forEach((n, i) => {
      n.update();
      this.hands[i].position.copy(n.b);
      this.hands[i].rotation.z = -Math.atan2(n.b.x - n.via.x, n.b.y - n.via.y);
    });
    this.watch.position.lerpVectors(w.b, w.via, 0.24);
    this.watch.rotation.set(-0.35, 0.1, 0);
    this.watch.visible = true;
    this.boots[0].rotation.x = -Math.max(0, Math.sin(t * 7.2)) * 0.3 * (1 - c);
  }
}

/* ---------- a wall clock ---------- */

export class ClockToy {
  readonly root = new THREE.Group();
  private readonly hour = new THREE.Group();
  private readonly min = new THREE.Group();

  constructor() {
    const rim = part(new THREE.TorusGeometry(0.62, 0.085, 16, 56), paint(PAINT.ink), 0);
    const face = part(new THREE.CylinderGeometry(0.62, 0.62, 0.1, 56).rotateX(Math.PI / 2), paint(PAINT.paper), 0);
    this.root.add(rim, face);
    for (let i = 0; i < 12; i++) {
      const tick = new THREE.Mesh(new THREE.BoxGeometry(i % 3 ? 0.025 : 0.05, i % 3 ? 0.07 : 0.12, 0.02), paint(PAINT.ink));
      const a = (i / 12) * Math.PI * 2;
      tick.position.set(Math.sin(a) * 0.49, Math.cos(a) * 0.49, 0.06);
      tick.rotation.z = -a;
      this.root.add(tick);
    }
    const needle = (len: number, r: number, color: number) => {
      const m = new THREE.Mesh(pill(r, len), paint(color));
      m.position.y = len / 2 - 0.03;
      return m;
    };
    this.hour.add(needle(0.26, 0.036, PAINT.ink));
    this.min.add(needle(0.42, 0.024, PAINT.blue));
    this.hour.position.z = 0.08;
    this.min.position.z = 0.11;
    this.root.add(this.hour, this.min);
  }

  set(minute: number) {
    this.hour.rotation.z = -((minute / 720) * Math.PI * 2);
    this.min.rotation.z = -((minute / 60) * Math.PI * 2);
  }
}
