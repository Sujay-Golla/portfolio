import { flat, line } from './flat.js';
import { controls } from '../stage.js';

const LEN = 0.13;
const NOISE = 0.0025;
const k = (a, b) => Math.exp(-((a - b) ** 2) / (2 * LEN * LEN));
/** Exact Gaussian process regression with an RBF kernel, solved again whenever a point is added. */
export function fit(pts) {
  const n = pts.length;
  const L = pts.map(() => new Float64Array(n));
  for (let i = 0; i < n; i++) for (let j = 0; j <= i; j++) {
    let s = k(pts[i][0], pts[j][0]) + (i === j ? NOISE : 0);
    for (let m = 0; m < j; m++) s -= L[i][m] * L[j][m];
    L[i][j] = i === j ? Math.sqrt(Math.max(s, 1e-9)) : s / L[j][j];
  }
  const lower = (b) => { const x = new Float64Array(n); for (let i = 0; i < n; i++) { let s = b[i]; for (let j = 0; j < i; j++) s -= L[i][j] * x[j]; x[i] = s / L[i][i]; } return x; };
  const z = lower(pts.map((q) => q[1]));
  return (x) => {
    const v = lower(pts.map((q) => k(x, q[0])));
    let mean = 0;
    let gone = 0;
    for (let i = 0; i < n; i++) { mean += v[i] * z[i]; gone += v[i] * v[i]; }
    return [mean, Math.sqrt(Math.max(0, 1 - gone))];
  };
}
export default async function gp(host) {
  const first = () => [[0.12, -0.5], [0.22, 0.25], [0.4, 0.75], [0.66, -0.35]];
  let pts = first();
  let predict = fit(pts);
  let shown = null;
  let down = null;
  controls(host).get('clear')?.addEventListener('click', () => { pts = first(); predict = fit(pts); });
  const stage = flat(host, (ctx, w, h, dt, t, p) => {
    const N = 160;
    const Y = (v) => h / 2 - (v * h) / 5.4;
    const goal = Array.from({ length: N + 1 }, (_, i) => predict(i / N));
    shown = shown && dt ? shown.map(([a, b], i) => { const r = 1 - Math.exp(-9 * dt); return [a + (goal[i][0] - a) * r, b + (goal[i][1] - b) * r]; }) : goal;
    [2, 1].forEach((s) => {
      ctx.beginPath();
      shown.forEach(([m, sd], i) => ctx.lineTo((i / N) * w, Y(m + s * sd)));
      for (let i = N; i >= 0; i--) ctx.lineTo((i / N) * w, Y(shown[i][0] - s * shown[i][1]));
      ctx.fillStyle = 'rgba(150,130,255,.2)';
      ctx.fill();
    });
    line(ctx, shown.map(([m], i) => [(i / N) * w, Y(m)]), '#ab9aff', 3.5);
    if (p.inside) line(ctx, [[((p.x + 1) * w) / 2, 0], [((p.x + 1) * w) / 2, h]], 'rgba(236,232,223,.35)');
    pts.forEach(([x, y]) => { ctx.beginPath(); ctx.arc(x * w, Y(y), 7, 0, 7); ctx.fillStyle = '#ece8df'; ctx.fill(); ctx.strokeStyle = '#14161a'; ctx.lineWidth = 2; ctx.stroke(); });
  });
  host.addEventListener('pointerdown', (e) => { down = [e.clientX, e.clientY]; });
  host.addEventListener('pointerup', (e) => {
    if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 8) return;
    const r = host.getBoundingClientRect();
    pts.push([(e.clientX - r.left) / r.width, (((r.top + r.height / 2 - e.clientY) / r.height) * 5.4)]);
    if (pts.length > 24) pts.splice(4, 1);
    predict = fit(pts);
  });
  return stage;
}
