// The everyday things around the projects: keyboard, meter, soldering iron, books, cables. None of it moves, so it is part of the baked room.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { metal, plastic } from '../stage.js';
import { ART, KEYS } from './keys.js';
import { box, mesh, rod } from './props.js';
import { rng } from './surfaces.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const dark = plastic(0x17181b, 0.5);
const black = plastic(0x0e0f11, 0.7);
const steel = metal(0xb9bdc2, 0.3);
const label = Object.assign(new THREE.MeshStandardMaterial({ roughness: 0.55 }), { name: 'cut:clutter' });
const tube = (points, r, mat, n = 48) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => V(...p))), n, r, 10), mat);

/** A flat piece of the drawn lettering, facing +z, `w` by `h` mm. `part` picks a region inside it, as fractions. */
function art(name, w, h, part = [0, 0, 1, 1]) {
  const [x, y, a, b] = ART[name];
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  for (let i = 0; i < 4; i++) uv.setXY(i, (x + a * (part[0] + uv.getX(i) * part[2])) / 2048, 1 - (y + b * (part[1] + (1 - uv.getY(i)) * part[3])) / 2048);
  return mesh(g, label);
}

/** A low keyboard with a real cap for every key. */
export function keyboard() {
  const g = new THREE.Group();
  const U = 18.4;
  const [cols, rows] = [16, 5];
  g.add(box(cols * U + 12, 13, rows * U + 12, plastic(0x2a2c30, 0.5), 0, 8, 0, 4), box(cols * U + 3, 2, rows * U + 3, black, 0, 14, 0));
  const sides = [plastic(0xbdbbb4, 0.6), plastic(0x4b4f56, 0.6), plastic(0xc9682a, 0.6)];
  for (const [x, y, w, , tone] of KEYS) {
    const cap = new THREE.Group();
    const [wide, deep] = [w * U - 1.1, U - 1.1];
    // Sides lean in towards the top
    const q = new THREE.CylinderGeometry(0.5, 0.5, 1, 4, 1, true).rotateY(Math.PI / 4).toNonIndexed();
    const p = q.attributes.position;
    for (let i = 0; i < p.count; i++) { const up = p.getY(i) > 0; p.setXYZ(i, Math.sign(p.getX(i)) * (wide / 2 - (up ? 2.1 : 0)), up ? 7.6 : 0, Math.sign(p.getZ(i)) * (deep / 2 - (up ? 1.7 : 0)) - (up ? 0.5 : 0)); }
    q.computeVertexNormals();
    const top = art('keys', wide - 4.2, deep - 3.4, [x / cols + 0.006, y / rows + 0.02, w / cols - 0.012, 1 / rows - 0.04]);
    top.rotation.x = -Math.PI / 2;
    top.position.set(0, 7.6, -0.5);
    cap.add(mesh(q, sides[tone]), top);
    cap.position.set((x + w / 2 - cols / 2) * U, 14.5, (y + 0.5 - rows / 2) * U);
    g.add(cap);
  }
  g.rotation.x = 0.05;
  g.position.y = 2;
  const out = new THREE.Group();
  out.add(g, tube([[-60, 9, -46], [-62, 5, -72], [-52, 2.4, -130], [-14, 2.4, -200], [6, 2.4, -262], [10, 2.4, -330]], 2.2, black));
  return out;
}

export function mouse() {
  const g = new THREE.Group();
  const s = new THREE.SphereGeometry(1, 48, 32);
  const p = s.attributes.position;
  for (let i = 0; i < p.count; i++) { const [x, y, z] = [p.getX(i), p.getY(i), p.getZ(i)]; const f = (v, e) => Math.sign(v) * Math.abs(v) ** e; p.setXYZ(i, f(x, 0.8) * (31 - 3 * z), y > 0 ? f(y, 0.85) * (36 + 6 * z) : 0, f(z, 0.82) * 60); }
  s.computeVertexNormals();
  g.add(mesh(s, plastic(0x24262a, 0.45), 0, 2, 0), box(58, 3, 110, black, 0, 2, 0, 1.4));
  const wheel = rod(8, 7, plastic(0x3a3d42, 0.8), 0, 33, -32, 'x');
  g.add(wheel, box(0.8, 0.6, 46, black, 0, 37.2, -30));
  return g;
}

/** A handheld meter lying on its back, with its two probes. */
export function meter() {
  const g = new THREE.Group();
  const holster = plastic(0xd99a17, 0.55);
  g.add(box(88, 34, 178, holster, 0, 17, 0, 9), box(77, 6, 160, dark, 0, 33, 0, 3));
  const front = art('meter', 74, 148);
  front.rotation.x = -Math.PI / 2;
  front.position.set(0, 36.2, 0);
  g.add(front, rod(17, 7, plastic(0x1a1b1e, 0.45), 0, 39, 14.8), box(4, 3, 26, plastic(0xe9e7e0, 0.5), 0, 43.4, 12, 1), rod(19, 1.4, metal(0x8f9297, 0.4), 0, 36.8, 14.8));
  for (const x of [-25, 0, 25]) g.add(box(15, 3, 6, plastic(0x5a5e65, 0.5), x, 37, -31.6, 1.4));
  for (const x of [-24, -8, 8, 24]) g.add(rod(5, 1.2, plastic(0x3a3d42, 0.5), x, 36.6, 62), rod(3, 1.6, black, x, 36.6, 62));
  for (const [x, c, side] of [[8, 0x15161a, 1], [24, 0xb5202c, 1.25]]) {
    const skin = plastic(c, 0.45);
    g.add(rod(5.4, 26, skin, x, 48, 62), tube([[x, 58, 62], [x + 2, 82, 74], [x + 40 * side, 40, 116], [x + 66 * side, 4, 84], [x + 58 * side, 4, 20], [x + 74 * side, 6, -30]], 2, skin, 70));
    const probe = new THREE.Group();
    probe.add(rod(5.2, 84, skin, 0, 0, -42, 'z', 4), rod(7, 3, skin, 0, 0, -78, 'z'), rod(1.1, 20, steel, 0, 0, -94, 'z'));
    probe.position.set(x + 74 * side, 7, -30);
    probe.rotation.y = -0.2 * side;
    g.add(probe);
  }
  return g;
}

/** Soldering station, iron in its stand, brass wool, and a reel of solder. */
export function iron() {
  const g = new THREE.Group();
  const shell = plastic(0x2b4f8c, 0.5);
  g.add(box(112, 92, 128, shell, 0, 50, 0, 8), box(104, 84, 4, dark, 0, 50, 63, 2));
  const front = art('iron', 98, 47);
  front.position.set(0, 60, 65.2);
  g.add(front, rod(11, 12, plastic(0x3a3d42, 0.5), 29.4, 63.8, 70, 'z'), box(1.6, 9, 1, plastic(0xe9e7e0), 29.4, 68, 76.4), rod(7, 10, steel, -26, 24, 68, 'z'), box(16, 10, 5, plastic(0x8d2f2a, 0.4), 28, 24, 66, 1.4));
  for (let i = 0; i < 7; i++) g.add(box(1.2, 4, 74, black, 56.2, 34 + i * 8, 0), box(1.2, 4, 74, black, -56.2, 34 + i * 8, 0));
  for (const x of [-44, 44]) for (const z of [-50, 50]) g.add(rod(7, 5, black, x, 2.5, z));
  const stand = new THREE.Group();
  stand.position.set(132, 0, 18);
  const coil = [];
  for (let i = 0; i <= 150; i++) { const a = i * 0.38; coil.push([Math.cos(a) * (13 + i * 0.045), Math.sin(a) * (13 + i * 0.045), i * 0.62]); }
  const spring = tube(coil, 1.3, steel, 500);
  const tilt = new THREE.Group();
  tilt.position.set(0, 40, -26);
  tilt.rotation.x = -0.62;
  tilt.add(spring, rod(4, 60, steel, 0, 0, 40, 'z', 2), rod(11, 14, plastic(0x3a3d42), 0, 0, 100, 'z'), rod(9, 92, shell, 0, 0, 150, 'z', 10), rod(6, 20, black, 0, 0, 204, 'z'));
  stand.add(box(82, 16, 120, dark, 0, 8, 0, 4), box(8, 40, 8, steel, 0, 30, -30), tilt, rod(27, 22, steel, 0, 22, 30));
  // Brass wool: a tangle of thin curls
  const r = rng(8);
  const brass = metal(0xc79a4e, 0.35);
  for (let i = 0; i < 26; i++) { const t = mesh(new THREE.TorusGeometry(6 + r() * 13, 0.8, 5, 26), brass, (r() - 0.5) * 14, 33 + r() * 6, 30 + (r() - 0.5) * 14); t.rotation.set(Math.PI / 2 + (r() - 0.5) * 0.9, (r() - 0.5) * 0.9, 0); stand.add(t); }
  g.add(stand);
  g.add(tube([[132, 156, 178], [120, 176, 236], [40, 60, 232], [-20, 5, 170], [-30, 12, 100], [-26, 24, 72]], 3, black, 90));
  const reel = new THREE.Group();
  reel.position.set(-92, 0, 58);
  reel.add(rod(24, 3, plastic(0x2f6f9f, 0.5), 0, 1.5, 0), rod(24, 3, plastic(0x2f6f9f, 0.5), 0, 32, 0), rod(10, 32, dark, 0, 17, 0));
  const wound = [];
  for (let i = 0; i <= 22; i++) wound.push(new THREE.Vector2(19 + (i % 2) * 0.7, 3 + (i * 27.5) / 22));
  reel.add(mesh(new THREE.LatheGeometry(wound, 40), metal(0xb4b8bd, 0.35)));
  g.add(reel);
  return g;
}

/** Textbooks standing on the shelf, the last one leaning. */
export function books() {
  const g = new THREE.Group();
  let x = 0;
  const page = plastic(0xd9d2bf, 0.9);
  [[30, 236, 168, 0x25445f], [24, 224, 160, 0x8d2f2a], [18, 206, 148, 0xe6e0d0], [26, 230, 164, 0x20493a], [32, 214, 156, 0x2a2c31]].forEach(([w, h, d, c], i) => {
    const b = new THREE.Group();
    const cover = plastic(c, 0.6);
    b.add(box(w - 5, h - 8, d - 5, page, 0, h / 2, -1), box(2.6, h, d, cover, -w / 2 + 1.3, h / 2, 0, 0.6), box(2.6, h, d, cover, w / 2 - 1.3, h / 2, 0, 0.6), box(w, h, 3, cover, 0, h / 2, d / 2 - 1.5, 1.2));
    const spine = art(`book${i}`, w - 2, h - 3);
    spine.position.set(0, h / 2, d / 2 + 0.2);
    b.add(spine);
    const lean = i === 4 ? 0.13 : 0;
    b.rotation.z = lean;
    b.position.set(x + w / 2 + (lean ? h * Math.sin(lean) : 0), 0, (i % 3) * -5);
    x += w + 1;
    g.add(b);
  });
  return g;
}

/** Four sockets on a bar, with plugs in three of them. */
export function strip() {
  const g = new THREE.Group();
  const white = plastic(0xdedcd4, 0.5);
  g.add(box(270, 38, 52, white, 0, 19, 0, 7), box(20, 5, 26, plastic(0xc4362e, 0.35), -112, 38, 0, 2));
  for (let i = 0; i < 4; i++) {
    const x = -66 + i * 52;
    g.add(box(34, 2, 36, plastic(0xc9c7bf, 0.6), x, 38.2, 0, 0.8), box(1.8, 1, 8, black, x - 6, 39.2, -3), box(1.8, 1, 7, black, x + 6, 39.2, -3), rod(2.4, 1, black, x, 39.2, 8));
    if (i < 3) g.add(box(26, 24, 27, dark, x, 51, 0, 4), tube([[x, 60, 0], [x, 82, -4], [x + 8, 74, -22], [x + 14, 30, -34]], 3, black));
  }
  g.add(tube([[-134, 19, 0], [-170, 6, -4], [-200, 4, -14], [-214, -30, -30]], 4, white));
  return g;
}

/** A double wall socket. */
export function outlet(used) {
  const g = new THREE.Group();
  const white = plastic(0xd9d7cf, 0.45);
  g.add(box(74, 118, 6, white, 0, 0, 3, 2.4), rod(2.6, 1, steel, 0, 0, 6.4, 'z'));
  for (const y of [-27, 27]) {
    g.add(box(36, 36, 2.4, plastic(0xcbc9c1, 0.5), 0, y, 6.6, 1.1), box(2.2, 8, 1, black, -6.4, y + 4, 8), box(2.2, 7, 1, black, 6.4, y + 4, 8), rod(2.6, 1, black, 0, y - 8, 8, 'z'));
    if (used && y < 0) g.add(box(28, 28, 26, dark, 0, y, 20, 4));
  }
  return g;
}

/** Computer case standing on the floor, front towards +z. */
export function tower() {
  const g = new THREE.Group();
  const shell = metal(0x26282c, 0.55);
  g.add(box(206, 442, 420, shell, 0, 233, 0, 5), box(196, 432, 3, black, 0, 233, 211));
  for (let i = 0; i < 34; i++) g.add(box(184, 5, 6, dark, 0, 44 + i * 11.6, 214, 1.2));
  for (const x of [-101, 101]) g.add(box(6, 442, 14, shell, x, 233, 213, 2));
  for (const x of [-80, 80]) for (const z of [-170, 170]) g.add(box(34, 12, 40, black, x, 6, z, 3));
  g.add(rod(7, 3, steel, 70, 455, 176), box(13, 2, 5, black, 40, 454.4, 176, 0.8), box(13, 2, 5, black, 20, 454.4, 176, 0.8));
  return g;
}

/** Plastic bins with a written tag. */
export function crate(name, w, h, d, color) {
  const g = new THREE.Group();
  const m = plastic(color, 0.6);
  g.add(box(w, h, d, m, 0, h / 2, 0, 5), box(w + 7, 9, d + 7, m, 0, h - 6, 0, 3), box(w * 0.4, 11, 9, m, 0, h - 18, d / 2 + 4, 3));
  const tag = art(name, 70, 21);
  tag.position.set(0, h * 0.42, d / 2 + 0.6);
  g.add(tag);
  return g;
}

export function basket() {
  const p = [[0, 0], [96, 0], [100, 3], [122, 288], [126, 292], [122, 296], [117, 290], [96, 6], [0, 6]].map((v) => new THREE.Vector2(...v));
  const g = new THREE.Group();
  g.add(mesh(new THREE.LatheGeometry(p, 64), plastic(0x2a2c30, 0.6)));
  const r = rng(21);
  for (let i = 0; i < 7; i++) { const geo = new THREE.IcosahedronGeometry(30 + r() * 14, 2); const q = geo.attributes.position; for (let k = 0; k < q.count; k++) { const v = V().fromBufferAttribute(q, k); const n = Math.sin(v.x * 0.31 + i) + Math.sin(v.y * 0.27 + v.z * 0.33 + i * 2); v.multiplyScalar(1 + n * 0.09); q.setXYZ(k, v.x, v.y, v.z); } const f = geo.toNonIndexed(); f.computeVertexNormals(); g.add(mesh(f, plastic(0xd2cfc5, 0.9), (r() - 0.5) * 110, 170 + r() * 50, (r() - 0.5) * 110)); }
  return g;
}

/** A printed sheet held up by two pins. */
export function sheet() {
  const g = new THREE.Group();
  const p = art('plot', 210, 269);
  const s = new THREE.PlaneGeometry(210, 269, 12, 16);
  const at = s.attributes.position;
  for (let i = 0; i < at.count; i++) { const [x, y] = [at.getX(i) / 105, at.getY(i) / 134]; at.setZ(i, 1 + 7 * Math.max(0, -y) ** 2 * (0.6 + 0.4 * x) + 2 * Math.max(0, -y) * Math.sin(x * 2)); }
  const [a, b] = [s.attributes.uv, p.geometry.attributes.uv];
  for (let i = 0; i < a.count; i++) a.setXY(i, b.getX(0) + (b.getX(1) - b.getX(0)) * a.getX(i), b.getY(2) + (b.getY(0) - b.getY(2)) * a.getY(i));
  s.computeVertexNormals();
  g.add(mesh(s, label));
  for (const x of [-92, 92]) g.add(rod(4.4, 6, plastic(0xc4362e, 0.35), x, 125, 5, 'z', 3.4));
  return g;
}

/** Four-spool feeder on top of the printer. The clear lid is drawn live. */
export function feeder(spool) {
  const g = new THREE.Group();
  const shell = metal(0x3b3e43, 0.5);
  g.add(box(366, 66, 256, shell, 0, 34, 0, 12), box(340, 8, 230, dark, 0, 68, 0, 2), box(120, 14, 3, dark, 0, 30, 128.6, 3));
  [0xe9e6de, 0xd8541e, 0x1c1d20, 0x2f8f5b].forEach((c, i) => {
    const s = spool(c);
    s.scale.setScalar(0.84);
    s.rotation.y = Math.PI / 2;
    s.position.set(-122 + i * 81, 98, 0);
    g.add(s, rod(3, 1.6, plastic(0x8fd6a0, 0.3), -122 + i * 81, 42, 128.6, 'z'));
  });
  return g;
}
