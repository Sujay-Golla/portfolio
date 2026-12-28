// The numbers behind the picture, for checking how the room runs on a machine. Shift+P shows and hides them.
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
  const line = (a, b) => `${a.padEnd(17)}${b}`;
  const show = () => {
    const now = performance.now();
    const rate = (frames * 1000) / (now - since);
    const files = performance.getEntriesByType('resource');
    const size = files.reduce((n, f) => n + (f.encodedBodySize || 0), 0) / 1e6;
    const total = STEPS.reduce((n, s) => n + (cost[s] ?? 0), 0);
    box.textContent = [
      speed.name.replace(/^ANGLE \((.*)\)$/, '$1'),
      line('Level', `${speed.tier} of 3, ${renderer.domElement.width} x ${renderer.domElement.height}`),
      line('Pictures', `${rate.toFixed(0)} a second (screen ${speed.screen.toFixed(0)} Hz)`),
      line('Processor', `${(cpu / Math.max(1, frames)).toFixed(1)} ms a picture`),
      clock ? line('Graphics card', `${total.toFixed(2)} ms a picture, ${((total * rate) / 10).toFixed(0)}% busy`) : 'This browser does not time the graphics card',
      ...(clock ? STEPS.filter((s) => cost[s] !== undefined).map((s) => line(`  ${s}`, `${cost[s].toFixed(2)} ms`)) : []),
      line('Drawn', `${(renderer.info.render.triangles / 1000).toFixed(0)}k triangles, ${renderer.info.render.calls} calls`),
      ...(+dropped ? [line('Started afresh', `${dropped} times`)] : []),
      line('Files', `${files.length}, ${size.toFixed(1)} MB`),
      ...Object.entries(marks).map(([k, v]) => line(`  ${k}`, `${(v / 1000).toFixed(2)} s`)),
    ].join('\n');
    frames = cpu = 0;
    since = now;
  };

  const { begin, end } = speed;
  renderer.info.autoReset = false;
  speed.begin = () => { begun = performance.now(); renderer.info.reset(); };
  speed.end = () => { frames++; cpu += performance.now() - begun; turn++; collect(); };
  finish.meter = ask;
  const timer = setInterval(show, 500);
  show();
  return () => {
    clearInterval(timer);
    box.remove();
    finish.meter = null;
    renderer.info.autoReset = true;
    for (const [, q] of asked) gl.deleteQuery(q);
    Object.assign(speed, { begin, end });
  };
}
