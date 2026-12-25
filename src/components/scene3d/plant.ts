import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { paint, PAINT, part } from "./toys";

const GRASS = 0x8fb07c;
const SOIL = 0x8a6b52;
const FLOOR = 0xbac6c3;
const WALL = 0xe3dfcf;
const LEAF = 0x5f8f63;

const box = (w: number, h: number, d: number, r = 0.06) => new RoundedBoxGeometry(w, h, d, 3, r);

function put(o: THREE.Object3D, x: number, y: number, z: number) {
  o.position.set(x, y, z);
  return o;
}

/** A bank meter as big as a clock, with a needle that shows the furnace's power. */
class WallMeter {
  readonly root = new THREE.Group();
  private readonly needle = new THREE.Group();

  constructor() {
    this.root.add(part(box(1.5, 1.7, 0.3, 0.14), paint(PAINT.teal), 0.03));
    const face = part(new THREE.CylinderGeometry(0.58, 0.58, 0.08, 48).rotateX(Math.PI / 2), paint(PAINT.paper), 0.02);
    this.root.add(put(face, 0, 0.12, 0.18));
    for (let i = 0; i <= 6; i++) {
      const a = -1.9 + (i / 6) * 3.8;
      const tick = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.12, 0.02), paint(i > 4 ? PAINT.orange : PAINT.ink));
      put(tick, Math.sin(a) * 0.45, 0.12 + Math.cos(a) * 0.45, 0.235);
      tick.rotation.z = -a;
      this.root.add(tick);
    }
    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.42, 0.03), paint(PAINT.ink));
    arm.position.y = 0.17;
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.05, 20).rotateX(Math.PI / 2), paint(PAINT.ink));
    this.needle.add(arm, hub);
    put(this.needle, 0, 0.12, 0.25);
    const lamp = part(new THREE.SphereGeometry(0.09, 18, 14), paint(PAINT.yellow), 0.015);
    this.root.add(this.needle, put(lamp, 0, -0.62, 0.18));
  }

  /** `share` is 0 to 1 of full scale. */
  set(share: number, dt: number) {
    this.needle.rotation.z = THREE.MathUtils.damp(this.needle.rotation.z, 1.9 - share * 3.8, 9, dt);
  }
}

/** Everything that doesn't act: the island, the shop floor, walls, mould shop, power line and trees. */
export class Plant {
  readonly root = new THREE.Group();
  readonly meter = new WallMeter();
  private readonly castings: THREE.Object3D[] = [];
  private readonly clouds: THREE.Group[] = [];
  private readonly glass = paint(0xa9d3e0, { roughness: 0.15, clearcoat: 1, emissive: 0xffc552, emissiveIntensity: 0 });
  private readonly lampLight = new THREE.PointLight(0xffd58a, 0, 9, 1.4);

  constructor() {
    const g = this.root;
    g.add(put(part(box(12, 0.5, 7, 0.24), paint(GRASS, { roughness: 0.95, clearcoat: 0 }), 0.05), 0, -0.41, 0));
    g.add(put(part(box(11.5, 0.7, 6.5, 0.3), paint(SOIL, { roughness: 1, clearcoat: 0 }), 0.05), 0, -0.92, 0));
    g.add(put(part(box(8.6, 0.55, 4.6, 0.26), paint(0x745843, { roughness: 1, clearcoat: 0 }), 0.05), 0.3, -1.42, 0));
    g.add(put(part(box(9.9, 0.18, 5.5, 0.07), paint(FLOOR, { roughness: 0.8, clearcoat: 0.1 }), 0.035), 0.55, -0.09, -0.35));

    // A yellow walkway line, the way shop floors mark where feet may go.
    [2.05, 1.8].forEach((z) => g.add(put(new THREE.Mesh(new THREE.BoxGeometry(9.3, 0.012, 0.07), paint(PAINT.yellow, { clearcoat: 0 })), 0.55, 0.008, z)));

    const wall = paint(WALL, { roughness: 0.9, clearcoat: 0 });
    g.add(put(part(box(9.9, 3.9, 0.22), wall, 0.035), 0.55, 1.9, -3.0));
    g.add(put(part(box(0.22, 3.9, 2.4), wall, 0.035), 5.4, 1.9, -1.9));
    const dado = paint(PAINT.teal, { roughness: 0.8, clearcoat: 0 });
    g.add(put(new THREE.Mesh(box(9.92, 0.9, 0.25, 0.03), dado), 0.55, 0.5, -2.99));
    [-1.0, 0.75].forEach((x) => {
      g.add(put(part(box(1.25, 1.35, 0.12, 0.05), paint(PAINT.ink), 0), x, 2.45, -2.9));
      [-0.3, 0.3].forEach((dx) => [-0.33, 0.33].forEach((dy) => g.add(put(new THREE.Mesh(box(0.52, 0.58, 0.08, 0.03), this.glass), x + dx, 2.45 + dy, -2.84))));
    });

    // The mould shop: a small house with a dark door that faces the furnace.
    const shop = new THREE.Group();
    shop.add(put(part(box(1.5, 2.3, 2.3, 0.08), paint(PAINT.teal), 0.035), 0, 1.15, 0));
    shop.add(put(part(box(0.1, 1.95, 1.7, 0.05), paint(PAINT.ink, { clearcoat: 0, roughness: 1 }), 0), -0.73, 0.98, 0));
    const roof = part(box(1.8, 0.14, 2.7, 0.05), paint(PAINT.steelDark), 0.03);
    roof.rotation.x = 0.16;
    shop.add(put(roof, 0, 2.46, 0));
    [-0.42, 0.42].forEach((x) => {
      const panel = part(box(0.74, 0.06, 2.2, 0.02), paint(0x1f4f78, { roughness: 0.12, clearcoat: 1 }), 0.02);
      panel.rotation.x = 0.16;
      shop.add(put(panel, x, 2.58, 0));
      for (let i = -2; i <= 2; i++) {
        const line = new THREE.Mesh(new THREE.BoxGeometry(0.72, 0.012, 0.025), paint(0xc7dfe8));
        line.rotation.x = 0.16;
        shop.add(put(line, x, 2.625 - i * 0.069, i * 0.42));
      }
    });
    g.add(put(shop, 4.65, 0, 0.35));

    // Track from the mould shop to the furnace.
    [-0.42, 0.42].forEach((z) => g.add(put(part(box(4.2, 0.07, 0.09, 0.02), paint(PAINT.steelDark, { metalness: 0.6, roughness: 0.35 }), 0.012), 2.0, 0.035, 0.32 + z)));

    g.add(put(this.meter.root, -3.1, 2.45, -2.75));

    // A casting for every heat that has been poured.
    g.add(put(part(box(2.1, 0.16, 1.15, 0.03), paint(0xb98a55, { roughness: 0.9, clearcoat: 0 }), 0.025), -3.25, 0.1, 1.05));
    const iron = paint(0x59676b, { metalness: 0.55, roughness: 0.42 });
    for (let i = 0; i < 12; i++) {
      const ring = part(new THREE.TorusGeometry(0.2, 0.095, 14, 32).rotateX(Math.PI / 2), iron, 0.02);
      this.castings.push(ring);
      g.add(put(ring, -3.9 + (i % 3) * 0.65, 0.29 + Math.floor(i / 6) * 0.2, 0.8 + (Math.floor(i / 3) % 2) * 0.52));
    }

    // The power line in, from a pylon at the back corner.
    const wood = paint(0x7a5b43, { roughness: 1, clearcoat: 0 });
    g.add(put(part(new THREE.CylinderGeometry(0.08, 0.11, 5, 14), wood, 0.025), -5.3, 2.2, -2.5));
    [4.3, 3.8].forEach((y) => g.add(put(part(box(0.1, 0.1, 1.3, 0.02), wood, 0.02), -5.3, y, -2.5)));
    [-0.5, 0.5].forEach((z) => {
      const c = new THREE.CatmullRomCurve3([new THREE.Vector3(-5.3, 4.42, -2.5 + z), new THREE.Vector3(-4.3, 3.65, -2.7), new THREE.Vector3(-3.3, 3.35, -2.8)]);
      g.add(new THREE.Mesh(new THREE.TubeGeometry(c, 24, 0.022, 6), paint(PAINT.ink)));
    });

    const tree = (x: number, z: number, s: number) => {
      const t = new THREE.Group();
      t.add(put(part(new THREE.CylinderGeometry(0.07, 0.1, 0.7, 12), wood, 0.02), 0, 0.3, 0));
      t.add(put(part(new THREE.SphereGeometry(0.48, 22, 16), paint(LEAF, { roughness: 0.95, clearcoat: 0 }), 0.03), 0, 0.98, 0));
      t.add(put(part(new THREE.SphereGeometry(0.33, 20, 14), paint(0x76a672, { roughness: 0.95, clearcoat: 0 }), 0.03), 0.24, 1.36, 0.08));
      t.scale.setScalar(s);
      g.add(put(t, x, -0.18, z));
    };
    tree(-5.25, 0.6, 1.05);
    tree(-4.95, 2.6, 0.8);
    tree(5.2, 2.75, 0.95);

    const white = paint(0xffffff, { roughness: 1, clearcoat: 0 });
    [[-5.2, 5.5, -4.5, 0.85], [4.6, 5.9, -5, 1.1]].forEach(([x, y, z, s]) => {
      const c = new THREE.Group();
      [[-0.7, 0, 0.42], [0, 0.18, 0.6], [0.72, 0, 0.44]].forEach(([cx, cy, r]) => {
        const puff = new THREE.Mesh(new THREE.SphereGeometry(r, 24, 18), white);
        c.add(put(puff, cx, cy, 0));
      });
      c.scale.setScalar(s);
      c.userData.x = x;
      this.clouds.push(c);
      g.add(put(c, x, y, z));
    });

    g.add(put(this.lampLight, 0.4, 3.4, -0.6));
  }

  update(t: number, dt: number, poured: number, dusk: number, kwShare: number) {
    this.meter.set(kwShare, dt);
    this.castings.forEach((c, i) => {
      const s = THREE.MathUtils.damp(c.scale.x, i < poured ? 1 : 0.001, 12, dt);
      c.scale.setScalar(s);
      c.visible = s > 0.02;
    });
    this.clouds.forEach((c, i) => (c.position.x = (c.userData.x as number) + Math.sin(t * 0.13 + i * 2) * 0.7));
    this.glass.emissiveIntensity = dusk * 0.85;
    this.lampLight.intensity = dusk * 16;
  }
}
