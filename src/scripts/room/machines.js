import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { quality } from '../quality.js';
import { boardFace, cad, clamp, damp, joint, lerp, loadParts, metal, plastic, rad, reduced, smooth } from '../stage.js';
import { json } from '../files.js';
import { buildDume } from '../rigs/dume.js';
import { buildMaglev } from '../rigs/maglev.js';
import { MOVES, REST } from '../scenes/boxing.js';
import { timeTargets } from '../scenes/clock.js';
import { step, blob } from '../widgets/fluid.js';
export { bawlie, sumo } from './floor.js';
import { box, cutout, knob, mesh, rod, tape } from './props.js';
import { button, chip, face, header, many, passives, socket, text, tin, tracks } from './parts.js';
import { paint, rng } from './surfaces.js';
import { CLOCK, LEFT } from './layout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);

/** The plastic of a print that isn't finished, up to where it is cut off. */
export function freshPrint(cut) {
  // Fine horizontal ridges, so it looks printed. Looking down into an unfinished print you see infill: a flat, darker colour
  // on the inside stands in for it.
  const m = new THREE.MeshStandardMaterial({ color: 0xf0641e, roughness: 0.42, clippingPlanes: [cut], clipShadows: true, side: THREE.DoubleSide, shadowSide: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vH;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvH = (modelMatrix * vec4(position, 1.0)).y;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vH;')
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nif (!gl_FrontFacing) { diffuseColor.rgb = vec3(0.392, 0.051, 0.0044); roughnessFactor = 0.8; }')
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nfloat keep = 1.0 - smoothstep(0.35, 0.9, fwidth(vH) / 1.6);\nnormal = normalize(normal + vec3(0.0, sin(vH * 6.2832 / 1.6) * 0.22 * keep, 0.0));');
  };
  return m;
}

/** DUM-E printing a Benchy at 250%. The toolpath is cut from the real model, layer by layer. */
export async function arm(at) {
  const g = new THREE.Group();
  g.position.copy(at);
  const [rig, boat, sliced] = await Promise.all([buildDume(g), loadParts('benchy', { default: null }), json('data/benchy.json')]);
  const K = 2.5;
  const plate = V(at.x - 20, 6, at.z + 392);
  const orange = 0xf0641e;
  const cut = new THREE.Plane(V(0, -1, 0), 0);
  const skin = freshPrint(cut);
  const hull = new THREE.Group();
  Object.values(boat).forEach((p) => p.traverse((o) => {
    if (!o.isMesh) return;
    const a = mesh(o.geometry, skin);
    o.updateWorldMatrix(true, false);
    a.applyMatrix4(o.matrixWorld);
    hull.add(a);
  }));
  hull.scale.setScalar(K);
  hull.position.copy(plate).sub(at);
  g.add(hull, box(236, 5, 200, plastic(0x26282c, 0.7), plate.x - at.x, 3 - at.y, plate.z - at.z, 2));
  const layers = sliced.layers.map((loops) => loops.flatMap((l) => Array.from({ length: l.length / 2 }, (_, i) => [(l[i * 2] / 10) * K, (-l[i * 2 + 1] / 10) * K])));
  const N = layers.length;
  const lh = (sliced.h * K) / N;
  // The layer going down right now, as a glowing bead.
  const bead = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1.8, 2.4), new THREE.MeshStandardMaterial({ color: orange, emissive: 0xff5a10, emissiveIntensity: 0.7, roughness: 0.4 }), 120);
  bead.frustumCulled = false;
  g.add(bead);
  const tip = new THREE.Mesh(new THREE.SphereGeometry(3.4, 16, 12), new THREE.MeshBasicMaterial({ color: 0xffa04a }));
  tip.visible = false;
  g.add(tip);
  // Filament from the spool on the base up to the wrist.
  const ik = [18, 22, 14, 0, 12];
  const q = [...ik];
  let layer = Math.round(N * 0.34);
  let along = 0;
  let rest = 0;
  const target = V();
  const m4 = new THREE.Matrix4();
  const Q = new THREE.Quaternion();
  const Y = V(0, 1, 0);
  const put = (i, pts, y) => {
    const a = pts[i];
    const b = pts[i + 1];
    const d = Math.hypot(b[0] - a[0], b[1] - a[1]);
    m4.compose(V(plate.x - at.x + (a[0] + b[0]) / 2, y, plate.z - at.z + (a[1] + b[1]) / 2), Q.setFromAxisAngle(Y, -Math.atan2(b[1] - a[1], b[0] - a[0])), d > 16 ? V(0, 0, 0) : V(d + 1.2, 1, 1));
    bead.setMatrixAt(i, m4);
  };
  for (let i = 0; i < 40; i++) rig.reach(target.set(plate.x, plate.y + 60, plate.z), ik, { down: 160, iters: 2 });
  return {
    g, fast: 1,
    update(dt, t) {
      const pts = layers[layer];
      const y0 = plate.y + layer * lh;
      if (rest > 0) {
        rest -= dt;
        target.set(plate.x - 130, plate.y + 230, plate.z - 60);
        if (rest <= 0) { layer = 0; along = 0; }
      } else if (!reduced.matches) {
        along += dt * 62;
        if (along >= pts.length - 1) { along = 0; layer++; if (layer >= N) { layer = N - 1; rest = 9; } }
      }
      const cur = layers[layer];
      const i = Math.min(cur.length - 2, Math.floor(along));
      if (rest <= 0) {
        const f = along - i;
        target.set(plate.x + lerp(cur[i][0], cur[i + 1][0], f), plate.y + layer * lh + lh, plate.z + lerp(cur[i][1], cur[i + 1][1], f));
        for (let k = 0; k <= i; k++) put(k, cur, y0 + 0.4 - at.y);
        bead.count = i + 1;
        bead.instanceMatrix.needsUpdate = true;
        cut.constant = plate.y + layer * lh + 0.2;
      } else { bead.count = 0; cut.constant = 1e4; }
      rig.reach(target, ik, { down: 160, iters: 3 });
      ik.forEach((v, k) => { q[k] = dt ? damp(q[k], v, 16, dt) : v; });
      rig.pose(q);
    },
    get tip() { return rig.tipNode.getWorldPosition(V()); },
    get error() { return rig.tipNode.getWorldPosition(V()).distanceTo(target); },
    set: (l) => { layer = l; along = layers[l].length * 0.6; },
  };
}

/** Koganeee, built from its CAD, flying to a point with some lag and lean. */
export async function drone(home) {
  const shellMat = plastic(0xd6d3cb, 0.62);
  const mats = {
    shell: shellMat, dark: plastic(0x17181a, 0.5), steel: metal(0xcfd2d6), frame: plastic(0xe9e8e4, 0.6), motor: metal(0x26272b, 0.42),
    prop: plastic(0xff7a1a, 0.35), battery: plastic(0x25262a, 0.6), pcb: plastic(0x0f5a3c, 0.5), chip: plastic(0x1b1c1f, 0.45), can: metal(0xb9bdc2, 0.4),
    conn: plastic(0xefeee9, 0.55), passive: plastic(0xb79b6c, 0.5), default: shellMat,
  };
  const [shell, quad] = await Promise.all([loadParts('kogshell', mats), loadParts('kogdrone', mats)]);
  const g = new THREE.Group();
  // `open` is how far a piece travels, in CAD millimetres, when the drone is taken apart.
  const pieces = [];
  const add = (parts, at, open, rx = 0) => {
    const p = new THREE.Group();
    p.userData.live = true;
    p.add(...parts);
    p.rotation.x = rx;
    p.position.copy(cad(...at));
    pieces.push({ p, a: p.position.clone(), b: cad(...at.map((v, i) => v + open[i])) });
    g.add(p);
    return p;
  };
  const top = add([shell.top], [0, 0, 0], [0, 0, 98]);
  const wing = add([shell.wingr], [72, 0, 92], [46, 0, 118]);
  add([shell.wingl], [-72, 0, 92], [-46, 0, 118]);
  const bottom = add([shell.bottom], [0, 0, 0], [0, 0, -34]);
  add([shell.nose], [0, -131, -2], [0, -58, -34]);
  const mount = add([shell.screen], [0, 0, 0], [0, 0, -70]);
  const lower = add([shell.bodyu, shell.bodyl], [0, 0, -34], [0, 0, -126]);
  add([shell.tail], [0, 0, -160], [0, 0, -138], Math.PI / 2);
  const body = add([quad.frame, quad.battery, quad.motors, quad.board], [-6.5, -4.5, 16], [0, 0, 24]);
  const props = [[87.5, 4.5], [-74.5, 4.5], [6.5, 85], [6.5, -76.3]].map(([x, y], i) => {
    const p = new THREE.Group();
    p.userData.live = true;
    p.position.copy(cad(x, y, 0));
    quad[`prop${i}`].position.sub(cad(x, y, 0));
    p.add(quad[`prop${i}`]);
    body.add(p);
    return p;
  });
  const pos = home.clone();
  const vel = V();
  const acc = V();
  g.position.copy(pos);
  const on = (p, x, y, z) => () => cad(x, y, z).add(p.position).applyMatrix4(g.matrixWorld);
  let open = 0;
  return {
    g, pos,
    apart: false,
    get open() { return open; },
    labels: [
      { text: 'Printed wings', at: on(wing, 40, 0, 40) },
      { text: 'Propellers, 3 inch', at: on(body, 100, 0, 4) },
      { text: '4S battery', at: on(body, 20, -20, -22) },
      { text: 'Screen mount', at: on(mount, 30, -20, -70) },
      { text: 'Upper shell', left: true, at: on(top, -88, -60, 40) },
      { text: 'Quadcopter frame', left: true, at: on(body, -118, 0, 0) },
      { text: 'Lower shell', left: true, at: on(bottom, -100, -50, -30) },
      { text: 'Lower body', left: true, at: on(lower, -48, -30, -50) },
    ],
    update(dt, t, want) {
      open = dt && !reduced.matches ? damp(open, this.apart ? 1 : 0, 3.2, dt) : +this.apart;
      const k = smooth(open);
      pieces.forEach((o) => o.p.position.lerpVectors(o.a, o.b, k));
      if (!dt || reduced.matches) pos.copy(want);
      else {
        acc.subVectors(want, pos).multiplyScalar(16).addScaledVector(vel, -7);
        acc.clampLength(0, 9000);
        vel.addScaledVector(acc, dt);
        pos.addScaledVector(vel, dt);
      }
      const s = reduced.matches ? 0 : t;
      g.position.set(pos.x, pos.y + Math.sin(s * 1.9) * 6, pos.z + Math.sin(s * 1.1) * 5);
      const lean = (v) => clamp(v / 9000, -1, 1) * 0.42;
      g.rotation.z = damp(g.rotation.z, -lean(acc.x) - vel.x * 0.00016, 7, dt || 1);
      g.rotation.x = damp(g.rotation.x, lean(acc.z) + Math.sin(s * 1.4) * 0.015, 7, dt || 1);
      g.rotation.y = damp(g.rotation.y, clamp(vel.x * 0.0009, -0.7, 0.7) + k * Math.sin(s * 0.5) * 0.55, 5, dt || 1);
      props.forEach((p, i) => { p.rotation.y += (i < 2 ? 1 : -1) * lerp(38, 5, k) * (reduced.matches ? 0 : dt); });
    },
  };
}

/** The 24-dial clock, showing the visitor's own time. `g` is the hands. `body` is the case: it is part of the still room, so only the tools that build the room ask for the `whole` clock. */
export async function clock({ whole = false } = {}) {
  const parts = await loadParts(whole ? 'clock' : 'hands', { black: plastic(0x26272b, 0.5), hand: plastic(0xf6ecd0, 0.4), wood: plastic(0xb78d57, 0.7), servo: plastic(0x2f6fd0, 0.45), gear: plastic(0xc08a4c), screen: plastic(0x0d1014, 0.2), board: plastic(0x1b6b46), default: plastic(0x999999) });
  const body = new THREE.Group();
  if (whole) for (const k of ['back', 'face', 'frame']) body.add(parts[k]);
  const g = new THREE.Group();
  const place = (o) => {
    o.rotation.y = Math.PI / 2;
    const off = V(368, -61, 76).applyAxisAngle(V(0, 1, 0), Math.PI / 2);
    o.position.set(LEFT + 34, CLOCK.y, CLOCK.z).sub(off);
  };
  place(g);
  const hands = ['minute', 'hour'].map((k) => {
    parts[k].updateMatrixWorld(true);
    let m;
    parts[k].traverse((o) => { if (o.isMesh) m = o; });
    const i = new THREE.InstancedMesh(m.geometry, m.material, 24);
    i.castShadow = true;
    i.frustumCulled = false;
    i.userData.base = m.matrixWorld.clone();
    g.add(i);
    return i;
  });
  hands[0].material = hands[1].material = plastic(0xf6ecd0, 0.42);
  const now = Array.from({ length: 24 }, () => [225, 225]);
  const near = (from, to) => from + ((((to - from) % 360) + 540) % 360) - 180;
  const spin = new THREE.Matrix4();
  const m = new THREE.Matrix4();
  let wave = 0;
  return {
    g, body, place, poke: () => { wave = 3.2; },
    update(dt, t) {
      wave = Math.max(0, wave - dt);
      const goal = timeTargets(new Date());
      for (let i = 0; i < 24; i++) {
        const c = i % 8;
        const r = (i / 8) | 0;
        let [a, b] = goal[i];
        if (wave > 0) { a = 90 + 80 * Math.sin(t * 2.4 - c * 0.6 - r * 0.4); b = a + 180; }
        now[i][0] = dt ? damp(now[i][0], near(now[i][0], a), 3.2, dt) : a;
        now[i][1] = dt ? damp(now[i][1], near(now[i][1], b), 3.2, dt) : b;
        [now[i][0], now[i][1] - 90].forEach((ang, k) => {
          spin.makeRotationZ(-rad(ang)).setPosition(-17 + c * 100.9, 51 - r * 100, 0);
          hands[k].setMatrixAt(i, m.multiplyMatrices(spin, hands[k].userData.base));
        });
      }
      hands.forEach((h) => { h.instanceMatrix.needsUpdate = true; });
    },
  };
}

/** The flight controller, held up in a small vise. */
export async function controller(at) {
  const pcb = plastic(0x0d5236, 0.42);
  const parts = await loadParts('fc', { pcb, c507c69: pcb, c00ff00: plastic(0xe6d9cf, 0.3), chip: plastic(0x17181b, 0.42), can: metal(0x8f9499, 0.62), conn: plastic(0xd9d7cf, 0.6), passive: plastic(0xb08f5c, 0.45), default: pcb });
  const g = new THREE.Group();
  g.position.copy(at);
  const dark = metal(0x33363c, 0.5);
  const blue = plastic(0x2b6cb0, 0.45);
  g.add(rod(44, 12, dark, 0, 6, 0), rod(9, 46, dark, 0, 34, -10));
  const hold = new THREE.Group();
  hold.userData.live = true;
  hold.position.set(0, 74, 0);
  g.add(hold);
  const b = new THREE.Group();
  const inner = new THREE.Group();
  for (const p of Object.values(parts)) inner.add(p);
  inner.position.set(-154.5, 0, -84.5);
  b.add(inner);
  b.add(await boardFace(quality.fine));
  // D5 is wired to the 3.3 V rail and D3 to the STM32. Both are red, and sit where the board file puts them.
  const led = (x, z) => { const l = new THREE.Mesh(new RoundedBoxGeometry(1.15, 0.36, 0.86, 2, 0.12), new THREE.MeshBasicMaterial()); l.position.set(x - 154.5, 2.44, z - 84.5); b.add(l, box(1.7, 0.86, 0.9, plastic(0xdcd8cc, 0.5), l.position.x, 2.03, l.position.z)); return l; };
  const [status, power] = [led(142.925, 101.5), led(143, 105.5)];
  power.material.color.setRGB(4, 0.12, 0.07);
  b.rotation.x = rad(62);
  hold.add(b, box(82, 7, 9, blue, 0, -34, 15, 2), box(7, 30, 9, blue, -38, -22, 11, 2), box(7, 30, 9, blue, 38, -22, 11, 2));
  return {
    g,
    update(dt, t, { focus, pointer }) {
      hold.rotation.y = damp(hold.rotation.y, focus ? pointer.x * 0.5 : 0.18, 4, dt || 1);
      hold.rotation.x = damp(hold.rotation.x, focus ? -pointer.y * 0.22 : 0, 4, dt || 1);
      status.material.color.setRGB(4, 0.12, 0.07).multiplyScalar(reduced.matches || t % 1 < 0.5 ? 1 : 0.04);
    },
  };
}

/** The maglev bed, replaying a run from Sujay's simulator. */
export async function maglev(at) {
  const rig = await buildMaglev({ glow: 0.8, near: false });
  rig.g.position.copy(at);
  rig.g.position.y += rig.height;
  let time = 1.2;
  return {
    g: rig.g, detail: rig.detail,
    update(dt) {
      if (!reduced.matches) time = (time + dt * 0.4) % rig.total;
      rig.set(time);
    },
  };
}

/** The LED matrix, running the same integer physics as the SystemVerilog. */
export function fluid(at, light = new THREE.PointLight()) {
  const g = new THREE.Group();
  g.position.copy(at);
  // Six digits reading FLUId, ten switches with a light each, and the sockets around the edge, as on a DE10-Lite.
  const [W, D, X, Z, Y] = [138, 96, 0, 14, 10]; // size, centre, and the height of its top
  g.add(box(W, 1.6, D, plastic(0x12325f, 0.42), X, Y - 0.8, Z));
  const art = face(W, D, (c, w, d) => {
    c.fillStyle = '#12325f'; c.fillRect(0, 0, w, d);
    tracks(c, w, d, 90, '#1d4983', 11);
    c.fillStyle = '#c8a45c';
    for (const [x, y] of [[4, 4], [w - 4, 4], [4, d - 4], [w - 4, d - 4]]) { c.beginPath(); c.arc(x, y, 3.2, 0, 7); c.fill(); }
    c.strokeStyle = 'rgba(233,236,234,.75)'; c.lineWidth = 0.22;
    for (const [x, y, a, b] of [[36, 40, 24, 24], [80, 46, 20, 12], [98, 60, 10, 10], [5, 19, 66, 18], [74, 3, 52, 8]]) c.strokeRect(x, y, a, b);
    text(c, 'DE10-Lite', 100, 90, 4.4, '#e9ecea', 'left', 700);
    text(c, 'MAX 10', 37, 38.6, 2); text(c, 'SDRAM', 81, 44.6, 2); text(c, 'GPIO', 74, 14, 2.2); text(c, 'VGA', 47, 12, 2);
    for (let i = 0; i < 6; i++) text(c, `HEX${5 - i}`, 11 + i * 10, 17.4, 1.7, '#e9ecea', 'center');
    for (let i = 0; i < 10; i++) { text(c, `SW${9 - i}`, 9 + i * 7, 93.6, 1.5, '#e9ecea', 'center'); text(c, `LEDR${9 - i}`, 9 + i * 7, 74, 1.2, '#e9ecea', 'center'); }
    text(c, 'KEY0', 88, 93.6, 1.6, '#e9ecea', 'center'); text(c, 'KEY1', 88, 77.6, 1.6, '#e9ecea', 'center');
  });
  art.position.set(X, Y + 0.02, Z);
  g.add(art);
  const on2 = (o, x, z, turn = 0) => { o.position.set(x - W / 2, Y, z - D / 2 + Z); o.rotation.y = turn; g.add(o); return o; };
  const seg = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.1, 0.05, 0.03) });
  const dim = plastic(0x34191a, 0.7);
  const SHAPES = [[0, -5, 4.4, 0.95], [0, 0, 4.4, 0.95], [0, 5, 4.4, 0.95], [-2.7, -2.5, 0.95, 4.1], [2.7, -2.5, 0.95, 4.1], [-2.7, 2.5, 0.95, 4.1], [2.7, 2.5, 0.95, 4.1]];
  [[], [0, 1, 3, 5], [2, 3, 5], [2, 3, 4, 5, 6], [4, 6], [1, 2, 4, 5, 6]].forEach((lit, i) => {
    const d = on2(new THREE.Group(), 11 + i * 10, 28);
    d.add(box(9.6, 6, 16, plastic(0x24262a, 0.6), 0, 3, 0, 0.4));
    SHAPES.forEach(([x, z, a, b], k) => d.add(box(a, 0.2, b, lit.includes(k) ? seg : dim, x, 6.08, z)));
    d.add(rod(0.6, 0.2, dim, 3.9, 6.08, 5.6));
  });
  for (let i = 0; i < 10; i++) {
    const s = on2(new THREE.Group(), 9 + i * 7, 86);
    s.add(box(4.6, 3.4, 9, plastic(0x111215, 0.5), 0, 1.7, 0, 0.3), box(4.8, 0.3, 9.2, tin, 0, 0.5, 0), box(1.9, 3.4, 2, plastic(0xe9e7e0, 0.4), 0, 4.6, i % 3 ? 1.8 : -1.8, 0.2));
    on2(box(2, 0.9, 1.2, i % 3 ? plastic(0x5a2020, 0.4) : seg, 0, 0, 0), 9 + i * 7, 77).position.y = Y + 0.45;
  }
  on2(chip(23, 23, 1.7, { label: 'MAX 10\n10M50DAF' }), 48, 52);
  on2(chip(18, 10, 1.2, { legs: 27, sides: 2, pitch: 0.65, label: 'SDRAM\n64 MB' }), 90, 52);
  on2(chip(7, 7, 1.1, { legs: 10, pitch: 0.55 }), 103, 65);
  on2(chip(8, 5, 1.4, { legs: 6, sides: 2, pitch: 1.2 }), 122, 60);
  on2(chip(5, 4, 1.4, { legs: 4, sides: 2, pitch: 1.2 }), 112, 48);
  on2(header(20, 2), 100, 7);
  on2(header(8, 1, { female: true }), 118, 76); on2(header(8, 1, { female: true }), 118, 30);
  on2(button(), 88, 86); on2(button(), 88, 70);
  on2(socket(12, 11, 15, 0xe4e2da), 12, 6, Math.PI);
  const vga = on2(new THREE.Group(), 49, 5);
  vga.add(box(31, 12, 9, plastic(0x1d3fae, 0.5), 0, 6, 0, 1), box(17, 8, 7, tin, 0, 6.4, -6, 1.6));
  for (const x of [-12, 12]) vga.add(rod(2.4, 5, tin, x, 6.4, -6, 'z'));
  on2(rod(2.4, 7, tin, 0, 0, 0), 30, 45).position.y = Y + 3.5;
  const spare = rng(17);
  const clearOf = [[36, 40, 24, 24], [78, 44, 26, 16], [97, 59, 14, 13], [4, 17, 64, 21], [72, 1, 56, 12], [2, 70, 92, 26], [106, 70, 26, 12], [106, 25, 26, 11], [30, 0, 40, 14], [2, 0, 20, 16], [116, 55, 14, 11], [107, 44, 11, 9]];
  g.add(passives(Array.from({ length: 260 }, () => [Math.round(spare() * (W - 8)) + 4, Math.round(spare() * (D - 8)) + 4, spare() > 0.5]).filter(([x, z]) => !clearOf.some(([a, b, w, d]) => x > a - 1 && x < a + w + 1 && z > b - 1 && z < b + d + 1)).map(([x, z, t]) => [x - W / 2, z - D / 2 + Z, t]), Y));
  for (const [x, z] of [[4, 4], [W - 4, 4], [4, D - 4], [W - 4, D - 4]]) { on2(rod(3, 9, tin, 0, 0, 0), x, z).position.y = 4.4; on2(rod(2.6, 1.6, tin, 0, 0, 0), x, z).position.y = Y + 0.8; }
  const tilt = new THREE.Group();
  tilt.name = 'matrix';
  tilt.userData.live = true;
  // The matrix has its own stand on the table behind the board, and turns on a ball at the top of the post.
  const [PX, PY, PZ, OUT] = [26, 66, -100, 15];
  tilt.position.set(PX, PY, PZ);
  g.add(tilt);
  const slab = new THREE.Group();
  slab.position.z = OUT;
  tilt.add(slab);
  slab.add(box(74, 74, 9, plastic(0x131417, 0.55), 0, 0, 0, 1.2), box(74, 86, 1.6, plastic(0x0f2f22, 0.5), 0, -5, -7));
  const post = metal(0x8c9096);
  const ball = mesh(new THREE.SphereGeometry(5, 28, 20), post);
  g.add(box(84, 5, 58, post, PX, 2.5, PZ, 1.5), rod(3.4, PY - 5, post, PX, (PY + 5) / 2, PZ), rod(7, 3, post, PX, 6.5, PZ));
  tilt.add(ball, rod(4.2, 5, post, 0, 0, 5, 'z'));
  const back = many(new THREE.BoxGeometry(0.7, 5, 0.7), tin, Array.from({ length: 16 }, (_, i) => [((i % 8) - 3.5) * 2.54, i < 8 ? 30 : -30, -9]));
  slab.add(back);
  // Five wires from the matrix, over the foot of its stand and across the table to the board's header. Their upper ends follow the matrix as it turns.
  const plugs = V(-18, -43, OUT - 8);
  const pinRow = header(5, 1); pinRow.position.set(plugs.x, plugs.y, OUT - 7.8); pinRow.rotation.x = -Math.PI / 2; tilt.add(pinRow);
  tilt.rotation.set(-0.3, 0, 0);
  const rest = plugs.clone().add(V(0, 0, -5)).applyEuler(tilt.rotation);
  const wires = [0xc9252b, 0x222428, 0xe0b020, 0x2f9e44, 0x2b62d9].map((c, i) => {
    const from = rest.clone().add(V(PX + (i - 2) * 2.54, PY, PZ));
    const to = V(10 + i * 2.54, Y + 7, -27);
    const lie = (k, y, z) => V(from.x + (to.x - from.x) * k + (i - 2) * 1.5 * Math.sin(k * Math.PI), y, z);
    const curve = new THREE.CatmullRomCurve3([from, from.clone().add(V(0, -2, -9)), lie(0.1, 9, PZ - 6), lie(0.3, 6, PZ + 14), lie(0.5, 1.9, PZ + 40), lie(0.7, 2.4, -49), lie(0.9, 25, -39), lie(1, 31, -30), to], false, 'centripetal');
    const w = mesh(new THREE.TubeGeometry(curve, 72, 0.75, 8), plastic(c, 0.45));
    w.userData.live = true;
    g.add(w, mesh(new THREE.BoxGeometry(2.4, 8, 2.4), plastic(0x17181b, 0.5), to.x, to.y - 2, to.z));
    const p = w.geometry.attributes.position;
    return { p, home: p.array.slice(), pull: Array.from({ length: p.count }, (_, k) => Math.max(0, 1 - Math.floor(k / 9) / 18) ** 2) };
  });
  const reach = V(0, 0, 0);
  const off = new THREE.Color(0x3a0709);
  const on = new THREE.Color(1.15, 0.03, 0.015);
  const dots = new THREE.InstancedMesh(new THREE.CylinderGeometry(3.2, 3.4, 1, 32).rotateX(Math.PI / 2), new THREE.MeshBasicMaterial(), 64);
  const m = new THREE.Matrix4();
  for (let i = 0; i < 64; i++) { dots.setMatrixAt(i, m.makeTranslation(((i % 8) - 3.5) * 8.6, (3.5 - ((i / 8) | 0)) * 8.6, 4.8)); dots.setColorAt(i, off); }
  slab.add(dots);
  const h = blob();
  const glow = new Float32Array(64);
  const col = new THREE.Color();
  let owed = 0;
  light.position.set(PX, PY + 10, PZ + 72).add(at);
  light.intensity = 2.6e4;
  return {
    g,
    /** All the water in the grid. It never changes. */
    get total() { return h.reduce((a, b) => a + b, 0); },
    update(dt, t, { focus, pointer }) {
      const s = reduced.matches ? 0 : t;
      let x = focus && pointer.inside ? pointer.x : Math.sin(s * 0.7);
      let y = focus && pointer.inside ? -pointer.y : Math.cos(s * 0.7);
      const n = Math.hypot(x, y) || 1;
      const k = clamp(n, 0.6, 1) / n;
      x *= k; y *= k;
      owed += Math.min(dt, 0.05) * 60;
      for (; owed >= 1; owed--) step(h, Math.round(2048 * x), Math.round(2048 * y));
      for (let i = 0; i < 64; i++) { glow[i] += ((h[i] > 1024 ? 1 : 0) - glow[i]) * Math.min(1, dt * 18 || 1); dots.setColorAt(i, col.copy(off).lerp(on, glow[i])); }
      dots.instanceColor.needsUpdate = true;
      tilt.rotation.set(-0.3 + y * 0.28, x * 0.32, 0);
      reach.copy(plugs).add(V(0, 0, -5)).applyEuler(tilt.rotation).sub(rest);
      for (const { p, home, pull } of wires) {
        for (let k = 0; k < p.count; k++) p.setXYZ(k, home[k * 3] + reach.x * pull[k], home[k * 3 + 1] + reach.y * pull[k], home[k * 3 + 2] + reach.z * pull[k]);
        p.needsUpdate = true;
      }
    },
  };
}

/** A small sensor board with its data floating above it, and the headset beside it. */
export function debuggerBench(at, headsetAt) {
  const g = new THREE.Group();
  g.position.copy(at);
  // Breadboard with its lettering, holes in tinned clips, and a line down the middle
  g.add(box(166, 9, 55, plastic(0xd2d0c9, 0.6), 0, 4.5, 0, 1.5));
  const cols = 60;
  const holes = [];
  for (let i = 0; i < cols; i++) {
    const x = (i - (cols - 1) / 2) * 2.54;
    for (let r = 0; r < 5; r++) holes.push([x, 9.03, 3.81 + r * 2.54], [x, 9.03, -3.81 - r * 2.54]);
    if (i % 6 !== 5) for (const z of [19.8, 22.34, -19.8, -22.34]) holes.push([x, 9.03, z]);
  }
  g.add(many(new THREE.PlaneGeometry(1.5, 1.5).rotateX(-Math.PI / 2), plastic(0xb4b2aa, 0.7), holes.map(([x, , z]) => [x, 9.02, z])), many(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), plastic(0x0d0e10, 0.9), holes.map(([x, , z]) => [x, 9.04, z])));
  const ink = face(164, 54, (c, w, d) => {
    c.fillStyle = '#a19f96'; c.fillRect(0, d / 2 - 1.2, w, 2.4);
    for (const [y, col, m] of [[2.6, '#2b62d9', '−'], [9.4, '#c9252b', '+'], [d - 9.4, '#2b62d9', '−'], [d - 2.6, '#c9252b', '+']]) { c.fillStyle = col; c.fillRect(5, y - 0.2, w - 10, 0.4); text(c, m, 2.6, y + 0.9, 3, col, 'center'); text(c, m, w - 2.6, y + 0.9, 3, col, 'center'); }
    for (let i = 0; i < cols; i += 5) for (const y of [11.6, d - 10.4]) text(c, String(i + 1), w / 2 + (i - (cols - 1) / 2) * 2.54, y, 1.5, '#5c5a54', 'center');
    'abcdefghij'.split('').forEach((l, i) => { const y = d / 2 + (i < 5 ? -3.81 - (4 - i) * 2.54 : 3.81 + (i - 5) * 2.54) + 0.5; text(c, l, 3.4, y, 1.7, '#5c5a54', 'center'); text(c, l, w - 3.4, y, 1.7, '#5c5a54', 'center'); });
  }, { clear: true });
  ink.position.y = 9.01;
  g.add(ink);

  // ESP32 development board on its headers
  const dev = new THREE.Group();
  dev.position.set(-34, 3, 0);
  g.add(dev);
  dev.add(box(56, 1.6, 28, plastic(0x15171b, 0.45), 0, 9.3, 0));
  const devInk = face(56, 28, (c, w, d) => {
    c.fillStyle = '#15171b'; c.fillRect(0, 0, w, d);
    tracks(c, w, d, 26, '#23272d', 5);
    for (const y of [1.3, d - 1.3]) for (let i = 0; i < 19; i++) { c.fillStyle = '#c8a45c'; c.beginPath(); c.arc(w / 2 + (i - 9) * 2.54, y, 0.85, 0, 7); c.fill(); text(c, ['3V3', 'EN', 'VP', 'VN', '34', '35', '32', '33', '25', '26', '27', '14', '12', 'GND', '13', 'D2', 'D3', 'CMD', '5V'][i], w / 2 + (i - 9) * 2.54, y < 5 ? y + 2.4 : y - 1.4, 1, '#dfe3e6', 'center'); }
    text(c, 'BOOT', 9.5, 21.6, 1.2, '#dfe3e6', 'center'); text(c, 'EN', 9.5, 7.6, 1.2, '#dfe3e6', 'center');
  }, { res: 26 });
  devInk.position.y = 10.13;
  dev.add(devInk);
  for (const z of [-12.7, 12.7]) { const p = header(19, 1); p.position.set(0, 8.5, z); p.rotation.x = Math.PI; dev.add(p); }
  const top = 10.1;
  const mod = new THREE.Group();
  mod.position.set(14.6, top, 0);
  dev.add(mod);
  mod.add(box(25.5, 0.9, 18, plastic(0x101215, 0.5), 0, 0.45, 0), box(16.6, 2.4, 15.8, metal(0xc6c9cd, 0.34), -3.2, 2.1, 0, 0.5));
  const can = face(15, 14, (c) => { text(c, 'ESP32-WROOM', 1, 4, 1.7, '#5d6166', 'left', 700); text(c, 'Wi-Fi + Bluetooth', 1, 6.4, 1.1, '#6d7176'); c.strokeStyle = '#6d7176'; c.lineWidth = 0.15; c.strokeRect(1, 8.4, 3.4, 3.4); }, { res: 44, clear: true });
  can.position.set(-3.2, 3.32, 0);
  const aerial = face(6, 17, (c) => { c.strokeStyle = '#c8a45c'; c.lineWidth = 0.55; c.beginPath(); c.moveTo(1, 1.5); for (let i = 0; i < 6; i++) { c.lineTo(5, 1.5 + i * 2.4); c.lineTo(5, 2.7 + i * 2.4); c.lineTo(1.4, 2.7 + i * 2.4); c.lineTo(1.4, 3.9 + i * 2.4); } c.stroke(); }, { res: 30, clear: true });
  aerial.position.set(9.3, 0.93, 0);
  mod.add(can, aerial);
  const usb = socket(7.8, 2.9, 5.6); usb.position.set(-26.4, top, 0); usb.rotation.y = -Math.PI / 2; dev.add(usb);
  for (const z of [-7, 7]) { const k = button(0xd8d6cf, 3.4); k.scale.setScalar(0.8); k.position.set(-18.5, top, z); dev.add(k); }
  const uart = chip(5, 5, 0.9, { legs: 7, pitch: 0.5 }); uart.position.set(-9.6, top, 3.4); dev.add(uart);
  const reg = chip(6.5, 3.5, 1.6, { legs: 3, sides: 2, pitch: 2.2 }); reg.position.set(-9.6, top, -4.6); dev.add(reg);
  dev.add(passives([[-14, 0, 0], [-14, 2.4, 0], [-4, -8, 1], [-4, -5.4, 1], [-4, 0, 1], [-4, 3, 1], [-4, 6, 1], [-14, -2.4, 0], [-9, 8.4, 0], [-6, 8.4, 0], [-12, 8.4, 0]], top));
  const lit = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.7, 0.9), new THREE.MeshBasicMaterial({ color: new THREE.Color(3.4, 0.1, 0.06) }));
  lit.position.set(-14, top + 0.4, 5.4);
  dev.add(lit);

  // Motion sensor breakout
  const imu = new THREE.Group();
  imu.position.set(44, 9, 0);
  g.add(imu);
  imu.add(box(21, 1.6, 16, plastic(0x173f8f, 0.42), 0, 3.4, 1));
  const imuInk = face(21, 16, (c, w, d) => {
    c.fillStyle = '#173f8f'; c.fillRect(0, 0, w, d);
    tracks(c, w, d, 12, '#2454ad', 9);
    for (let i = 0; i < 8; i++) { const x = w / 2 + (i - 3.5) * 2.54; c.fillStyle = '#d6cfae'; c.beginPath(); c.arc(x, d - 1.6, 0.95, 0, 7); c.fill(); text(c, ['VCC', 'GND', 'SCL', 'SDA', 'XDA', 'XCL', 'AD0', 'INT'][i], x, d - 3.2, 1, '#eef1f4', 'center'); }
    c.fillStyle = '#10151c'; for (const x of [2.4, w - 2.4]) { c.beginPath(); c.arc(x, 2.6, 1.5, 0, 7); c.fill(); }
  }, { res: 40 });
  imuInk.position.set(0, 4.23, 1);
  imu.add(imuInk);
  const sense = chip(4, 4, 0.9, { legs: 6, pitch: 0.5 }); sense.position.set(0, 4.2, -0.6); imu.add(sense);
  imu.add(passives([[-5, -2, 1], [-5, 1, 1], [5, -2, 1], [5, 1, 1], [-3, 3.4, 0], [3, 3.4, 0]], 4.2));
  const row = header(8, 1); row.position.set(0, 0, 7.4); imu.add(row);

  // Jumper wires, each with a moulded end
  for (const [x0, z0, x1, z1, c, up] of [[-57, -16.5, 35, 14, 0xc9252b, 30], [-24, 16.5, 37.6, 14, 0x1c1d20, 22], [-36, 16.5, 40.2, 14, 0xe0b020, 27], [-44, 16.5, 42.7, 14, 0x2f9e44, 33]]) {
    const curve = new THREE.CubicBezierCurve3(V(x0, 17, z0), V(x0 + 4, up + 16, z0 + 4), V(x1 - 8, up + 14, z1 + 10), V(x1, 17, z1));
    const skin = plastic(c, 0.42);
    g.add(mesh(new THREE.TubeGeometry(curve, 48, 0.8, 10), skin));
    for (const [x, z] of [[x0, z0], [x1, z1]]) g.add(box(2.2, 8, 2.2, plastic(0x141518, 0.5), x, 13.4, z, 0.3));
  }
  const hist = Array.from({ length: 3 }, () => []);
  const names = ['Demo IMU', 'Demo temperature', 'Demo log'];
  const logs = ['connected', 'topic a/demo/i ok', 'topic a/demo/t ok', 'rate 5 Hz', 'crc ok'];
  let now = 0;
  const panels = names.map((name, i) => {
    const map = paint(840, 520, (c) => {
      const [w, h] = [420, 260];
      c.setTransform(2, 0, 0, 2, 0, 0);
      c.clearRect(0, 0, w, h);
      c.fillStyle = 'rgba(12,18,26,.9)';
      c.beginPath(); c.roundRect(2, 2, w - 4, h - 4, 18); c.fill();
      c.strokeStyle = 'rgba(255,190,110,.75)'; c.lineWidth = 3; c.stroke();
      c.font = '600 26px "Archivo Variable", sans-serif'; c.fillStyle = '#ffe2bd'; c.fillText(name, 24, 42);
      if (i === 2) { c.font = '22px ui-monospace, monospace'; for (let k = 0; k < 5; k++) { c.fillStyle = `rgba(230,238,246,${0.35 + k * 0.15})`; c.fillText(logs[(Math.floor(now * 1.4) + k) % 5], 24, 92 + k * 36); } return; }
      const lines = i ? [[(u) => Math.sin(u * 0.5) * 0.3 + Math.sin(u * 3.1) * 0.05, '#ff9a4a']] : [[(u) => Math.sin(u * 2.2) * 0.6, '#ff6a4a'], [(u) => Math.cos(u * 1.7) * 0.5, '#7fd0ff'], [(u) => Math.sin(u * 0.9 + 2) * 0.4, '#9be86f']];
      for (const [f, col] of lines) { c.beginPath(); for (let x = 0; x <= 60; x++) { const y = 156 - f(now + (x - 60) / 14) * 80; x ? c.lineTo(24 + x * 6.2, y) : c.moveTo(24, y); } c.strokeStyle = col; c.lineWidth = 4; c.stroke(); }
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(84, 52), new THREE.MeshBasicMaterial({ map, transparent: true, alphaTest: 0.02, toneMapped: false }));
    m.position.set((i - 1) * 74, 92 + (i === 1 ? 26 : 0), i === 1 ? -14 : 6);
    m.rotation.y = -(i - 1) * 0.42;
    g.add(m);
    return { m, map };
  });
  const hs = new THREE.Group();
  hs.position.copy(headsetAt).sub(at);
  hs.rotation.y = -0.45;
  const shell = plastic(0xcfcdc8, 0.4);
  const black = plastic(0x17181c, 0.22);
  const soft = plastic(0x2a2c30, 0.95);
  hs.add(box(178, 94, 56, shell, 0, 52, 2, 27), box(162, 78, 16, black, 0, 52, 25, 7.5), box(164, 84, 30, soft, 0, 52, -30, 14), box(150, 66, 4, plastic(0x0a0b0d, 0.9), 0, 52, -45, 1.6));
  // Cameras and sensors behind the visor, each a lens in a ring
  for (const [x, y, r] of [[-54, 60, 8.5], [54, 60, 8.5], [-54, 38, 6], [54, 38, 6], [0, 56, 5]]) {
    hs.add(rod(r + 1.6, 2, metal(0x3a3d42, 0.35), x, y, 33, 'z'), rod(r, 2.6, plastic(0x050608, 0.08), x, y, 33.2, 'z'));
    const lens = mesh(new THREE.SphereGeometry(r * 1.5, 32, 12, 0, Math.PI * 2, 0, 0.62), new THREE.MeshStandardMaterial({ color: 0x484a52, roughness: 0.05, metalness: 1 }), x, y, 34.4 - r * 1.5 * Math.cos(0.62));
    lens.rotation.x = Math.PI / 2;
    hs.add(lens);
  }
  hs.add(box(30, 3, 7, shell, 40, 99.4, 4, 1.4), box(12, 3, 7, plastic(0x8f9297, 0.4), -40, 99.4, 4, 1.4));
  for (let i = 0; i < 9; i++) hs.add(box(5, 1.2, 1.4, black, -16 + i * 4, 98.7, 12));
  const band = (w, r) => { const s = new THREE.Shape(); s.moveTo(-w / 2, -r).lineTo(w / 2, -r).lineTo(w / 2, r).lineTo(-w / 2, r).closePath(); return s; };
  const round = new THREE.CatmullRomCurve3([V(-86, 54, -6), V(-96, 56, -60), V(-82, 60, -128), V(-40, 64, -172), V(0, 65, -182), V(40, 64, -172), V(82, 60, -128), V(96, 56, -60), V(86, 54, -6)]);
  const flatBand = new THREE.ExtrudeGeometry(band(26, 1.6), { steps: 90, extrudePath: round, bevelEnabled: false });
  hs.add(mesh(flatBand, soft));
  hs.add(mesh(new THREE.ExtrudeGeometry(band(22, 1.4), { steps: 50, extrudePath: new THREE.CatmullRomCurve3([V(0, 98, -10), V(0, 122, -50), V(0, 122, -110), V(0, 100, -160), V(0, 70, -181)]), bevelEnabled: false }), soft));
  for (const s of [-1, 1]) hs.add(box(9, 24, 46, shell, s * 90, 54, -20, 4), box(6, 20, 20, plastic(0x3a3d42, 0.6), s * 95, 56, -62, 2.4));
  g.add(hs);
  let show = 0;
  let last = 0;
  let turn = 0;
  return {
    g,
    update(dt, t, { focus, hero }) {
      show = damp(show, focus ? 1 : hero ? 0.55 : 0, 4, dt || 1);
      now = t;
      if (show > 0.05 && t - last > (focus ? 0.034 : 0.12)) { last = t; panels[turn++ % 3].map.redraw(); } // one panel at a time
      panels.forEach((p, i) => { p.m.visible = show > 0.02; p.m.material.opacity = show; p.m.material.depthWrite = show > 0.6; p.m.scale.setScalar(0.7 + 0.3 * smooth(show)); p.m.position.y = 92 + (i === 1 ? 26 : 0) + Math.sin(t * 1.2 + i * 2) * 2; });
    },
  };
}

export async function boxing(at) {
  const parts = await loadParts('boxing', { print: plastic(0xe2572b, 0.52), print2: plastic(0x9aa1a9, 0.55), steel: metal(0xced2d6), servo: plastic(0x1b1c1f, 0.45), default: plastic(0x888888) });
  const g = new THREE.Group();
  g.position.copy(at);
  g.add(parts.mount);
  // On a stand, because the elbows drop 88 mm below the shoulders with the guard up.
  const stand = plastic(0x35383e, 0.5);
  g.add(box(176, 8, 92, stand, 0, 4 - at.y, -36, 3), box(44, at.y + 14, 13, stand, 0, (14 - at.y) / 2 + 4, -21, 2));
  for (const x of [-15, 15]) {
    const rib = new THREE.Shape([new THREE.Vector2(0, 0), new THREE.Vector2(40, 0), new THREE.Vector2(0, 62)]);
    const o = mesh(new THREE.ExtrudeGeometry(rib, { depth: 5, bevelEnabled: false }), stand, x + 2.5, 8 - at.y, -27);
    o.rotation.y = Math.PI / 2;
    g.add(o);
  }
  const Y = cad(0, 1, 0);
  const Z = cad(0, 0, 1);
  const arms = ['l', 'r'].map((k, i) => {
    const s = i ? 1 : -1;
    const [p0, p1, p2] = [cad(54 * s, 0, 0), cad(54 * s, -29, 0), cad(155 * s, -29, 0)];
    const disc = joint(p0, g).hold(parts[`${k}disc`]);
    disc.name = 'arm';
    const up = joint(p1, disc, p0).hold(parts[`${k}up`]);
    const fore = joint(p2, up, p1).hold(parts[`${k}fore`]);
    return ([a, b, c]) => { disc.quaternion.setFromAxisAngle(Y, rad(a * s)); up.quaternion.setFromAxisAngle(Z, rad(-b * s)); fore.quaternion.setFromAxisAngle(Z, rad(-c * s)); };
  });
  const q = REST.map((a) => [...a]);
  let goal = REST;
  let queue = [];
  let wait = 1;
  const play = (n) => queue.push(...MOVES[n].map(([t, v]) => [t, v.map((x, i) => x ?? REST[i])]));
  const combo = ['jab', 'jab', 'cross', 'guard', 'jab', 'cross', 'hook'];
  let n = 0;
  return {
    g, poke: () => { queue = []; wait = 0; play('jab'); play('cross'); play('hook'); },
    update(dt) {
      wait -= dt;
      if (wait <= 0) {
        if (!queue.length && !reduced.matches) { play(combo[n++ % combo.length]); wait = 0.8; }
        const next = queue.shift();
        if (next) [wait, goal] = next;
      }
      q.forEach((a, i) => { a.forEach((v, k) => { a[k] = dt ? damp(v, goal[i][k], 15, dt) : goal[i][k]; }); arms[i](a); });
    },
  };
}

/** The badge board. Badges swing on their hooks, and the Hack the North one runs Snake. */
export function badges(board) {
  const K = 0.83;
  const B = (x, y) => [(x - 1570) * K, (810 - y) * K];
  const list = [];
  const hang = (id, m, hook, centre, z, sway = 1) => {
    const pivot = new THREE.Group();
    pivot.userData.live = m.userData.live = true;
    pivot.position.set(...B(...hook), z);
    m.position.set((centre[0] - hook[0]) * K, (hook[1] - centre[1]) * K, 0);
    pivot.add(m);
    board.add(pivot);
    const b = { id, m, pivot, z, a: 0, v: 0, tw: 0, tv: 0, sway };
    const size = new THREE.Box3();
    m.traverse((o) => { if (o.geometry) { o.geometry.computeBoundingBox(); const at = o === m ? 0 : o.position.x; size.expandByPoint(V(o.geometry.boundingBox.min.x + at, 0, 0)).expandByPoint(V(o.geometry.boundingBox.max.x + at, 0, 0)); } });
    b.side = [size.min.x + m.position.x, size.max.x + m.position.x];
    list.push(b);
    m.traverse((o) => { o.userData.badge = id; });
    return b;
  };
  const os = cutout('opensauce', 3, { rough: 0.38, back: 'opensauce-back' });
  const eye = (m, px, py, r = 4.6) => { const l = new THREE.Mesh(new THREE.SphereGeometry(r, 18, 14), new THREE.MeshStandardMaterial({ color: 0xc01018, emissive: 0xff0a08, emissiveIntensity: 0.3, roughness: 0.15 })); l.position.copy(m.userData.at(px, py)); l.position.z += r * 0.5; m.add(l); return l; };
  const eyes = [eye(os, 191, 349, 4.2), eye(os, 477, 354, 4.2), eye(os, 373, 166, 4.2)];
  const clip = box(21, 84, 14, plastic(0xeceae4, 0.45), 0, 0, 0, 6.5);
  clip.position.copy(os.userData.at(493, -128)).add(V(0, 0, 6));
  clip.rotation.z = 0.05;
  os.add(clip);
  os.userData.hook = clip;
  clip.userData.live = true;
  // The battery holder stands off the back.
  const cell = new THREE.Shape();
  const at = os.userData.at;
  for (let i = 0; i < 40; i++) { const a = -0.42 + (i / 39) * (Math.PI * 2 - 0.86); const p = at(389 + 88 * Math.cos(a), 443 - 88 * Math.sin(a)); i ? cell.lineTo(p.x, p.y) : cell.moveTo(p.x, p.y); }
  for (const [x, y] of [[499, 484], [499, 426]]) { const p = at(x, y); cell.lineTo(p.x, p.y); }
  const holder = new THREE.ExtrudeGeometry(cell, { depth: 4.4, bevelEnabled: false });
  const uv = holder.attributes.uv;
  for (let i = 0, q = holder.attributes.position; i < q.count; i++) uv.setXY(i, q.getX(i) / (732 * os.userData.px) + 0.5, q.getY(i) / (900 * os.userData.px) + 0.5);
  os.add(mesh(holder, os.material[1], 0, 0, -4.4));
  // The small black badge is plugged into the big one's right ear, so the two are one piece.
  const mini = cutout('mini', 2.4, { rough: 0.4, back: 'mini-back' });
  eyes.push(eye(mini, 268, 316, 3), eye(mini, 342, 293, 3));
  mini.position.set(52.3, 9.4, 5.6);
  const plug = mini.userData.at(104, 428, 0);
  mini.add(box(11, 7.4, 2.6, plastic(0x111214, 0.5), plug.x, plug.y, -1.3, 0.3));
  os.add(mini);
  hang('opensauce', os, [1382, 515], [1357, 632], 10, 0.8);
  // Keychains hang from their peg by a split ring and a short chain. `eyelet` is the hole in the tag, in the picture's pixels.
  const chrome = metal(0xc9ccd2, 0.24);
  const chain = (m, hook, centre, eyelet) => {
    const eyeAt = m.userData.at(...eyelet, 2);
    const peg = V((hook[0] - centre[0]) * K, (centre[1] - hook[1]) * K, -1);
    const ring = V(peg.x, peg.y - 7.6, peg.z);
    for (const s of [-0.7, 0.7]) m.add(mesh(new THREE.TorusGeometry(13, 0.8, 10, 56), chrome, ring.x, ring.y, ring.z + s));
    const [a, b] = [V(ring.x, ring.y - 13, ring.z), V(eyeAt.x, eyeAt.y + 2.6, eyeAt.z)];
    const n = Math.max(3, Math.round(a.distanceTo(b) / 5.4));
    const along = new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), V(0, 0, 0).subVectors(a, b).normalize());
    for (let i = 0; i <= n; i++) {
      const last = i === n;
      const link = mesh(new THREE.TorusGeometry(last ? 3.6 : 2.5, 0.62, 8, 26), chrome);
      if (!last) link.scale.y = 1.5;
      link.position.lerpVectors(a, b, i / n);
      link.quaternion.copy(along).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 1, 0), (n - i) % 2 ? 0.25 : Math.PI / 2 - 0.12));
      m.add(link);
    }
    return m;
  };
  const tagged = (id, m, hook, centre, eyelet, z, sway) => hang(id, chain(m, hook, centre, eyelet), hook, centre, z, sway);
  tagged('nasa', cutout('nasa', 4, { rough: 0.3, metalness: 0.25 }), [1459, 575], [1460, 667], [303, 58], 24, 1.2);
  tagged('sujayg', cutout('sujayg', 4, { rough: 0.55, bevel: 0.7 }), [1484, 747], [1486, 832], [236, 84], 20, 1.4);
  const htn = cutout('htn', 2.4, { rough: 0.34 });
  hang('htn', htn, [1345, 1060], [1345, 955], 12, 0.25);
  const lan = cutout('lanyards', 10, { rough: 0.7 });
  lan.position.set(...B(1716, 828), 14);
  board.add(lan, box(300, 16, 26, plastic(0x17181b), ...B(1716, 536), 14, 3));
  [[1382, 512], [1459, 573], [1484, 745]].forEach((p) => board.add(knob(...B(...p))));

  // Snake, on the badge's own 195 by 150 px of photographed screen.
  const [COLS, ROWS] = [13, 10];
  const game = { snake: [[4, 5], [3, 5], [2, 5]], dir: [1, 0], food: [9, 4], score: 0, on: false, dead: 0 };
  const turns = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0], w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
  const map = paint(390, 300, (c, w, h) => {
    c.fillStyle = '#120a1e'; c.fillRect(0, 0, w, h);
    const u = 30;
    game.snake.forEach(([x, y], i) => { c.fillStyle = i ? '#c99bff' : '#fff'; c.fillRect(x * u + 2, y * u + 2, u - 4, u - 4); });
    c.fillStyle = '#ff7a4a'; c.beginPath(); c.arc((game.food[0] + 0.5) * u, (game.food[1] + 0.5) * u, 11, 0, 7); c.fill();
    c.fillStyle = '#e9dcff'; c.font = '600 26px "Archivo Variable", sans-serif'; c.textAlign = 'right'; c.fillText(game.score, w - 12, 30); c.textAlign = 'left';
  });
  const lcd = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map, toneMapped: false }));
  const [c0, c1] = [htn.userData.at(74, 108), htn.userData.at(256, 246)];
  lcd.scale.set(c1.x - c0.x, c0.y - c1.y, 1);
  lcd.position.set((c0.x + c1.x) / 2, (c0.y + c1.y) / 2, 2.6);
  lcd.userData.badge = 'htn';
  htn.add(lcd);
  const reset = () => { game.snake = [[4, 5], [3, 5], [2, 5]]; game.dir = [1, 0]; game.food = [9, 4]; game.score = 0; };
  const steer = (d) => { if (d && (d[0] !== -game.dir[0] || d[1] !== -game.dir[1])) game.next = d; };
  const auto = () => { // Plays itself until someone takes over.
    const [x, y] = game.snake[0];
    const free = (d) => { const p = [(x + d[0] + COLS) % COLS, (y + d[1] + ROWS) % ROWS]; return !game.snake.some((s) => s[0] === p[0] && s[1] === p[1]); };
    const want = [];
    if (game.food[0] !== x) want.push([Math.sign(game.food[0] - x), 0]);
    if (game.food[1] !== y) want.push([0, Math.sign(game.food[1] - y)]);
    const d = [...want, game.dir, [0, 1], [1, 0], [0, -1], [-1, 0]].find((v) => (v[0] !== -game.dir[0] || v[1] !== -game.dir[1]) && free(v));
    if (d) game.next = d;
  };
  let tick = 0;
  const advance = () => {
    if (!game.on) auto();
    if (game.next) { game.dir = game.next; game.next = null; }
    const head = [(game.snake[0][0] + game.dir[0] + COLS) % COLS, (game.snake[0][1] + game.dir[1] + ROWS) % ROWS];
    if (game.snake.some((s) => s[0] === head[0] && s[1] === head[1])) { reset(); return; }
    game.snake.unshift(head);
    if (head[0] === game.food[0] && head[1] === game.food[1]) {
      game.score++;
      do game.food = [(Math.random() * COLS) | 0, (Math.random() * ROWS) | 0]; while (game.snake.some((s) => s[0] === game.food[0] && s[1] === game.food[1]));
    } else game.snake.pop();
    if (game.snake.length > 40) reset();
  };
  return {
    list, game, steer, keys: turns,
    /** The photos on the badges. */
    ready: [os, mini, htn, lan, ...list.map((b) => b.m)].flatMap((o) => [o.material].flat().map((m) => m.map?.ready)),
    /** Which way a tap on the badge steers: its own d-pad, else null. */
    pad(local) {
      const o = htn.userData.at(105, 431);
      const [dx, dy] = [local.x - o.x, local.y - o.y];
      if (Math.hypot(dx, dy) > 24) return null;
      return Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, -Math.sign(dy)];
    },
    play(on) { if (on && !game.on) reset(); game.on = on; },
    push(id, f) { const b = list.find((x) => x.id === id); if (b) { b.v += f * b.sway; b.tv += f * 1.6 * b.sway; } },
    update(dt, t, { near, hot }) {
      for (const b of list) {
        if (b.held) continue;
        b.v += (-26 * b.a - 1.5 * b.v) * dt;
        b.a += b.v * dt;
        b.tv += (-20 * b.tw - 1.7 * b.tv) * dt;
        b.tw += b.tv * dt;
        const tw = 0.24 * Math.tanh(b.tw / 0.24);
        b.pivot.rotation.set(0, tw, clamp(b.a, -0.4, 0.4));
        // The edge that would go into the board rests on it, and pushes the rest of the badge forward.
        b.pivot.position.z = b.z + Math.max(0, b.side[tw > 0 ? 1 : 0] * Math.sin(tw));
      }
      const lit = hot === 'opensauce' ? 1.5 : 0.4 + (near ? 1 * (Math.sin(t * 3) > 0.2) : 0);
      eyes.forEach((e) => { e.material.emissiveIntensity = damp(e.material.emissiveIntensity, lit, 9, dt || 1); });
      if (near && !reduced.matches) { tick += dt; if (tick > 0.2) { tick = 0; advance(); map.redraw(); } }
    },
  };
}
