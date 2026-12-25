import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { Plant } from "./plant";
import { ClockToy, FurnaceToy, molten, MouldToy, paint, part, smooth, SupervisorToy } from "./toys";

export type Mood = "melt" | "hold" | "empty";

/** One moment of the furnace's day, as the chart shows it. */
export interface DayMoment {
  minute: number;
  mood: Mood;
  /** The heat in the furnace, or the next one. */
  heat: { startMin: number; meltEndMin: number };
  /** The tap the scene is acting out: the last one until its mould has gone, then the next. */
  pourAt: number;
  /** Heats poured so far. */
  poured: number;
  kw: number;
}

const FURNACE_X = -1.35;
const FURNACE_Z = 0.3;
const MOULD_AT = FURNACE_X + 2.5;
const MOULD_SHOP = 4.3;

/** Small round lights for sparks, drawn in one go. */
class Sparks {
  readonly points: THREE.Points;
  private readonly n = 130;
  private readonly pos = new Float32Array(this.n * 3);
  private readonly vel = new Float32Array(this.n * 3);
  private readonly life = new Float32Array(this.n);
  private next = 0;

  constructor() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute("life", new THREE.BufferAttribute(this.life, 1));
    this.points = new THREE.Points(
      g,
      new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: { uSize: { value: 17 } },
        vertexShader: `attribute float life; varying float vL; uniform float uSize; void main(){ vL=life; vec4 p=modelViewMatrix*vec4(position,1.); gl_PointSize=life<=0.?0.:uSize*(.35+life*.65)*(12./-p.z); gl_Position=projectionMatrix*p; }`,
        fragmentShader: `varying float vL; void main(){ float d=length(gl_PointCoord-.5)*2.; if(d>1.||vL<=0.) discard; vec3 c=mix(vec3(1.,.55,.1),vec3(1.,.98,.75),smoothstep(.6,.1,d)); gl_FragColor=vec4(c,smoothstep(1.,.55,d)*min(1.,vL*2.));
#include <colorspace_fragment>
}`,
      }),
    );
    this.points.frustumCulled = false;
  }

  throw(at: THREE.Vector3, count: number, up: number) {
    for (let k = 0; k < count; k++) {
      const i = this.next++ % this.n;
      this.pos.set([at.x, at.y, at.z], i * 3);
      const a = Math.random() * Math.PI * 2;
      const s = 0.5 + Math.random() * 1.7;
      this.vel.set([Math.cos(a) * s, up * (0.5 + Math.random()), Math.sin(a) * s * 0.7 + 0.3], i * 3);
      this.life[i] = 0.6 + Math.random() * 0.4;
    }
  }

  update(dt: number) {
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt * 1.15;
      this.vel[i * 3 + 1] -= 8.5 * dt;
      for (let k = 0; k < 3; k++) this.pos[i * 3 + k] += this.vel[i * 3 + k] * dt;
      if (this.pos[i * 3 + 1] < 0.03) {
        this.pos[i * 3 + 1] = 0.03;
        this.vel[i * 3 + 1] *= -0.42;
      }
    }
    this.points.geometry.attributes.position.needsUpdate = true;
    this.points.geometry.attributes.life.needsUpdate = true;
  }
}

/** Puffs of steam, as round toy clouds. */
class Puffs {
  readonly group = new THREE.Group();
  private readonly all: { m: THREE.Mesh; at: number; x: number }[] = [];
  private last = 0;

  constructor(private readonly from: THREE.Vector3) {
    const mat = paint(0xfffdf5, { roughness: 0.9, clearcoat: 0 });
    const geo = new THREE.SphereGeometry(0.2, 20, 14);
    for (let i = 0; i < 9; i++) {
      const m = part(geo, mat, 0.03);
      m.castShadow = false;
      m.visible = false;
      this.group.add(m);
      this.all.push({ m, at: -9, x: 0 });
    }
  }

  update(t: number, on: boolean) {
    if (on && t - this.last > 0.34) {
      const free = this.all.find((p) => t - p.at > 1.9);
      if (free) {
        free.at = t;
        free.x = (Math.random() - 0.5) * 1.3;
        this.last = t;
      }
    }
    for (const p of this.all) {
      const a = (t - p.at) / 1.9;
      p.m.visible = a >= 0 && a < 1;
      if (!p.m.visible) continue;
      p.m.position.set(this.from.x + p.x + Math.sin(a * 5 + p.x * 4) * 0.14, this.from.y + a * 1.35, this.from.z);
      p.m.scale.setScalar(Math.max(0.001, Math.sin(Math.min(1, a * 1.15) * Math.PI) * (0.75 + Math.abs(p.x) * 0.5)));
    }
  }
}

/** The stream from the spout to the mould. */
class Stream {
  readonly mesh: THREE.Mesh<THREE.TubeGeometry, THREE.ShaderMaterial>;
  private readonly curve = new THREE.QuadraticBezierCurve3();

  constructor() {
    this.mesh = new THREE.Mesh(new THREE.TubeGeometry(this.curve, 26, 0.085, 12), molten(true));
    this.mesh.frustumCulled = false;
  }

  update(t: number, a: THREE.Vector3, b: THREE.Vector3, from: number, to: number) {
    this.mesh.visible = to > 0 && from < 1;
    if (!this.mesh.visible) return;
    this.curve.v0.copy(a);
    this.curve.v2.copy(b);
    this.curve.v1.set(b.x - (b.x - a.x) * 0.12, a.y + 0.06, a.z);
    this.curve.updateArcLengths();
    this.mesh.geometry.dispose();
    this.mesh.geometry = new THREE.TubeGeometry(this.curve, 26, 0.085 + Math.sin(t * 20) * 0.006, 12);
    const u = this.mesh.material.uniforms;
    u.uTime.value = t;
    u.uFrom.value = from;
    u.uTo.value = to;
    u.uHeat.value = 1.05;
  }
}

/** The little foundry on its island. It always shows the moment it is given. */
export class Stage {
  readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(22, 1, 0.1, 90);
  private readonly plant = new Plant();
  private readonly furnace = new FurnaceToy();
  private readonly mould = new MouldToy();
  private readonly boss = new SupervisorToy();
  private readonly clock = new ClockToy();
  private readonly sparks = new Sparks();
  private readonly stream = new Stream();
  private readonly puffs = new Puffs(new THREE.Vector3(0, 2.6, 0.15));
  private readonly sun = new THREE.DirectionalLight(0xffffff, 2);
  private readonly pointer = new THREE.Vector2();
  private readonly eased = new THREE.Vector2();
  private readonly tmpA = new THREE.Vector3();
  private readonly tmpB = new THREE.Vector3();
  private readonly env: THREE.Texture;
  private frame = 0;
  private last = 0;
  private slow = 0;
  private ratio: number;
  private yaw = 0;
  private easedYaw = 0;
  private time = 0;
  now: DayMoment;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    now: DayMoment,
    context: WebGL2RenderingContext,
  ) {
    this.now = now;
    this.renderer = new THREE.WebGLRenderer({ canvas, context });
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    // Flat poster colours: a tone curve would wash them out.
    this.renderer.toneMapping = THREE.NoToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    const pm = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.env = pm.fromScene(room, 0.04).texture;
    room.dispose();
    pm.dispose();
    this.scene.environment = this.env;

    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.radius = 5;
    this.sun.shadow.normalBias = 0.03;
    const cam = this.sun.shadow.camera;
    cam.left = cam.bottom = -8;
    cam.right = cam.top = 8;

    this.furnace.root.position.set(FURNACE_X, 0, FURNACE_Z);
    this.furnace.root.rotation.y = -0.1;
    this.puffs.group.position.set(FURNACE_X, 0, FURNACE_Z);
    this.boss.root.position.set(2.1, 0, -1.5);
    this.boss.root.rotation.y = -0.45;
    this.clock.root.position.set(3.95, 3.1, -2.82);
    this.clock.root.scale.setScalar(0.92);
    this.scene.add(this.sun, this.plant.root, this.furnace.root, this.mould.root, this.boss.root, this.clock.root, this.puffs.group, this.sparks.points, this.stream.mesh);
    this.mould.root.position.set(MOULD_SHOP, 0, 0.42);
    this.resize();
  }

  resize() {
    const w = this.canvas.clientWidth || 1;
    const h = this.canvas.clientHeight || 1;
    this.renderer.setPixelRatio(this.ratio);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
  }

  point(x: number, y: number) {
    this.pointer.set(THREE.MathUtils.clamp(x, -1.5, 1.5), THREE.MathUtils.clamp(y, -1.5, 1.5));
  }

  /** Walks round the island. `share` is how much of its width was dragged across. */
  turn(share: number) {
    this.yaw = THREE.MathUtils.clamp(this.yaw - share * 1.4, -0.35, 0.75);
    if (!this.frame) this.redraw();
  }

  /** Draws the current moment again, for when nothing is moving. */
  redraw() {
    this.aimCamera(1);
    this.renderer.render(this.scene, this.camera);
  }

  private aimCamera(dt: number) {
    this.eased.x = THREE.MathUtils.damp(this.eased.x, this.pointer.x, 3, dt);
    this.eased.y = THREE.MathUtils.damp(this.eased.y, this.pointer.y, 3, dt);
    this.easedYaw = THREE.MathUtils.damp(this.easedYaw, this.yaw, 8, dt);
    const half = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const dist = Math.max(8.6 / 2 / half, 13.6 / 2 / half / this.camera.aspect) + 1.5;
    const ang = -0.4 + this.eased.x * 0.09 + this.easedYaw;
    const tip = 0.36 - this.eased.y * 0.05;
    const mid = 1.35;
    this.camera.position.set(Math.sin(ang) * Math.cos(tip) * dist, mid + Math.sin(tip) * dist, Math.cos(ang) * Math.cos(tip) * dist);
    this.camera.lookAt(0, mid, 0);
  }

  /** The sun crosses from left to right; early and late it is low, warm and long-shadowed. */
  private shine(minute: number) {
    const day = THREE.MathUtils.clamp((minute - 330) / 780, 0, 1);
    const high = Math.sin(day * Math.PI);
    this.sun.position.set(-8 + day * 15, 3.6 + high * 7.5, 8.5);
    this.sun.color.setHex(0xffb877).lerp(new THREE.Color(0xfffaf0), Math.min(1, high * 1.5));
    this.sun.intensity = 1.0 + high * 0.75;
    this.scene.environmentIntensity = 0.42 + high * 0.22;
    return 1 - smooth(high, 0.12, 0.55);
  }

  private act(dt: number) {
    const t = this.time;
    const { minute, mood, heat, pourAt, poured, kw } = this.now;
    const f = this.furnace;
    const d = minute - pourAt;
    const pouring = d >= -1.5 && d < 9.5;
    const after = mood === "empty" && d >= 0 && d < 9.5;
    const waiting = mood === "hold" && d < -4;
    f.aim = {
      flame: mood === "melt" ? 1 : 0,
      fill: after ? 1 - smooth(d, 1, 8) : mood === "melt" ? THREE.MathUtils.clamp((minute - heat.startMin) / Math.max(1, heat.meltEndMin - heat.startMin), 0.1, 1) : mood === "hold" ? 1 : 0,
      lid: waiting ? 0.52 : mood === "empty" && !after ? 1 : 0,
      look: waiting ? [t % 3 > 1.6 ? 0.8 : -0.6, 0.35] : pouring || mood === "hold" ? [0.9, -0.35] : [this.eased.x, this.eased.y],
      mouth: waiting ? "flat" : mood === "empty" && !after ? "sleep" : "grin",
      arms: mood === "melt" ? "up" : waiting ? "hips" : "down",
      tilt: 0.5 * smooth(d, -1.5, 1.5) * (1 - smooth(d, 7, 9.5)),
    };
    this.puffs.update(t, waiting);
    if (mood === "melt" && Math.random() < dt * 12) this.sparks.throw(this.tmpA.set(FURNACE_X + (Math.random() - 0.5) * 1.3, 2.75, FURNACE_Z), 2, 3.2);

    // The mould comes out of its shop just before the pour, and goes back when it is full.
    const m = this.mould;
    const inn = smooth(d, -13, -3);
    const out = smooth(d, 11, 20);
    const to = MOULD_SHOP + (MOULD_AT - MOULD_SHOP) * inn * (1 - out);
    const before = m.root.position.x;
    m.root.position.x = THREE.MathUtils.damp(before, to, 12, dt);
    const speed = Math.abs(m.root.position.x - before) / Math.max(dt, 0.001);
    const moving = speed > 0.35;
    m.run = THREE.MathUtils.damp(m.run, moving ? 1 : 0, 9, dt);
    m.facing = d < 10 ? -1 : 1;
    m.root.rotation.y = THREE.MathUtils.damp(m.root.rotation.y, m.facing * (moving ? 0.5 : 0.2), 7, dt);
    m.root.visible = m.root.position.x < MOULD_SHOP - 0.25;
    m.fill = d < 0 ? 0 : smooth(d, 1, 8);
    m.update(t, [m.facing * 0.6, pouring ? 0.8 : 0.1]);

    this.boss.cheer = d > 0.5 && d < 13 ? 1 : 0;
    this.boss.update(t, dt);
    this.clock.set(minute);
    this.plant.update(t, dt, poured, this.shine(minute), kw / 600);
    f.update(t, dt);

    f.root.updateMatrixWorld(true);
    m.root.updateMatrixWorld(true);
    f.spout.getWorldPosition(this.tmpA);
    m.sprue.getWorldPosition(this.tmpB);
    const flowing = Math.abs(m.root.position.x - MOULD_AT) < 0.35 && this.tmpA.y > this.tmpB.y + 0.2;
    this.stream.update(t, this.tmpA, this.tmpB, smooth(d, 6.6, 7.8), flowing ? smooth(d, 1.2, 2.4) : 0);
    if (flowing && d > 2 && d < 7.5 && Math.random() < dt * 22) this.sparks.throw(this.tmpB, 2, 2.4);
  }

  private step(dt: number) {
    this.time += dt;
    this.act(dt);
    this.sparks.update(dt);
    this.aimCamera(dt);
    this.renderer.render(this.scene, this.camera);
  }

  /** Draws the moment settled, with nothing in motion. For people who ask for less motion. */
  still() {
    for (let i = 0; i < 40; i++) this.act(0.06);
    this.redraw();
  }

  play() {
    if (this.frame) return;
    this.last = performance.now();
    const loop = (now: number) => {
      this.frame = requestAnimationFrame(loop);
      const ms = now - this.last;
      this.last = now;
      this.step(Math.min(ms / 1000, 0.05));
      this.adapt(ms);
    };
    this.frame = requestAnimationFrame(loop);
  }

  pause() {
    cancelAnimationFrame(this.frame);
    this.frame = 0;
  }

  /** Draws fewer pixels if this machine can't keep up. */
  private adapt(ms: number) {
    this.slow = this.slow * 0.96 + (ms > 26 && ms < 400 ? 1 : 0) * 0.04;
    if (this.slow < 0.6 || this.ratio <= 0.75) return;
    this.ratio = Math.max(0.75, this.ratio * 0.75);
    this.slow = 0;
    this.sun.shadow.mapSize.set(1024, 1024);
    this.sun.shadow.map?.dispose();
    this.sun.shadow.map = null;
    this.resize();
  }

  dispose() {
    this.pause();
    this.scene.traverse((o) => {
      if (!(o instanceof THREE.Mesh || o instanceof THREE.Points)) return;
      o.geometry.dispose();
      for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
        if ("bumpMap" in m && m.bumpMap instanceof THREE.Texture) m.bumpMap.dispose();
        m.dispose();
      }
    });
    this.env.dispose();
    this.renderer.dispose();
  }
}
