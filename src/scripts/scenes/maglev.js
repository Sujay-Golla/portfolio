import { createStage, controls, reduced } from '../stage.js';
import { buildMaglev } from '../rigs/maglev.js';

export default async function maglev(host, { view = 'page' } = {}) {
  const band = view === 'band';
  const stage = createStage(host, {
    size: 260, fov: 24, env: 0.72, key: 2, floor: -16, floorShade: 0.16,
    view: { yaw: 0.55, pitch: 0.62, dist: 900, target: undefined },
    minPitch: 0.12,
    pointerArea: host,
    frame: (w, hh) => (view === 'cover' && w > 900 ? { shift: [0.19, -0.13], zoom: 1.08 } : band && w > 900 ? { shift: [-0.19, 0], zoom: 1.02 } : { zoom: Math.max(0.98, 1.36 / (w / hh)) }),
  });
  const { THREE, scene } = stage;
  stage.view.target = new THREE.Vector3(0, -6, 0);

  const rig = await buildMaglev({ glow: 0.6 });
  const { run } = rig;
  scene.add(rig.g);

  const ui = controls(host);
  const scrub = ui.get('scrub');
  const read = { power: ui.get('power'), tile: ui.get('tile'), gap: ui.get('gap') };
  const { total } = rig;
  let time = reduced.matches ? 1.2 : 0;
  let hold = 0;
  scrub?.addEventListener('input', () => { time = +scrub.value * total; hold = 2; });

  stage.onUpdate((dt) => {
    hold = Math.max(0, hold - dt);
    // Played at 40% speed: each hop between tiles takes 0.7 s in the simulation.
    if (!hold && !reduced.matches) time = (time + dt * 0.4) % total;
    const { n, gap } = rig.set(time);
    if (scrub && !hold) scrub.value = time / total;
    if (read.power) {
      read.power.textContent = `${run.power[n].toFixed(0)} W`;
      read.tile.textContent = run.owner[n] + 1;
      read.gap.textContent = `${gap.toFixed(2)} mm`;
    }
  });
  stage.debug = { set: (v) => { time = v * total; hold = 9; } };
  return stage;
}
