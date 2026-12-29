// The numbers behind the picture, for checking how the room runs on a machine. Shift+P shows and hides them. With `?numbers` in
// the address, the room also stops for a moment and times each of its parts, which works where a browser won't time the card.
import * as THREE from 'three';

const STEPS = ['3D scene', 'Contact shadows', 'Lens blur', 'Glow', 'Final picture'];

export function stats(stage) {
  const { renderer, speed, finish, marks } = stage;
  const gl = renderer.getContext();
  const clock = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const box = document.createElement('pre');
  box.className = 'numbers';
  document.body.append(box);

  // One step is timed per picture, in turn, because the card can only run one clock at a time.
  const cost = {};
  let asked = [];
  let turn = 0;
  let frames = 0;
  let cpu = 0;
  let since = performance.now();
  let begun = 0;
  let last = 0;
  let gaps = []; // between pictures, for the last ten seconds
  const ask = (name, draw) => {
    if (!clock || STEPS[turn % STEPS.length] !== name || asked.length > 8) { draw(); return; }
    const q = gl.createQuery();
    gl.beginQuery(clock.TIME_ELAPSED_EXT, q);
    draw();
    gl.endQuery(clock.TIME_ELAPSED_EXT);
    asked.push([name, q]);
  };
  const collect = () => {
    const broken = clock && gl.getParameter(clock.GPU_DISJOINT_EXT);
    asked = asked.filter(([name, q]) => {
      if (!broken && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return true;
      if (!broken) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; cost[name] = cost[name] === undefined ? ms : cost[name] + (ms - cost[name]) * 0.2; }
      gl.deleteQuery(q);
      return false;
    });
  };
  let dropped = 0;
  try { dropped = sessionStorage.getItem('dropped') ?? 0; } catch { /* private window */ }
  const line = (a, b) => `${a.padEnd(20)}${b}`;
  let found = [];
  const show = () => {
    const now = performance.now();
    const rate = (frames * 1000) / (now - since);
    const files = performance.getEntriesByType('resource');
    const size = files.reduce((n, f) => n + (f.encodedBodySize || 0), 0) / 1e6;
    gaps = gaps.filter(([t]) => now - t < 1e4);
    const total = STEPS.reduce((n, s) => n + (cost[s] ?? 0), 0);
    box.textContent = [
      speed.name.replace(/^ANGLE \((.*)\)$/, '$1'),
      line('Level', `${speed.tier} of 3, ${renderer.domElement.width} x ${renderer.domElement.height}`),
      line('Pictures', `${rate.toFixed(0)} a second (screen ${speed.screen.toFixed(0)} Hz)`),
      line('Longest wait', `${Math.max(0, ...gaps.map(([, ms]) => ms)).toFixed(0)} ms in the last 10 s`),
      line('Processor', `${(cpu / Math.max(1, frames)).toFixed(1)} ms a picture`),
      clock ? line('Graphics card', `${total.toFixed(2)} ms a picture, ${((total * rate) / 10).toFixed(0)}% busy`) : 'This browser does not time the graphics card',
      ...(clock ? STEPS.filter((s) => cost[s] !== undefined).map((s) => line(`  ${s}`, `${cost[s].toFixed(2)} ms`)) : []),
      line('Drawn', `${(renderer.info.render.triangles / 1000).toFixed(0)}k triangles, ${renderer.info.render.calls} calls`),
      ...(+dropped ? [line('Started afresh', `${dropped} times`)] : []),
      ...found,
      line('Files', `${files.length}, ${size.toFixed(1)} MB`),
      ...(found.length ? [line('  shown, all in', `${((marks.shown ?? 0) / 1000).toFixed(1)} s, ${((marks.fine ?? 0) / 1000).toFixed(1)} s`)] : Object.entries(marks).map(([k, v]) => line(`  ${k}`, `${(v / 1000).toFixed(2)} s`))),
    ].join('\n');
    frames = cpu = 0;
    since = now;
  };

  const { begin, end } = speed;
  renderer.info.autoReset = false;
  speed.begin = () => { begun = performance.now(); if (last) gaps.push([begun, begun - last]); last = begun; renderer.info.reset(); };
  speed.end = () => { frames++; cpu += performance.now() - begun; turn++; collect(); };
  finish.meter = ask;
  const timer = setInterval(show, 500);
  show();
  const hide = () => {
    clearInterval(timer);
    box.remove();
    finish.meter = null;
    renderer.info.autoReset = true;
    for (const [, q] of asked) gl.deleteQuery(q);
    Object.assign(speed, { begin, end });
  };
  hide.test = async () => {
    found = ['Testing, please wait ...'];
    while (!stage.complete) await pause(300);
    found = await test(stage, line);
    last = 0;
    gaps = [];
    show();
  };
  return hide;
}

const pause = (ms) => new Promise((r) => { setTimeout(r, ms); });

/** Times the parts of a picture one by one, by drawing each and waiting until it is there. */
async function test(stage, line) {
  const { renderer, scene, camera, finish, covers, start, M } = stage;
  const gl = renderer.getContext();
  const lines = [];
  await pause(1500); // what is still on its way to the card
  stage.stop();
  stage.start = () => {}; // the page keeps asking for it
  await pause(400);

  // The page by itself, without the room
  let n = 0;
  let on = true;
  const count = () => { if (on) { n++; requestAnimationFrame(count); } };
  requestAnimationFrame(count);
  await pause(800);
  on = false;
  lines.push(line('Page alone', `${(n / 0.8).toFixed(0)} a second`));

  const spot = new Uint16Array(4);
  const bytes = new Uint8Array(4);
  const wait = (target) => {
    if (target) renderer.readRenderTargetPixels(target, 0, 0, 1, 1, spot);
    else { renderer.setRenderTarget(null); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes); }
  };
  /** The middle one of three goes, in milliseconds, after one that doesn't count. */
  const time = async (work, target, goes = 3) => {
    const took = [];
    for (let i = 0; i <= goes; i++) {
      const from = performance.now();
      work();
      wait(target);
      took.push(performance.now() - from);
      await pause(5);
    }
    return took.slice(1).sort((a, b) => a - b)[goes >> 1];
  };
  const { shadowMap } = renderer;
  const lamps = [];
  scene.traverse((o) => { if (o.isSpotLight && o.castShadow) lamps.push(o); });
  const shadows = (v) => { shadowMap.needsUpdate = v; for (const l of lamps) l.shadow.needsUpdate = v; };
  const draw = (target, fresh = false) => { shadows(fresh); renderer.setRenderTarget(target); renderer.clear(); renderer.render(scene, camera); };
  const say = (name, ms) => lines.push(line(name, `${ms.toFixed(1)} ms`));
  const { color } = finish;
  /** The same kind of picture as the room is drawn into, but with fewer readings or pixels. */
  const like = (k, samples) => new THREE.WebGLRenderTarget(Math.round(color.width * k), Math.round(color.height * k), { type: THREE.HalfFloatType, samples });

  try {
    say('Whole picture', await time(() => stage.render(1 / 60)));
    say('Again, all still', await time(() => { shadows(false); finish.render(0); }));
    const all = await time(() => draw(color), color);
    say('3D scene', all);
    say(' with shadows', await time(() => draw(color, true), color));
    const [once, small] = [like(1, 0), like(0.5, color.samples)];
    say(' edges not smooth', await time(() => draw(once), once));
    say(' half as wide', await time(() => draw(small), small));
    scene.overrideMaterial = new THREE.MeshBasicMaterial();
    say(' plain surfaces', await time(() => draw(color), color));
    scene.overrideMaterial = null;
    const real = renderer.render;
    renderer.render = function (what, ...rest) { if (what !== scene) real.call(this, what, ...rest); };
    say('All after the scene', await time(() => finish.render(0)));
    renderer.render = real;
    if (covers) say('Shadow blur', await time(() => covers.forEach((c) => c.update()), finish.half));

    // Every single thing in the room, drawn alone
    const ONLY = 31;
    const seen = [];
    scene.traverseVisible((o) => { if (o.isLight) o.layers.enable(ONLY); else if (o.isMesh || o.isLine || o.isPoints || o.isSprite) seen.push(o); });
    const { mask } = camera.layers;
    camera.layers.set(ONLY);
    const none = await time(() => draw(color), color, 5);
    say('Empty room', none);
    const owner = (o) => { for (let p = o; p; p = p.parent) { const own = Object.entries(M).find(([, m]) => m.g === p); if (own) return own[0]; } return 'room'; };
    const costs = [];
    for (const o of seen) {
      o.layers.enable(ONLY);
      const ms = await time(() => draw(color), color, 1) - none;
      o.layers.disable(ONLY);
      const g = o.geometry;
      const m = [o.material].flat()[0];
      costs.push([ms, `${owner(o)} ${o.name || m.name || m.type.replace(/^Mesh|Material$/g, '')}${m.transparent ? ' clear' : ''}`, ((g.index?.count ?? g.attributes.position?.count ?? 0) / 3000) * (o.count ?? 1)]);
    }
    camera.layers.mask = mask;
    scene.traverse((o) => { o.layers.disable(ONLY); });
    costs.sort((a, b) => b[0] - a[0]);
    lines.push(`The slowest of ${costs.length} things`);
    for (const [ms, name, k] of costs.slice(0, 8)) lines.push(` ${ms.toFixed(1).padStart(5)} ms  ${name.slice(0, 22)}, ${k.toFixed(1)}k`);
    once.dispose();
    small.dispose();
  } catch (e) { lines.push(`Stopped: ${e.message}`.slice(0, 60)); }
  const wrong = gl.getError();
  if (wrong) lines.push(line('Card says', wrong));
  renderer.setRenderTarget(null);
  stage.start = start;
  stage.start();
  return lines;
}
