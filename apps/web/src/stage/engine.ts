import {
  AmbientLight,
  CanvasTexture,
  Color,
  DirectionalLight,
  Fog,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  NoToneMapping,
  Object3D,
  PCFSoftShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  SphereGeometry,
  Vector3,
  WebGLRenderer,
} from 'three';
import { TONE_PAINT, colour, palette, type Paint, type Theme, type Tone } from './palette';

/**
 * A small declarative stage. A firm's scene adds named objects, labels and
 * paths once, then describes each picture as a View: where things are, what is
 * hidden, what is highlighted, where the camera looks. The stage works out the
 * movement from whatever is on screen now, so any picture can follow any other
 * and the presenter can go back a step or jump to a case.
 */

export type V3 = [number, number, number];

export interface Pose {
  at?: V3;
  /** Turn around the vertical axis, radians. */
  turn?: number;
  /** Lean around the depth axis, radians. */
  lean?: number;
  size?: number;
  show?: boolean;
  tone?: Tone | null;
  /** Height of the arc when it moves, in world units. */
  arc?: number;
  /** Seconds before it starts moving. */
  wait?: number;
  /** Seconds the move takes. */
  time?: number;
}

export interface LabelPose {
  show?: boolean;
  text?: string;
  sub?: string;
  tone?: Tone | null;
  wait?: number;
}

export interface View {
  /** Point on the floor the camera looks at, and how many world units fit across the stage. */
  cam?: { x?: number; z?: number; y?: number; span?: number; turn?: number };
  set?: Record<string, Pose>;
  labels?: Record<string, LabelPose>;
  /** Paths with moving dots, which show the direction of a flow. */
  flows?: string[];
}

interface Node {
  obj: Object3D;
  home: Required<Omit<Pose, 'tone' | 'arc' | 'wait' | 'time'>> & { tone: Tone | null };
  from: { p: Vector3; turn: number; lean: number; size: number };
  to: { p: Vector3; turn: number; lean: number; size: number; tone: Tone | null };
  t: number;
  wait: number;
  time: number;
  arc: number;
  mats: { m: MeshStandardMaterial; paint: Paint; tint: boolean; flip: boolean }[];
}

interface Label {
  el: HTMLDivElement;
  title: HTMLDivElement;
  sub: HTMLDivElement;
  on?: string;
  at: Vector3;
  home: LabelPose & { show: boolean };
  shown: boolean;
  timer?: number;
}

interface Flow {
  dots: Mesh[];
  points: Vector3[];
  length: number;
  on: number;
  target: number;
}

const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);
const HIDDEN = 0.0001;

export class Stage {
  readonly scene = new Scene();
  readonly root = new Group();
  private readonly renderer: WebGLRenderer;
  private readonly camera = new PerspectiveCamera(20, 1, 1, 200);
  private readonly sun = new DirectionalLight(0xfffaf2, 1.95);
  private readonly nodes = new Map<string, Node>();
  private readonly labels = new Map<string, Label>();
  private readonly flows = new Map<string, Flow>();
  private readonly painted: { m: MeshStandardMaterial | MeshBasicMaterial; paint: Paint }[] = [];
  private floor!: Mesh<PlaneGeometry, MeshStandardMaterial>;
  private cam = { x: 0, y: 0, z: 0, span: 27, turn: 0 };
  private camFrom = { ...this.cam };
  private camTo = { ...this.cam };
  private camT = 1;
  private pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  private clock = 0;
  private last = 0;
  private frame = 0;
  private readonly hooks: ((dt: number, clock: number) => void)[] = [];
  private readonly observer: ResizeObserver;
  /** Set for people who asked their system for less motion: pictures change without travelling. */
  private readonly still = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(
    private readonly host: HTMLElement,
    private theme: Theme,
  ) {
    this.renderer = new WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFSoftShadowMap;
    this.renderer.toneMapping = NoToneMapping;
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.domElement.className = 'stage-canvas';
    host.append(this.renderer.domElement);

    this.scene.add(this.root, new HemisphereLight(0xffffff, 0xded8cc, 1.25), new AmbientLight(0xffffff, 0.32));
    this.sun.position.set(-11, 24, 13);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -21, right: 21, top: 17, bottom: -17, near: 1, far: 70 });
    this.sun.shadow.radius = 5;
    this.sun.shadow.bias = -0.0006;
    this.sun.shadow.normalBias = 0.03;
    this.scene.add(this.sun);
    this.buildFloor();
    this.paint();

    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(host);
    this.resize();
    host.addEventListener('pointermove', this.onPointer);
    if (!new URLSearchParams(location.search).has('still')) this.frame = requestAnimationFrame(this.loop);
    // Lets a test jump to the end of every movement and draw one frame.
    (window as unknown as { __stage?: Stage }).__stage = this;
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.observer.disconnect();
    this.host.removeEventListener('pointermove', this.onPointer);
    this.labels.forEach((l) => l.el.remove());
    this.renderer.domElement.remove();
    this.renderer.dispose();
  }

  // ── Building the scene ─────────────────────────────────────────────────

  add(id: string, obj: Object3D, home: Pose = {}, parent?: string): Object3D {
    const h = {
      at: home.at ?? [0, 0, 0],
      turn: home.turn ?? 0,
      lean: home.lean ?? 0,
      size: home.size ?? 1,
      show: home.show ?? true,
      tone: home.tone ?? null,
    } as Node['home'];
    const pose = { p: new Vector3(...h.at), turn: h.turn, lean: h.lean, size: h.show ? h.size : HIDDEN };
    const mats: Node['mats'] = [];
    obj.traverse((o) => {
      if (!(o instanceof Mesh)) return;
      const list = Array.isArray(o.material) ? o.material : [o.material];
      for (const m of list) if (m.userData.paint) mats.push({ m, paint: m.userData.paint, tint: !!m.userData.tint, flip: !!m.userData.flip });
    });
    const node: Node = { obj, home: h, from: { ...pose, p: pose.p.clone() }, to: { ...pose, tone: h.tone }, t: 1, wait: 0, time: 0.9, arc: 0, mats };
    (parent ? this.nodes.get(parent)!.obj : this.root).add(obj);
    this.nodes.set(id, node);
    this.place(node, 1);
    this.paint();
    return obj;
  }

  /** A label stays the same size on screen. `place` names a spot; `flag` carries a value and usually follows an object. */
  label(id: string, o: { kind: 'place' | 'flag'; at?: V3; on?: string; text?: string; sub?: string; show?: boolean; tone?: Tone }) {
    const el = document.createElement('div');
    el.className = `tag ${o.kind}`;
    const title = el.appendChild(document.createElement('div'));
    title.className = 'tag-title';
    const sub = el.appendChild(document.createElement('div'));
    sub.className = 'tag-sub';
    this.host.append(el);
    const label: Label = {
      el,
      title,
      sub,
      on: o.on,
      at: new Vector3(...(o.at ?? [0, 0, 0])),
      home: { show: o.show ?? o.kind === 'place', text: o.text ?? '', sub: o.sub ?? '', tone: o.tone ?? null },
      shown: false,
    };
    this.labels.set(id, label);
    this.setLabel(label, label.home);
  }

  /** A path on the floor. Dots run along it while a view lists it in `flows`. */
  flow(id: string, points: V3[], paint: Paint = 'green') {
    const pts = points.map((p) => new Vector3(...p));
    const length = pts.slice(1).reduce((n, p, i) => n + p.distanceTo(pts[i]), 0);
    const dots = Array.from({ length: Math.max(3, Math.round(length / 1.1)) }, () => {
      const m = new MeshBasicMaterial({ transparent: true });
      this.painted.push({ m, paint });
      const dot = new Mesh(new SphereGeometry(0.11, 14, 10), m);
      dot.visible = false;
      this.root.add(dot);
      return dot;
    });
    this.flows.set(id, { dots, points: pts, length, on: 0, target: 0 });
    this.paint();
  }

  onFrame(fn: (dt: number, clock: number) => void) {
    this.hooks.push(fn);
  }
  object(id: string): Object3D {
    return this.nodes.get(id)!.obj;
  }

  // ── Showing a picture ──────────────────────────────────────────────────

  show(view: View, opts: { jump?: boolean } = {}) {
    for (const [id, n] of this.nodes) {
      const v = view.set?.[id] ?? {};
      const show = v.show ?? n.home.show;
      const to = {
        p: new Vector3(...(v.at ?? n.home.at)),
        turn: v.turn ?? n.home.turn,
        lean: v.lean ?? n.home.lean,
        size: show ? (v.size ?? n.home.size) : HIDDEN,
        tone: v.tone === undefined ? n.home.tone : v.tone,
      };
      const moved = !to.p.equals(n.to.p) || to.turn !== n.to.turn || to.lean !== n.to.lean || to.size !== n.to.size;
      if (moved) {
        // Something that was hidden appears in place rather than flying in, unless a start was asked for.
        const hidden = n.obj.scale.x <= HIDDEN * 2;
        n.from = { p: hidden && !v.arc ? to.p.clone() : n.obj.position.clone(), turn: n.obj.rotation.y, lean: n.obj.rotation.z, size: n.obj.scale.x };
        n.t = 0;
        n.wait = v.wait ?? 0;
        n.time = v.time ?? 0.9;
        n.arc = hidden && !v.arc ? 0 : (v.arc ?? 0);
      }
      n.to = to;
    }
    for (const [id, l] of this.labels)
      this.setLabel(l, { ...l.home, ...view.labels?.[id], show: view.labels?.[id] ? (view.labels[id].show ?? true) : l.home.show });
    for (const [id, f] of this.flows) f.target = view.flows?.includes(id) ? 1 : 0;
    this.camFrom = { ...this.cam };
    this.camTo = { x: 0, y: 0, z: 0, span: 27, turn: 0, ...view.cam };
    this.camT = 0;
    if (opts.jump || this.still) this.settle();
  }

  /** Jumps every movement to its end and draws one frame. */
  settle() {
    for (const n of this.nodes.values()) {
      n.t = 1;
      n.wait = 0;
    }
    this.camT = 1;
    for (const f of this.flows.values()) f.on = f.target;
    for (const l of this.labels.values()) if (l.shown) l.el.classList.add('in');
    this.step(1);
    this.renderer.render(this.scene, this.camera);
  }

  setTheme(theme: Theme) {
    this.theme = theme;
    this.paint();
  }

  // ── Inside ─────────────────────────────────────────────────────────────

  private setLabel(l: Label, p: LabelPose) {
    window.clearTimeout(l.timer);
    if (p.text !== undefined && p.show) l.title.textContent = p.text;
    if (p.show) {
      l.sub.textContent = p.sub ?? '';
      l.sub.style.display = p.sub ? '' : 'none';
      l.el.dataset.tone = p.tone ?? '';
    }
    l.shown = !!p.show;
    if (!p.show) l.el.classList.remove('in');
    else if (p.wait) l.timer = window.setTimeout(() => l.el.classList.add('in'), p.wait * 1000);
    else l.el.classList.add('in');
  }

  private buildFloor() {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const tex = new CanvasTexture(c);
    tex.wrapS = tex.wrapT = RepeatWrapping;
    tex.repeat.set(70, 70);
    tex.colorSpace = SRGBColorSpace;
    tex.anisotropy = 8;
    this.floor = new Mesh(new PlaneGeometry(140, 140), new MeshStandardMaterial({ map: tex, roughness: 1 }));
    this.floor.rotation.x = -Math.PI / 2;
    this.floor.receiveShadow = true;
    this.scene.add(this.floor);
  }

  private paint() {
    const p = palette(this.theme);
    this.scene.background = new Color(p.floor);
    this.scene.fog = new Fog(p.floor, 62, 118);
    const tex = this.floor.material.map as CanvasTexture;
    const g = (tex.image as HTMLCanvasElement).getContext('2d')!;
    g.fillStyle = p.floor;
    g.fillRect(0, 0, 256, 256);
    g.strokeStyle = p.line;
    g.globalAlpha = 0.55;
    g.lineWidth = 3;
    g.strokeRect(0, 0, 256, 256);
    g.globalAlpha = 1;
    tex.needsUpdate = true;
    for (const { m, paint } of this.painted) m.color.copy(colour(this.theme, paint));
    for (const n of this.nodes.values()) for (const x of n.mats) x.m.color.copy(this.target(n, x));
  }

  private target(n: Node, x: Node['mats'][number]): Color {
    const base = colour(this.theme, x.paint);
    if (!n.to.tone) return base;
    if (n.to.tone === 'dim') return base.lerp(colour(this.theme, 'floor'), 0.72);
    if (x.flip && n.to.tone !== 'warn') return colour(this.theme, 'card');
    return x.tint ? colour(this.theme, TONE_PAINT[n.to.tone]) : base;
  }

  private place(n: Node, k: number) {
    const { from: a, to: b, obj } = n;
    obj.position.lerpVectors(a.p, b.p, k);
    if (n.arc) obj.position.y += Math.sin(Math.PI * k) * n.arc;
    obj.rotation.y = MathUtils.lerp(a.turn, b.turn, k);
    obj.rotation.z = MathUtils.lerp(a.lean, b.lean, k);
    obj.scale.setScalar(MathUtils.lerp(a.size, b.size, k));
    obj.visible = obj.scale.x > HIDDEN * 2;
  }

  private step(dt: number) {
    this.clock += dt;
    for (const n of this.nodes.values()) {
      if (n.t < 1) {
        if (n.wait > 0) n.wait -= dt;
        else n.t = Math.min(1, n.t + dt / n.time);
      }
      this.place(n, ease(n.t));
      if (n.wait <= 0) for (const x of n.mats) x.m.color.lerp(this.target(n, x), Math.min(1, dt * 5));
    }
    for (const f of this.flows.values()) this.runFlow(f, dt);
    for (const h of this.hooks) h(dt, this.clock);
    this.aim(dt);
    this.root.updateMatrixWorld(true);
    this.placeLabels();
  }

  private runFlow(f: Flow, dt: number) {
    f.on += Math.sign(f.target - f.on) * Math.min(Math.abs(f.target - f.on), dt * 2.5);
    f.dots.forEach((dot, i) => {
      dot.visible = f.on > 0.01;
      if (!dot.visible) return;
      let d = ((i / f.dots.length + (this.clock * 0.9) / f.length) % 1) * f.length;
      const u = d / f.length;
      (dot.material as MeshBasicMaterial).opacity = f.on * Math.min(1, Math.min(u, 1 - u) * 8);
      for (let s = 1; s < f.points.length; s++) {
        const seg = f.points[s].distanceTo(f.points[s - 1]);
        if (d <= seg || s === f.points.length - 1) {
          dot.position.lerpVectors(f.points[s - 1], f.points[s], Math.min(1, d / seg));
          break;
        }
        d -= seg;
      }
    });
  }

  private aim(dt: number) {
    if (this.camT < 1) this.camT = Math.min(1, this.camT + dt / 1.3);
    const k = ease(this.camT);
    for (const key of ['x', 'y', 'z', 'span', 'turn'] as const) this.cam[key] = MathUtils.lerp(this.camFrom[key], this.camTo[key], k);
    this.pointer.x = MathUtils.damp(this.pointer.x, this.pointer.tx, 3, dt);
    this.pointer.y = MathUtils.damp(this.pointer.y, this.pointer.ty, 3, dt);
    // The angle leans a little with the pointer and drifts slowly, which is what makes the depth readable.
    const drift = this.still ? 0 : Math.sin(this.clock * 0.22) * 0.022;
    const turn = -0.3 + this.cam.turn + this.pointer.x * 0.07 + drift;
    const lift = 0.66 - this.pointer.y * 0.035;
    const { aspect, fov } = this.camera;
    const half = Math.tan(MathUtils.degToRad(fov / 2));
    // Wide stages fit the span across; tall ones must also fit the depth.
    const dist = Math.max(this.cam.span / 2 / (half * aspect), (this.cam.span * 0.27) / half);
    const { x, y, z } = this.cam;
    this.camera.position.set(x + Math.sin(turn) * Math.cos(lift) * dist, y + Math.sin(lift) * dist, z + Math.cos(turn) * Math.cos(lift) * dist);
    this.camera.lookAt(x, y, z);
    this.camera.updateMatrixWorld();
  }

  private placeLabels() {
    const { clientWidth: w, clientHeight: h } = this.host;
    const v = new Vector3();
    for (const l of this.labels.values()) {
      if (!l.shown) continue;
      v.copy(l.at);
      if (l.on) {
        const o = this.nodes.get(l.on)!.obj;
        // Offsets are in world units and do not shrink with the object.
        v.setFromMatrixPosition(o.matrixWorld).add(l.at);
      }
      v.project(this.camera);
      const x = ((v.x + 1) / 2) * w;
      const y = ((1 - v.y) / 2) * h;
      const flag = l.el.classList.contains('flag');
      // A label half off the stage is worse than none.
      l.el.classList.toggle('edge', x < 60 || x > w - 60 || y > h - (flag ? 4 : 46) || y < -60);
      l.el.style.transform = `translate(${x}px, ${flag ? Math.max(48, y) : y}px)`;
    }
  }

  private readonly onPointer = (e: PointerEvent) => {
    const r = this.host.getBoundingClientRect();
    this.pointer.tx = ((e.clientX - r.left) / r.width) * 2 - 1;
    this.pointer.ty = ((e.clientY - r.top) / r.height) * 2 - 1;
  };

  private resize() {
    const { clientWidth: w, clientHeight: h } = this.host;
    if (!w || !h) return;
    this.renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.aim(0);
    this.placeLabels();
    this.renderer.render(this.scene, this.camera);
  }

  private readonly loop = (now: number) => {
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    this.step(dt);
    this.renderer.render(this.scene, this.camera);
  };
}
