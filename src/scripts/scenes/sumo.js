import { createStage, plastic, reduced, damp } from '../stage.js';
import { sumoBot } from '../room/floor.js';
import { mesh } from '../room/props.js';

/** The robot on the edge of its ring, turning on the spot the way it does when it looks for the other robot. */
export default async function sumo(host, { view = 'page' } = {}) {
  const stage = createStage(host, {
    size: 150, fov: 24, env: 0.6, floor: -25, floorShade: 0.3,
    view: { yaw: 0.35, pitch: 0.4, dist: 640, target: undefined },
    minPitch: 0.08,
    pointerArea: host,
    frame: (w, h) => (view === 'cover' && w > 900 ? { shift: [0.17, -0.09], zoom: 1 } : { zoom: w / h < 0.95 ? 1.12 : 1 }),
  });
  const { THREE, scene } = stage;
  stage.view.target = new THREE.Vector3(0, 42, 0);

  const { bot, wheels } = await sumoBot(0xefeeea);
  const ring = new THREE.Group();
  const disc = (r, h, y, m) => mesh(new THREE.CylinderGeometry(r, r, h, 128), m, 0, y, 0);
  ring.add(disc(150, 22, -14, plastic(0x4a3323, 0.7)), disc(148, 2, -2, plastic(0xe9e7e0, 0.6)), disc(134, 2.4, -1.2, plastic(0x17181b, 0.8)));
  scene.add(bot, ring);

  let [turn, speed] = [0.5, 0];
  stage.onUpdate((dt, t) => {
    if (dt && !reduced.matches) speed = damp(speed, Math.sin(t * 0.55) > -0.35 ? 0.7 : -1.1, 5, dt);
    turn += speed * dt;
    bot.rotation.y = turn;
    wheels.forEach((w, i) => { w.rotation.x += ((i ? -1 : 1) * speed * 41 * dt) / 20; });
  });
  return stage;
}
