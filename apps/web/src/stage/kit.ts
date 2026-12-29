import {
  BoxGeometry,
  BufferGeometry,
  CanvasTexture,
  CylinderGeometry,
  EdgesGeometry,
  ExtrudeGeometry,
  Group,
  LatheGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  PlaneGeometry,
  SRGBColorSpace,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector2,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { Paint } from './palette';

/** The model-maker's box: matte card, wood and painted metal, all in the house colours. */

interface MatOpts {
  /** Takes the tone colour when the object is highlighted. */
  tint?: boolean;
  /** Ink on a tinted face: turns light when the face takes a tone, so it stays readable. */
  flip?: boolean;
  rough?: number;
  metal?: number;
  opacity?: number;
}
export function mat(paint: Paint, o: MatOpts = {}): MeshStandardMaterial {
  const m = new MeshStandardMaterial({ roughness: o.rough ?? 0.82, metalness: o.metal ?? 0 });
  if (o.opacity !== undefined) Object.assign(m, { transparent: true, opacity: o.opacity, depthWrite: false });
  m.userData = { paint, tint: o.tint, flip: o.flip };
  return m;
}

function mesh(g: BufferGeometry, m: MeshStandardMaterial | MeshStandardMaterial[], at: [number, number, number] = [0, 0, 0]): Mesh {
  const x = new Mesh(g, m);
  x.position.set(...at);
  x.castShadow = true;
  x.receiveShadow = true;
  return x;
}
export const box = (w: number, h: number, d: number, m: MeshStandardMaterial, at?: [number, number, number], r = 0.06) =>
  mesh(new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2, h / 2, d / 2)), m, at);
export const group = (...xs: Object3D[]) => {
  const g = new Group();
  g.add(...xs);
  return g;
};

/** Draws on a canvas in one colour, over nothing: laid on a face as ink. */
function ink(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const t = new CanvasTexture(c);
  t.colorSpace = SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}
function decal(w: number, h: number, paint: Paint, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, res = 160, flip = false): Mesh {
  const m = mat(paint, { opacity: 1, flip });
  m.map = ink(Math.round(w * res), Math.round(h * res), (g, W, H) => {
    g.fillStyle = g.strokeStyle = '#fff';
    g.lineCap = g.lineJoin = 'round';
    draw(g, W, H);
  });
  const x = new Mesh(new PlaneGeometry(w, h), m);
  x.receiveShadow = true;
  return x;
}

/** A raised plot with an inked border: one party's own ground. */
export function island(w: number, d: number, paint: Paint = 'card'): Group {
  const edge = decal(
    w - 0.5,
    d - 0.5,
    'steel',
    (g, W, H) => {
      g.lineWidth = 4;
      g.globalAlpha = 0.5;
      g.strokeRect(3, 3, W - 6, H - 6);
    },
    60,
  );
  edge.rotation.x = -Math.PI / 2;
  edge.position.y = 0.366;
  return group(box(w, 0.36, d, mat(paint, { tint: false }), [0, 0.18, 0], 0.14), edge);
}

/** A card index: the register. Each card is one entry. */
export function cabinet(cards = 8): Group {
  const g = group(
    box(2.3, 0.7, 0.12, mat('navy'), [0, 0.35, 0.72]),
    box(2.3, 1.0, 0.12, mat('navy'), [0, 0.5, -0.72]),
    box(0.12, 0.85, 1.5, mat('navy'), [-1.12, 0.42, 0]),
    box(0.12, 0.85, 1.5, mat('navy'), [1.12, 0.42, 0]),
    box(2.2, 0.1, 1.4, mat('navy'), [0, 0.05, 0]),
  );
  for (let i = 0; i < cards; i++) {
    const c = box(1.86, 1.12, 0.05, mat(i % 3 === 1 ? 'cream' : 'card'), [0, 0.66, -0.56 + (i * 1.1) / (cards - 1)], 0.02);
    c.rotation.x = -0.12;
    const tab = box(0.42, 0.16, 0.05, mat(i % 2 ? 'rust' : 'tan'), [-0.6 + (i % 4) * 0.4, 1.27, -0.63 + (i * 1.1) / (cards - 1)], 0.02);
    tab.rotation.x = -0.12;
    g.add(c, tab);
  }
  const plate = decal(0.9, 0.24, 'tan', (c, W, H) => {
    c.fillRect(0, 0, W, H);
  });
  plate.position.set(0, 0.4, 0.785);
  g.add(plate);
  return g;
}

/** One card taken out of the index. */
export function passCard(): Group {
  const face = decal(1.16, 0.7, 'navy', (g, W, H) => {
    g.lineWidth = 8;
    g.beginPath();
    g.arc(W * 0.2, H * 0.36, H * 0.15, 0, 7);
    g.fill();
    g.beginPath();
    g.arc(W * 0.2, H * 0.86, H * 0.27, Math.PI, 0);
    g.fill();
    for (const [y, w] of [
      [0.24, 0.5],
      [0.48, 0.38],
      [0.72, 0.46],
    ])
      g.fillRect(W * 0.42, H * y, W * w, H * 0.08);
  });
  face.position.z = 0.047;
  return group(
    box(1.36, 0.88, 0.09, mat('card', { tint: false }), [0, 0, 0], 0.04),
    box(1.36, 0.1, 0.1, mat('tan', { tint: true }), [0, 0.4, 0.001], 0.03),
    face,
  );
}

/** The custody vault. */
export function vault(): Group {
  const door = mesh(new CylinderGeometry(0.66, 0.66, 0.16, 48), mat('steel', { rough: 0.45, metal: 0.25 }), [0, 1.02, 0.9]);
  door.rotation.x = Math.PI / 2;
  const wheel = mesh(new TorusGeometry(0.3, 0.055, 14, 40), mat('tan', { rough: 0.4, metal: 0.3 }), [0, 1.02, 1.04]);
  const g = group(box(2.2, 2.0, 1.7, mat('navy'), [0, 1.0, 0], 0.12), door, wheel);
  for (let i = 0; i < 3; i++) {
    const spoke = mesh(new CylinderGeometry(0.035, 0.035, 0.6, 10), mat('tan', { rough: 0.4, metal: 0.3 }), [0, 1.02, 1.04]);
    spoke.rotation.z = (i * Math.PI) / 3;
    g.add(spoke);
  }
  return g;
}

/** A stack of coins. */
export function coins(n = 6, paint: Paint = 'tan', r = 0.5): Group {
  const g = new Group();
  for (let i = 0; i < n; i++) {
    const c = mesh(new CylinderGeometry(r, r, 0.15, 40), mat(paint, { rough: 0.5, metal: 0.15, tint: true }), [
      Math.sin(i * 2.1) * 0.025,
      0.085 + i * 0.17,
      Math.cos(i * 1.7) * 0.025,
    ]);
    const rim = mesh(new TorusGeometry(r * 0.74, 0.018, 8, 40), mat('rust', { rough: 0.6 }), [0, 0.162 + i * 0.17, 0]);
    rim.rotation.x = Math.PI / 2;
    g.add(c);
    if (i === n - 1) g.add(rim);
  }
  return g;
}

/** A lot of tokenised units: a hexagonal block with a face on top. */
export function tokenLot(layers = 3, paint: Paint = 'green'): Group {
  const g = new Group();
  for (let i = 0; i < layers; i++) {
    const m = mesh(new CylinderGeometry(0.62, 0.62, 0.24, 6), mat(paint, { rough: 0.55, tint: true }), [0, 0.13 + i * 0.27, 0]);
    g.add(m);
  }
  const top = decal(0.7, 0.7, 'card', (c, W, H) => {
    c.lineWidth = W * 0.07;
    c.beginPath();
    for (let i = 0; i < 6; i++) c.lineTo(W / 2 + Math.sin((i * Math.PI) / 3) * W * 0.4, H / 2 + Math.cos((i * Math.PI) / 3) * H * 0.4);
    c.closePath();
    c.stroke();
    c.beginPath();
    c.arc(W / 2, H / 2, W * 0.12, 0, 7);
    c.fill();
  });
  top.rotation.x = -Math.PI / 2;
  top.position.y = 0.27 * layers - 0.013;
  g.add(top);
  return g;
}

export function padlock(): Group {
  const shackle = mesh(new TorusGeometry(0.24, 0.07, 14, 30, Math.PI), mat('navy', { rough: 0.4, metal: 0.3 }), [0, 0.5, 0]);
  const hole = mesh(new CylinderGeometry(0.07, 0.07, 0.03, 20), mat('navy'), [0, 0.28, 0.185]);
  hole.rotation.x = Math.PI / 2;
  return group(box(0.76, 0.56, 0.34, mat('rust', { tint: true, rough: 0.5 }), [0, 0.28, 0], 0.09), shackle, hole);
}

/** A fingerprint: a dark tile with the pattern on it. Stands up, so it reads from the front. */
export function fingerprint(): Group {
  const face = decal(0.92, 0.92, 'tan', (g, W) => {
    g.lineWidth = W * 0.05;
    const c = W / 2;
    for (let i = 0; i < 5; i++) {
      const r = W * (0.08 + i * 0.085);
      g.beginPath();
      g.arc(c, c, r, Math.PI * (1.02 + i * 0.03), Math.PI * (2.35 - i * 0.07));
      g.stroke();
      g.beginPath();
      g.moveTo(c - r, c + W * 0.02);
      g.lineTo(c - r * 0.97, c + W * (0.3 - i * 0.035));
      g.stroke();
    }
  });
  face.position.z = 0.092;
  return group(box(1.12, 1.12, 0.18, mat('navy', { tint: true }), [0, 0, 0], 0.09), face);
}

/** The proof: a stamped seal with a tick. */
export function seal(paint: Paint = 'green'): Group {
  const teeth = 22;
  const s = new Shape();
  for (let i = 0; i <= teeth * 2; i++) {
    const a = (i / (teeth * 2)) * Math.PI * 2;
    const r = i % 2 ? 0.86 : 0.98;
    if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    else s.moveTo(r, 0);
  }
  const rim = mesh(
    new ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 2 }),
    mat(paint, { tint: true, rough: 0.5 }),
    [0, 0, -0.08],
  );
  const face = decal(1.5, 1.5, 'card', (g, W) => {
    g.lineWidth = W * 0.022;
    g.beginPath();
    g.arc(W / 2, W / 2, W * 0.45, 0, 7);
    g.stroke();
    g.lineWidth = W * 0.095;
    g.beginPath();
    g.moveTo(W * 0.29, W * 0.52);
    g.lineTo(W * 0.445, W * 0.67);
    g.lineTo(W * 0.72, W * 0.35);
    g.stroke();
  });
  face.position.z = 0.125;
  const back = face.clone();
  back.rotation.y = Math.PI;
  back.position.z = -0.125;
  return group(rim, face, back);
}

/** Where the contract checks: a gate with a lamp. */
export function gate(w = 2.4, h = 2.3): Group {
  const lamp = mesh(new SphereGeometry(0.2, 24, 18), mat('tan', { tint: true, rough: 0.35 }), [0, h + 0.36, 0]);
  return group(
    box(0.32, h, 0.42, mat('navy'), [-w / 2, h / 2, 0], 0.05),
    box(0.32, h, 0.42, mat('navy'), [w / 2, h / 2, 0], 0.05),
    box(w + 0.7, 0.32, 0.52, mat('navy'), [0, h, 0], 0.05),
    box(w - 0.32, 0.06, 0.46, mat('tan', { tint: true }), [0, 0.03, 0], 0.02),
    lamp,
  );
}

/** A classical bank front. */
export function bank(paint: Paint = 'card', w = 2.6): Group {
  const g = group(
    box(w + 0.4, 0.16, 1.9, mat('cream'), [0, 0.08, 0], 0.03),
    box(w + 0.1, 0.16, 1.7, mat('cream'), [0, 0.24, 0], 0.03),
    box(w - 0.5, 1.4, 1.1, mat('navy'), [0, 1.02, -0.15], 0.03),
  );
  for (let i = 0; i < 4; i++) g.add(mesh(new CylinderGeometry(0.115, 0.135, 1.4, 20), mat(paint), [-w / 2 + 0.3 + (i * (w - 0.6)) / 3, 1.02, 0.58]));
  g.add(box(w + 0.1, 0.2, 1.7, mat(paint), [0, 1.82, 0], 0.03));
  const s = new Shape();
  s.moveTo(-w / 2 - 0.05, 0);
  s.lineTo(w / 2 + 0.05, 0);
  s.lineTo(0, 0.62);
  s.closePath();
  g.add(mesh(new ExtrudeGeometry(s, { depth: 1.6, bevelEnabled: false }), mat('rust', { tint: true }), [0, 1.92, -0.8]));
  return g;
}

/** A person or a firm, as a game piece. */
export function pawn(paint: Paint = 'rust', h = 1.5): Group {
  const pts = [
    [0.46, 0],
    [0.46, 0.1],
    [0.36, 0.17],
    [0.24, 0.42],
    [0.17, 0.78],
    [0.25, 0.86],
    [0.12, 0.92],
    [0, 0.92],
  ].map(([x, y]) => new Vector2(x, y));
  const g = group(
    mesh(new LatheGeometry(pts, 36), mat(paint, { tint: true, rough: 0.55 })),
    mesh(new SphereGeometry(0.29, 28, 20), mat(paint, { tint: true, rough: 0.55 }), [0, 1.13, 0]),
  );
  g.children.forEach((c) => c.scale.setScalar(h / 1.42));
  g.children[1].position.y = (1.13 * h) / 1.42;
  return g;
}

/** Published rules: a standing tablet with lines and ticks. */
export function tablet(lines = 3, w = 1.5, h = 1.9): Group {
  const face = decal(w - 0.24, h - 0.3, 'navy', (g, W, H) => {
    g.fillRect(0, 0, W * 0.62, H * 0.085);
    for (let i = 0; i < lines; i++) {
      const y = H * (0.3 + (i * 0.66) / lines);
      g.lineWidth = W * 0.05;
      g.strokeRect(W * 0.03, y, W * 0.15, W * 0.15);
      g.fillRect(W * 0.28, y + W * 0.045, W * (0.68 - (i % 2) * 0.17), W * 0.06);
    }
  });
  face.position.set(0, h / 2 + 0.12, 0.085);
  return group(
    box(w, h, 0.15, mat('card', { tint: false }), [0, h / 2 + 0.1, 0], 0.05),
    box(w + 0.1, 0.12, 0.24, mat('rust', { tint: true }), [0, h + 0.1, 0], 0.04),
    box(w + 0.3, 0.14, 0.5, mat('navy'), [0, 0.07, 0], 0.04),
    face,
  );
}

/** The line nothing private crosses: a pane of glass across the floor. */
export function pane(depth: number, h = 2.7): Group {
  const glass = new Mesh(new BoxGeometry(0.06, h, depth), mat('glass', { opacity: 0.2, rough: 0.15 }));
  glass.position.y = h / 2;
  glass.renderOrder = 5;
  const g = group(glass, box(0.16, 0.12, depth + 0.2, mat('navy'), [0, 0.06, 0], 0.03), box(0.12, 0.09, depth + 0.2, mat('navy'), [0, h, 0], 0.03));
  for (const z of [-depth / 2, depth / 2]) g.add(box(0.16, h, 0.16, mat('navy'), [0, h / 2, z], 0.03));
  return g;
}

/** One entry on the ledger. */
export const block = (s = 0.8) => {
  const g = group(box(s, s, s, mat('steel', { tint: true, rough: 0.6 }), [0, s / 2, 0], 0.07));
  const e = new LineSegments(
    new EdgesGeometry(new BoxGeometry(s * 1.002, s * 1.002, s * 1.002)),
    new LineBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.18 }),
  );
  e.position.y = s / 2;
  g.add(e);
  return g;
};

/** A locked box: a sealed balance. The letter says whose it is, never what is inside. */
export function sealedBox(letter: string, s = 1.05): Group {
  const face = decal(0.62, 0.62, 'tan', (g, W, H) => {
    g.font = `700 ${H * 0.86}px "Source Serif 4 Variable", Georgia, serif`;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    g.fillText(letter, W / 2, H * 0.54);
  });
  face.position.set(0, s * 0.42, s / 2 + 0.012);
  return group(
    box(s, s * 0.76, s, mat('navy', { tint: true }), [0, s * 0.38, 0], 0.07),
    box(s + 0.08, s * 0.2, s + 0.08, mat('navy', { tint: true }), [0, s * 0.86, 0], 0.05),
    box(s * 0.16, s * 0.2, 0.06, mat('tan'), [0, s * 0.79, s / 2 + 0.05], 0.02),
    face,
  );
}

/** A flat plate on the floor with a word on it, along the front edge if the plate is deeper than the word. */
export function floorPlate(text: string, w = 3, d = 1.1, wordDepth = d): Group {
  const word = decal(
    w - 0.3,
    wordDepth - 0.2,
    'navy',
    (g, W, H) => {
      g.font = `600 ${H * 0.44}px "IBM Plex Mono", monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.letterSpacing = `${H * 0.05}px`;
      g.fillText(text, W / 2, H * 0.53);
    },
    160,
    true,
  );
  word.rotation.x = -Math.PI / 2;
  word.position.set(0, 0.146, (d - wordDepth) / 2);
  return group(box(w, 0.14, d, mat('cream', { tint: true }), [0, 0.07, 0], 0.05), word);
}

/** A ticket with a number on it: one screening result. */
export function ticket(n: number): Group {
  const face = decal(
    0.56,
    0.5,
    'navy',
    (g, W, H) => {
      g.font = `600 ${H * 0.78}px "IBM Plex Mono", monospace`;
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.fillText(String(n).padStart(2, '0'), W / 2, H * 0.54);
    },
    160,
    true,
  );
  face.position.set(0, 0.6, 0.047);
  return group(box(0.72, 0.92, 0.08, mat('cream', { tint: true }), [0, 0.53, 0], 0.03), box(0.56, 0.08, 0.34, mat('navy'), [0, 0.04, 0], 0.02), face);
}
