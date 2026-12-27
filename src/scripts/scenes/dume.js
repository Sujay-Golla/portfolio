import { createStage, plastic, cad, clamp, damp, controls, reduced, walk } from '../stage.js';
import { JOINTS, buildDume } from '../rigs/dume.js';

const MID = cad(-20, -40, 430);
const BENCH = cad(-20, -170, 300);

export default async function dume(host, { view = 'page' } = {}) {
  const hero = view === 'hero' || view === 'cover';
  const joints = view === 'joints';
  const stage = createStage(host, {
    size: 900, fov: 24, floor: 34, floorShade: 0.17,
    pointerArea: hero ? host.closest('section') : host,
    view: { yaw: hero ? 0.62 : 0.75, pitch: 0.17, dist: 2500, target: MID.clone() },
    frame: (w, h) => {
      if (hero && w > 900) return { shift: [0.21, 0.01], zoom: 0.8 };
      if (view === 'cover') return { zoom: 0.86, shift: [0.05, -0.02] };
      if (joints && w > 900) return { shift: [0.16, 0], zoom: 1 };
      return { zoom: w / h < 0.95 ? 0.94 : 0.78 };
    },
  });
  const { THREE, scene } = stage;

  const { parts, links, tipNode, pose, reach } = await buildDume(scene);

  const q = [0, 0, 0, 0, 0]; // degrees away from the pose the CAD was saved in
  const goal = [0, 0, 0, 0, 0];

  const ui = controls(host);
  const sliders = ui.all('joint');
  const code = ui.get('gcode');
  let mode = hero ? 'follow' : 'manual';
  const setMode = (m) => {
    mode = m;
    ui.all('mode').forEach((b) => b.setAttribute('aria-pressed', b.value === m));
    trail.visible = m === 'print';
    if (m === 'print') { drawn = 0; along = 0; }
  };

  // The outline the print preview follows: a 24-tooth gear on the bench in front of the arm.
  const path = [];
  const centre = cad(-20, -400, 36);
  for (let layer = 0; layer < 12; layer++) {
    for (let i = 0; i <= 192; i++) {
      const t = (i / 192) * Math.PI * 2;
      const tooth = clamp(Math.sin(t * 24) * 2.2, -1, 1);
      const r = 74 + tooth * 6;
      path.push(new THREE.Vector3(centre.x + r * Math.cos(t), centre.y + layer * 3.2, centre.z + r * Math.sin(t)));
    }
  }
  let drawn = 0;
  let along = 0;
  const bead = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 3, 3.4), plastic(0xf26a1b, 0.45), path.length);
  bead.count = 0;
  bead.castShadow = true;
  bead.frustumCulled = false;
  const trail = new THREE.Group();
  trail.add(bead);
  trail.visible = false;
  scene.add(trail);
  const m4 = new THREE.Matrix4();
  const layBead = (i) => {
    const a = path[i - 1];
    const b = path[i];
    const mid = a.clone().add(b).multiplyScalar(0.5);
    const yaw = -Math.atan2(b.z - a.z, b.x - a.x);
    m4.makeRotationY(yaw).setPosition(mid);
    m4.scale(new THREE.Vector3(a.distanceTo(b) + 1.2, 1, 1));
    bead.setMatrixAt(i, m4);
  };

  // Joint by joint: the camera moves to one joint, its link keeps its colour and the rest go pale.
  const step = joints && walk(host);
  const PALE = new THREE.Color(0xd3d8e0);
  const tints = joints ? ['base', ...JOINTS.map((j) => j.name)].flatMap((name, i) => {
    const out = [];
    const own = new Map();
    parts[name]?.traverse((o) => {
      if (!o.isMesh) return;
      if (!own.has(o.material)) { const m = o.material.clone(); own.set(o.material, m); out.push({ link: i - 1, m, from: m.color.clone() }); }
      o.material = own.get(o.material);
    });
    return out;
  }) : [];
  const SWING = [[34, 0, 0, 0, 0], [0, 26, 0, 0, 0], [0, 0, 30, 0, 0], [0, 0, 0, 80, 0], [0, 0, 0, 0, 48]];
  const BASE = [0, 12, 10, 0, 8];

  const aim = new THREE.Vector3();
  const plane = new THREE.Plane();
  const ik = [0, 0, 0, 0, 0];

  stage.onUpdate((dt, t) => {
    const p = stage.pointer;
    const printing = mode === 'print';
    // The bench is low and in front of the arm, so step back to keep the print in view.
    stage.view.dist = printing ? 2750 : 2500;
    stage.view.target.copy(printing ? BENCH : MID);
    if (joints) {
      const k = JOINTS.findIndex((j) => j.name === step());
      const s = reduced.matches ? 1.2 : t * 1.15;
      BASE.forEach((v, i) => { goal[i] = v + (k < 0 ? 0 : SWING[k][i] * Math.sin(s)); });
      if (k >= 0) stage.view.target.copy(links[k].getWorldPosition(new THREE.Vector3()));
      stage.view.dist = k < 0 ? 2500 : k > 2 ? 1150 : 1700;
      for (const c of tints) c.m.color.lerp(k < 0 || c.link === k ? c.from : PALE, dt ? 1 - Math.exp(-6 * dt) : 1);
    } else if (mode === 'follow') {
      if (p.inside && !p.dragging) {
        plane.setFromNormalAndCoplanarPoint(new THREE.Vector3(0.25, 0, 1).normalize(), cad(0, -300, 500));
        stage.ray().ray.intersectPlane(plane, aim);
        aim.clamp(new THREE.Vector3(hero && stage.size.w > 900 ? -330 : -520, 110, 180), new THREE.Vector3(420, 900, 460));
      } else {
        const s = reduced.matches ? 0 : t;
        aim.copy(cad(40 + 190 * Math.sin(s * 0.45), -330, 610 + 130 * Math.sin(s * 0.7)));
      }
      reach(aim, ik, { iters: 3 });
      ik.forEach((v, i) => { goal[i] = v; });
    } else if (mode === 'print') {
      along = Math.min(path.length - 1, along + dt * 130);
      const i = Math.floor(along);
      reach(path[i].clone().add(new THREE.Vector3(0, 4, 0)), ik, { down: 160, iters: 6 });
      ik.forEach((v, k) => { goal[k] = v; });
      const tip = tipNode.getWorldPosition(new THREE.Vector3());
      if (drawn > 0 || tip.distanceTo(path[i]) < 25) {
        for (let k = Math.max(1, drawn); k <= i; k++) layBead(k);
        drawn = i + 1;
        bead.count = drawn;
        bead.instanceMatrix.needsUpdate = true;
      } else along = 0;
    }
    q.forEach((v, i) => { q[i] = dt ? damp(v, goal[i], mode === 'print' && drawn ? 30 : 7, dt) : goal[i]; });
    pose(q);
    if (mode !== 'manual') sliders.forEach((s, i) => { s.value = q[i]; });
    sliders.forEach((s, i) => { s.nextElementSibling.textContent = `${q[i].toFixed(0)}°`; });
    // The firmware reads axis letters as joint angles. The elbow has no letter yet.
    if (code) code.textContent = `G1 X${q[0].toFixed(1)} Z${q[1].toFixed(1)} Y${q[4].toFixed(1)} A${q[3].toFixed(1)}`;
  });

  sliders.forEach((s, i) => s.addEventListener('input', () => { setMode('manual'); goal[i] = ik[i] = +s.value; }));
  ui.all('mode').forEach((b) => b.addEventListener('click', () => {
    q.forEach((v, i) => { ik[i] = v; });
    setMode(b.value);
  }));
  setMode(mode);
  if (!hero && !joints) [18, 22, 14, 0, 12].forEach((v, i) => { goal[i] = ik[i] = v; });
  stage.debug = { q, goal, ik, reach, tipNode, setMode, path };
  return stage;
}
