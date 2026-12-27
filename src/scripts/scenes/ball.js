import * as THREE from 'three';
import { asset, createStage, metal, reduced } from '../stage.js';
import { bawlie } from '../room/floor.js';
import { box } from '../room/props.js';

const [W, D] = [520, 420];

/** Bawlie going round a small box of sand. Press it to hurry it along. */
export default async function ball(host, { view = 'page' } = {}) {
  const stage = createStage(host, {
    size: 330, fov: 24, env: 0.5, key: 2.6, floor: -64, floorShade: 0.3,
    view: { yaw: 0.5, pitch: 0.42, dist: 1500, target: undefined },
    minPitch: 0.12,
    pointerArea: host,
    frame: (w, h) => (view === 'cover' && w > 900 ? { shift: [0.18, -0.07], zoom: 1.02 } : { zoom: Math.max(1, 1.12 / (w / h)) }),
  });
  const { scene, canvas, pointer } = stage;
  stage.view.target = new THREE.Vector3(0, 20, 0);

  const rover = bawlie({
    w: W, d: D, pits: [], stones: [[-226, -176, 17], [228, 172, 21], [196, 186, 10], [-232, 150, 9]],
    path: (p) => [140 * Math.sin(p) * (0.94 + 0.06 * Math.sin(p * 0.37)), 100 * Math.cos(p) * (0.9 + 0.1 * Math.cos(p * 0.29))],
  });
  const grain = await new THREE.TextureLoader().loadAsync(asset('room/surface/oak.webp'));
  grain.colorSpace = THREE.SRGBColorSpace;
  grain.anisotropy = 8;
  const wood = new THREE.MeshStandardMaterial({ map: grain, color: 0xb9a58c, roughness: 0.62 });
  const screw = metal(0xb9bdc2, 0.35);
  const wall = (w, d, x, z) => box(w, 86, d, wood, x, -19, z, 1.5);
  const tray = new THREE.Group();
  tray.add(wall(W + 36, 18, 0, D / 2 + 9), wall(W + 36, 18, 0, -D / 2 - 9), wall(18, D, W / 2 + 9, 0), wall(18, D, -W / 2 - 9, 0));
  for (const x of [-W / 2 - 9, W / 2 + 9]) for (const y of [-42, 4]) {
    const head = new THREE.Mesh(new THREE.CylinderGeometry(4, 4, 2, 24).rotateX(Math.PI / 2), screw);
    head.position.set(x, y, D / 2 + 18);
    tray.add(head);
  }
  scene.add(rover.g, tray);
  canvas.addEventListener('click', () => { if (pointer.moved < 6) rover.poke(); });
  stage.onUpdate((dt, t) => { if (!reduced.matches) rover.update(dt, t); });
  return stage;
}
