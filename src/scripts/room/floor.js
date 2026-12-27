// The two projects that live on the floor: the sumo robot in its ring, and Bawlie in a pit of sand that keeps its tracks.
import * as THREE from 'three';
import { clamp, damp, loadParts, metal, plastic, reduced, smooth } from '../stage.js';
import { box, mesh, rod } from './props.js';
import { button, chip, face, header, passives, socket, text, tracks } from './parts.js';
import { rng } from './surfaces.js';
import { quality } from '../quality.js';
import { ARENA, FLOOR, SAND } from './layout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const dark = plastic(0x17181b, 0.5);
const wire = (points, color, r = 1) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => V(...p))), 40, r, 9), plastic(color, 0.45));

/** Angry Ramming Bot itself: the printed chassis from the CAD file with its electronics in it. Front is +z. */
export async function sumoBot(color = 0xc9c7c0) {
  const print = plastic(color, 0.6);
  const parts = await loadParts('sumo', { print, default: print });
  const bot = new THREE.Group();
  const chassis = new THREE.Group();
  bot.userData.live = chassis.userData.live = true;
  chassis.position.y = 3;
  bot.add(chassis);
  chassis.add(parts.frame);
  // Electronics, as in the match video: boards standing in the open top, jumper wires looping out, a sensor in the window.
  const uno = new THREE.Group();
  uno.position.set(0, 50, -8);
  uno.add(box(68, 1.6, 53, plastic(0x0e4d74, 0.45), 0, 0, 0));
  const ink = face(68, 53, (c, w, d) => {
    c.fillStyle = '#0e4d74'; c.fillRect(0, 0, w, d);
    tracks(c, w, d, 34, '#17638f', 21);
    text(c, 'UNO', 30, 21, 6, '#eef2f4', 'left', 700);
    for (let i = 0; i < 14; i++) text(c, String(13 - i), 22 + i * 3, 7.6, 1.7, '#eef2f4', 'center');
  }, { res: 18 });
  ink.position.y = 0.84;
  uno.add(ink);
  const sit = (o, x, z, turn = 0) => { o.position.set(x, 0.8, z); o.rotation.y = turn; uno.add(o); };
  sit(socket(12, 10.8, 16), -30, -15, -Math.PI / 2);
  sit(box(9, 11, 14, plastic(0x141518, 0.5), 0, 5.5, 0, 1), -29, 19);
  uno.children.at(-1).position.y = 6.3;
  sit(header(10, 1, { female: true }), -1, -24); sit(header(8, 1, { female: true }), 22, -24);
  sit(header(6, 1, { female: true }), 4, 24); sit(header(6, 1, { female: true }), 22, 24);
  sit(chip(35, 7, 3.4, { legs: 14, sides: 2, pitch: 2.5, label: 'ATMEGA328P' }), 9, 12);
  sit(chip(6, 6, 1, { legs: 8, pitch: 0.55 }), -12, -13); sit(button(0xc4362e), -30, -1);
  for (const [x, z] of [[-18, 17], [-18, 9]]) sit(rod(3.2, 6, metal(0xb9bdc2, 0.3), 0, 0, 0), x, z);
  uno.add(passives([[-6, -8, 0], [-3, -8, 0], [0, -8, 0], [3, -8, 0], [16, -4, 1], [19, -4, 1], [22, -4, 1], [25, -4, 1], [-8, 0, 1], [-5, 0, 1], [-2, 3, 0], [26, 2, 1], [28, 2, 1]], 0.8, 1.3));
  // Motor driver with its heat sink, behind the front plate
  const drive = new THREE.Group();
  drive.position.set(0, 22, -16);
  drive.add(box(43, 1.6, 43, plastic(0x9c1f22, 0.45), 0, 0, 0), box(23, 24, 3, dark, 0, 13, -14));
  for (let i = 0; i < 9; i++) drive.add(box(1.4, 25, 13, dark, -11.2 + i * 2.8, 13, -8));
  for (const s of [-1, 1]) drive.add(box(9, 10, 11, plastic(0x2b62d9, 0.45), s * 17, 5.6, 4, 0.6), rod(4.4, 11, plastic(0x23262b, 0.4), s * 12, 6, 13));
  chassis.add(uno, drive, box(45, 20, 1.6, plastic(0x1f5fa8, 0.45), 0, 34, 28));
  for (const x of [-13, 13]) chassis.add(rod(8, 12, metal(0xb9bdc2, 0.35), x, 34, 34, 'z'), rod(6.4, 12.2, plastic(0x1b1c1f, 0.9), x, 34, 34, 'z'), mesh(new THREE.TorusGeometry(7.2, 0.9, 10, 40), metal(0xd7dadd, 0.25), x, 34, 40.2));
  [[0xe0b43a, -16, 26], [0xe9e7e0, -9, 32], [0x8f9499, -2, 22], [0xc4362e, 6, 30], [0x2f9e44, 13, 24], [0x2b62d9, 20, 28]].forEach(([c, x, up], i) => chassis.add(wire([[x, 60, 14], [x - 4, 62 + up * 0.6, 2 - i], [x + 6, 72 + up, -14], [x + 2, 62 + up * 0.5, -28], [x * 0.7, 60, -32]], c, 0.9)));
  const rubber = plastic(0x101113, 0.9);
  const wheels = [-1, 1].map((s) => {
    const w = new THREE.Group();
    w.userData.live = true;
    w.position.set(s * 41, 17, -7);
    w.add(rod(20, 10, plastic(0x17181b, 0.85), 0, 0, 0, 'x'), rod(15, 10.6, plastic(0xd8d6cf, 0.5), 0, 0, 0, 'x'), rod(4, 13, metal(0xb9bdc2), 0, 0, 0, 'x'));
    for (let i = 0; i < 40; i++) { const a = (i / 40) * Math.PI * 2; const t = box(10.2, 1.4, 1.7, rubber, 0, Math.cos(a) * 20.1, Math.sin(a) * 20.1); t.rotation.x = a; w.add(t); }
    for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; w.add(rod(3.1, 11, plastic(0x2a2c31, 0.8), 0, Math.cos(a) * 9.4, Math.sin(a) * 9.4, 'x')); }
    bot.add(w);
    return w;
  });
  return { bot, chassis, wheels };
}

/** The robot in its ring, running its own rules: turn and look, charge, and back off the white line. */
export async function sumo() {
  const g = new THREE.Group();
  g.position.set(ARENA.x, FLOOR + ARENA.h + 0.5, ARENA.z);
  const { bot, chassis, wheels } = await sumoBot();
  g.add(bot);
  const LIMIT = ARENA.r - 34 - 62;
  let [x, z, a, goal, wait, speed, back] = [-60, 40, 0.7, 0.7, 0, 0, 0];
  let rush = 0;
  const pose = () => { bot.position.x = x; bot.position.z = z; bot.rotation.y = a; };
  pose();
  return {
    g, poke() { rush = 1; },
    update(dt) {
      if (reduced.matches || !dt) return;
      rush = Math.max(0, rush - dt * 0.7);
      const before = a;
      let want = 0;
      if (back > 0) { back -= dt; want = -150; if (back <= 0) { goal = Math.atan2(-x, -z) + (Math.random() - 0.5) * 1.5; wait = 0.25; } } else if (wait > 0) wait -= dt;
      else {
        const off = Math.atan2(Math.sin(goal - a), Math.cos(goal - a));
        if (Math.abs(off) > 0.05) a += clamp(off * 5, -2.6, 2.6) * dt;
        else want = 240 + 260 * rush;
      }
      speed = damp(speed, want, 7, dt);
      x += Math.sin(a) * speed * dt;
      z += Math.cos(a) * speed * dt;
      if (Math.hypot(x, z) > LIMIT && back <= 0 && speed > 20) { back = 0.55; }
      const r = Math.hypot(x, z);
      if (r > LIMIT + 14) { x *= (LIMIT + 14) / r; z *= (LIMIT + 14) / r; }
      wheels.forEach((w, i) => { w.rotation.x += ((speed + (i ? -1 : 1) * ((a - before) / dt) * 41) / 20) * dt; });
      chassis.rotation.x = damp(chassis.rotation.x, clamp((want - speed) * -0.00016, -0.04, 0.04), 10, dt);
      pose();
    },
  };
}

const PITS = [[-300, -170, 62, 15], [270, 165, 78, 18], [-90, 200, 40, 10], [330, -175, 48, 12], [-345, 150, 34, 9]];
const STONES = [[-335, 40, 19], [345, 40, 24], [318, 74, 11], [20, -232, 15], [-160, -225, 9], [150, 235, 13], [-250, 232, 21]];

/** Sand whose shape comes from a picture of heights. */
export function grit(tex, nx, nz, W, D) {
  const m = new THREE.MeshStandardMaterial({ color: 0x94714a, roughness: 0.96 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { tSand: { value: tex }, uCell: { value: new THREE.Vector2(1 / nx, 1 / nz) }, uSize: { value: new THREE.Vector2(W, D) } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform sampler2D tSand; varying vec2 vS;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvS = vec2(uv.x, 1.0 - uv.y); transformed.y += texture2D(tSand, vS).r;');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D tSand; uniform vec2 uCell, uSize; varying vec2 vS;
        float hs(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        float ns(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(hs(i), hs(i + vec2(1, 0)), f.x), mix(hs(i + vec2(0, 1)), hs(i + vec2(1, 1)), f.x), f.y); }
        float grainy(vec2 p) { return ns(p * 0.9) * 0.55 + ns(p * 2.3) * 0.3 + ns(p * 0.24) * 0.9; }`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 mm = vS * uSize;
        float close = 1.0 - smoothstep(0.4, 1.6, fwidth(mm.x));
        float speck = hs(floor(mm * 1.1));
        diffuseColor.rgb *= mix(1.0, 0.86 + 0.28 * ns(mm * 1.4), close) * (0.88 + 0.24 * ns(mm * 0.03));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05, 0.045, 0.04), step(0.985, speck) * close * 0.75);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.85, 0.78, 0.66), step(speck, 0.012) * close * 0.6);
        vec2 rim = min(vS, 1.0 - vS) * uSize;
        float corner = mix(0.5, 1.0, smoothstep(0.0, 34.0, rim.x)) * mix(0.5, 1.0, smoothstep(0.0, 34.0, rim.y));
        float dip = (texture2D(tSand, vS + vec2(uCell.x * 5.0, 0.0)).r + texture2D(tSand, vS - vec2(uCell.x * 5.0, 0.0)).r + texture2D(tSand, vS + vec2(0.0, uCell.y * 5.0)).r + texture2D(tSand, vS - vec2(0.0, uCell.y * 5.0)).r) * 0.25 - texture2D(tSand, vS).r;
        diffuseColor.rgb *= corner * clamp(1.0 - dip * 0.06, 0.55, 1.12);`)
      .replace('#include <normal_fragment_maps>', `
        vec2 slope = vec2(texture2D(tSand, vS + vec2(uCell.x, 0.0)).r - texture2D(tSand, vS - vec2(uCell.x, 0.0)).r, texture2D(tSand, vS + vec2(0.0, uCell.y)).r - texture2D(tSand, vS - vec2(0.0, uCell.y)).r) / (2.0 * uCell * uSize);
        #ifndef LEAN
          slope += vec2(grainy(mm + vec2(0.5, 0.0)) - grainy(mm - vec2(0.5, 0.0)), grainy(mm + vec2(0.0, 0.5)) - grainy(mm - vec2(0.0, 0.5))) * 0.55 * close;
        #endif
        normal = normalize((viewMatrix * vec4(normalize(vec3(-slope.x, 1.0, -slope.y)), 0.0)).xyz);`)
      .replace('#include <lights_fragment_begin>', '#define DESK 0.0\n#include <lights_fragment_begin>')
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nreflectedLight.indirectDiffuse *= 0.62;\nreflectedLight.indirectSpecular *= 0.62;'); // and less light bounces in
  };
  m.customProgramCacheKey = () => 'sand';
  return m;
}

/** A surface that remembers what rolled over it: a grid of heights, sent to the graphics card as a picture. */
function sandbox(W, D, pits) {
  const [nx, nz] = [280, 192];
  const rand = rng(11);
  const base = new Float32Array(nx * nz);
  const wave = (x, z, f, s) => Math.sin(x * f + s) * Math.cos(z * f * 1.3 - s * 2.1);
  for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
    const x = (i / (nx - 1) - 0.5) * W;
    const z = (j / (nz - 1) - 0.5) * D;
    let h = wave(x, z, 0.011, 1) * 5 + wave(x, z, 0.024, 4) * 2.6 + wave(z, x, 0.06, 2) * 0.8 + (rand() - 0.5) * 0.7;
    for (const [px, pz, r, d] of pits) { const q = Math.hypot(x - px, z - pz) / r; h += q < 1 ? -d * (1 - q * q) + d * 0.32 * q ** 6 : d * 0.32 * Math.exp(-((q - 1) ** 2) * 14); }
    const edge = Math.min(W / 2 - Math.abs(x), D / 2 - Math.abs(z));
    base[j * nx + i] = h + 9 * Math.exp(-edge / 26);
  }
  const now = base.slice();
  const half = new Uint16Array(nx * nz);
  const tex = new THREE.DataTexture(half, nx, nz, THREE.RedFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  const put = (i) => { half[i] = THREE.DataUtils.toHalfFloat(now[i]); };
  for (let i = 0; i < now.length; i++) put(i);
  tex.needsUpdate = true;

  const m = grit(tex, nx, nz, W, D);
  const top = new THREE.Mesh(new THREE.PlaneGeometry(W, D, ...(quality.lean ? [120, 82] : [186, 128])).rotateX(-Math.PI / 2), m);
  top.receiveShadow = true;
  top.geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Math.hypot(W, D) / 2 + 40); // the shader moves its points

  let sweep = 0;
  return {
    top,
    at(x, z) { const i = clamp(Math.round((x / W + 0.5) * (nx - 1)), 0, nx - 1); const j = clamp(Math.round((z / D + 0.5) * (nz - 1)), 0, nz - 1); return base[j * nx + i]; },
    /** Presses a rolling ball into the sand at (x, z). `beat` is how far it has rolled, for the marks its ribs leave. */
    press(x, z, y, beat) {
      const [cx, cz] = [W / (nx - 1), D / (nz - 1)];
      const reach = 54;
      const rib = Math.max(0, Math.sin(beat / 7.8)) * 2.2;
      for (let j = Math.max(0, Math.floor((z - reach + D / 2) / cz)); j <= Math.min(nz - 1, (z + reach + D / 2) / cz); j++) {
        for (let i = Math.max(0, Math.floor((x - reach + W / 2) / cx)); i <= Math.min(nx - 1, (x + reach + W / 2) / cx); i++) {
          const d = Math.hypot(i * cx - W / 2 - x, j * cz - D / 2 - z);
          const k = j * nx + i;
          if (d < 34) now[k] = Math.min(now[k], y - 9 + (d / 34) ** 2 * 10 + (d < 26 ? rib - 2 : 0));
          else if (d < reach) now[k] = Math.max(now[k], Math.min(now[k] + 0.35, base[k] + 3.4 * Math.sin(((d - 34) / (reach - 34)) * Math.PI)));
          put(k);
        }
      }
    },
    /** Lets old tracks slump, a few rows each frame. */
    settle(dt, all) {
      const rows = all ? nz : 12;
      const f = 1 - Math.exp(-(dt * nz) / rows / 38);
      for (let r = 0; r < rows; r++) { sweep = (sweep + 1) % nz; for (let k = sweep * nx; k < (sweep + 1) * nx; k++) { now[k] += (base[k] - now[k]) * f; put(k); } }
      tex.needsUpdate = true;
    },
  };
}

const BALL = 78;
// Wide loops that drift, so it isn't always the same track.
const wander = (p) => [(SAND.w / 2 - 25 - BALL - 34) * Math.sin(p) * (0.86 + 0.14 * Math.sin(p * 0.37)), (SAND.d / 2 - 25 - BALL - 22) * Math.sin(p * 2 + 0.5 * Math.sin(p * 0.21)) * (0.8 + 0.2 * Math.cos(p * 0.29))];

// Clear plastic is only its reflections: black, added on top of what is behind it.
export const shell = () => new THREE.MeshPhysicalMaterial({ color: 0x0b0c0e, roughness: 0.07, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, forceSinglePass: true });

/** Bawlie: a clear ball with its drive hanging inside, wandering around a pit of sand. `path` gives the way it goes. */
export function bawlie({ w = SAND.w - 50, d = SAND.d - 50, pits = PITS, stones = STONES, path = wander } = {}) {
  const R = BALL;
  const g = new THREE.Group();
  const pit = sandbox(w, d, pits);
  g.add(pit.top);
  // A few stones, half buried
  const rand = rng(5);
  const stone = plastic(0x6f675c, 0.95);
  for (const [x, z, r] of stones) {
    const geo = new THREE.IcosahedronGeometry(r, 3);
    const p = geo.attributes.position;
    const s = rand() * 9;
    for (let i = 0; i < p.count; i++) { const v = V().fromBufferAttribute(p, i).normalize(); const k = r * (0.82 + 0.16 * Math.sin(v.x * 3.1 + s) + 0.12 * Math.sin(v.y * 4.3 + v.z * 3 + s) + 0.05 * Math.sin(v.z * 9 + v.x * 7)); p.setXYZ(i, v.x * k, v.y * k * 0.72, v.z * k); }
    geo.computeVertexNormals();
    const m = mesh(geo, stone, x, pit.at(x, z) + r * 0.18, z);
    m.rotation.y = s;
    g.add(m);
  }

  const ball = new THREE.Group(); // turned to face where it is going: +x
  g.add(ball);
  const skin = shell();
  const spin = new THREE.Group();
  const clear = new THREE.MeshStandardMaterial({ color: 0xdfe8ee, transparent: true, opacity: 0.34, roughness: 0.25, depthWrite: false });
  const cap = plastic(0x1f5fd6, 0.38);
  spin.add(new THREE.Mesh(new THREE.SphereGeometry(R, 64, 40), skin));
  // The two halves meet in a raised band, and slots run from it toward the blue caps on the axle.
  for (const z of [-3, 3]) { const t = new THREE.Mesh(new THREE.TorusGeometry(R + 0.6, 1.3, 8, 96), clear); t.position.z = z; spin.add(t); }
  const N = 14;
  const arc = new THREE.TorusGeometry(R + 0.3, 1.5, 6, 18, 0.62);
  const ribs = new THREE.InstancedMesh(arc, clear, N * 2);
  const [q, one] = [new THREE.Quaternion(), V(1, 1, 1)];
  for (let i = 0; i < N * 2; i++) {
    const side = i < N ? 1 : -1;
    q.setFromAxisAngle(V(0, 0, 1), ((i % N) / N) * Math.PI * 2).multiply(new THREE.Quaternion().setFromAxisAngle(V(1, 0, 0), side * Math.PI / 2)).multiply(new THREE.Quaternion().setFromAxisAngle(V(0, 0, 1), 0.3));
    ribs.setMatrixAt(i, new THREE.Matrix4().compose(V(), q, one));
  }
  spin.add(ribs);
  // A cap is seen from both sides, through the ball. The inside is a turned-over copy, so it needs no program of its own.
  const dome = new THREE.SphereGeometry(R + 1, 40, 12, 0, Math.PI * 2, 0, 0.44);
  const lining = dome.clone();
  lining.index.array.reverse();
  lining.attributes.normal.array.forEach((v, i, all) => { all[i] = -v; });
  for (const s of [-1, 1]) {
    const c = new THREE.Group().add(mesh(dome, cap), mesh(lining, cap));
    c.rotation.x = (s * Math.PI) / 2;
    const lip = mesh(new THREE.TorusGeometry(Math.sin(0.44) * (R + 1), 1.6, 8, 48), cap, 0, 0, s * Math.cos(0.44) * (R + 1));
    spin.add(c, lip, rod(6, 5, plastic(0xe9e7e0, 0.5), 0, 0, s * (R - 1), 'z'));
  }
  // Arms fixed to the shell, turned by the motor
  for (const s of [-1, 1]) spin.add(box(9, 118, 4, plastic(0xd8d6cf, 0.5), 0, 0, s * 44, 1.5));

  const pend = new THREE.Group();
  ball.userData.live = spin.userData.live = pend.userData.live = true;
  const yellow = plastic(0xf0b913, 0.42);
  const red = new THREE.MeshBasicMaterial({ color: new THREE.Color(5, 0.25, 0.2) });
  const nano = new THREE.Group();
  nano.position.set(-9, 24, 4);
  nano.rotation.y = Math.PI / 2;
  const nanoInk = face(43, 18, (c, w, d) => { c.fillStyle = '#0e4d74'; c.fillRect(0, 0, w, d); tracks(c, w, d, 16, '#17638f', 31); c.fillStyle = '#c8a45c'; for (const y of [1.4, d - 1.4]) for (let i = 0; i < 15; i++) { c.beginPath(); c.arc(w / 2 + (i - 7) * 2.54, y, 0.8, 0, 7); c.fill(); } text(c, 'NANO', 29, 14, 2.4, '#eef2f4', 'left', 700); }, { res: 30 });
  nanoInk.position.y = 0.86;
  const nanoChip = chip(7, 7, 1, { legs: 8, pitch: 0.7 }); nanoChip.position.set(-2, 0.8, 0); nanoChip.rotation.y = Math.PI / 4;
  const nanoUsb = socket(8, 4, 8); nanoUsb.position.set(-18.4, 0.8, 0); nanoUsb.rotation.y = -Math.PI / 2;
  const nanoKey = button(0xd8d6cf, 3.4); nanoKey.scale.setScalar(0.8); nanoKey.position.set(8.4, 0.8, 0);
  nano.add(box(43, 1.6, 18, plastic(0x0e4d74, 0.45), 0, 0, 0), nanoInk, nanoChip, nanoUsb, nanoKey, passives([[4, 3, 1], [4, -3, 1], [13, 3, 0], [13, 0, 0], [13, -3, 0], [-9, 4, 0], [-9, -4, 0]], 0.8));
  const driver = new THREE.Group();
  driver.position.set(14, 24, 10);
  const driverChip = chip(8, 5, 1.2, { legs: 10, sides: 2, pitch: 0.65 }); driverChip.position.y = 0.8;
  const driverPins = header(7, 1); driverPins.position.set(0, 0.8, 6);
  driver.add(box(20, 1.6, 16, plastic(0x9c1f22, 0.45), 0, 0, 0), driverChip, driverPins, passives([[-7, 1, 1], [7, 1, 1], [7, -3, 1], [-7, -3, 1]], 0.8, 1.2));
  // Camera board standing at the front
  const camera = new THREE.Group();
  camera.position.set(29, 22, 0);
  camera.rotation.set(0, 0, -Math.PI / 2);
  const camCan = box(16, 2.4, 12, metal(0xc6c9cd, 0.34), 8, 2, 0, 0.5);
  camera.add(box(40, 1.6, 27, plastic(0x15171b, 0.45), 0, 0, 0), camCan, box(9, 5, 9, dark, -10, 3.3, 0, 0.8), rod(3.4, 3, metal(0x3a3d42, 0.35), -10, 7, 0), rod(2.5, 3.3, plastic(0x050608, 0.06), -10, 7, 0), rod(1.8, 1.2, plastic(0xf2e9b8, 0.3), -14, 1.4, 10), passives([[-2, 5, 1], [-2, 2, 1], [-2, -2, 1], [-2, -5, 1], [-17, 4, 0], [-17, -4, 0]], 0.8, 1.2));
  pend.add(
    box(23, 20, 40, yellow, 0, 0, 18, 3), box(23, 20, 22, yellow, 0, 0, -13, 2), rod(10, 26, metal(0xb9bdc2, 0.3), 0, 0, -36, 'z'), rod(3, 86, plastic(0xe9e7e0), 0, 0, 0, 'z'),
    box(62, 16, 58, plastic(0x17181b, 0.55), 0, -42, 0, 2), rod(7, 50, plastic(0x2b62d9, 0.4), -20, -32, 0, 'z'), rod(7, 50, plastic(0x2b62d9, 0.4), 0, -32, 0, 'z'), rod(7, 50, plastic(0x2b62d9, 0.4), 20, -32, 0, 'z'),
    box(46, 7, 34, plastic(0xdedbd2, 0.6), 0, 19, 4, 1), nano, driver,
    camera,
    new THREE.Mesh(new THREE.SphereGeometry(2.6, 14, 10), red),
    wire([[-9, 28, 20], [-26, 44, 14], [-34, 10, 8], [-26, -30, 10]], 0xc4362e, 1.1), wire([[-6, 28, 20], [-16, 50, 4], [-32, 18, -10], [-24, -30, -8]], 0x18191c, 1.1),
    wire([[14, 28, 10], [20, 46, 6], [4, 48, -8], [-9, 28, -10]], 0xe0b43a, 0.9), wire([[16, 28, 6], [30, 48, -8], [32, 40, -6], [30, 38, 0]], 0x2f9e44, 0.9), wire([[10, 28, 14], [2, 44, 22], [-6, 42, 16], [-9, 28, 12]], 0xe9e7e0, 0.9),
  );
  pend.children.find((c) => c.material === red).position.set(12, 29, 12);
  ball.add(spin, pend);

  let u = 0.6;
  let rolled = 0;
  let pace = 1;
  let last = null;
  const roll = (dt) => {
    const [x0, z0] = path(u);
    const [x1, z1] = path(u + 0.01);
    const fast = Math.hypot(x1 - x0, z1 - z0) / 0.01;
    u += (95 * pace * dt) / Math.max(120, fast);
    const [x, z] = path(u);
    if (last) rolled += Math.hypot(x - last[0], z - last[1]);
    last = [x, z];
    const y = pit.at(x, z);
    pit.press(x, z, y, rolled);
    return { x, z, y, turn: Math.atan2(-(z1 - z0), x1 - x0) };
  };
  for (let i = 0; i < 420; i++) roll(0.05);
  let p = roll(0.05);
  let height = p.y;
  let was = p.turn;
  const show = (dt, t) => {
    height = dt ? damp(height, p.y, 6, dt) : p.y;
    const d = Math.atan2(Math.sin(p.turn - was), Math.cos(p.turn - was));
    was = p.turn;
    ball.position.set(p.x, height + R - 9, p.z);
    ball.rotation.y = p.turn;
    ball.rotation.x = dt ? damp(ball.rotation.x, clamp((d / dt) * -0.18, -0.2, 0.2), 3, dt) : 0; // leans into the turn
    spin.rotation.z = -rolled / R;
    pend.rotation.z = 0.12 * pace + Math.sin(t * 2.3) * 0.035;
  };
  pit.settle(0);
  show(0, 0);
  return {
    g, poke() { pace = 2.4; },
    get at() { return ball.position; },
    update(dt, t) {
      if (reduced.matches || !dt) return;
      pace = damp(pace, 1, 0.8, dt);
      p = roll(dt);
      pit.settle(dt);
      show(dt, t);
    },
  };
}
