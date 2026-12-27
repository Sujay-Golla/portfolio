// Small electronics for the boards on the table: chips with legs, headers with pins, loose parts and printed lettering.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { metal, plastic } from '../stage.js';
import { box, mesh, rod } from './props.js';
import { paint, rng } from './surfaces.js';

const tin = metal(0xc9ccd0, 0.32);
const gold = metal(0xd2a24c, 0.3);
const body = plastic(0x17181b, 0.48);
const housing = plastic(0x0f1012, 0.55);
const M = new THREE.Matrix4();

/** Many copies of one shape: `at` is a list of [x, y, z, turn?, scale?]. */
export function many(geo, mat, at) {
  const m = new THREE.InstancedMesh(geo, mat, at.length);
  const q = new THREE.Quaternion();
  const up = new THREE.Vector3(0, 1, 0);
  at.forEach(([x, y, z, a = 0, s = 1], i) => m.setMatrixAt(i, M.compose(new THREE.Vector3(x, y, z), q.setFromAxisAngle(up, a), new THREE.Vector3(s, s, s))));
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** Lettering and tracks drawn on a board. `draw` works in millimetres from the board's top left corner. */
export function face(w, d, draw, { res = 14, rough = 0.5, clear = false } = {}) {
  const map = paint(Math.round(w * res), Math.round(d * res), (c) => { c.setTransform(res, 0, 0, res, 0, 0); c.clearRect(0, 0, w, d); draw(c, w, d); });
  map.anisotropy = 16;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: rough, transparent: clear, alphaTest: clear ? 0.3 : 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  m.receiveShadow = true;
  return m;
}
export const text = (c, s, x, y, size = 2, color = '#e9ecea', align = 'left', weight = 500) => { c.fillStyle = color; c.textAlign = align; c.font = `${weight} ${size}px "Archivo Variable", sans-serif`; c.fillText(s, x, y); };

/** Copper tracks that run straight and turn at 45 degrees, like a routed board. */
export function tracks(c, w, d, n, color, seed = 3) {
  const r = rng(seed);
  c.strokeStyle = color;
  c.lineWidth = 0.28;
  c.lineJoin = 'round';
  for (let i = 0; i < n; i++) {
    let [x, y] = [Math.round(r() * w), Math.round(r() * d)];
    const lanes = 2 + Math.floor(r() * 5);
    let a = Math.floor(r() * 8);
    const path = [[x, y]];
    for (let k = 0; k < 4; k++) { const l = 3 + r() * 14; x += Math.cos((a * Math.PI) / 4) * l; y += Math.sin((a * Math.PI) / 4) * l; path.push([x, y]); a += r() > 0.5 ? 1 : -1; }
    for (let j = 0; j < lanes; j++) { c.beginPath(); path.forEach(([px, py], q) => c[q ? 'lineTo' : 'moveTo'](px + j * 0.7, py + j * 0.7)); c.stroke(); }
    c.fillStyle = color;
    c.beginPath(); c.arc(x, y, 0.55, 0, 7); c.fill();
  }
}

/** A chip lying at y = 0 with bent legs on two or four sides. */
export function chip(w, d, h, { legs = 0, sides = 4, pitch = 0.8, label, mat = body } = {}) {
  const g = new THREE.Group();
  g.add(mesh(new RoundedBoxGeometry(w, h, d, 2, Math.min(0.35, h / 3)), mat, 0, h / 2 + 0.15, 0));
  if (legs) {
    const at = [];
    for (let s = 0; s < 4; s++) {
      if (sides === 2 && s % 2) continue;
      const out = (s % 2 ? w : d) / 2 + 0.55;
      const run = (((s % 2 ? d : w) - 1.4) / pitch) | 0;
      const n = Math.min(legs, run);
      for (let i = 0; i < n; i++) { const u = (i - (n - 1) / 2) * pitch; const a = (s * Math.PI) / 2; at.push([Math.sin(a) * out + Math.cos(a) * u, 0.18, Math.cos(a) * out - Math.sin(a) * u, a]); }
    }
    g.add(many(new THREE.BoxGeometry(pitch * 0.45, 0.3, 1.3), tin, at));
  }
  if (label) {
    const f = face(w * 0.86, d * 0.86, (c, a, b) => { const lines = label.split('\n'); const s = Math.min(a / 5.4, b / (lines.length + 1.6)); lines.forEach((l, i) => text(c, l, a * 0.08, b * 0.42 + i * s * 1.25, s, 'rgba(214,218,222,.72)')); c.beginPath(); c.arc(a * 0.08, b * 0.92, s * 0.3, 0, 7); c.fill(); }, { res: 40, clear: true });
    f.position.y = h + 0.17;
    g.add(f);
  }
  return g;
}

/** Pin header. Male shows square pins, female shows a socket with openings. */
export function header(cols, rows, { female = false, h = female ? 8.5 : 2.5, pitch = 2.54 } = {}) {
  const g = new THREE.Group();
  g.add(mesh(new RoundedBoxGeometry(cols * pitch, h, rows * pitch, 1, 0.25), housing, 0, h / 2, 0));
  const at = [];
  for (let i = 0; i < cols; i++) for (let k = 0; k < rows; k++) at.push([(i - (cols - 1) / 2) * pitch, female ? h + 0.02 : h + 3, (k - (rows - 1) / 2) * pitch]);
  g.add(female ? many(new THREE.PlaneGeometry(1.1, 1.1).rotateX(-Math.PI / 2), plastic(0x020203, 1), at) : many(new THREE.BoxGeometry(0.64, 6.4, 0.64), gold, at));
  return g;
}

/** Resistors and capacitors: a ceramic body between two tinned ends. `at` is [x, z, turned]. */
export function passives(at, y = 0, size = 1) {
  const g = new THREE.Group();
  const caps = at.filter((_, i) => i % 3 === 0);
  const res = at.filter((_, i) => i % 3 !== 0);
  const [l, w, h] = [1.1 * size, 0.85 * size, 0.6 * size];
  const place = (list, off) => list.map(([x, z, t]) => { const a = t ? Math.PI / 2 : 0; return [x + Math.cos(a) * off, y + h / 2, z - Math.sin(a) * off, a]; });
  g.add(
    many(new THREE.BoxGeometry(l, h, w), plastic(0xa98055, 0.6), place(caps, 0)),
    many(new THREE.BoxGeometry(l, h, w), body, place(res, 0)),
    many(new THREE.BoxGeometry(0.4 * size, h * 1.06, w * 1.04), tin, [...place(at, l / 2), ...place(at, -l / 2)]),
  );
  return g;
}

/** A push button in a steel can. */
export function button(color = 0x1a1b1e, s = 6) {
  const g = new THREE.Group();
  g.add(mesh(new RoundedBoxGeometry(s, 3.2, s, 1, 0.3), body, 0, 1.6, 0), box(s * 0.94, 0.3, s * 0.94, tin, 0, 3.3, 0), rod(s * 0.29, 1.7, plastic(color, 0.45), 0, 4.2, 0));
  return g;
}

/** A metal socket such as USB, open at the front (+z). */
export function socket(w, h, d, inside = 0x101113) {
  const g = new THREE.Group();
  const s = new THREE.Shape();
  const r = Math.min(w, h) * 0.18;
  const trace = (k, a, b, q) => k.moveTo(-a + q, -b).lineTo(a - q, -b).absarc(a - q, -b + q, q, -Math.PI / 2, 0).lineTo(a, b - q).absarc(a - q, b - q, q, 0, Math.PI / 2).lineTo(-a + q, b).absarc(-a + q, b - q, q, Math.PI / 2, Math.PI).lineTo(-a, -b + q).absarc(-a + q, -b + q, q, Math.PI, Math.PI * 1.5);
  trace(s, w / 2, h / 2, r);
  s.holes.push(trace(new THREE.Path(), w / 2 - 0.4, h / 2 - 0.4, Math.max(0.05, r - 0.3)));
  const shell = mesh(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: false, curveSegments: 5 }), tin, 0, h / 2, -d / 2);
  g.add(shell, box(w - 0.8, h - 0.8, 0.4, plastic(inside, 0.8), 0, h / 2, -d / 2 + 0.6), box(w * 0.68, h * 0.24, d * 0.8, housing, 0, h / 2, -0.6));
  return g;
}
export { gold, tin };
