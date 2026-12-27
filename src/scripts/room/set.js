// Everything in the room that never moves. tools/room turns it into public/models/room.glb with its light worked out in advance.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { metal, plastic } from '../stage.js';
import { board, box, lamp, mesh, monitorBody, printerBody, rod, sign, spool, toolBoards } from './props.js';
import * as thing from './clutter.js';
import * as L from './layout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
/** A surface with real photographed texture; `tile` is how many millimetres one copy covers. */
const tex = (name, tile, color = 0xffffff, roughness = 1, turn = false) => Object.assign(new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 }), { name: `tex:${name}`, userData: { tile, turn } });

/** Lays a texture on by looking straight at each face, so its scale is the same everywhere. */
function lay(m) {
  m.updateWorldMatrix(true, false);
  const g = m.geometry = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
  const [p, n, uv] = [g.attributes.position, g.attributes.normal, g.attributes.uv];
  const { tile, turn } = m.material.userData;
  const a = V();
  const b = V();
  for (let i = 0; i < p.count; i += 3) {
    b.set(0, 0, 0);
    for (let k = 0; k < 3; k++) b.add(a.fromBufferAttribute(n, i + k));
    b.transformDirection(m.matrixWorld);
    const [x, y, z] = [Math.abs(b.x), Math.abs(b.y), Math.abs(b.z)];
    for (let k = 0; k < 3; k++) {
      a.fromBufferAttribute(p, i + k).applyMatrix4(m.matrixWorld);
      const q = y >= x && y >= z ? [a.x, -a.z] : x >= z ? [a.z, a.y] : [a.x, a.y];
      if (turn) q.reverse();
      uv.setXY(i + k, q[0] / tile, q[1] / tile);
    }
  }
}

const plane = (w, h, mat, at, rx = 0, ry = 0) => { const m = mesh(new THREE.PlaneGeometry(w, h), mat, ...at); m.rotation.set(rx, ry, 0); return m; };
const cable = (points, r = 2.6, color = 0x121316) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => V(...p))), 40, r, 8), plastic(color, 0.6));

/** Returns { flat, solid }: big flat surfaces that get their own patch of light map, and all the rest. */
export function buildSet({ clock, arm } = {}) {
  const flat = new THREE.Group();
  const solid = new THREE.Group();
  const paint = tex('plaster', 1100, 0x7d838b);
  const oak = tex('oak', 820, 0xc2b9a6);
  const walnut = tex('walnut', 900, 0xb0a092);
  const steel = metal(0x1d1e21, 0.5);
  const put = (to, name, m) => { m.name = name; to.add(m); return m; };

  const width = L.RIGHT - L.LEFT;
  const mid = (L.RIGHT + L.LEFT) / 2;
  const tall = L.CEILING - L.FLOOR;
  const halfway = (L.CEILING + L.FLOOR) / 2;
  put(flat, 'back', plane(width, tall, paint, [mid, halfway, L.WALL]));
  put(flat, 'left', plane(2200, tall, paint, [L.LEFT, halfway, L.WALL + 1100], 0, Math.PI / 2));
  put(flat, 'right', plane(2200, tall, paint, [L.RIGHT, halfway, L.WALL + 1100], 0, -Math.PI / 2));
  put(flat, 'floor', plane(width, 2600, tex('carpet', 700, 0x8a8a92), [mid, L.FLOOR, L.WALL + 1300], -Math.PI / 2));
  put(flat, 'desk', plane(L.DESK.w - 5, L.DESK.d - 5, oak, [L.DESK.x, 0, L.DESK.z], -Math.PI / 2));
  put(flat, 'corner', plane(L.CORNER.w - 5, L.CORNER.d - 5, walnut, [L.CORNER.x, L.CORNER.y, L.CORNER.z], -Math.PI / 2));

  const slab = (w, h, d, mat, x, y, z, r = 2.4) => mesh(new RoundedBoxGeometry(w, h, d, 3, r), mat, x, y, z);
  // Table: an oak top on a black steel frame, with drawers on the left.
  const D = L.DESK;
  solid.add(slab(D.w, D.t, D.d, oak, D.x, -D.t / 2 - 0.25, D.z));
  const under = -D.t - 0.5;
  for (const s of [-1, 1]) {
    const x = D.x + s * (D.w / 2 - 90);
    for (const z of [-1, 1]) solid.add(slab(50, -L.FLOOR + under, 50, steel, x, (L.FLOOR + under) / 2, D.z + z * (D.d / 2 - 70)));
    solid.add(slab(50, 50, D.d - 140, steel, x, under - 25, D.z));
  }
  solid.add(slab(D.w - 200, 60, 30, steel, D.x, under - 40, D.z - 180));
  const drawers = plastic(0x2a2c31, 0.55);
  solid.add(slab(420, 560, 640, drawers, D.x - 860, L.FLOOR + 290, D.z + 40, 5));
  for (let i = 0; i < 3; i++) solid.add(slab(404, 176, 12, plastic(0x34373d, 0.5), D.x - 860, L.FLOOR + 110 + i * 183, D.z + 366, 3), slab(130, 9, 16, metal(0x9a9da2, 0.35), D.x - 860, L.FLOOR + 176 + i * 183, D.z + 380));
  // Cutting mat under the printer arm and its print
  solid.add(slab(760, 3, 470, plastic(0x4b5157, 0.78), -640, 1.5, 172, 1.2));

  // The sumo ring: a board with a black top and a white edge
  const A = L.ARENA;
  const disc = (r, h, mat, y) => mesh(new THREE.CylinderGeometry(r, r, h, 128), mat, A.x, L.FLOOR + y, A.z);
  solid.add(disc(A.r, A.h - 2, plastic(0xa98a62, 0.8), (A.h - 2) / 2), disc(A.r, 2, plastic(0xd8d6cf, 0.55), A.h - 1), disc(A.r - 34, 1, plastic(0x040405, 1), A.h - 0.1));

  // Sand pit: planks around the edge. The sand itself moves, so machines.js draws it.
  const P = L.SAND;
  const plank = tex('oak', 820, 0xe2d6bd);
  for (const s of [-1, 1]) {
    solid.add(slab(P.w, P.h, 24, plank, P.x, L.FLOOR + P.h / 2, P.z + s * (P.d / 2 - 12), 3));
    solid.add(slab(24, P.h - 4, P.d - 49, plank, P.x + s * (P.w / 2 - 12), L.FLOOR + P.h / 2 - 2, P.z, 3));
  }
  solid.add(slab(P.w - 48, P.fill - 34, P.d - 48, plastic(0xa88a62, 0.95), P.x, L.FLOOR + (P.fill - 34) / 2, P.z, 1));

  // A notebook, a pen and a mug on the free end of the table
  const book = new THREE.Group();
  book.position.set(-1130, 0, 210);
  book.rotation.y = 0.24;
  book.add(slab(150, 13, 212, plastic(0xd9d4c6, 0.9), 0, 8, 0, 1), slab(154, 2.4, 216, plastic(0x20242b, 0.7), 0, 15.6, 0, 1), slab(154, 2.4, 216, plastic(0x20242b, 0.7), 0, 1.4, 0, 1), slab(5, 0.8, 217, plastic(0x8f2f2a, 0.8), 58, 17, 0, 0.3));
  const pen = rod(4, 138, plastic(0x24262b, 0.35), 14, 21, 10, 'z');
  pen.rotation.z = 0.5;
  book.add(pen);
  const cup = [[0, 0], [38, 0], [41, 4], [41, 92], [39, 94], [37, 92], [37, 8], [0, 7]].map((v) => new THREE.Vector2(...v));
  const mug = new THREE.Group();
  mug.position.set(-985, 0, 60);
  mug.rotation.y = -0.6;
  mug.add(mesh(new THREE.LatheGeometry(cup, 56), plastic(0x33506b, 0.35)), mesh(new THREE.TorusGeometry(25, 5.5, 12, 32, Math.PI), plastic(0x33506b, 0.35), 40, 48, 0), mesh(new THREE.CylinderGeometry(37, 37, 1, 40), plastic(0x1c110a, 0.12), 0, 76, 0));
  mug.children[1].rotation.z = -Math.PI / 2;
  solid.add(book, mug);

  // Corner table
  const C = L.CORNER;
  solid.add(slab(C.w, 30, C.d, walnut, C.x, C.y - 15.25, C.z), slab(C.w - 60, 22, C.d - 60, walnut, C.x, L.FLOOR + 210, C.z));
  for (const x of [-1, 1]) for (const z of [-1, 1]) solid.add(slab(36, C.y - 31 - L.FLOOR, 36, steel, C.x + x * (C.w / 2 - 34), (C.y - 31 + L.FLOOR) / 2, C.z + z * (C.d / 2 - 34)));
  [[0xd9d5cb, -120], [0x26282c, 60]].forEach(([c, x]) => { const s = spool(c); s.position.set(C.x + x, L.FLOOR + 221 + 34, C.z + 80); s.rotation.x = -Math.PI / 2; solid.add(s); });
  const p2s = printerBody();
  p2s.position.set(L.PRINTER.x, C.y, L.PRINTER.z);
  p2s.rotation.y = L.PRINTER.turn;
  solid.add(p2s);

  // Skirting along the walls
  const trim = plastic(0x7d838b, 0.5);
  solid.add(slab(width, 84, 14, trim, mid, L.FLOOR + 42, L.WALL + 7), slab(14, 84, 2200, trim, L.LEFT + 7, L.FLOOR + 42, L.WALL + 1100), slab(14, 84, 2200, trim, L.RIGHT - 7, L.FLOOR + 42, L.WALL + 1100));

  // Pegboards
  const tools = toolBoards();
  tools.position.set(...L.TOOLS, L.BOARD);
  const badges = board(560);
  badges.position.set(...L.BADGES, L.BOARD);
  solid.add(tools, badges);
  for (const [name, b] of [['toolsL', tools.userData.left], ['toolsM', tools.userData.mid], ['badges', badges]]) { solid.updateMatrixWorld(true); const m = b.children[0]; m.name = name; flat.attach(m); }

  // A shelf of filament over the printer
  const S = L.SHELF;
  solid.add(slab(S.w, 26, 220, oak, S.x, S.y, L.WALL + 111));
  for (const x of [-S.w / 2 + 90, S.w / 2 - 90]) solid.add(slab(28, 5, 200, steel, S.x + x, S.y - 16, L.WALL + 101), slab(28, 130, 5, steel, S.x + x, S.y - 78, L.WALL + 3));
  [[0xe9e6de, -330], [0xd8541e, -254], [0x2557b8, -178], [0x1c1d20, -102], [0x2f8f5b, 210]].forEach(([c, x], i) => { const s = spool(c); s.rotation.y = Math.PI / 2 - (i === 4 ? 1.35 : 0.06 * (i % 2)); s.position.set(S.x + x, S.y + 13 + 100, L.WALL + 118); solid.add(s); });
  solid.add(slab(150, 96, 130, plastic(0xb08d63, 0.85), S.x + 30, S.y + 61, L.WALL + 100, 2), slab(152, 1.2, 40, plastic(0xc9b78f, 0.5), S.x + 30, S.y + 109.6, L.WALL + 100, 0.4));

  // Name, lamp, monitor
  const name = sign('Sujay Golla', 172);
  name.position.set(...L.SIGN, L.WALL + 26);
  solid.add(name);
  const desk = lamp(false);
  desk.position.set(...L.LAMP);
  const screen = monitorBody();
  screen.position.set(L.MONITOR.x, 0, L.MONITOR.z);
  screen.rotation.y = L.MONITOR.turn;
  solid.add(desk, screen);

  // Everyday things around the projects
  const set = (o, x, y, z, turn = 0) => { o.position.set(x, y, z); o.rotation.y = turn; solid.add(o); return o; };
  set(thing.keyboard(), 632, 0, 96, -0.07);
  set(thing.mouse(), 838, 0, 84, 0.12);
  set(thing.meter(), -78, 0, -120, 0.34);
  set(thing.iron(), -372, 0, -330, 0.1);
  set(thing.strip(), 150, 0, -436);
  set(thing.books(), S.x + 318, S.y + 13, L.WALL + 104);
  set(thing.sheet(), 1062, 520, L.WALL + 1);
  set(thing.outlet(true), 1010, L.FLOOR + 320, L.WALL);
  set(thing.outlet(false), -1330, L.FLOOR + 320, L.WALL);
  set(thing.tower(), 830, L.FLOOR, -90, 0.05);
  set(thing.basket(), -1420, L.FLOOR, 60);
  set(thing.crate('tag0', 210, 150, 260, 0x2b4f8c), 250, L.FLOOR, -250, 0.06);
  set(thing.crate('tag1', 210, 150, 260, 0x54575c), 482, L.FLOOR, -262, -0.04);
  p2s.add(thing.feeder(spool));
  p2s.children.at(-1).position.y = 478;

  // Cables
  solid.add(
    cable([[660, 190, -262], [668, 90, -330], [640, 8, -410], [560, 4, -425], [520, 4, -455], [518, -60, -474]]),
    cable([[-1240, 14, -390], [-1200, 4, -420], [-1120, 4, -440], [-1080, -40, -476]]),
    cable([[-700, 40, -330], [-740, 8, -400], [-800, 5, -430], [-830, -40, -474]], 4),
    cable([[1290, -20, -400], [1240, -200, -440], [1180, -420, -455], [1100, -600, -460], [980, -690, -462]], 3),
  );
  if (clock) solid.add(clock);
  if (arm) solid.add(arm);
  flat.updateMatrixWorld(true);
  solid.updateMatrixWorld(true);
  for (const g of [flat, solid]) g.traverse((o) => { if (o.isMesh && o.material.name.startsWith('tex:')) lay(o); });
  return { flat, solid, sign: name };
}
