import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { json } from '../files.js';
import { lerp, metal, plastic } from '../stage.js';

const LIFT = 4; // mm added to the simulated gap so that it can be seen over the glass
const RED = new THREE.Color(0.85, 0.05, 0.01);
const BLUE = new THREE.Color(0.01, 0.1, 0.85);
const GREY = new THREE.Color(0x8b8d96);
const COPPER = new THREE.Color(0xb8652f);

/** A square with rounded corners, as a shape or as a hole in one. */
function square(size, r, Kind = THREE.Shape) {
  const a = size / 2;
  const s = new Kind();
  s.moveTo(-a + r, -a).lineTo(a - r, -a).absarc(a - r, -a + r, r, -Math.PI / 2, 0).lineTo(a, a - r).absarc(a - r, a - r, r, 0, Math.PI / 2).lineTo(-a + r, a).absarc(-a + r, a - r, r, Math.PI / 2, Math.PI).lineTo(-a, -a + r).absarc(-a + r, -a + r, r, Math.PI, Math.PI * 1.5);
  return s;
}
const flat = (shape, depth, bevel = 0) => new THREE.ExtrudeGeometry(shape, { depth: depth - bevel * 2, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, bevel).rotateX(-Math.PI / 2);

/** Glass or clear acrylic: see-through face on, denser towards its edges, with a window reflected in it. */
export const clear = (color, face, edge, shine = 0.6) => {
  const m = new THREE.MeshPhysicalMaterial({ color, transparent: true, opacity: 1, roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.03, envMapIntensity: 1, depthWrite: false });
  m.onBeforeCompile = (s) => {
    s.uniforms.see = { value: new THREE.Vector3(face, edge, shine) };
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 see;').replace('#include <opaque_fragment>', `float rim = pow(1.0 - abs(dot(normalize(vViewPosition), normal)), 2.2);\ndiffuseColor.a = mix(see.x, see.y, rim);\ndiffuseColor.a = max(diffuseColor.a, min(1.0, dot(totalSpecular, vec3(see.z))));\nvec3 away = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix);\nvec2 pane = away.xz / max(away.y, 0.05) - vec2(-0.62, -1.3);\nvec2 inPane = smoothstep(vec2(0.3, 0.42), vec2(0.2, 0.3), abs(pane));\nfloat bright = inPane.x * inPane.y * smoothstep(0.012, 0.03, abs(pane.x)) * step(0.0, away.y) * 0.13;\noutgoingLight = mix(outgoingLight, vec3(0.36, 0.42, 0.5), bright / max(bright + diffuseColor.a, 0.001));\ndiffuseColor.a += bright;\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => 'clear';
  return m;
};

/** Copper wire that glows red or blue with the current in it. */
export const winding = (glow) => {
  const m = new THREE.MeshStandardMaterial({ metalness: 0.62, roughness: 0.34 });
  m.onBeforeCompile = (s) => {
    s.uniforms.glow = { value: glow };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute float amps;\nvarying float vAmps;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAmps = amps;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vAmps;\nuniform float glow;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\nfloat on = abs(vAmps);\ntotalEmissiveRadiance += (vAmps > 0.0 ? vec3(1.0, 0.035, 0.005) : vec3(0.004, 0.09, 1.0)) * on * on * glow;');
  };
  m.customProgramCacheKey = () => 'coil';
  return m;
};

/** The square maglev bed and its mover, replaying a run from the simulator. y = 0 is the top of the coils.
 *  There are 144 coils, so every turn of wire is only drawn from close by: see `detail`. */
export async function buildMaglev({ glow = 1, near = true } = {}) {
  const run = await json('data/maglev.json');
  const cur = new Int8Array(Uint8Array.from(atob(run.cur), (c) => c.charCodeAt(0)).buffer);
  const { od, id, h, tile, mag, magPitch } = run.geom;
  const mid = tile * 1.5;
  const inside = tile * 3 + 3;
  const outside = inside + 20;
  const g = new THREE.Group();
  const add = (geo, mat, x = 0, y = 0, z = 0, to = g) => {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.castShadow = m.receiveShadow = true;
    to.add(m);
    return m;
  };

  // Closed case: a floor, a frame milled from one piece, and rubber feet
  const alloy = metal(0x2a2d32, 0.46);
  const bottom = -h - 5;
  const ring = square(outside, 13);
  ring.holes.push(square(inside, 4, THREE.Path));
  add(flat(ring, 1.5 - bottom, 0.8), alloy, 0, bottom, 0);
  add(flat(square(outside - 4, 12), 3), alloy, 0, bottom, 0);
  const rubber = plastic(0x101113, 0.9);
  const steel = metal(0xb9bdc2, 0.3);
  const hex = plastic(0x0c0d0f, 0.6);
  for (const x of [-1, 1]) for (const z of [-1, 1]) {
    add(new THREE.CylinderGeometry(9, 9, 3, 28), rubber, x * (outside / 2 - 24), bottom - 1.5, z * (outside / 2 - 24));
    for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1]].map(([a, b]) => [a * x * tile, b * z * tile])) {
      const [px, pz] = [dx ? x * (outside / 2 - 9) + dx : x * (outside / 2 - 9), dz ? z * (outside / 2 - 9) + dz : z * (outside / 2 - 9)];
      add(new THREE.CylinderGeometry(2.7, 2.9, 0.9, 24), steel, px, 1.75, pz);
      add(new THREE.CylinderGeometry(1.4, 1.4, 0.3, 6), hex, px, 2.1, pz);
    }
  }
  // Power and signal sockets, one per tile along each side
  const gold = metal(0xd2a24c, 0.3);
  for (let side = 0; side < 4; side++) {
    const s = new THREE.Group();
    s.rotation.y = (side * Math.PI) / 2;
    g.add(s);
    for (let i = -1; i <= 1; i++) {
      add(new RoundedBoxGeometry(24, 7, 2, 2, 0.8), rubber, i * tile, bottom + 6.4, outside / 2 + 0.2, s);
      for (let k = 0; k < 8; k++) add(new THREE.BoxGeometry(1.1, 3.4, 0.5), gold, i * tile + (k - 3.5) * 2.5, bottom + 6.4, outside / 2 + 1.3, s);
    }
  }

  // Circuit board under the coils
  const art = document.createElement('canvas');
  art.width = art.height = 1536;
  const c = art.getContext('2d', { willReadFrequently: true }); // see `paint` in room/surfaces.js
  const k = 1536 / (tile * 3);
  c.fillStyle = '#0b1a16'; c.fillRect(0, 0, 1536, 1536);
  c.lineWidth = 2.4;
  for (let i = 0; i < run.coils; i++) {
    const [x, y] = [run.coilXY[i * 2] * k, run.coilXY[i * 2 + 1] * k];
    c.strokeStyle = '#1c4636';
    for (let j = -2; j <= 2; j++) { c.beginPath(); c.moveTo(x + j * 6, y); c.lineTo(x + j * 6, y + 52); c.lineTo(x + j * 6 + 22, y + 74); c.stroke(); }
    c.fillStyle = '#b98f4d';
    for (const [dx, dy] of [[-1, -1], [1, 1], [1, -1], [-1, 1]]) { c.beginPath(); c.arc(x + dx * 54, y + dy * 54, 6, 0, 7); c.fill(); }
  }
  const map = new THREE.CanvasTexture(art);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 8;
  add(new THREE.PlaneGeometry(tile * 3, tile * 3).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughness: 0.5 }), 0, -h, 0);

  // Coils: the cross-section turned into a ring, with a ridge for every turn of wire you can see
  const [ro, ri] = [od / 2, id / 2];
  const section = (side, top, ridge) => {
    const p = [new THREE.Vector2(ri, -h), new THREE.Vector2(ro - 0.4, -h)];
    for (let i = 0; i <= side; i++) p.push(new THREE.Vector2(ro - (ridge && i % 2 ? 0 : 0.2), -h + 0.3 + (i / side) * (h - 0.6)));
    for (let i = 0; i <= top; i++) p.push(new THREE.Vector2(ro - 0.5 - (i / top) * (ro - ri - 0.5), ridge && i % 2 ? 0 : -0.26));
    return [...p, new THREE.Vector2(ri, -h)];
  };
  const wire = winding(glow);
  const coils = new THREE.InstancedMesh(new THREE.LatheGeometry(section(24, 22, true), 48), wire, run.coils);
  const far = new THREE.InstancedMesh(new THREE.LatheGeometry(section(1, 1, false), 16), wire, run.coils);
  const amps = new THREE.InstancedBufferAttribute(new Float32Array(run.coils), 1);
  const cores = new THREE.InstancedMesh(new THREE.CylinderGeometry(ri - 0.1, ri - 0.1, h, 20), plastic(0x15171a, 0.7), run.coils);
  const m = new THREE.Matrix4();
  for (let i = 0; i < run.coils; i++) {
    const [x, z] = [run.coilXY[i * 2] - mid, run.coilXY[i * 2 + 1] - mid];
    coils.setMatrixAt(i, m.makeTranslation(x, 0, z));
    coils.setColorAt(i, COPPER);
    cores.setMatrixAt(i, m.makeTranslation(x, -h / 2 - 0.4, z));
  }
  // Both versions share where the coils are and how they glow.
  far.instanceMatrix = coils.instanceMatrix;
  far.instanceColor = coils.instanceColor;
  for (const c of [coils, far]) { c.geometry.setAttribute('amps', amps); c.receiveShadow = true; }
  const detail = (on) => { coils.visible = on; far.visible = !on; };
  detail(near);
  g.add(coils, far, cores);

  // Glass over everything
  const glass = add(flat(square(inside - 0.4, 3.6), 1.2, 0.3), clear(0x0d1417, 0.05, 0.6, 0.42), 0, 0.25, 0);
  glass.castShadow = false;
  glass.renderOrder = 1;

  // The mover: sixteen magnets set in clear acrylic
  const puck = new THREE.Group();
  puck.userData.live = true;
  const mats = [metal(0xf0f2f4, 0.18), metal(0x767c86, 0.26)];
  const cube = new RoundedBoxGeometry(mag, mag, mag, 2, 0.4);
  for (let i = 0; i < 16; i++) add(cube, mats[((i % 4) + ((i / 4) | 0)) % 2], ((i % 4) - 1.5) * magPitch, mag / 2, (((i / 4) | 0) - 1.5) * magPitch, puck);
  const tall = mag + 3.6;
  const body = add(new RoundedBoxGeometry(magPitch * 4 + 5, tall, magPitch * 4 + 5, 5, 2.6), clear(0x86a3b3, 0.1, 0.8, 0.45), 0, mag / 2, 0, puck);
  body.castShadow = false;
  body.renderOrder = 2;
  g.add(puck);

  const col = new THREE.Color();
  const total = run.n * run.dt;
  return {
    g, run, total, detail, height: -bottom + 3,
    /** Shows the run at `time` seconds and returns the frame it fell on. */
    set(time) {
      const f = Math.min(run.n - 1.001, time / run.dt);
      const n = Math.floor(f);
      const a = f - n;
      const mix = (s) => lerp(s[n], s[n + 1], a);
      puck.position.set(mix(run.x) - mid, mix(run.z) + LIFT, mix(run.y) - mid);
      for (let i = 0; i < run.coils; i++) {
        const v = lerp(cur[n * run.coils + i], cur[(n + 1) * run.coils + i], a) / 127;
        const s = Math.min(1, Math.abs(v) ** 0.5 * 1.45);
        amps.array[i] = v > 0 ? s : -s;
        // Blue mixed straight into copper turns purple, so it goes through grey.
        if (v > 0) col.copy(COPPER).lerp(RED, s * 0.85);
        else if (s < 0.4) col.copy(COPPER).lerp(GREY, s / 0.4);
        else col.copy(GREY).lerp(BLUE, (s - 0.4) / 0.6);
        coils.setColorAt(i, col);
      }
      amps.needsUpdate = coils.instanceColor.needsUpdate = true;
      return { n, gap: mix(run.z) };
    },
  };
}
