import { flat, reduced } from './flat.js';
import { controls } from '../stage.js';

const N = 8;
/** One step of physics_engine.sv: integer heights, quarter-height flow limits, all edges at once. */
export function step(h, gx, gy) {
  const bx = gx >> 2;
  const by = gy >> 2;
  const net = new Int32Array(N * N);
  const flow = (a, b, bias) => {
    const raw = (h[a] - h[b] + bias) >> 2;
    const f = Math.max(-(h[b] >> 2), Math.min(h[a] >> 2, raw));
    net[a] -= f;
    net[b] += f;
  };
  for (let r = 0; r < N; r++) for (let c = 0; c < N; c++) {
    if (r < N - 1) flow(r * N + c, (r + 1) * N + c, by);
    if (c < N - 1) flow(r * N + c, r * N + c + 1, bx);
  }
  for (let i = 0; i < N * N; i++) h[i] = Math.max(0, Math.min(65535, h[i] + net[i]));
}
export const blob = () => Int32Array.from({ length: N * N }, (_, i) => {
  const r = (i / N) | 0;
  const c = i % N;
  return r >= 2 && r <= 5 && c >= 2 && c <= 5 ? 2048 : 0;
});

export default async function fluid(host) {
  const h = blob();
  const glow = new Float32Array(N * N);
  const total = controls(host).get('total');
  let owed = 0;
  return flat(host, (ctx, w, hh, dt, t, p) => {
    const s = reduced.matches ? 0 : t;
    // Tilt in Q8.8, where 256 is 1 g. The demo multiplies it by eight so a small cursor move is enough.
    let x = p.inside ? p.x : Math.sin(s * 0.7);
    let y = p.inside ? p.y : Math.cos(s * 0.7);
    // Held level, the water spreads too thin to light any LED, so always keep some tilt.
    const k = Math.max(0.6, Math.min(1, Math.hypot(x, y))) / (Math.hypot(x, y) || 1);
    const gx = Math.round(256 * 8 * x * k);
    const gy = Math.round(256 * 8 * y * k);
    owed += dt * 60;
    for (; owed >= 1; owed--) step(h, gx, gy);
    if (total) total.textContent = h.reduce((a, b) => a + b, 0);
    const size = Math.min(w, hh);
    const pitch = size / N;
    const x0 = (w - size) / 2;
    const y0 = (hh - size) / 2;
    for (let i = 0; i < N * N; i++) {
      const on = h[i] > 1024 ? 1 : 0;
      glow[i] += (on - glow[i]) * (dt ? Math.min(1, dt * 22) : 1);
      const cx = x0 + ((i % N) + 0.5) * pitch;
      const cy = y0 + (((i / N) | 0) + 0.5) * pitch;
      ctx.beginPath();
      ctx.arc(cx, cy, pitch * 0.38, 0, 7);
      ctx.fillStyle = '#5b0a10';
      ctx.fill();
      if (glow[i] > 0.01) {
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, pitch * 0.62);
        g.addColorStop(0, `rgba(255,236,224,${glow[i]})`);
        g.addColorStop(0.3, `rgba(255,86,60,${glow[i]})`);
        g.addColorStop(0.62, `rgba(255,42,30,${glow[i]})`);
        g.addColorStop(0.66, `rgba(255,40,30,${glow[i] * 0.28})`);
        g.addColorStop(1, 'rgba(255,40,30,0)');
        ctx.beginPath();
        ctx.arc(cx, cy, pitch * 0.62, 0, 7);
        ctx.fillStyle = g;
        ctx.fill();
      }
    }
  });
}
