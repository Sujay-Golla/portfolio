import { createStage, loadParts, plastic, metal, cad, damp, lerp, smooth, controls, reduced, scrolled, callouts } from '../stage.js';

const HUB = [[87.5, 4.5], [-74.5, 4.5], [6.5, 85], [6.5, -76.3]];

export default async function koganeee(host, { view = 'page' } = {}) {
  const band = view === 'band' || view === 'cover';
  const white = plastic(0xf4f3ef, 0.62);
  const mats = {
    shell: white, dark: plastic(0x17181a, 0.5), steel: metal(0xcfd2d6), frame: plastic(0xe9e8e4, 0.6), motor: metal(0x26272b, 0.42),
    prop: new (await import('three')).MeshStandardMaterial({ color: 0xff7a1a, roughness: 0.35 }), battery: plastic(0x25262a, 0.6),
    pcb: plastic(0x0f5a3c, 0.5), chip: plastic(0x1b1c1f, 0.45), can: metal(0xb9bdc2, 0.4), conn: plastic(0xefeee9, 0.55), passive: plastic(0xb79b6c, 0.5), default: white,
  };
  const [shell, drone] = await Promise.all([loadParts('kogshell', mats), loadParts('kogdrone', mats)]);
  const stage = createStage(host, {
    size: 330, fov: 24, env: 0.55, key: 1.9, exposure: 0.86,
    pointerArea: band ? host.closest('section') : host,
    view: { yaw: -0.42, pitch: 0.1, dist: 1180, target: cad(0, 0, -30) },
    frame: (w, h) => (band && w > 900 ? { shift: [0.18, 0], zoom: 1 } : view === 'cover' ? { zoom: 1.42, shift: [0, -0.09] } : { zoom: w / h < 0.95 ? 1.18 : 1 }),
  });
  const { THREE, scene } = stage;
  const body = new THREE.Group();
  scene.add(body);

  // Assembled offsets, in CAD millimetres (x, y, z), and how far each piece travels when opened.
  const P = {
    top: { parts: [shell.top], at: [0, 0, 0], open: [0, 0, 118] },
    wingr: { parts: [shell.wingr], at: [72, 0, 92], open: [44, 0, 150], rot: [0, 0, 0] },
    wingl: { parts: [shell.wingl], at: [-72, 0, 92], open: [-44, 0, 150], rot: [0, 0, 0] },
    bottom: { parts: [shell.bottom], at: [0, 0, 0], open: [0, 0, -34] },
    nose: { parts: [shell.nose], at: [0, -131, -2], open: [0, -60, -34] },
    screen: { parts: [shell.screen], at: [0, 0, 0], open: [0, 0, -74] },
    body: { parts: [shell.bodyu, shell.bodyl], at: [0, 0, -34], open: [0, 0, -150] },
    tail: { parts: [shell.tail], at: [0, 0, -160], open: [0, 0, -165], rot: [Math.PI / 2, 0, 0] },
    drone: { parts: [drone.frame, drone.battery, drone.motors, drone.board], at: [-6.5, -4.5, 16], open: [0, 0, 26] },
  };
  for (const p of Object.values(P)) {
    p.g = new THREE.Group();
    p.g.add(...p.parts);
    if (p.rot) p.g.rotation.set(...p.rot);
    p.a = cad(...p.at);
    p.b = cad(...p.at.map((v, i) => v + p.open[i]));
    body.add(p.g);
  }
  const props = HUB.map(([x, y], i) => {
    const g = new THREE.Group();
    g.position.copy(cad(x, y, 0));
    drone[`prop${i}`].position.sub(cad(x, y, 0));
    g.add(drone[`prop${i}`]);
    P.drone.g.add(g);
    return g;
  });

  const ui = controls(host);
  const slider = ui.get('open');
  let open = 0;
  let want = 0;
  let spin = 0;
  slider?.addEventListener('input', () => { want = +slider.value; });
  const progress = scrolled(host);
  // Points on the assembled parts, in CAD millimetres.
  const on = (part, x, y, z) => () => cad(x, y, z).add(P[part].g.position).applyMatrix4(body.matrixWorld);
  const names = view === 'cover' && callouts(host, stage, [
    { text: 'Printed wings', at: on('wingr', 40, 0, 40) },
    { text: 'Upper shell', left: true, at: on('top', -88, -60, 40) },
    { text: 'Propellers, 3 inch', at: on('drone', 100, 0, 4) },
    { text: 'Quadcopter frame', left: true, at: on('drone', -118, 0, 0) },
    { text: '4S battery', at: on('drone', 20, -20, -22) },
    { text: 'Lower shell', left: true, at: on('bottom', -100, -50, -30) },
    { text: 'Screen mount', at: on('screen', 30, -20, -70) },
    { text: 'Lower body', left: true, at: on('body', -48, -30, -50) },
  ], (w) => (w > 900 ? [0.47, 0.955] : [0.05, 0.95]));

  stage.onUpdate((dt, t) => {
    if (progress) want = progress();
    open = dt ? damp(open, want, 8, dt) : want;
    Object.values(P).forEach((p) => p.g.position.lerpVectors(p.a, p.b, smooth(open)));
    const still = reduced.matches;
    spin = damp(spin, still ? 0 : lerp(9, 3, open), 2, dt || 0.016);
    props.forEach((g, i) => { g.rotation.y += (i < 2 ? 1 : -1) * spin * dt; });
    const p = stage.pointer;
    const lookX = p.inside ? p.x : 0;
    const lookY = p.inside ? p.y : 0;
    body.rotation.y = damp(body.rotation.y, lookX * 0.35, 4, dt || 1);
    body.rotation.x = damp(body.rotation.x, -lookY * 0.14 * (1 - open), 4, dt || 1);
    body.position.y = still ? 0 : Math.sin(t * 1.3) * 5 * (1 - open);
    stage.view.dist = lerp(1080, 2050, smooth(open));
    stage.view.target.copy(cad(0, 0, lerp(-28, -52, open)));
    if (names) { body.updateMatrixWorld(); names(smooth((open - 0.75) / 0.25)); }
  });
  stage.debug = { P, set: (v) => { want = open = v; if (slider) slider.value = v; } };
  return stage;
}
