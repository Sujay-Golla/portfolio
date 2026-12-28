import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

import { beat } from './beat.js';
import { bytes } from './files.js';
import { picture } from './pictures.js';
import { asset, clamp, damp, deg, lerp, rad, reduced, smooth } from './math.js';
export { asset, clamp, damp, deg, lerp, rad, reduced, smooth };

// CAD files are Z-up in millimetres. The exporter writes them Y-up, so points
// read off the CAD go through this once and nowhere else.
export const cad = (x, y, z) => new THREE.Vector3(x, z, -y);

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
// Circuit parts keep the colours of their KiCad models. These ones are bare metal.
const BARE = ['b9b9b9', 'cccccc', 'dbbc7e', 'ffcf80', 'cad1ee', 'a0a0a0'];
const paints = {};
const painted = (hex, group) => paints[group + hex] ??= hex === '969696' ? plastic(0x1d1e21, 0.45) : BARE.includes(hex) || (group === 'ics' && hex === 'd2d1c7') ? metal(new THREE.Color(`#${hex}`), 0.36) : plastic(new THREE.Color(`#${hex}`), 0.5);

/** Loads a model and returns its meshes grouped by the `group__material` node names. */
export async function loadParts(name, materials) {
  const { scene } = await loader.parseAsync(await bytes(`models/${name}.glb`), '');
  const groups = {};
  for (const node of [...scene.children]) {
    const [group, mat] = node.name.split('__');
    const key = mat?.replace(/_\d+$/, '');
    node.traverse((o) => {
      if (!o.isMesh) return;
      o.material = materials[key] ?? (/^c[0-9a-f]{6}$/.test(key) ? painted(key.slice(1), group) : materials.default);
      o.castShadow = o.receiveShadow = true;
    });
    (groups[group] ??= new THREE.Group()).add(node);
  }
  return groups;
}

export const plastic = (color, roughness = 0.55) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });
export const metal = (color, roughness = 0.35) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.85 });

/** The top of the flight controller as it was made: copper, solder mask, pads and lettering drawn from its Gerber files. */
export async function boardFace(large = true) {
  const [map, m] = await Promise.all(['top', 'top-m'].map((n) => picture(`pcb/small/${n}.webp`, { srgb: n === 'top', later: large && `pcb/${n}.webp` }).ready));
  const face = new THREE.Mesh(new THREE.PlaneGeometry(66.05, 71.05).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map, roughnessMap: m, metalnessMap: m, metalness: 1, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
  face.position.y = 1.63;
  face.receiveShadow = true;
  return face;
}

/** Wraps `content` so that rotating the returned group turns it about `pivot`. */
export function joint(pivot, parent, parentPivot = new THREE.Vector3()) {
  const g = new THREE.Group();
  g.userData.live = true;
  g.position.copy(pivot).sub(parentPivot);
  parent.add(g);
  g.hold = (...parts) => {
    for (const p of parts) {
      if (!p) continue;
      p.position.sub(pivot);
      g.add(p);
    }
    return g;
  };
  return g;
}

// Softboxes in a dark room, baked into an environment map once per renderer.
function studio(renderer) {
  const s = new THREE.Scene();
  const panel = (w, h, power, pos) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(power, power, power), side: THREE.DoubleSide }));
    m.position.set(...pos);
    m.lookAt(0, 0, 0);
    s.add(m);
  };
  s.add(new THREE.Mesh(new THREE.SphereGeometry(20, 24, 16), new THREE.MeshBasicMaterial({ color: 0x3a3d44, side: THREE.BackSide })));
  panel(10, 10, 5, [0, 12, 2]);
  panel(4, 12, 6, [-12, 4, 5]);
  panel(3, 10, 3, [12, 3, -4]);
  panel(30, 30, 0.35, [0, -10, 0]);
  const pm = new THREE.PMREMGenerator(renderer);
  const rt = pm.fromScene(s, 0.03);
  pm.dispose();
  return rt.texture;
}

export function createStage(host, opts) {
  const canvas = document.createElement('canvas');
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
  renderer.shadowMap.enabled = true;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = opts.exposure ?? 0.92;
  host.append(canvas);

  const scene = new THREE.Scene();
  scene.environment = studio(renderer);
  scene.environmentIntensity = opts.env ?? 0.62;
  const camera = new THREE.PerspectiveCamera(opts.fov ?? 26, 1, opts.size * 0.05, opts.size * 20);

  const key = new THREE.DirectionalLight(0xffffff, opts.key ?? 2.5);
  const L = opts.size;
  key.position.set(-L * 0.7, L * 1.7, L * 1.1);
  key.castShadow = true;
  key.shadow.mapSize.set(2048, 2048);
  Object.assign(key.shadow.camera, { left: -L, right: L, top: L, bottom: -L, near: L * 0.1, far: L * 5 });
  key.shadow.radius = 5;
  key.shadow.normalBias = L * 0.0012;
  scene.add(key, key.target);
  // A light in the project's own colour, from behind on the right.
  const band = getComputedStyle(host).getPropertyValue('--band').trim();
  if (band) {
    const rim = new THREE.DirectionalLight(new THREE.Color(band), opts.rim ?? 2.6);
    rim.position.set(L * 1.5, L * 0.7, -L * 1.1);
    const fill = new THREE.DirectionalLight(new THREE.Color(band), 0.5);
    fill.position.set(L, -L * 0.4, L);
    scene.add(rim, fill);
  }

  if (opts.floor !== undefined) {
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(L * 8, L * 8), new THREE.ShadowMaterial({ opacity: opts.floorShade ?? 0.2 }));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = opts.floor;
    floor.receiveShadow = true;
    scene.add(floor);
  }

  // Camera on a sphere around `target`, dragged with inertia.
  const view = { yaw: 0, pitch: 0.2, dist: L * 3, ...opts.view, target: opts.view?.target ?? new THREE.Vector3() };
  const cur = { yaw: view.yaw, pitch: view.pitch, dist: view.dist, target: view.target.clone() };
  const home = { yaw: view.yaw, pitch: view.pitch };
  const prevHome = { ...home };
  const pointer = { x: 0, y: 0, inside: false, dragging: false, moved: 0 };
  let last = null;
  let spin = 0;
  const at = (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = -(((e.clientY - r.top) / r.height) * 2 - 1);
  };
  const area = opts.pointerArea ?? host;
  area.addEventListener('pointermove', (e) => {
    at(e);
    pointer.inside = e.pointerType !== 'touch' || pointer.dragging;
    if (!last) return;
    const dx = e.clientX - last.x;
    const dy = e.clientY - last.y;
    last = { x: e.clientX, y: e.clientY };
    pointer.moved += Math.abs(dx) + Math.abs(dy);
    spin = -dx * 0.006;
    view.yaw += spin;
    if (e.pointerType !== 'touch') view.pitch = clamp(view.pitch + dy * 0.004, opts.minPitch ?? -0.1, opts.maxPitch ?? 1.3);
  });
  area.addEventListener('pointerleave', () => { pointer.inside = false; });
  canvas.addEventListener('pointerdown', (e) => {
    at(e);
    last = { x: e.clientX, y: e.clientY };
    pointer.dragging = true;
    pointer.moved = 0;
    canvas.setPointerCapture(e.pointerId);
  });
  const release = () => { last = null; pointer.dragging = false; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointercancel', release);

  let w = 1;
  let h = 1;
  const fit = () => {
    const r = host.getBoundingClientRect();
    w = Math.max(1, Math.round(r.width));
    h = Math.max(1, Math.round(r.height));
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2, Math.sqrt((matchMedia('(pointer: coarse)').matches ? 1.8e6 : 3.7e6) / (w * h))));
    renderer.setSize(w, h, false);
    // On a cover the canvas runs on behind the text at the bottom. Compose for the part above it.
    const foot = host.parentElement?.classList.contains('cover-in') ? host.parentElement.querySelector('.cover-foot') : null;
    const clear = foot ? Math.max(1, h - Math.max(0, r.bottom - foot.getBoundingClientRect().top)) : h;
    camera.aspect = w / clear;
    const f = opts.frame?.(w, clear) ?? {};
    stage.zoom = f.zoom ?? 1;
    const [sx, sy] = f.shift ?? [0, 0];
    if (sx || sy || clear !== h) camera.setViewOffset(w, clear, -sx * w, sy * clear, w, h);
    else camera.clearViewOffset();
    camera.updateProjectionMatrix();
    if (!running) stage.render(0);
  };

  const updates = [];
  let running = false;
  let raf = 0;
  let prev = 0;
  let alive = 0;
  const rhythm = beat();
  let time = 0;

  const place = (dt) => {
    // A scene can move its resting view; carry the viewer's own drag along with it.
    for (const k of ['yaw', 'pitch']) { view[k] += home[k] - prevHome[k]; prevHome[k] = home[k]; }
    if (!pointer.dragging) {
      view.yaw += spin;
      spin *= Math.exp(-4 * dt);
      if (Math.abs(spin) < 1e-5) spin = 0;
      if (opts.settle !== false && !spin) {
        view.yaw = damp(view.yaw, home.yaw, 0.5, dt);
        view.pitch = damp(view.pitch, home.pitch, 0.5, dt);
      }
    }
    for (const k of ['yaw', 'pitch', 'dist']) cur[k] = dt ? damp(cur[k], view[k], 9, dt) : view[k];
    cur.target.lerp(view.target, dt ? 1 - Math.exp(-6 * dt) : 1);
    const d = cur.dist * stage.zoom;
    camera.position.set(
      cur.target.x + d * Math.sin(cur.yaw) * Math.cos(cur.pitch),
      cur.target.y + d * Math.sin(cur.pitch),
      cur.target.z + d * Math.cos(cur.yaw) * Math.cos(cur.pitch),
    );
    camera.lookAt(cur.target);
    camera.updateMatrixWorld();
  };

  const stage = {
    THREE, scene, camera, renderer, canvas, host, view, home, pointer, key, zoom: 1,
    get size() { return { w, h }; },
    onUpdate: (fn) => updates.push(fn),
    /** Advance by dt seconds and draw one frame. */
    render(dt) {
      time += dt;
      place(dt);
      for (const fn of updates) fn(dt, time);
      renderer.render(scene, camera);
    },
    start() {
      if (running && performance.now() - alive < 600) return; // otherwise the browser dropped our frames
      cancelAnimationFrame(raf);
      running = true;
      prev = alive = performance.now();
      const tick = (now) => {
        if (!running) return;
        raf = requestAnimationFrame(tick);
        alive = now;
        if (!rhythm.due(now)) return;
        stage.render(Math.max(0, Math.min((now - prev) / 1000, 0.05)));
        prev = now;
      };
      raf = requestAnimationFrame(tick);
    },
    stop() { running = false; cancelAnimationFrame(raf); },
    ray() {
      const r = new THREE.Raycaster();
      r.setFromCamera(new THREE.Vector2(pointer.x, pointer.y), camera);
      return r;
    },
    /** World point -> CSS pixels inside the host. */
    project(v) {
      const p = v.clone().project(camera);
      return { x: ((p.x + 1) / 2) * w, y: ((1 - p.y) / 2) * h };
    },
  };
  new ResizeObserver(fit).observe(host);
  fit();
  return stage;
}

/** Finds a scene's HTML controls by their data-c name. */
export const controls = (host) => {
  const root = host.closest('[data-scene-root]') ?? host;
  return { root, get: (n) => root.querySelector(`[data-c="${n}"]`), all: (n) => [...root.querySelectorAll(`[data-c="${n}"]`)] };
};

/** How far the page has scrolled through the tall section around a sticky scene, 0 to 1. Null when there is none. */
export function scrolled(host) {
  const section = host.closest('[data-scroll-open]');
  if (!section) return null;
  return () => {
    const r = section.getBoundingClientRect();
    return clamp((-r.top / Math.max(1, r.height - innerHeight) - 0.12) / 0.62, 0, 1);
  };
}

/** Follows which [data-step] of a walk is nearest the middle of the screen. */
export function walk(host) {
  const steps = [...(host.closest('.walk')?.querySelectorAll('[data-step]') ?? [])];
  return () => {
    const mid = innerHeight * (innerWidth > 900 ? 0.5 : 0.8);
    let best = 0;
    let near = Infinity;
    steps.forEach((el, i) => {
      const r = el.getBoundingClientRect();
      const d = Math.abs((r.top + r.bottom) / 2 - mid);
      if (d < near) { near = d; best = i; }
    });
    return steps[best]?.dataset.step;
  };
}

/** Names with leader lines. Each item is { text, left, dy, at() } and `columns` gives the two text columns as fractions of the width. */
export function callouts(host, stage, items, columns) {
  const box = document.createElement('div');
  box.className = 'calls';
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  box.append(svg);
  const made = items.map((it) => {
    const span = document.createElement('span');
    span.textContent = it.text;
    const line = document.createElementNS(svg.namespaceURI, 'path');
    const dot = document.createElementNS(svg.namespaceURI, 'circle');
    dot.setAttribute('r', 3);
    svg.append(line, dot);
    box.append(span);
    return { ...it, span, line, dot };
  });
  host.append(box);
  return (show) => {
    box.style.opacity = show;
    if (show < 0.01) return;
    const { w, h } = stage.size;
    const [l, r] = columns(w, h);
    for (const left of [true, false]) {
      const side = made.filter((m) => !!m.left === left).map((m) => ({ m, p: stage.project(m.at()) })).sort((a, b) => a.p.y - b.p.y);
      let last = -Infinity;
      for (const { m, p } of side) {
        const y = Math.max(p.y + (m.dy ?? 0), last + 28);
        last = y;
        const x = left ? l * w : r * w;
        const wide = m.span.offsetWidth;
        m.span.style.transform = `translate(${left ? x : x - wide}px, ${y}px) translateY(-50%)`;
        const from = left ? x + wide + 8 : x - wide - 8;
        const bend = left ? Math.min(from + 24, p.x) : Math.max(from - 24, p.x);
        m.line.setAttribute('d', `M${from} ${y}H${bend}L${p.x} ${p.y}`);
        m.dot.setAttribute('cx', p.x);
        m.dot.setAttribute('cy', p.y);
      }
    }
  };
}
