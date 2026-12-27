import { createStage, loadParts, plastic, metal, joint, cad, damp, rad, controls, reduced } from '../stage.js';

// [shoulder pitch, shoulder swing, elbow] in degrees, per arm.
export const REST = [[8, 38, 66], [8, 38, 66]];
export const MOVES = {
  jab: [[0.16, [[0, 74, 10], null]], [0.2, REST]],
  cross: [[0.18, [null, [0, 80, 6]]], [0.24, REST]],
  hook: [[0.2, [[6, 20, 30], null]], [0.2, [[4, 88, 78], null]], [0.28, REST]],
  guard: [[0.25, [[55, 52, 104], [55, 52, 104]]], [0.8, [[55, 52, 104], [55, 52, 104]]], [0.3, REST]],
};

export default async function boxing(host, { view = 'page' } = {}) {
  const parts = await loadParts('boxing', {
    print: plastic(0xe2572b, 0.52), print2: plastic(0x9aa1a9, 0.55), steel: metal(0xced2d6), servo: plastic(0x1b1c1f, 0.45), default: plastic(0x888888),
  });
  const stage = createStage(host, {
    size: 330, fov: 24, env: 0.65,
    view: { yaw: 0.38, pitch: 0.42, dist: 1060, target: cad(0, -70, 0) },
    frame: (w, h) => ({ zoom: Math.max(view === 'cover' ? 0.84 : 1, (view === 'cover' && w <= 900 ? 1.12 : 1.45) / (w / h)), shift: [0, view === 'cover' && w > 900 ? -0.08 : 0] }),
  });
  const { THREE, scene } = stage;
  scene.add(parts.mount);
  const Y = cad(0, 1, 0);
  const Z = cad(0, 0, 1);
  const arm = (k, s) => {
    const p0 = cad(54 * s, 0, 0);
    const p1 = cad(54 * s, -29, 0);
    const p2 = cad(155 * s, -29, 0);
    const disc = joint(p0, scene).hold(parts[`${k}disc`]);
    const up = joint(p1, disc, p0).hold(parts[`${k}up`]);
    const fore = joint(p2, up, p1).hold(parts[`${k}fore`]);
    return { set: ([a, b, c]) => {
      disc.quaternion.setFromAxisAngle(Y, rad(a * s));
      up.quaternion.setFromAxisAngle(Z, rad(-b * s));
      fore.quaternion.setFromAxisAngle(Z, rad(-c * s));
    } };
  };
  const arms = [arm('l', -1), arm('r', 1)];
  const q = REST.map((a) => [...a]);
  let goal = REST;
  let queue = [];
  let wait = 0.6;
  let auto = !reduced.matches;
  const play = (name) => { queue.push(...MOVES[name].map(([t, g]) => [t, g.map((v, i) => v ?? REST[i])])); };
  controls(host).all('move').forEach((b) => b.addEventListener('click', () => { queue = []; wait = 0; auto = false; play(b.value); }));
  const combo = ['jab', 'jab', 'cross', 'guard', 'jab', 'cross', 'hook'];
  let n = 0;
  stage.onUpdate((dt) => {
    wait -= dt;
    if (wait <= 0) {
      if (!queue.length && auto) { play(combo[n++ % combo.length]); wait = 0.35; }
      const next = queue.shift();
      if (next) [wait, goal] = next;
    }
    q.forEach((a, i) => { a.forEach((v, k) => { a[k] = dt ? damp(v, goal[i][k], 15, dt) : goal[i][k]; }); arms[i].set(a); });
  });
  stage.debug = { q, set: (g) => { goal = g; } };
  return stage;
}
