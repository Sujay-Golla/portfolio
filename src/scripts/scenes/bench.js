import * as THREE from 'three';
import { createStage, plastic, reduced } from '../stage.js';
import { debuggerBench } from '../room/machines.js';
import { box } from '../room/props.js';

/** A sensor on a breadboard with its panels floating above it, and the headset behind. */
export default async function bench(host, { view = 'page' } = {}) {
  const stage = createStage(host, {
    size: 260, fov: 24, env: 0.6, key: 2.2, floor: -8, floorShade: 0.3,
    view: { yaw: 0.28, pitch: 0.34, dist: 860, target: undefined },
    minPitch: 0.06,
    pointerArea: host,
    frame: (w, h) => (view === 'cover' && w > 900 ? { shift: [0.12, -0.13], zoom: 0.88 } : { zoom: Math.max(1, 1.2 / (w / h)) }),
  });
  stage.view.target = new THREE.Vector3(0, 60, 0);
  const rig = debuggerBench(new THREE.Vector3(-34, 0, 62), new THREE.Vector3(92, 0, -92));
  // A cutting mat under everything
  stage.scene.add(rig.g, box(400, 4, 290, plastic(0x16302c, 0.85), 0, -2.2, -28, 1.8));
  stage.onUpdate((dt, t) => rig.update(dt, reduced.matches ? 2 : t, { focus: true }));
  return stage;
}
