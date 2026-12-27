import * as THREE from 'three';
import { controls, createStage } from '../stage.js';
import { fluid } from '../room/machines.js';

/** The DE10-Lite with its LED matrix, water running downhill as the cursor tilts it. */
export default async function matrix(host, { view = 'page' } = {}) {
  const stage = createStage(host, {
    size: 205, fov: 24, env: 0.6, key: 2.2, rim: 1.6, floor: 0, floorShade: 0.3,
    view: { yaw: -0.3, pitch: 0.32, dist: 520, target: undefined },
    minPitch: 0.06,
    pointerArea: host,
    frame: (w, h) => (view === 'cover' && w > 900 ? { shift: [0.25, -0.06], zoom: 1 } : { zoom: Math.max(1, 1.06 / (w / h)) }),
  });
  stage.view.target = new THREE.Vector3(8, 44, -28);
  const light = new THREE.PointLight(0xff3320, 0, 420, 2);
  stage.scene.add(light);
  const rig = fluid(new THREE.Vector3(), light);
  stage.scene.add(rig.g);
  const total = controls(host).get('total');
  stage.onUpdate((dt, t) => {
    rig.update(dt, t, { focus: true, pointer: stage.pointer });
    if (total) total.textContent = rig.total;
  });
  return stage;
}
