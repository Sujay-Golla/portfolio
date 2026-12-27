import * as THREE from 'three';
import { loadParts, plastic, metal, joint, cad, clamp, rad, deg } from '../stage.js';

// Joint axes measured from the bearing and motor bores in the DUM-E assembly STEP file.
export const JOINTS = [
  { name: 'yaw', at: cad(-33, 14, 138), axis: cad(0, 0, 1), min: -140, max: 140 },
  { name: 'shoulder', at: cad(-33, 15, 265), axis: cad(1, 0.09, 0), min: -30, max: 85 },
  { name: 'elbow', at: cad(-50, 195, 480), axis: cad(1, 0.09, -0.01), min: -35, max: 95 },
  { name: 'roll', at: cad(-26, -74, 693), axis: cad(-0.06, 0.78, -0.63), min: -170, max: 170 },
  { name: 'pitch', at: cad(3, -118, 732), axis: cad(0.99, 0.15, 0.06), min: -85, max: 85 },
];
const TIP = cad(8, -226, 806);
const NOZZLE = cad(0.1, -0.8, 0.59).normalize();

// Gaussian elimination with partial pivoting, for the small damped system below.
function solve(A, b) {
  const n = b.length;
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(A[r][c]) > Math.abs(A[p][c])) p = r;
    [A[c], A[p]] = [A[p], A[c]];
    [b[c], b[p]] = [b[p], b[c]];
    for (let r = c + 1; r < n; r++) {
      const f = A[r][c] / A[c][c];
      for (let k = c; k < n; k++) A[r][k] -= f * A[c][k];
      b[r] -= f * b[c];
    }
  }
  const x = Array(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r];
    for (let k = r + 1; k < n; k++) s -= A[r][k] * x[k];
    x[r] = s / A[r][r];
  }
  return x;
}

/** The arm as a chain of joints under `scene`, with forward and inverse kinematics. Targets are world points. */
export async function buildDume(scene) {
  const parts = await loadParts('dume', {
    print: plastic(0x2a4fa3, 0.58), steel: metal(0xc9ccd0), motor: metal(0x2b2d31, 0.5),
    dark: plastic(0x1c1d20, 0.5), board: plastic(0x1d5b3c), default: plastic(0x888888),
  });
  scene.add(parts.base);
  const links = [];
  let parent = scene;
  let origin = new THREE.Vector3();
  for (const j of JOINTS) {
    j.axis.normalize();
    const g = joint(j.at, parent, origin);
    g.hold(parts[j.name]);
    links.push(g);
    parent = g;
    origin = j.at;
  }
  const tipNode = new THREE.Object3D();
  tipNode.position.copy(TIP).sub(origin);
  parent.add(tipNode);

  const pose = (a) => {
    links.forEach((g, i) => g.quaternion.setFromAxisAngle(JOINTS[i].axis, rad(a[i])));
    links[0].updateWorldMatrix(true, true);
  };

  const P = new THREE.Vector3();
  const A = new THREE.Vector3();
  const T = new THREE.Vector3();
  const D = new THREE.Vector3();
  const Q = new THREE.Quaternion();
  const E = new THREE.Vector3();
  /** Damped least-squares inverse kinematics, warm-started from the last answer. */
  function reach(target, a, { down = 0, iters = 5 } = {}) {
    for (let it = 0; it < iters; it++) {
      pose(a);
      tipNode.getWorldPosition(T);
      tipNode.getWorldQuaternion(Q);
      const rows = down ? 6 : 3;
      E.copy(target).sub(T).clampLength(0, 120);
      const e = [E.x, E.y, E.z];
      if (down) {
        D.copy(NOZZLE).applyQuaternion(Q).cross(new THREE.Vector3(0, -1, 0)).multiplyScalar(down);
        e.push(D.x, D.y, D.z);
      }
      const J = JOINTS.map((j, i) => {
        links[i].getWorldPosition(P);
        A.copy(j.axis).applyQuaternion((links[i].parent).getWorldQuaternion(Q)).normalize();
        const c = A.clone().cross(E.copy(T).sub(P));
        const col = [c.x, c.y, c.z];
        if (down) col.push(A.x * down, A.y * down, A.z * down);
        return col;
      });
      const M = Array.from({ length: rows }, (_, r) => Array.from({ length: rows }, (_, c) => J.reduce((s, k) => s + k[r] * k[c], r === c ? 2500 : 0)));
      const y = solve(M, e);
      J.forEach((k, i) => {
        const step = k.reduce((s, v, r) => s + v * y[r], 0);
        a[i] = clamp(a[i] + deg(clamp(step, -0.25, 0.25)), JOINTS[i].min, JOINTS[i].max);
      });
    }
  }
  return { parts, links, tipNode, pose, reach };
}
