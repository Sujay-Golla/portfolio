import { flat, reduced, text, line, arrow } from './flat.js';
import { step, blob } from './fluid.js';

const N = 8;
const PHASE = ['Idle', 'Compute flows', 'Update heights', 'Done'];
/** The physics engine slowed down about a billion times, so each clock cycle can be seen. */
export default async function flows(host) {
  let h = blob();
  let next = null;
  let flow = [];
  let phase = 0;
  let clock = 0;
  const g = [420, 700];
  const compute = () => {
    flow = [];
    const q = (a, b, bias, v) => flow.push([a, b, v, Math.max(-(h[b] >> 2), Math.min(h[a] >> 2, (h[a] - h[b] + bias) >> 2))]);
    for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
      if (r < N - 1) q(r * N + c, (r + 1) * N + c, g[1] >> 2, true);
      if (c < N - 1) q(r * N + c, r * N + c + 1, g[0] >> 2, false);
    }
    next = Int32Array.from(h);
    step(next, ...g);
  };
  compute();
  if (reduced.matches) phase = 1;
  return flat(host, (ctx, w, hh, dt, t) => {
    if (!reduced.matches) {
      clock += dt;
      if (clock > 0.95) {
        clock = 0;
        phase = (phase + 1) % 4;
        if (phase === 0) { g[0] = Math.round(900 * Math.sin(t * 0.25)); g[1] = Math.round(900 * Math.cos(t * 0.25)); compute(); }
        if (phase === 2) h = next;
      }
    }
    const foot = 92;
    const size = Math.min(w, hh - foot);
    const x0 = (w - size) / 2;
    const u = size / N;
    for (let i = 0; i < N * N; i++) {
      const x = x0 + (i % N) * u;
      const y = ((i / N) | 0) * u;
      const v = Math.min(1, h[i] / 2300);
      ctx.fillStyle = `rgb(${Math.round(36 + v * 180)},${Math.round(28 + v * 20)},${Math.round(32 + v * 16)})`;
      ctx.fillRect(x + u * 0.14, y + u * 0.14, u * 0.72, u * 0.72);
    }
    if (phase === 1) for (const [a, , vert, f] of flow) {
      const x = x0 + (a % N) * u + u / 2;
      const y = ((a / N) | 0) * u + u / 2;
      const k = Math.min(1, clock / 0.25) || (reduced.matches ? 1 : 0);
      const len = Math.sign(f) * Math.min(u * 0.46, Math.abs(f) / 512 * u * 0.46) * (reduced.matches ? 1 : k);
      if (Math.abs(len) < 2) { ctx.fillStyle = 'rgba(236,232,223,.35)'; ctx.fillRect(x + (vert ? 0 : u / 2) - 1, y + (vert ? u / 2 : 0) - 1, 2, 2); continue; }
      vert ? arrow(ctx, x, y + u / 2 - len / 2, 0, len, '#ece8df', 2) : arrow(ctx, x + u / 2 - len / 2, y, len, 0, '#ece8df', 2);
    }
    // Clock and state, drawn the way a waveform viewer shows them.
    const y = hh - 64;
    const cw = size / 4;
    const pts = [];
    for (let i = 0; i < 4; i++) pts.push([x0 + i * cw, y + 18], [x0 + i * cw, y], [x0 + (i + 0.5) * cw, y], [x0 + (i + 0.5) * cw, y + 18]);
    pts.push([x0 + size, y + 18]);
    line(ctx, pts, '#d8323a', 2);
    PHASE.forEach((name, i) => {
      ctx.fillStyle = i === phase ? '#d8323a' : '#33252a';
      ctx.fillRect(x0 + i * cw + 1, y + 28, cw - 2, 34);
      text(ctx, size < 460 ? name.split(' ')[0] : name, x0 + (i + 0.5) * cw, y + 46, { align: 'center', size: size < 460 ? 13 : 15, color: i === phase ? '#fff' : '#f0c9c5', weight: 560 });
    });
  });
}
