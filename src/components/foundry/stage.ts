import * as T from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import type { FoundryMoment } from "@/domain/foundry";
import { buildFurnace, buildHall, FURNACE_AT, materials, MOULD_SLOTS, slotX } from "./model";
import { VIEWS, type ViewName } from "./views";

export interface StageOptions {
  /** Fewer pieces and a smaller shadow, for phones. */
  light: boolean;
  /** Only the furnace, cut open, without the hall. */
  alone?: boolean;
  /** Called after every picture, to move labels with the machines. */
  onDraw?: (at: (p: [number, number, number]) => { x: number; y: number; seen: boolean }) => void;
}

/** Draws the foundry only when something changed, and stops as soon as it is still. */
export class FoundryStage {
  private readonly r: T.WebGLRenderer;
  private readonly scene = new T.Scene();
  private readonly cam = new T.PerspectiveCamera(32, 1, 0.1, 80);
  private readonly mats = materials();
  private readonly furnace: ReturnType<typeof buildFurnace>;
  private readonly hall: ReturnType<typeof buildHall> | null;
  private readonly env: T.WebGLRenderTarget;
  private readonly eye = { p: new T.Vector3(), az: 0, el: 0, d: 10 };
  private readonly goal = { p: new T.Vector3(), az: 0, el: 0, d: 10 };
  private readonly v = new T.Vector3();
  private view: ViewName = "home";
  private moment: FoundryMoment | null = null;
  private shift = { x: 0, y: 0 };
  private w = 0;
  private h = 0;
  private ratio: number;
  private slow = 0;
  private raf = 0;
  private last = 0;
  private dirty = false;
  private shape = "";
  private asleep = false;
  private still = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    gl: WebGL2RenderingContext,
    private readonly o: StageOptions,
  ) {
    this.r = new T.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: true });
    this.r.shadowMap.enabled = true;
    this.r.shadowMap.type = T.PCFShadowMap;
    this.r.shadowMap.autoUpdate = false;
    this.r.toneMapping = T.ACESFilmicToneMapping;
    this.r.toneMappingExposure = 1.02;
    this.ratio = Math.min(window.devicePixelRatio || 1, 1.5);
    const pm = new T.PMREMGenerator(this.r);
    this.env = pm.fromScene(new RoomEnvironment(), 0.04);
    pm.dispose();
    this.scene.environment = this.env.texture;
    this.scene.environmentIntensity = 0.62;
    this.scene.add(new T.HemisphereLight(0xf4f8f7, 0x9aa5a0, 1.35));
    const sun = new T.DirectionalLight(0xfff3dd, 2.2);
    sun.position.set(5.5, 9, 6.5);
    sun.castShadow = true;
    sun.shadow.mapSize.setScalar(o.light ? 1024 : 1536);
    Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 7, bottom: -7, near: 1, far: 26 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun, sun.target);
    this.furnace = buildFurnace(this.mats, o.light);
    this.scene.add(this.furnace.group);
    if (o.alone) {
      this.hall = null;
      const ground = new T.Mesh(new T.PlaneGeometry(14, 14).rotateX(-Math.PI / 2), new T.ShadowMaterial({ opacity: 0.2 }));
      ground.receiveShadow = true;
      ground.position.y = -0.03;
      this.scene.add(ground);
      this.furnace.lid.rotation.y = -1.75;
    } else {
      this.hall = buildHall(this.mats, o.light);
      this.scene.add(this.hall.group);
      this.furnace.group.position.set(...FURNACE_AT);
    }
    this.look(o.alone ? "cut" : "home", true);
  }

  /** What the foundry shows. The lining share comes from the last check. */
  show(m: FoundryMoment | null, lining?: number) {
    this.moment = m;
    if (lining !== undefined) this.furnace.state.left = lining;
    this.wake();
  }

  /** The furnace on its own: how much lining is left, how far it is cut open. */
  cut(left: number, open: number) {
    this.furnace.state.left = left;
    this.furnace.state.open = open;
    this.furnace.state.level = 0.82;
    this.wake();
  }

  look(view: ViewName, now = false) {
    this.view = view;
    const [p, az, el, d] = VIEWS[view];
    this.goal.p.set(...p);
    Object.assign(this.goal, { az, el, d });
    if (now || this.still) this.arrive();
    this.wake();
  }

  /** Moves the middle of the picture, in pixels, so a sheet beside it does not cover the machine. */
  aside(x: number, y: number) {
    if (this.shift.x === x && this.shift.y === y) return;
    this.shift = { x, y };
    this.wake();
  }

  turn(dx: number, dy: number) {
    const g = this.goal;
    const [, az] = VIEWS[this.view];
    const wide = this.o.alone ? Math.PI : 0.62;
    g.az = Math.max(az - wide, Math.min(az + wide, g.az - dx * 0.006));
    g.el = Math.max(0.05, Math.min(1.2, g.el + dy * 0.004));
    this.wake();
  }

  calm(still: boolean) {
    this.still = still;
  }

  sleep(yes: boolean) {
    this.asleep = yes;
    if (yes) {
      cancelAnimationFrame(this.raf);
      this.raf = 0;
    } else this.wake();
  }

  wake() {
    this.dirty = true;
    if (this.raf || this.asleep) return;
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  resize() {
    this.w = 0;
    this.wake();
  }

  get stats() {
    return { calls: this.r.info.render.calls, triangles: this.r.info.render.triangles };
  }

  dispose() {
    this.sleep(true);
    this.scene.traverse((o) => {
      const m = o as T.Mesh;
      m.geometry?.dispose();
      for (const x of Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) x.dispose();
    });
    this.env.dispose();
    this.r.dispose();
    // Phones allow only a few drawing contexts, and the browser keeps this one until it is told.
    this.r.forceContextLoss();
  }

  private arrive() {
    this.eye.p.copy(this.goal.p);
    Object.assign(this.eye, { az: this.goal.az, el: this.goal.el, d: this.goal.d });
  }

  /** Moves the view towards its goal and says how far is left. */
  private step(dt: number) {
    const k = this.still ? 1 : 1 - Math.exp(-dt * 5.2);
    let gap = this.eye.p.distanceTo(this.goal.p);
    for (const f of ["az", "el", "d"] as const) {
      const e = this.goal[f] - this.eye[f];
      this.eye[f] += e * k;
      gap += Math.abs(e);
    }
    this.eye.p.lerp(this.goal.p, k);
    if (gap < 0.004) this.arrive();
    return gap;
  }

  private readonly tick = (now: number) => {
    this.raf = 0;
    const dt = Math.min(0.05, Math.max(0, now - this.last) / 1000);
    this.last = now;
    this.dirty = false;
    const gap = this.step(dt);
    this.draw();
    // A machine that cannot keep up gets fewer pixels, not a stutter.
    this.slow = dt > 0.034 ? this.slow + 1 : Math.max(0, this.slow - 1);
    if (this.slow > 12 && this.ratio > 1) {
      this.ratio = 1;
      this.w = 0;
      this.slow = 0;
    }
    if (gap > 0.004 || this.dirty) this.raf = requestAnimationFrame(this.tick);
  };

  private draw() {
    this.fit();
    if (!this.w || !this.h) return;
    this.arrange();
    this.aim();
    this.r.render(this.scene, this.cam);
    this.o.onDraw?.((p) => {
      this.v.set(...p).project(this.cam);
      return { x: ((this.v.x + 1) / 2) * this.w, y: ((1 - this.v.y) / 2) * this.h, seen: this.v.z < 1 };
    });
  }

  private fit() {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (w === this.w && h === this.h) return;
    this.w = w;
    this.h = h;
    this.r.setPixelRatio(this.ratio);
    this.r.setSize(w, h, false);
    this.cam.aspect = w / Math.max(1, h);
  }

  private aim() {
    const { eye, w, h, shift } = this;
    // Narrow windows stand further back, so both ends of the hall still fit.
    const need = this.view === "home" ? 1.75 : 1.15;
    const back = Math.max(1, need / this.cam.aspect);
    const d = eye.d * Math.min(back, this.view === "home" ? 1.65 : 1.5);
    const c = Math.cos(eye.el);
    this.cam.position.set(eye.p.x + Math.sin(eye.az) * c * d, eye.p.y + Math.sin(eye.el) * d, eye.p.z + Math.cos(eye.az) * c * d);
    this.cam.setViewOffset(w, h, shift.x, shift.y, w, h);
    this.cam.lookAt(eye.p);
    this.cam.updateProjectionMatrix();
    this.cam.updateMatrixWorld();
  }

  private arrange() {
    const f = this.furnace;
    const m = this.moment;
    const near = this.view === "furnace";
    if (!this.o.alone && m) {
      f.state.level = Math.round(m.level * 50) / 50;
      f.state.open = near ? 1.7 : 0;
      f.lid.rotation.y = m.heat && !near ? 0 : -1.75;
    }
    let outline = f.build();
    const hot = this.o.alone ? 1 : (m?.hot ?? 0.3);
    this.mats.molten.emissiveIntensity = 0.5 + hot * 1.05;
    f.glow.intensity = hot * (this.o.alone || m?.mode === "waiting" ? 5 : 4);
    if (this.hall && m) {
      const { moulds, ladle, ladleMetal } = this.hall;
      const at = Math.max(0, m.heat ? m.moulds.findIndex((x) => x.id === m.heat!.id) : m.tapped - 1);
      // A long day has more sets than the line has room for: show the ones around now.
      const first = Math.max(0, Math.min(m.moulds.length - MOULD_SLOTS, at - MOULD_SLOTS + 2));
      let pourX = 0.35;
      moulds.forEach((d, i) => {
        const x = m.moulds[first + i];
        d.group.visible = x !== undefined && (x.state === "ready" || x.state === "poured");
        d.heat.emissiveIntensity = x?.state === "poured" ? Math.max(0, 1 - x.pouredFor / 70) * 1.6 : 0;
        if (x && x.id === m.pouring) pourX = slotX(i);
      });
      ladle.position.x = pourX;
      ladle.visible = !near;
      ladleMetal.visible = m.pouring !== null;
      const now = [this.view, pourX, first, moulds.map((d) => (d.group.visible ? 1 : 0)).join(""), f.lid.rotation.y].join();
      if (now !== this.shape) {
        this.shape = now;
        outline = true;
      }
    }
    if (outline || !this.shape) {
      this.shape ||= "alone";
      this.r.shadowMap.needsUpdate = true;
    }
  }
}
