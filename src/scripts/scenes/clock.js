import { createStage, loadParts, plastic, metal, cad, damp, lerp, smooth, controls, reduced, scrolled, callouts } from '../stage.js';
import { DIGITS, X } from '../digits.js';

const COLS = 8;
const ROWS = 3;
const PITCH = 100.9;
const at = (r, c) => cad(-17 + c * PITCH, 0, 51 - r * 100);

export function timeTargets(date) {
  const hh = String(date.getHours()).padStart(2, '0') + String(date.getMinutes()).padStart(2, '0');
  const out = [];
  [...hh].forEach((d, k) => DIGITS[+d].forEach(([a, b], cell) => {
    out[((cell >> 1) * COLS + k * 2 + (cell & 1))] = [a, b];
  }));
  return out;
}

export default async function clock(host, { view = 'page' } = {}) {
  const band = view === 'band';
  const parts = await loadParts('clock', {
    black: plastic(0x232326, 0.62), hand: plastic(0xf3e7c4, 0.4), wood: plastic(0x84643e, 0.7), servo: plastic(0x2f6fd0, 0.45), gear: plastic(0xc08a4c, 0.5),
    screen: plastic(0x0d1014, 0.2), board: plastic(0x1b6b46, 0.5), default: plastic(0x999999),
  });
  const stage = createStage(host, {
    size: 620, fov: 22, env: 0.6, key: 2.4, exposure: 1.05,
    pointerArea: host,
    view: { yaw: band ? -0.16 : -0.3, pitch: 0.08, dist: 2650, target: cad(368, -140, -61) },
    minPitch: -0.5,
    frame: (w, h) => (view === 'cover' ? { zoom: Math.max(0.74, 1.42 / (w / h)), shift: [0, w > 900 ? -0.1 : -0.04] } : view === 'explode' && w <= 700 ? { zoom: 1.72 * (0.62 / (w / h)) } : { zoom: Math.max(0.72, 1.3 / (w / h)) }),
  });
  const { THREE, scene } = stage;
  const layer = (k, open) => { const g = new THREE.Group(); g.add(parts[k]); scene.add(g); return { g, open }; };
  const names = view === 'explode' && [
    ['Frame, printed in four sections', 5, 790, 0, 121, -90], ['24 pairs of hands', 4, 735, 0, -140, 120], ['Printed gears', 3, 10, 0, -150], ['48 micro servos', 2, 10, 0, -150], ['Boards, screen and power', 1, -52, 0, -150], ['Wood back', 0, -45, 0, -150],
  ];
  const layers = [layer('back', 1180), layer('elec', 900), layer('servos', 640), layer('gears', 340), layer('face', 0), layer('frame', 0)];

  // 48 hands drawn as two instanced meshes, one matrix each.
  const make = (group) => {
    let mesh;
    parts[group].updateMatrixWorld(true);
    parts[group].traverse((o) => { if (o.isMesh) mesh = o; });
    const inst = new THREE.InstancedMesh(mesh.geometry, mesh.material, COLS * ROWS);
    inst.castShadow = true;
    inst.frustumCulled = false;
    inst.userData.base = mesh.matrixWorld.clone();
    scene.add(inst);
    return inst;
  };
  const minute = make('minute');
  const hour = make('hour');
  const now = Array.from({ length: COLS * ROWS }, () => [X, X]);
  const goal = Array.from({ length: COLS * ROWS }, () => [X, X]);
  const m = new THREE.Matrix4();
  const spin = new THREE.Matrix4();

  const ui = controls(host);
  let mode = 'time';
  const setMode = (v) => { mode = v; shown = ''; ui.all('mode').forEach((b) => b.setAttribute('aria-pressed', b.value === v)); };
  ui.all('mode').forEach((b) => b.addEventListener('click', () => setMode(b.value)));
  const slider = ui.get('open');
  let open = 0;
  let want = 0;
  let hands = 0;
  const progress = scrolled(host);
  const draw = names && callouts(host, stage, names.map(([text, i, x, y, z, dy], k) => ({ text, left: k > 1, dy, at: () => { const v = cad(x, y, z - 51); v.z += i === 4 ? hands : layers[i].g.position.z; return v; } })), (w) => (w > 900 ? [0.06, 0.95] : [0.04, 0.96]));
  slider?.addEventListener('input', () => { want = +slider.value; });

  let shown = '';
  let focus = null;
  const hit = new THREE.Vector3();
  const face = new THREE.Plane(new THREE.Vector3(0, 0, 1), -165);
  // Take the short way round, the way the servos will.
  const near = (from, to) => from + ((((to - from) % 360) + 540) % 360) - 180;

  stage.onUpdate((dt, t) => {
    const p = stage.pointer;
    focus = p.inside && !p.dragging && stage.ray().ray.intersectPlane(face, hit) ? hit : null;
    const d = stage.clockDate ?? new Date();
    const stamp = `${d.getHours()}:${d.getMinutes()}`;
    if (mode === 'time' && (stamp !== shown)) {
      timeTargets(d).forEach(([a, b], i) => {
        goal[i][0] = near(now[i][0], a);
        goal[i][1] = near(now[i][1], b);
      });
      shown = stamp;
    }
    if (progress) want = progress();
    open = dt ? damp(open, want, 7, dt) : want;
    hands = 230 * smooth(open);
    for (let i = 0; i < COLS * ROWS; i++) {
      const c = i % COLS;
      const r = (i / COLS) | 0;
      const centre = at(r, c);
      let [a, b] = goal[i];
      let rate = 3.2;
      if (mode === 'wave') {
        const s = reduced.matches ? 0 : t;
        a = 90 + 80 * Math.sin(s * 0.9 - c * 0.55 - r * 0.4);
        b = a + 180;
        rate = 6;
      } else if (mode === 'sound') {
        // A stand-in spectrum: eight bands with different periods.
        const level = 0.5 + 0.5 * Math.sin(t * (2.1 + c * 0.37) + c) * Math.sin(t * 1.3 + c * 1.7);
        const fill = Math.max(0, Math.min(1, level * 3 - (2 - r)));
        a = lerp(270, 360, fill);
        b = lerp(90, 0, fill);
        rate = 10;
      }
      if (focus && mode !== 'sound') {
        const dx = focus.x - centre.x;
        const dy = focus.y - centre.y;
        const k = smooth(1.35 - Math.hypot(dx, dy) / 125);
        if (k > 0) {
          const toward = (Math.atan2(dx, dy) * 180) / Math.PI;
          a = lerp(a, near(a, toward), k);
          b = lerp(b, near(b, toward + 180), k);
          rate = 7;
        }
      }
      now[i][0] = dt ? damp(now[i][0], near(now[i][0], a), rate, dt) : a;
      now[i][1] = dt ? damp(now[i][1], near(now[i][1], b), rate, dt) : b;
      // In the CAD the minute hand points up and the hour hand points right.
      [[minute, now[i][0]], [hour, now[i][1] - 90]].forEach(([mesh, ang]) => {
        spin.makeRotationZ((-ang * Math.PI) / 180).setPosition(centre.x, centre.y, hands);
        mesh.setMatrixAt(i, m.multiplyMatrices(spin, mesh.userData.base));
      });
    }
    minute.instanceMatrix.needsUpdate = hour.instanceMatrix.needsUpdate = true;
    layers[1].g.visible = open > 0.01;
    layers.forEach((l) => { l.g.position.z = -l.open * smooth(open); });
    stage.home.yaw = lerp(band ? -0.16 : -0.3, -0.8, smooth(open));
    stage.view.dist = lerp(2650, 4300, open);
    stage.view.target.copy(cad(368, lerp(-140, 430, open), -61));
    stage.home.pitch = lerp(0.08, 0.3, smooth(open));
    if (draw) draw(stage.size.w > 700 ? smooth((open - 0.7) / 0.3) : 0);
  });
  setMode('time');
  stage.debug = { setMode, set: (v) => { want = open = v; if (slider) slider.value = v; } };
  return stage;
}
