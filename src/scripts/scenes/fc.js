import { boardFace, createStage, loadParts, plastic, metal, asset, damp, lerp, smooth, controls } from '../stage.js';
import { sharpen } from '../pictures.js';

const C = [154.5, -84.5]; // board centre in KiCad coordinates
const LAYERS = [
  { file: 'CuTop', label: 'Top: parts, RF and short signals' },
  { file: 'CuIn1', label: 'Inner 1: unbroken ground' },
  { file: 'CuIn2', label: 'Inner 2: power pours' },
  { file: 'CuBottom', label: 'Bottom: motor and peripheral runs' },
];
// Reference designator, position and part from the JLCPCB placement file.
const PARTS = {
  mcu: [153.5, -86.5, 3], esp: [153.5, -58, 5], imu: [162.2, -104.5, 3], tof: [139.9, -75, 3], esc: [184, -74.4, 9], screen: [161, -116, 9], buck: [175, -66, 5],
};

export default async function fc(host, { view = 'page' } = {}) {
  const pcb = plastic(0x0d5236, 0.42);
  const parts = await loadParts('fc', {
    pcb, c507c69: pcb, c00ff00: plastic(0xe6d9cf, 0.3), chip: plastic(0x17181b, 0.42), can: metal(0xc3c7cb, 0.32), conn: plastic(0xf1f0ea, 0.5), passive: plastic(0xb08f5c, 0.45), default: pcb,
  });
  const stage = createStage(host, {
    size: 80, fov: 24, env: 0.7, key: 2,
    view: { yaw: -0.38, pitch: 0.92, dist: 235, target: undefined },
    minPitch: 0.15, maxPitch: 1.5,
    frame: (w, h) => (view === 'cover' && w > 900 ? { zoom: 1.12, shift: [0.24, -0.19] } : { zoom: w / h < 0.95 ? 1.3 : 1, shift: [w / h < 0.95 ? 0.1 : 0, 0] }),
  });
  const { THREE, scene } = stage;
  const toLocal = (x, y, z) => new THREE.Vector3(x - C[0], z, -(y - C[1]));

  const top = new THREE.Group();
  for (const [k, g] of Object.entries(parts)) if (k !== 'pcb') top.add(g);
  const solid = new THREE.Group();
  solid.add(parts.pcb);
  for (const g of [top, solid]) g.position.set(-C[0], 0, C[1]);
  scene.add(solid);
  const lift = new THREE.Group();
  lift.add(top);
  scene.add(lift);

  const tex = new THREE.TextureLoader();
  const sheet = new THREE.PlaneGeometry(66.05, 71.05).rotateX(-Math.PI / 2);
  const slab = new THREE.BoxGeometry(66.05, 0.35, 71.05);
  const silkMap = await tex.loadAsync(asset('pcb/SilkTop.webp'));
  const layers = await Promise.all(LAYERS.map(async (l, i) => {
    const map = await tex.loadAsync(asset(`pcb/${l.file}.webp`));
    map.anisotropy = 8;
    const g = new THREE.Group();
    const copper = new THREE.Mesh(sheet, new THREE.MeshStandardMaterial({ color: 0xd98b4a, metalness: 0.75, roughness: 0.38, alphaMap: null, map, transparent: true }));
    copper.position.y = 0.2;
    const core = new THREE.Mesh(slab, new THREE.MeshStandardMaterial({ color: 0x0c4a33, roughness: 0.5, transparent: true, opacity: 0.93 }));
    core.receiveShadow = core.castShadow = true;
    g.add(core, copper);
    g.position.set(0, 0, -(-84.5 - C[1]));
    scene.add(g);
    return { g, i };
  }));
  const face = await boardFace();
  sharpen(stage.renderer);
  solid.add(face);
  face.position.set(C[0], 1.63, -C[1]);
  silkMap.anisotropy = 8;
  const silk = new THREE.Mesh(sheet, new THREE.MeshBasicMaterial({ map: silkMap, transparent: true }));
  silk.position.y = 1.72;
  scene.add(silk);

  const ui = controls(host);
  const slider = ui.get('split');
  const labels = ui.all('layer');
  const pins = ui.all('part');
  const note = ui.get('note');
  let split = 0;
  let want = 0;
  let picked = null;
  slider?.addEventListener('input', () => { want = +slider.value; if (want > 0.02) pick(null); });
  const homeTarget = new THREE.Vector3(0, 0, 0);
  stage.view.target = homeTarget.clone();
  const pick = (id) => {
    picked = id;
    pins.forEach((b) => b.setAttribute('aria-pressed', b.value === id));
    if (note) note.textContent = id ? pins.find((b) => b.value === id).dataset.note : note.dataset.default;
    if (id) { want = 0; if (slider) slider.value = 0; }
  };
  pins.forEach((b) => b.addEventListener('click', () => pick(picked === b.value ? null : b.value)));

  stage.onUpdate((dt) => {
    split = dt ? damp(split, want, 8, dt) : want;
    const s = smooth(split);
    const on = split > 0.004;
    solid.visible = !on;
    silk.visible = on;
    lift.position.y = s * 27;
    silk.position.y = 1.72 + (on ? s * 10 + 0.02 : 0);
    layers.forEach(({ g, i }) => { g.visible = on; g.position.y = 1.2 - i * 0.4 + s * (10 - i * 17); });
    stage.view.dist = picked ? 165 : lerp(225, 320, s);
    stage.view.target.copy(picked ? toLocal(...PARTS[picked]).multiplyScalar(0.8) : homeTarget).setY(picked ? 0 : lerp(0, -8, s));
    stage.home.pitch = lerp(0.92, 0.5, s);
    labels.forEach((el, i) => {
      const p = stage.project(new THREE.Vector3(-33, layers[i].g.position.y, -35.5));
      el.style.transform = `translate(${Math.max(p.x - 14, el.offsetWidth).toFixed(1)}px, ${p.y.toFixed(1)}px) translate(-100%, -50%)`;
      el.style.opacity = smooth((split - 0.55) / 0.35);
    });
    pins.forEach((b) => {
      const p = stage.project(toLocal(...PARTS[b.value]));
      b.style.transform = `translate(${p.x.toFixed(1)}px, ${p.y.toFixed(1)}px)`;
      b.style.opacity = 1 - smooth(split * 4);
      b.style.pointerEvents = split > 0.1 ? 'none' : '';
    });
  });
  stage.debug = { set: (v) => { want = split = v; if (slider) slider.value = v; }, pick };
  return stage;
}
