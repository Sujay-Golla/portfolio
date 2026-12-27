import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { plastic, metal } from '../stage.js';
import { quality } from '../quality.js';
import { picture as load } from '../pictures.js';
import { paint, rng } from './surfaces.js';
import cutouts from './cutouts.json';
import letters from './letters.json';

export { WALL, BOARD } from './layout.js';

export const mesh = (geo, mat, x = 0, y = 0, z = 0) => {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
};
export const box = (w, h, d, mat, x, y, z, r = 0) => mesh(r ? new RoundedBoxGeometry(w, h, d, 3, r) : new THREE.BoxGeometry(w, h, d), mat, x, y, z);
export const rod = (r, l, mat, x, y, z, axis = 'y', r2 = r) => {
  const m = mesh(new THREE.CylinderGeometry(r2, r, l, r > 40 ? 72 : r > 9 ? 36 : r > 3 ? 24 : 14), mat, x, y, z);
  if (axis === 'x') m.rotation.z = Math.PI / 2;
  if (axis === 'z') m.rotation.x = Math.PI / 2;
  return m;
};
const white = plastic(0xeceae4, 0.45);
const black = plastic(0x17181b, 0.5);

/** A Skådis board: 5 by 15 mm slots every 40 mm, each row shifted by half a step. */
export function board(w, h = 560) {
  const s = new THREE.Shape();
  const [a, b, r] = [w / 2, h / 2, 14];
  s.moveTo(-a + r, -b).lineTo(a - r, -b).absarc(a - r, -b + r, r, -Math.PI / 2, 0).lineTo(a, b - r).absarc(a - r, b - r, r, 0, Math.PI / 2).lineTo(-a + r, b).absarc(-a + r, b - r, r, Math.PI / 2, Math.PI).lineTo(-a, -b + r).absarc(-a + r, -b + r, r, Math.PI, Math.PI * 1.5);
  for (let j = 0, y = -b + 20; y < b - 10; y += 20, j++) for (let x = -a + (j % 2 ? 40 : 20); x < a - 10; x += 40) {
    const p = new THREE.Path();
    p.absarc(x, y + 5, 2.6, 0, Math.PI).absarc(x, y - 5, 2.6, Math.PI, Math.PI * 2).closePath();
    s.holes.push(p);
  }
  const g = new THREE.Group();
  // The back faces the wall, so it is left out.
  const geo = new THREE.ExtrudeGeometry(s, { depth: 5, bevelEnabled: false, curveSegments: 4 });
  const n = geo.attributes.normal;
  geo.setIndex(Array.from({ length: n.count }, (_, i) => i).filter((i) => n.getZ(i - (i % 3)) > -0.9));
  g.add(mesh(geo, plastic(0x1f2023, 0.62), 0, 0, -5));
  for (const x of [-a + 40, a - 40]) for (const y of [-b + 20, b - 20]) g.add(rod(8, 5, white, x, y, 2, 'z'));
  return g;
}
export const knob = (x, y) => { const g = new THREE.Group(); g.add(rod(4.5, 26, white, 0, 0, 13, 'z'), rod(11, 6, white, 0, 0, 28, 'z')); g.position.set(x, y, 0); return g; };

/** A cut-out's picture. Some have a larger one, for when you hold them up close. */
export const photo = (name) => load(`room/${name}.webp`, { later: quality.fine && ['htn', 'opensauce', 'opensauce-back', 'lanyards'].includes(name) ? `room/fine/${name}.webp` : undefined });
/** Something cut out of a photo of the real pegboard, given its true size and some thickness.
 *  `bevel` rounds the edges, `back` names a picture for the other side, drawn as if seen through the front. */
export function cutout(name, depth, { rough = 0.5, metalness = 0, bevel = 0, back } = {}) {
  const c = cutouts[name];
  const loop = (a) => a.reduce((p, x, i) => (i % 2 ? p : [...p, new THREE.Vector2((x - c.w / 2) * c.px, (c.h / 2 - a[i + 1]) * c.px)]), []);
  const outline = new THREE.Shape(loop(c.shape));
  outline.holes = c.holes.map((h) => new THREE.Path(loop(h)));
  const geo = new THREE.ExtrudeGeometry(outline, { depth: depth - 2 * bevel, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel * 0.8, bevelOffset: -bevel * 0.8, bevelSegments: 3 });
  if (bevel) geo.translate(0, 0, bevel);
  const pos = geo.attributes.position;
  const uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) / (c.w * c.px) + 0.5, pos.getY(i) / (c.h * c.px) + 0.5);
  const front = new THREE.MeshStandardMaterial({ map: photo(name), roughness: rough, metalness });
  front.name = `cut:${name}`;
  const m = mesh(geo, front);
  if (back) {
    // The first half of the lids faces away.
    const [lids, sides] = geo.groups;
    geo.clearGroups();
    geo.addGroup(0, lids.count / 2, 1);
    geo.addGroup(lids.count / 2, lids.count / 2, 0);
    geo.addGroup(sides.start, sides.count, 0);
    m.material = [front, new THREE.MeshStandardMaterial({ map: photo(back), roughness: rough, metalness })];
  }
  /** Pixel in the photo crop to millimetres on the cutout. */
  m.userData.at = (x, y, z = depth) => new THREE.Vector3((x - c.w / 2) * c.px, (c.h / 2 - y) * c.px, z);
  m.userData.px = c.px;
  return m;
}

export function tape(r, color, width = 46) {
  const p = [[r * 0.72, 0], [r, 0], [r, width], [r * 0.72, width]].map((v) => new THREE.Vector2(...v));
  const m = mesh(new THREE.LatheGeometry(p, 56), plastic(color, 0.42));
  m.rotation.x = Math.PI / 2;
  m.add(mesh(new THREE.CylinderGeometry(r * 0.72, r * 0.72, width, 56, 1, true), new THREE.MeshStandardMaterial({ color: 0xb79a72, roughness: 0.9, side: THREE.DoubleSide }), 0, width / 2, 0));
  return m;
}

/** The two boards of tools, arranged as in the photo. Positions are the photo's pixels, 0.83 mm each. */
export function toolBoards() {
  const g = new THREE.Group();
  const K = 0.83;
  const left = board(560);
  const mid = board(360);
  left.position.x = -470;
  g.add(left, mid);
  const L = (x, y) => [(x - 441) * K, (840 - y) * K];
  const M = (x, y) => [(x - 1008) * K, (830 - y) * K];
  const put = (to, o, [x, y], z = 8) => { o.position.x += x; o.position.y += y; o.position.z += z; to.add(o); };
  put(left, cutout('case', 46, { rough: 0.85 }), L(176, 799));
  put(left, cutout('scissors', 9, { bevel: 1.6 }), L(351.7, 792.9), 12);
  put(left, cutout('stripper', 11, { bevel: 2 }), L(637.7, 691.4), 12);
  put(left, cutout('crimper', 12, { bevel: 2 }), L(757.6, 756.1), 12);
  put(mid, cutout('hammer', 24, { rough: 0.45, bevel: 4 }), M(1017, 925), 12);
  put(mid, cutout('bank', 22, { bevel: 5, rough: 0.42 }), M(1167.2, 908.3), 6);
  [[330, 594, 40, 0x17171a], [500, 586, 51, 0x2f8f5b], [508, 730, 53, 0x9a9da3], [512, 876, 53, 0xb4b7bb]].forEach(([x, y, r, c]) => put(left, tape(r, c), L(x, y - 14), 6));
  [[180, 572], [335, 566], [508, 545], [510, 693], [512, 836], [140, 970], [358.8, 694], [634.8, 709.8], [758.8, 741.2]].forEach((p) => left.add(knob(...L(...p))));
  [[1125, 707], [962, 783]].forEach((p) => mid.add(knob(...M(...p))));
  left.add(box(5, 95, 3, black, ...L(182, 630), 14), box(4, 100, 3, black, ...L(141, 1025), 14));
  const strap = box(5, 104, 3, black, ...M(1148, 765), 14);
  strap.rotation.z = Math.atan2(47, 115);
  mid.add(strap);
  put(left, box(58, 56, 30, plastic(0xb5202c, 0.35), 0, 0, 0, 12), L(142, 1130), 20);
  // Tray and cup along the bottom
  put(left, box(318, 34, 62, black, 0, 0, 0, 6), L(368, 1165), 32);
  const markers = [[0xe8881c, 196, 92], [0x2a7fd0, 212, 78], [0x1b1c1f, 246, 96], [0x2a2b2e, 266, 104], [0xb3232b, 284, 70], [0x3a66c0, 303, 88]];
  markers.forEach(([c, x, h], i) => put(left, rod(7.5, h, plastic(c, 0.4), 0, 0, 0, 'y', 5.5), L(x, 1130 - h * 0.35), 26 + (i % 2) * 16));
  put(left, box(88, 92, 66, black, 0, 0, 0, 10), L(734, 1104), 34);
  [[0xd9a32a, 742, 0.06], [0xd4552a, 700, -0.22], [0x8a5a34, 718, -0.08], [0xd9c08c, 765, 0.12]].forEach(([c, x, a]) => { const o = rod(4.5, 130, plastic(c, 0.5)); o.rotation.z = -a; put(left, o, L(x, 1035), 34); });
  // White shelf of spare parts
  const shelf = new THREE.Group();
  shelf.add(box(290, 34, 92, white, 0, 0, 46, 10));
  const r = rng(5);
  for (let i = 0; i < 9; i++) { const k = box(16, 13, 16, white, -38 + (i % 5) * 19, 24 + (i > 4 ? 14 : 0), 42 + r() * 16, 3); k.rotation.set(r() * 0.5, r() * 3, r() * 0.4); shelf.add(k); }
  const pcb = plastic(0x11604a, 0.45);
  [[-70, 32, 34, 0.1], [92, 30, 30, -0.15], [118, 26, 58, 0.3], [60, 28, 64, 0.02]].forEach(([x, y, z, a], i) => { const b = box(62, 36, 1.8, pcb, x, y + 6, z); b.rotation.set(-0.35, a, 0.05 * i); shelf.add(b); for (let k = 0; k < 4; k++) { const c = box(9, 7, 3, plastic(0x15161a), -20 + k * 13, (k % 2) * 12 - 6, 2); b.add(c); } });
  const sonar = box(46, 21, 2, plastic(0x1b4fa8, 0.45), 32, 44, 74);
  [-13, 13].forEach((x) => sonar.add(rod(8, 12, metal(0xbfc3c8, 0.3), x, 0, 7, 'z'), rod(6.6, 12.4, plastic(0x26272a), x, 0, 7, 'z')));
  shelf.add(sonar);
  const green = plastic(0x168a62, 0.4);
  shelf.add(box(7, 150, 6, green, -118, 92, 40), box(7, 150, 6, green, -98, 92, 40), box(5, 140, 6, black, -108, 90, 40), rod(15, 34, metal(0xc47a4c, 0.35), -108, 176, 40, 'x'), box(70, 16, 40, plastic(0xc27a5a, 0.5), -108, 26, 42, 3));
  put(mid, shelf, M(1031, 590), 2);
  g.userData = { left, mid };
  return g;
}

/** Desk lamp clamped to the table. userData.head is where the light sits. */
export function lamp(lit = true) {
  const g = new THREE.Group();
  const m = metal(0x2c2e33, 0.45);
  const bar = (a, b, r = 6) => { const d = new THREE.Vector3().subVectors(b, a); const o = mesh(new THREE.CylinderGeometry(r, r, d.length(), 16), m); o.position.copy(a).addScaledVector(d, 0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); return o; };
  const A = new THREE.Vector3(0, 10, 0);
  const B = new THREE.Vector3(-46, 330, 0);
  const C = new THREE.Vector3(120, 560, 150);
  g.add(rod(62, 16, m, 0, 8, 0), bar(A, B), bar(B, C), rod(12, 26, m, B.x, B.y, 0, 'z'), rod(11, 24, m, C.x, C.y, C.z, 'z'));
  const head = new THREE.Group();
  const shade = [[14, 0], [20, 10], [30, 46], [70, 104], [72, 108], [68, 106], [27, 50], [14, 6]].map((p) => new THREE.Vector2(p[0], -p[1]));
  const sh = mesh(new THREE.LatheGeometry(shade, 48), new THREE.MeshStandardMaterial({ color: 0x2c2e33, roughness: 0.42, metalness: 0.6, side: THREE.DoubleSide }));
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(23, 24, 16), new THREE.MeshBasicMaterial({ color: 0xffc27a }));
  bulb.position.y = -66;
  head.add(sh);
  if (lit) head.add(bulb);
  head.position.copy(C);
  head.rotation.set(-0.3, 0, 0.5);
  g.add(head);
  g.userData = { bulb, head };
  return g;
}

/** A P2S-style enclosed printer, 392 by 406 by 478 mm. This is the part that stays still. */
const [PW, PD, PH] = [392, 406, 478];
export function printerBody() {
  const g = new THREE.Group();
  const body = metal(0x54575c, 0.52);
  const dark = plastic(0x1a1b1e, 0.48);
  const inner = plastic(0x3b3e43, 0.6);
  g.add(box(PW, 84, PD, body, 0, 50, 0, 10), box(PW, 74, PD, body, 0, PH - 41, 0, 10), box(PW - 26, 8, PD - 26, dark, 0, 5, 0, 2));
  for (const x of [-1, 1]) g.add(box(20, PH - 140, PD, body, x * (PW / 2 - 10), PH / 2 + 5, 0, 3), box(2, PH - 170, PD - 40, inner, x * (PW / 2 - 21.5), PH / 2 + 5, 0));
  g.add(box(PW - 30, PH - 140, 12, inner, 0, PH / 2 + 5, -PD / 2 + 8), box(PW - 44, 4, PD - 30, inner, 0, 94, 0));
  for (let i = 0; i < 9; i++) g.add(box(2, 5, 150, dark, PW / 2, 150 + i * 13, -60)); // side vents
  g.add(box(PW - 60, 3, PD - 70, plastic(0x101114, 0.12), 0, PH - 3.2, 4, 1)); // glass lid
  // Door frame, hinge and handle
  for (const y of [-1, 1]) g.add(box(PW - 24, 9, 8, dark, 0, PH / 2 + 5 + y * 157, PD / 2 + 1, 2));
  for (const x of [-1, 1]) g.add(box(9, 322, 8, dark, x * (PW / 2 - 17), PH / 2 + 5, PD / 2 + 1, 2));
  g.add(box(9, 90, 16, metal(0x8f9297, 0.35), PW / 2 - 40, PH / 2 + 5, PD / 2 + 11, 4));
  g.add(box(116, 60, 5, dark, -PW / 2 + 76, PH - 41, PD / 2, 2));
  for (const x of [-1, 1]) for (const z of [-1, 1]) g.add(rod(5, 270, metal(0xc4c7cb, 0.22), x * 128, 230, z * 128 - 10));
  return g;
}

/** The parts of the printer that move or shine: head, bed, light, glass door and screen. */
export function printer() {
  const g = new THREE.Group();
  const dark = plastic(0x1b1c1f, 0.45);
  const glass = new THREE.MeshStandardMaterial({ color: 0x8fa0ae, transparent: true, opacity: 0.13, roughness: 0.04, metalness: 0, envMapIntensity: 2.4 });
  const door = new THREE.Mesh(new RoundedBoxGeometry(PW - 40, PH - 168, 4, 2, 2), glass);
  door.position.set(0, PH / 2 + 5, PD / 2 + 2);
  g.add(door);
  const lid = new THREE.Mesh(new RoundedBoxGeometry(352, 122, 244, 5, 26), Object.assign(glass.clone(), { opacity: 0.16 }));
  lid.position.set(0, PH + 128, 0);
  g.add(lid);
  const screen = paint(480, 240, (c) => {
    c.fillStyle = '#0c1014'; c.fillRect(0, 0, 480, 240);
    c.fillStyle = '#f0a24a'; c.fillRect(24, 40, 120, 120); c.fillStyle = '#0c1014'; c.fillRect(44, 60, 26, 80); c.fillRect(44, 118, 80, 22);
    c.fillStyle = '#e8ecf0'; c.font = '600 32px "Archivo Variable", sans-serif'; c.fillText('Bracket', 170, 78); c.font = '25px "Archivo Variable", sans-serif'; c.fillStyle = '#9aa6b2'; c.fillText('Layer 84 of 212', 170, 118);
    c.fillStyle = '#2b333c'; c.fillRect(24, 190, 432, 14); c.fillStyle = '#4bc27a'; c.fillRect(24, 190, 172, 14);
  });
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(106, 52), new THREE.MeshBasicMaterial({ map: screen, color: 0xb8b8b8 }));
  lcd.position.set(-PW / 2 + 76, PH - 41, PD / 2 + 2.8);
  g.add(lcd);
  const steel = metal(0xb9bdc2, 0.3);
  const gantry = new THREE.Group();
  gantry.add(rod(5, PW - 50, steel, 0, 0, 0, 'x'));
  const tool = new THREE.Group();
  tool.add(box(58, 74, 48, dark, 0, -8, 6, 8), box(26, 10, 2, plastic(0xc9ccd0), 0, 6, 31), rod(5, 14, metal(0xc79a4e), 0, -50, 6, 'y', 3));
  gantry.add(tool);
  gantry.position.y = 356;
  const bed = new THREE.Group();
  bed.add(box(262, 7, 262, metal(0x6b6353, 0.55), 0, 0, 0, 1));
  const part = new THREE.Group();
  const blue = plastic(0x3f7fd6, 0.45);
  part.add(box(92, 14, 60, blue, 0, 11, 0, 3), box(14, 52, 60, blue, -39, 36, 0, 3), rod(13, 40, blue, 22, 24, 0));
  bed.add(part);
  bed.position.y = 236;
  const strip = new THREE.Mesh(new THREE.BoxGeometry(6, 6, 200), new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 5.3, 6) }));
  strip.position.set(-PW / 2 + 26, 392, 30);
  gantry.userData.live = tool.userData.live = true;
  g.add(gantry, bed, strip);
  g.userData.update = (t) => { tool.position.x = 58 * Math.sin(t * 2.1) + 8 * Math.sin(t * 9.7); gantry.position.z = 34 * Math.sin(t * 1.27) + 5 * Math.cos(t * 8.3); };
  return g;
}

/** A filament spool lying flat, 200 mm across and 66 mm wide, with windows in its sides. */
export function spool(color) {
  const g = new THREE.Group();
  const s = new THREE.Shape().absarc(0, 0, 100, 0, Math.PI * 2);
  s.holes.push(new THREE.Path().absarc(0, 0, 27, 0, Math.PI * 2, true));
  for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3; const p = new THREE.Path(); p.absarc(0, 0, 86, a + 0.12, a + 0.93, false); p.absarc(0, 0, 60, a + 0.89, a + 0.16, true); p.closePath(); s.holes.push(p); }
  const side = new THREE.ExtrudeGeometry(s, { depth: 3, bevelEnabled: false, curveSegments: 14 });
  const shell = plastic(0x222327, 0.4);
  g.add(mesh(side, shell, 0, 0, 30), mesh(side, shell, 0, 0, -33), rod(30, 60, shell, 0, 0, 0, 'z'));
  // Wound filament: a slightly wavy surface
  const P = [];
  for (let i = 0; i <= 22; i++) P.push(new THREE.Vector2(84 + (i % 2) * 0.9 + Math.sin(i * 0.7) * 0.8, -29.5 + (i * 59) / 22));
  const wound = plastic(color, 0.38);
  const w = mesh(new THREE.LatheGeometry([new THREE.Vector2(30, -29.5), ...P, new THREE.Vector2(30, 29.5)], 44), wound);
  w.rotation.x = Math.PI / 2;
  g.add(w);
  return g;
}

export function monitorBody(w = 580, h = 330) {
  const g = new THREE.Group();
  const dark = plastic(0x17181b, 0.5);
  g.add(box(230, 8, 170, metal(0x2b2d31, 0.4), 0, 4, 0, 3), box(46, 170, 14, metal(0x2b2d31, 0.4), 0, 88, -26, 5), box(w + 12, h + 12, 16, dark, 0, 90 + h / 2, 0, 5), box(w - 160, h - 120, 26, dark, 0, 90 + h / 2, -16, 10));
  return g;
}
export function monitorScreen(w = 580, h = 330) {
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: 0xffffff }));
  screen.position.set(0, 90 + h / 2, 8.4);
  const g = new THREE.Group();
  g.add(screen);
  g.userData.screen = screen;
  return g;
}

/** Stacked clear parts boxes, like the ones on the bench. */
export function bins() {
  const g = new THREE.Group();
  const clear = new THREE.MeshStandardMaterial({ color: 0xb9c6d2, transparent: true, opacity: 0.3, roughness: 0.3 });
  const lid = new THREE.MeshStandardMaterial({ color: 0xdfe5ea, transparent: true, opacity: 0.5, roughness: 0.35 });
  const r = rng(31);
  const cols = [0x8c8f94, 0x2c4a86, 0x3a3c41, 0x1d5a40, 0xb9bcc0, 0x222428, 0x8a4a2a, 0x222428].map((c) => plastic(c, 0.5));
  for (let c = 0; c < 2; c++) for (let k = 0; k < 3; k++) {
    const o = new THREE.Group();
    const wall = (w, h, d, x, y, z) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), clear); m.position.set(x, y, z); o.add(m); };
    wall(112, 2, 150, 0, 1, 0); wall(112, 74, 2, 0, 38, 74); wall(112, 74, 2, 0, 38, -74); wall(2, 74, 148, -55, 38, 0); wall(2, 74, 148, 55, 38, 0);
    o.add(box(118, 6, 156, lid, 0, 78, 0, 2));
    for (let i = 0; i < 26; i++) {
      const at = [(r() - 0.5) * 86, 5 + r() * 36, (r() - 0.5) * 120];
      const b = r() > 0.55 ? rod(3 + r() * 5, 10 + r() * 24, cols[(r() * cols.length) | 0], ...at) : box(6 + r() * 20, 3 + r() * 9, 6 + r() * 16, cols[(r() * cols.length) | 0], ...at);
      b.rotation.set(r() * 3, r() * 3, r() * 3);
      o.add(b);
    }
    o.position.set(c * 128, k * 83, c * 6);
    g.add(o);
  }
  return g;
}

/** The name in solid letters, standing off the wall so a strip behind them can glow. */
export function sign(textLine, size, depth = 16) {
  const g = new THREE.Group();
  const k = size / letters.upm;
  const mat = plastic(0xf0ece2, 0.5);
  let x = 0;
  const boxes = [];
  for (const ch of textLine) {
    if (ch === ' ') { x += 0.27 * letters.upm; continue; }
    const { w, c } = letters.g[ch];
    const path = new THREE.ShapePath();
    for (const [op, ...v] of c) {
      const p = v.map((n) => n * k);
      if (op === 'M') path.moveTo(...p);
      else if (op === 'L') path.lineTo(...p);
      else if (op === 'Q') path.quadraticCurveTo(...p);
      else if (op === 'C') path.bezierCurveTo(...p);
    }
    const m = mesh(new THREE.ExtrudeGeometry(path.toShapes(false), { depth, bevelEnabled: true, bevelSize: 0.9, bevelThickness: 0.9, bevelSegments: 2, curveSegments: 6 }), mat, x * k, 0, 0);
    g.add(m);
    boxes.push([x * k + (w * k) / 2, size * 0.34, w * k * 0.8, size * 0.62]);
    x += w;
  }
  g.userData = { width: x * k, boxes, mat };
  return g;
}

