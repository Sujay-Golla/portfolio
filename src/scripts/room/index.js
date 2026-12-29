import * as THREE from 'three';
import { callouts, clamp, damp, lerp, reduced, smooth } from '../stage.js';
import { bins, monitorScreen, printer } from './props.js';
import { bakedRoom } from './light.js';
import { fuse } from './fuse.js';
import { cover } from './cover.js';
import { samples } from './samples.js';
import { effort } from './shine.js';
import { touch } from './touch.js';
import { ahead } from '../files.js';
import { blank, memory, picture, sharpen, wanted } from '../pictures.js';
import { lighter } from './lighter.js';
import { Finish } from './finish.js';
import { pace } from './pace.js';
import { quality } from '../quality.js';
import { ARENA, BADGES, BINS, BOARD, CLOCK, CORNER, FLOOR, LAMP, LAMP_HEAD, LEFT, MONITOR, PRINTER, SAND, SHELF, TOOLS, WALL } from './layout.js';
import * as make from './machines.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
// Strip light colours. The lamp stays warm.
const ON_FLOOR = ['sumobot', 'bawlie'];
const PRINTED = ['dum-e', 'koganeee', 'gift-of-time', 'boxing-sim', 'sumobot'];
const OVER = 5.2e6; // candela, matched to the baked light on the table top
const LAMPLIGHT = 6.5e5;
/** What each step up buys. `pixels` is millions drawn, `samples` smooths edges, `shade` and `defocus` are readings per pixel,
 * `lean` surfaces are the quick kind: see shine.js. */
const QUALITY = [
  { pixels: 0.75, samples: 2, lean: true, shadow: 1024, full: false, glow: false, smooth: false, shade: 0, defocus: 0 },
  { pixels: 1.3, samples: 4, lean: true, shadow: 1024, full: false, glow: true, smooth: false, shade: 0, defocus: 0 },
  { pixels: 2.1, samples: 4, lean: false, shadow: 2048, full: true, glow: true, smooth: true, shade: 12, defocus: 18 },
  { pixels: 4, samples: 4, lean: false, shadow: 2048, full: true, glow: true, smooth: true, shade: 16, defocus: 32 },
];
const MOODS = { blue: 0x2f7dff, amber: 0xff8a2b, red: 0xff2a3c, green: 0x28d17c, white: 0xcfdcff };

/** Where the camera stands for each stop: what it looks at, how much must fit (mm), and from which side. */
const VIEWS = {
  hero: { at: V(-20, 410, -60), r: 1070, wide: 1700, yaw: 0.26, pitch: 0.08 },
  'dum-e': { at: V(-640, 300, 60), r: 450, yaw: 0.5, pitch: 0.2 },
  koganeee: { at: V(-150, 590, 150), r: 345, wide: 400, yaw: -0.2, pitch: 0.05 },
  'flight-controller': { at: V(-240, 72, 300), r: 72, yaw: 0.2, pitch: 0.36 },
  'gift-of-time': { at: V(LEFT + 120, CLOCK.y, CLOCK.z), r: 340, wide: 590, yaw: 1.2, pitch: 0.05, tall: [0.9, 0.04], slim: 430 },
  maglev: { at: V(40, 14, 190), r: 170, wide: 235, yaw: 0.42, pitch: 0.62 },
  'ar-debugger': { at: V(505, 78, 328), r: 122, yaw: -0.16, pitch: 0.2 },
  'fpga-fluid': { at: V(312, 48, 295), r: 112, yaw: 0.3, pitch: 0.4 },
  'boxing-sim': { at: V(830, 92, 250), r: 195, wide: 275, yaw: 0.3, pitch: 0.5 },
  sumobot: { at: V(ARENA.x, FLOOR + 20, ARENA.z), r: 260, wide: 425, yaw: 0.5, pitch: 0.42 },
  bawlie: { at: V(SAND.x, FLOOR + 90, SAND.z), r: 300, wide: 600, yaw: -0.36, pitch: 0.48 },
  screen: { at: V(MONITOR.x, 252, MONITOR.z), r: 215, wide: 330, yaw: -0.14, pitch: 0.04 },
  badges: { at: V(BADGES[0] - 60, BADGES[1] - 10, BOARD), r: 262, yaw: 0.1, pitch: 0.02 },
};
/** How much the lens opens at each stop, as an eye would adjust. */
const OPEN = { hero: 1.65, 'dum-e': 1.6, koganeee: 1.6, 'flight-controller': 1.5, 'gift-of-time': 1.9, maglev: 1.8, 'ar-debugger': 1.7, 'fpga-fluid': 1.6, 'boxing-sim': 1.7, sumobot: 2, bawlie: 1.9, screen: 1.5, badges: 1.9 };
/** Strip colour while the camera is at a stop. */
const TINT = { 'dum-e': 'blue', koganeee: 'blue', 'flight-controller': 'green', 'gift-of-time': 'amber', maglev: 'blue', 'ar-debugger': 'amber', 'fpga-fluid': 'red', 'boxing-sim': 'red', sumobot: 'white', bawlie: 'amber', screen: 'blue', badges: 'blue' };

// Boxes for picking things with the pointer: centre and size.
const HIT = {
  'dum-e': [[-660, 330, 60], [330, 680, 640]],
  'flight-controller': [[-240, 60, 300], [110, 120, 100]],
  'gift-of-time': [[LEFT + 100, CLOCK.y, CLOCK.z], [150, 425, 980]],
  maglev: [[40, 18, 190], [354, 40, 354]],
  'ar-debugger': [[470, 70, 320], [260, 150, 160]],
  'fpga-fluid': [[312, 58, 300], [150, 120, 200]],
  'boxing-sim': [[830, 90, 250], [500, 180, 150]],
  sumobot: [[ARENA.x, FLOOR + 40, ARENA.z], [ARENA.r * 2, 100, ARENA.r * 2]],
  bawlie: [[SAND.x, FLOOR + 90, SAND.z], [SAND.w, 180, SAND.d]],
  screen: [[MONITOR.x, 252, MONITOR.z], [600, 350, 60]],
  lamp: [[LAMP[0] + 60, 420, LAMP[2] + 90], [230, 420, 260]],
};

export default async function room(host, { stops, onPick, onHover, onInspect, onFlip, onApart, onReady, onSlow }) {
  const coarse = matchMedia('(pointer: coarse)').matches;
  /** When each step of the start was done, in milliseconds since the page was opened. */
  const marks = {};
  const mark = (name) => { marks[name] = Math.round(performance.now()); };
  mark('code');
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
  renderer.debug.checkShaderErrors = import.meta.env.DEV; // asking for them means waiting for the graphics card
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.autoUpdate = false; // see `render`
  renderer.localClippingEnabled = true;
  let busy = false; // while other shaders are being made, the last picture stays up
  const speed = pace(renderer, {
    coarse,
    give: () => onSlow?.(),
    async change() {
      if (busy) return;
      while (shown && effort(scene, quick())) { busy = true; await warmUp(scene); busy = false; }
      if (stage.complete) { if (quick()) lighten().catch(() => {}); else still.roughen(); }
      size();
      if (shown && !running) render(0);
    },
  });
  /** Phones and tablets always get the quick kind of surface: it looks the same there, and is easier on the battery. */
  const quick = () => coarse || QUALITY[speed.tier].lean;
  quality.lean = quick();
  memory.keep = !coarse;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0x050506);
  const camera = new THREE.PerspectiveCamera(34, 1, 40, 9000);
  // The models are small next to the room, so they are fetched and built alongside it. The two that move most come first.
  const nest = V(-150, 590, 150);
  const [arm, kog] = [make.arm(V(-660, -34, -160)), make.drone(nest)];
  for (const m of [arm, kog]) m.catch(() => {}); // reported below, when they are awaited

  // The parts of the furniture that shine, move or are clear
  const p2s = printer();
  p2s.position.set(PRINTER.x, CORNER.y, PRINTER.z);
  p2s.rotation.y = PRINTER.turn;
  const screen = monitorScreen();
  screen.position.set(MONITOR.x, 0, MONITOR.z);
  screen.rotation.y = MONITOR.turn;
  const parts = bins();
  parts.position.set(...BINS);
  const lampAt = V(...LAMP);
  const bulb = new THREE.Mesh(new THREE.SphereGeometry(23, 24, 16), new THREE.MeshBasicMaterial());
  bulb.position.copy(lampAt).add(V(...LAMP_HEAD)).add(V(29, -57, 18));
  const bar = new THREE.Mesh(new THREE.BoxGeometry(SHELF.w - 60, 4, 8), new THREE.MeshBasicMaterial());
  bar.position.set(SHELF.x, SHELF.y - 16, WALL + 8);
  screen.userData.screen.material.map = blank(14, 16, 20);
  scene.add(touch(fuse(p2s)), screen, touch(fuse(parts)), bulb, bar);

  // Two real lights, for what moves and its shadows. The rest of the light is in the baked room and its reflections.
  const spot = (c, i, pos, at, angle, pen, shadow, soft) => {
    const l = new THREE.SpotLight(c, i, 0, angle, pen, 2);
    l.position.copy(pos);
    l.target.position.copy(at);
    if (shadow) { l.castShadow = true; l.shadow.autoUpdate = false; l.shadow.mapSize.set(shadow, shadow); l.shadow.camera.near = 60; l.shadow.camera.far = 4200; l.shadow.normalBias = 1.6; l.shadow.bias = -0.0004; l.shadow.radius = soft; }
    scene.add(l, l.target);
    return l;
  };
  const over = spot(0xffe2c0, 1, V(-150, 1660, 760), V(-100, 0, -20), 0.86, 0.6, coarse ? 1024 : 2048, 16);
  const deskLight = spot(0xffb070, 1, bulb.position.clone(), V(-860, 0, 120), 1.0, 0.7, 1024, 5);

  const covers = [cover(renderer, over, 0.015), cover(renderer, deskLight, 0.0093)];
  const still = bakedRoom(renderer, covers);

  // Every light is here from the start: adding one later would mean compiling every material again.
  const matrixGlow = new THREE.PointLight(0xff3320, 0, 420, 2);
  // Whatever is in your hand gets a little plain light from over your shoulder.
  const readingLight = new THREE.DirectionalLight(0xfff4e6, 0);
  readingLight.target = new THREE.Object3D();
  scene.add(matrixGlow, readingLight, readingLight.target);

  // What moves arrives one piece at a time: see `bring`.
  const parked = V(160, 1230, -120);
  const M = {};
  const badgeBoard = new THREE.Group();
  badgeBoard.position.set(...BADGES, BOARD);
  let wearing = null;

  // The monitor steps through the projects that live on a screen.
  const area = host.closest('[data-room]');
  let shots = [];
  let pics = [];
  let pic = 0;
  let held = -1;
  const listShots = () => { shots = [...area.querySelectorAll('[data-shot]')]; held = -1; };
  listShots();
  for (const [on, off] of [['pointerover', 'pointerout'], ['focusin', 'focusout']]) {
    area.addEventListener(on, (e) => { held = shots.indexOf(e.target.closest?.('[data-shot]')); });
    area.addEventListener(off, () => { held = -1; });
  }
  const showPic = (i) => {
    const t = pics[i];
    if (!t?.image?.width) return;
    const face = screen.userData.screen;
    face.material.map = t;
    // Crop to the screen's shape instead of stretching.
    const a = t.image.width / t.image.height / (580 / 330);
    t.repeat.set(a > 1 ? 1 / a : 1, a > 1 ? 1 : a);
    t.offset.set((1 - t.repeat.x) / 2, (1 - t.repeat.y) / 2);
  };

  // How good the picture is depends on the machine: see `pace`.
  let w = 1;
  let h = 1;
  const finish = new Finish(renderer, scene, camera);
  const cast = (l, s) => {
    if (l.shadow.mapSize.x === s) return;
    l.shadow.mapSize.set(s, s);
    l.shadow.map?.dispose();
    l.shadow.map = null;
  };
  /** Upright phones: the text stands below the project instead of beside it. room.css has the same rule. */
  const tall = () => w <= 900 && h >= w;
  /** There the text's background hides the lower part of the room, so that part isn't drawn, unless a badge is held up. */
  const cut = () => (tall() && !inHand ? 0.66 : 1);
  let made = null;
  const size = () => {
    const q = QUALITY[speed.tier];
    if (made !== q) {
      made = q;
      finish.effort(q);
      cast(over, q.shadow);
      cast(deskLight, q.shadow / 2);
      over.shadow.needsUpdate = deskLight.shadow.needsUpdate = renderer.shadowMap.needsUpdate = true;
    }
    // Never more pixels than the screen has, and never more than the machine is good for.
    const r = Math.min(devicePixelRatio, Math.max(0.6, Math.sqrt((q.pixels * 1e6) / (w * h * cut()))) * speed.ease);
    renderer.setPixelRatio(r);
    renderer.setSize(w, h * cut(), false);
    canvas.style.height = `${cut() * 100}%`;
    finish.setSize(canvas.width, canvas.height);
  };

  // Camera: blends between two stops, plus a small lean toward the pointer.
  const pointer = { x: 0, y: 0, inside: false };
  const lean = { x: 0, y: 0 };
  const look = { at: V(0, 0, 0), yaw: 0, pitch: 0, dist: 1, shift: 0, up: 0 };
  let where = 0;
  const pose = (id) => {
    const v = VIEWS[id];
    const wide = !tall();
    const hero = id === 'hero';
    // The part of the screen the text leaves free, as fractions.
    const fw = wide && !hero ? 0.62 : 1;
    const fh = wide ? 1 : hero ? 0.62 : 0.54;
    const tan = Math.tan((camera.fov * Math.PI) / 360);
    const need = (!wide && v.slim) || (v.wide ?? v.r);
    const asp = (w * fw) / (h * fh);
    let dist = Math.max(v.r / tan / fh, need / (tan * (w / h)) / fw);
    const at = v.at.clone();
    if (hero) {
      // Upright, there is room for the arm, the tools and the name, between the menu and the text.
      if (!wide) { at.set(-390, 590, 0); dist = Math.max(540 / tan / Math.max(0.3, 1 - 450 / h), 690 / (tan * (w / h))); } else if (asp < 1.35) { at.set(-430, 540, 0); dist = Math.max(830 / tan / fh / 1.18, 620 / (tan * (w / h))); }
    }
    const [yaw, pitch] = (!wide && v.tall) || [v.yaw, v.pitch];
    return { id, at, yaw, pitch, dist, shift: wide && !hero ? 0.19 : 0, up: wide ? (hero ? clamp((820 - h) / 1600, 0, h < 500 ? 0.16 : 0.11) : 0) : 0.21 };
  };
  let poses = [];
  const fit = () => {
    const r = host.getBoundingClientRect();
    w = Math.max(1, Math.round(r.width));
    h = Math.max(1, Math.round(r.height));
    camera.aspect = w / h;
    size();
    poses = stops.map((s) => pose(s.id));
    if (shown && !running) render(0);
  };

  const ray = new THREE.Raycaster();
  const ndc = new THREE.Vector2();
  const targets = Object.entries(HIT).map(([id, [c, s]]) => { const m = new THREE.Mesh(new THREE.BoxGeometry(...s)); m.position.set(...c); m.userData.id = id; m.updateMatrixWorld(); return m; });
  let hover = null;
  let badge = null;
  const pick = () => {
    ray.setFromCamera(ndc.set(pointer.x, pointer.y), camera);
    const b = wearing && (near === 'hero' || near === 'badges') ? ray.intersectObjects(wearing.list.map((x) => x.pivot), true)[0] : null;
    const things = ray.intersectObjects(targets, false);
    const k = M.koganeee?.g.position ?? parked;
    const d = ray.ray.distanceToPoint(k);
    badge = b?.object.userData.badge ?? null;
    if (d < 120 && (!things[0] || ray.origin?.distanceTo(k) < things[0].distance)) { hover = 'koganeee'; badge = null; } else if (badge && (!things[0] || b.distance < things[0].distance)) hover = 'badges';
    else { hover = things[0]?.object.userData.id ?? null; badge = null; }
  };

  let lightsOn = true;
  let mood = null; // null follows the stop, otherwise a colour the visitor picked
  const colour = new THREE.Color(MOODS.blue);
  const wantColour = new THREE.Color();
  const flyTo = V(0, 0, 0);
  const plane = new THREE.Plane(V(0, 0, 1), -170);
  const hitAt = V(0, 0, 0);
  let warm = 1;
  const seen = { r: -1, g: 0, b: 0, w: 0 };
  let time = 0;
  let near = 'hero';
  let shown = false;
  let running = false;
  let frame = 0;

  // Picking a badge up off its hook.
  let stay = 0; // seconds spent looking at Koganeee
  let choice = null; // what the visitor asked for: apart, together, or nothing yet
  let names = null;
  let inHand = null;
  const grab = { t: 0, turn: 0, flipped: false, yaw: 0, pitch: 0, from: V(0, 0, 0), quat: new THREE.Quaternion() };
  const hold = (id) => {
    if (inHand) letGo();
    const b = wearing?.list.find((x) => x.id === id);
    if (!b) return;
    inHand = b;
    b.held = true;
    b.m.updateWorldMatrix(true, false);
    b.m.getWorldPosition(grab.from);
    b.home = { p: b.m.position.clone(), q: b.m.quaternion.clone() };
    if (b.m.userData.hook) b.m.userData.hook.visible = false;
    scene.attach(b.m);
    grab.t = 0;
    grab.yaw = 0.3;
    grab.pitch = grab.turn = 0;
    grab.flipped = false;
    if (id === 'htn') wearing.play(true);
    if (tall()) size();
    onInspect?.(id);
  };
  const flip = () => { if (inHand?.id !== 'opensauce') return; grab.flipped = !grab.flipped; grab.pitch = 0; if (reduced.matches) grab.turn = grab.flipped ? Math.PI : 0; onFlip?.(grab.flipped); };
  const letGo = () => {
    if (!inHand) return;
    const b = inHand;
    if (b.m.userData.hook) b.m.userData.hook.visible = true;
    b.pivot.attach(b.m);
    b.m.position.copy(b.home.p);
    b.m.quaternion.copy(b.home.q);
    b.m.scale.setScalar(1);
    b.held = false;
    b.v = 1.6;
    b.tv = 2.4;
    inHand = null;
    wearing.play(false);
    if (tall()) size();
    onInspect?.(null);
  };

  // On weak cards only the project you are looking at is drawn in full detail. The maglev's coils never are: they would be
  // more than all the rest together, and look the same.
  const shapes = {};
  let shaped = 'all';
  let lightened = false;
  const lighten = async () => {
    if (lightened) return;
    lightened = true;
    for (const [id, m] of Object.entries(M)) {
      const full = await lighter(m.g);
      if (full) { shapes[id] = full; shaped = null; }
    }
  };

  const tmp = V(0, 0, 0);
  const render = (dt) => {
    time += dt;
    frame++;
    const i = clamp(Math.floor(where), 0, stops.length - 2);
    const f = clamp(where - i, 0, 1);
    const [a, b] = [poses[i], poses[Math.min(i + 1, poses.length - 1)]];
    near = stops[Math.round(clamp(where, 0, stops.length - 1))].id;
    const hero = clamp(1 - where, 0, 1);
    const travel = tmp.subVectors(b.at, a.at).length();
    look.at.lerpVectors(a.at, b.at, f);
    look.yaw = lerp(a.yaw, b.yaw, f);
    look.pitch = lerp(a.pitch, b.pitch, f);
    // Pull back on the way between two close-ups, so you see where you are going.
    const rise = Math.max(0, travel * 0.95 - Math.max(a.dist, b.dist) * 0.35) * (4 * f * (1 - f)) ** 1.2;
    look.dist = Math.exp(lerp(Math.log(a.dist), Math.log(b.dist), f)) + rise;
    look.shift = lerp(a.shift, b.shift, f);
    look.up = lerp(a.up, b.up, f);
    lean.x = damp(lean.x, pointer.inside && !coarse && !reduced.matches ? pointer.x : 0, 3, dt || 1);
    lean.y = damp(lean.y, pointer.inside && !coarse && !reduced.matches ? pointer.y : 0, 3, dt || 1);
    const yaw = look.yaw + lean.x * lerp(0.11, 0.075, hero);
    const pitch = Math.max(0.015, look.pitch - lean.y * lerp(0.07, 0.03, hero));
    camera.position.set(look.at.x + look.dist * Math.sin(yaw) * Math.cos(pitch), look.at.y + look.dist * Math.sin(pitch), look.at.z + look.dist * Math.cos(yaw) * Math.cos(pitch));
    camera.near = Math.max(8, look.dist * 0.06);
    finish.find.material.uniforms.radius.value = clamp(look.dist * 0.018, 5, 46);
    camera.lookAt(look.at);
    if (look.shift || look.up || cut() < 1) camera.setViewOffset(w, h, -look.shift * w, look.up * h, w, h * cut());
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    if (coarse) { /* nothing hovers */ } else if (!pointer.inside) hover = badge = null; else if (frame % 3 === 0) pick();

    // Koganeee follows the pointer across the room, but keeps clear of the arm and parks while you look at something else.
    // It comes apart a moment after you arrive, and goes back together when you leave.
    const kog = M.koganeee ?? { apart: false, open: 0 };
    const there = near === 'koganeee' && M.koganeee && Math.abs(where - Math.round(where)) < 0.22;
    stay = there ? stay + dt : 0;
    const apart = there && (choice ?? stay > 1.4);
    if (!there) choice = null;
    if (apart !== kog.apart) { kog.apart = apart; onApart?.(apart); }
    const loose = 1 - kog.open;
    if (near === 'hero' || near === 'koganeee') {
      flyTo.copy(nest);
      flyTo.y += 36 * kog.open;
      if (near === 'koganeee') flyTo.x += 0; else if (reduced.matches) flyTo.set(...(tall() ? [120, 450, 160] : [680, 690, 60])); else if (!pointer.inside) { if (tall()) flyTo.set(110 + 70 * Math.sin(time * 0.33), 450 + 40 * Math.sin(time * 0.51), 160); else flyTo.set(690 + 90 * Math.sin(time * 0.33), 690 + 70 * Math.sin(time * 0.51), 60); }
      if (pointer.inside) {
        ray.setFromCamera(ndc.set(pointer.x, pointer.y), camera);
        if (ray.ray.intersectPlane(plane, hitAt)) {
          if (near === 'hero') {
            flyTo.set(clamp(hitAt.x, -1150, 1300), clamp(hitAt.y, 330, 1120), 190);
            const over2 = 1 - smooth((Math.abs(flyTo.x + 640) - 190) / 230);
            flyTo.y = Math.max(flyTo.y, lerp(330, 960, over2));
          } else flyTo.set(nest.x + clamp(hitAt.x - nest.x, -170, 170) * loose, nest.y + clamp(hitAt.y - nest.y, -70, 110) * loose, nest.z);
        }
      }
    } else flyTo.copy(parked);
    const ctx = { focus: false, hero: near === 'hero', pointer };
    M.maglev?.detail(near === 'maglev'); // every turn of wire, but only from close by
    const close = quick() ? near : 'all';
    if (close !== shaped) { shaped = close; for (const [id, full] of Object.entries(shapes)) full(close === 'all' || (close === id && id !== 'maglev')); }
    for (const [id, m] of Object.entries(M)) {
      if (id === 'koganeee') { m.update(dt, time, flyTo); m.g.updateMatrixWorld(); continue; }
      ctx.focus = near === id;
      // Skip the small things while they are out of sight.
      if (near !== 'hero' && !ctx.focus && where % 1 === 0 && dt && !['dum-e', 'gift-of-time'].includes(id)) continue;
      m.update(dt, time, ctx);
    }
    wearing?.update(dt, time, { near: near === 'badges' || !!inHand, hot: badge ?? (inHand && inHand.id) });
    names?.(near === 'koganeee' ? smooth((kog.open - 0.72) / 0.25) : 0);
    p2s.userData.update(reduced.matches ? 0 : time);
    if (pics.length) showPic(held >= 0 ? held : reduced.matches ? 0 : Math.floor((pic += dt / 4.5) % pics.length));

    if (inHand) {
      grab.t = Math.min(1, grab.t + (dt || 1) / 0.55);
      const k = smooth(grab.t);
      const rect = inHand.id === 'htn' ? 205 : 135;
      const tan = Math.tan((camera.fov * Math.PI) / 360);
      // Narrow screens go by the width instead, so nothing hangs off the side.
      const d = Math.max(rect / 2 / tan / (tall() ? 0.5 : 0.74), inHand.id === 'opensauce' && tall() ? (76 * h) / (tan * w) : 0);
      const m = inHand.m;
      tmp.set(0, 0, -d).applyMatrix4(camera.matrixWorld);
      // Undo the sideways offset so the badge sits where the scene is centred.
      const right = V(1, 0, 0).applyQuaternion(camera.quaternion);
      m.position.lerpVectors(grab.from, tmp.addScaledVector(right, 0), k);
      grab.turn = damp(grab.turn, grab.flipped ? Math.PI : 0, 6, dt || 1);
      grab.quat.setFromEuler(new THREE.Euler(grab.pitch, grab.yaw + grab.turn, 0));
      m.quaternion.slerpQuaternions(new THREE.Quaternion(), camera.quaternion.clone().multiply(grab.quat), k);
      if (!grab.drag) { grab.yaw = damp(grab.yaw, Math.sin(time * 0.8) * 0.22, 1.5, dt || 1); grab.pitch = damp(grab.pitch, 0, 1.5, dt || 1); }
    }

    // Lighting
    readingLight.intensity = damp(readingLight.intensity, inHand ? (tall() ? 1.8 : 0.5) : 0, 7, dt || 1);
    if (inHand) { readingLight.position.copy(camera.position).add(V(-120, 260, 60)); readingLight.target.position.copy(inHand.m.position); }
    warm = damp(warm, lightsOn ? 1 : 0, 7, dt || 1);
    wantColour.setHex(MOODS[mood ?? TINT[near] ?? 'blue']);
    colour.lerp(wantColour, dt ? 1 - Math.exp(-2.4 * dt) : 1);
    still.mix.lamp.value = warm;
    still.mix.room.value = lerp(0.62, 1, warm);
    still.mix.strip.value.copy(colour).multiplyScalar(lerp(1.5, 1, warm));
    over.intensity = OVER * still.mix.room.value;
    deskLight.intensity = LAMPLIGHT * warm;
    bulb.material.color.setRGB(9, 4.6, 1.7).multiplyScalar(0.02 + warm);
    bar.material.color.copy(colour).multiplyScalar(9);
    // Reflections are only redrawn when the light has changed enough to notice.
    const change = Math.abs(colour.r - seen.r) + Math.abs(colour.g - seen.g) + Math.abs(colour.b - seen.b) + Math.abs(warm - seen.w);
    if (change > 0.05 || (change > 0.002 && dt === 0)) { Object.assign(seen, { r: colour.r, g: colour.g, b: colour.b, w: warm }); still.reflect(); }
    const open = lerp(OPEN[a.id], OPEN[b.id], f);
    finish.look.exposure.value = open;
    const { lens } = finish;
    // Koganeee can hover anywhere in front of the wall, and a badge in the hand is far closer than its board.
    const k = near === 'koganeee' && M.koganeee ? camera.position.distanceTo(M.koganeee.g.position) : near === 'bawlie' && M.bawlie ? lerp(look.dist, camera.position.distanceTo(tmp.copy(M.bawlie.at).add(M.bawlie.g.position)), 0.7) : look.dist;
    lens.focus.value = inHand ? lerp(look.dist, camera.position.distanceTo(inHand.m.position), smooth(grab.t)) : k;
    lens.open.value = clamp(900 / lens.focus.value, 0.25, 1.7) * (inHand ? 0.7 : near === 'ar-debugger' ? 0.45 : 1);
    // Shadows are soft and their owners slow, so every second to fourth frame is enough. The two lamps take turns.
    const turns = coarse ? 4 : speed.tier ? 2 : 3;
    const turn = frame % turns;
    over.shadow.needsUpdate = !dt || turn === 0;
    deskLight.shadow.needsUpdate = !dt || turn === turns >> 1;
    renderer.shadowMap.needsUpdate = over.shadow.needsUpdate || deskLight.shadow.needsUpdate;
    const fresh = [over, deskLight].map((l) => l.shadow.needsUpdate);
    finish.render(dt);
    if (quick()) {
      covers.forEach((c, i) => { if (fresh[i]) c.update(); });
      if (!dt) finish.render(0); // a still picture can't wait for the next one to show them
    }
  };

  // Input. The page still scrolls: only a held badge captures drags.
  const track = (e) => { const r = canvas.getBoundingClientRect(); pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1; pointer.y = 1 - ((e.clientY - r.top) / r.height) * 2; };
  let was = null;
  area.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    track(e);
    pointer.inside = e.pointerType === 'mouse' && e.clientY <= r.bottom && e.clientY >= r.top;
    if (grab.drag) { grab.yaw += (e.clientX - grab.drag.x) * 0.009; grab.pitch = clamp(grab.pitch + (e.clientY - grab.drag.y) * 0.009, -1.2, 1.2); grab.drag = { x: e.clientX, y: e.clientY, moved: grab.drag.moved + 1 }; return; }
    if (badge && badge !== was && !inHand) wearing?.push(badge, clamp(e.movementX * 0.06, -2.2, 2.2) || 0.8);
    was = badge;
    const link = e.target.closest?.('a, button, .panel');
    canvas.style.cursor = hover || inHand ? 'pointer' : '';
    onHover?.(link || inHand ? null : hover, e.clientX - r.left, e.clientY - r.top);
  });
  area.addEventListener('pointerleave', () => { pointer.inside = false; hover = badge = null; onHover?.(null); });
  canvas.addEventListener('pointerdown', (e) => { if (inHand) { grab.drag = { x: e.clientX, y: e.clientY, moved: 0 }; canvas.setPointerCapture(e.pointerId); } });
  const up = () => { setTimeout(() => { grab.drag = null; }); };
  canvas.addEventListener('pointerup', up);
  canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('click', (e) => {
    track(e);
    pick();
    if (inHand) {
      if (grab.drag?.moved > 3) return;
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObject(inHand.m, true)[0];
      if (!hit) { letGo(); return; }
      if (inHand.id === 'htn') wearing.steer(wearing.pad(inHand.m.worldToLocal(hit.point.clone())));
      return;
    }
    if (hover === 'lamp') { lightsOn = !lightsOn; return; }
    if (hover === 'badges') { if (near === 'badges' && ['opensauce', 'nasa', 'htn'].includes(badge)) hold(badge); else if (near !== 'badges') onPick('badges'); else wearing.push(badge, 2.4); return; }
    if (hover) { if (near === 'koganeee' && hover === near) stage.takeApart(); else if (near === hover) M[hover]?.poke?.(); else onPick(hover); }
  });
  addEventListener('keydown', (e) => {
    if (!inHand) return;
    if (e.key === 'Escape') { letGo(); return; }
    if (e.key === 'f' && !e.ctrlKey && !e.metaKey) { flip(); return; }
    const d = wearing.keys[e.key];
    if (d && inHand.id === 'htn') { e.preventDefault(); wearing.steer(d); }
  });

  let prev = 0;
  let raf = 0;
  const tick = (now) => {
    if (!running) return;
    raf = requestAnimationFrame(tick);
    alive = now;
    if (busy || !speed.due(now)) return;
    const ms = Math.max(0, now - prev); // the first frame can be stamped earlier than start()
    prev = now;
    speed.begin(ms);
    render(Math.min(ms / 1000, 0.05));
    speed.end();
  };
  let alive = 0;

  const stage = {
    /** True once the last picture has arrived. */
    complete: false,
    canvas, host, camera, scene, renderer, M, get wearing() { return wearing; }, hold, letGo, flip, VIEWS,
    get near() { return near; },
    get held() { return inHand?.id ?? null; },
    get flipped() { return grab.flipped; },
    get tier() { return speed.tier; },
    speed, finish, marks, covers,
    setTier(v) { speed.pin(v); },
    takeApart(v = !M.koganeee?.apart) { choice = v; if (reduced.matches) { stay = 9; render(0); } },
    /** Another role's page has the same projects in a different order. */
    setStops(list) { stops = list; listShots(); poses = stops.map((x) => pose(x.id)); },
    /** Position along the stops: 0 is the whole bench, 1 the first project, and so on. */
    go(v) { if (inHand && Math.abs(v - where) > 0.02 && stops[Math.round(v)]?.id !== 'badges') letGo(); where = v; },
    setMood(m) { mood = m; },
    get lamp() { return lightsOn; },
    setLamp(v) { lightsOn = v; },
    pointer, render,
    /** Safe to call again: if the browser dropped our frames while the page was hidden, this picks them up. */
    start() { const t = performance.now(); if (running && t - alive < 3000) return; cancelAnimationFrame(raf); running = true; alive = prev = t; raf = requestAnimationFrame(tick); },
    stop() { running = false; cancelAnimationFrame(raf); },
  };
  /** Compiles what is new in the background, for the picture it will be drawn into, so that no frame has to wait for it. */
  const warmUp = (what, target = finish.color) => {
    if (what.isObject3D) effort(what, quick());
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(target);
    const done = what.isMaterial ? renderer.compileAsync(new THREE.Mesh(plate, what), camera) : renderer.compileAsync(what, camera, scene);
    renderer.setRenderTarget(was);
    return done.catch(() => {});
  };
  const plate = new THREE.PlaneGeometry(2, 2).deleteAttribute('normal'); // as in every full-screen pass
  const nextFrame = () => new Promise((r) => { setTimeout(r); });
  /** Hands shapes and pictures to the graphics card before they are needed, by drawing `what` once at the size of a stamp, from
   *  where everything can be seen. Otherwise the first picture has to wait for all of it, and later ones for what comes into view. */
  const stamp = new THREE.WebGLRenderTarget(8, 8, { type: THREE.HalfFloatType });
  const afar = new THREE.PerspectiveCamera(70, 1, 10, 3e4);
  afar.position.set(0, 1500, 9000);
  const handOver = (what) => {
    const hidden = [];
    const show = (o, v) => { if (o.visible !== v) { o.visible = v; hidden.push([o, !v]); } };
    for (const o of scene.children) if (o !== what && !o.isLight) show(o, false);
    what.traverse((o) => { show(o, true); });
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(stamp);
    renderer.render(scene, afar);
    renderer.setRenderTarget(was);
    for (const [o, v] of hidden) o.visible = v;
  };
  const upload = (what) => what.traverse((o) => {
    for (const m of [o.material ?? []].flat()) for (const t of Object.values(m)) if (t?.isTexture) {
      if (t.ready) t.ready.then(() => renderer.initTexture(t), () => {}); else if (t.image) renderer.initTexture(t);
    }
  });
  /** Adds a project to the room as soon as it is there. Only building it has to wait its turn: the shaders of all are prepared at once. */
  const adding = [];
  const add = (id, group, then) => {
    upload(group);
    adding.push(warmUp(group).then(() => { scene.add(group); then(); if (!shown) handOver(group); if (shown && !running) render(0); }).catch((err) => console.error(`Could not add ${id}`, err)));
    return nextFrame();
  };
  const bring = async (id, make) => {
    try {
      const m = await make();
      touch(fuse(m.g), PRINTED.includes(id), ON_FLOOR.includes(id));
      await add(id, m.g, () => {
        M[id] = m;
        if (id === 'koganeee') names = callouts(host, { get size() { return { w, h }; }, project(v) { const p = v.project(camera); return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h * cut() }; } }, m.labels, () => (tall() ? [0.02, 0.98] : [0.425, 0.975]));
      });
    } catch (err) { console.error(`Could not set up ${id}`, err); }
  };

  host.append(canvas);
  new ResizeObserver(fit).observe(host);
  fit();
  // While the files are on their way, the graphics card prepares the shaders that most of the room will use.
  scene.environment = still.environment;
  // First the two small ones that the light maps have to pass through before anything else can happen.
  const early = [...still.passes.map((m) => warmUp(m)), warmUp(samples(still.kinds())), warmUp(scene), ...[...finish.passes(coarse), ...cover.passes.map((m) => [m])].map(([m, to]) => warmUp(m, to))];
  mark('started');
  const room = still.ready.then((model) => { mark('room'); scene.add(model); still.reflect(); upload(model); return warmUp(model).then(() => handOver(model)); });
  const rest = (async () => {
    await bring('dum-e', () => arm);
    await bring('koganeee', () => kog);
    await bring('maglev', () => make.maglev(V(40, 0, 190)));
    await bring('fpga-fluid', () => make.fluid(V(300, 0, 335), matrixGlow));
    await bring('ar-debugger', () => make.debuggerBench(V(505, 0, 330), V(340, 0, 60)));
    await bring('gift-of-time', () => make.clock());
    await bring('flight-controller', () => make.controller(V(-240, 0, 300)));
    await bring('boxing-sim', () => make.boxing(V(830, 104, 250)));
    const worn = make.badges(badgeBoard);
    await add('badges', touch(fuse(badgeBoard)), () => { wearing = worn; });
    adding.push(Promise.all(worn.ready));
    await bring('sumobot', () => make.sumo());
    await bring('bawlie', async () => { const m = await make.bawlie(); m.g.position.set(SAND.x, FLOOR + SAND.fill, SAND.z); return m; });
    mark('built');
    await Promise.all(adding);
  })();
  await Promise.all([room, ...early]);
  mark('shaders');
  // The still picture gives way when the bench is complete, or after a moment at most: the last things can join a running room.
  await Promise.race([rest, new Promise((r) => { setTimeout(r, 1200); })]);
  shown = true;
  render(0);
  mark('shown');
  onReady?.(stage);
  // From here on the room only gets better. All of that downloads at once.
  const finest = [speed.tier > 1 && !coarse ? 'fine' : '', quick()];
  ahead([...still.finer(...finest), ...wanted()]);
  await rest;
  mark('complete');
  // The larger pictures can hold a phone up for a moment. That says nothing about how it does afterwards.
  if (coarse) setTimeout(() => speed.watch(), 5000); else speed.watch();
  const photos = Promise.all([...area.querySelectorAll('[data-shot]')].map((el) => picture(el.dataset.shot).ready.catch(() => null))).then((all) => { pics = all; });
  if (quick()) await lighten().catch((e) => console.warn('The shapes stay as they are', e));
  await Promise.all([still.refine(...finest).catch(() => {}), sharpen(renderer), photos]);
  mark('fine');
  stage.complete = true;
  if (coarse) speed.watch();
  if (!running) render(0);
  return stage;
}
