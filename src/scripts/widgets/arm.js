import { flat, reduced, text, line } from './flat.js';
import { damp } from '../stage.js';

const deg = (a) => Math.round((a * 180) / Math.PI);
/** Where the joint angles come from: the pitch of each armband, and the difference between them. */
export default async function arm(host) {
  const cur = { x: 1.1, y: 0.3 };
  return flat(host, (ctx, w, h, dt, t, p) => {
    const L = Math.min(w * 0.36, h * 0.42);
    const [sx, sy] = [w * 0.08, h * 0.62];
    const s = reduced.matches ? 0.5 : t;
    let gx = p.inside ? ((p.x + 1) * w / 2 - sx) / L : 1.25 + 0.5 * Math.sin(s * 1.9);
    let gy = p.inside ? ((p.y + 1) * h / 2 - sy) / L : -0.35 + 0.35 * Math.cos(s * 1.3);
    const n = Math.hypot(gx, gy);
    const k = Math.max(0.6, Math.min(1.94, n)) / (n || 1);
    gx *= k; gy *= k;
    cur.x = dt ? damp(cur.x, gx, 9, dt) : gx;
    cur.y = dt ? damp(cur.y, gy, 9, dt) : gy;
    const d = Math.min(1.99, Math.hypot(cur.x, cur.y));
    const base = Math.atan2(cur.y, cur.x);
    const half = Math.acos(d / 2);
    const up = base + half; // screen angles, y down
    const fore = base - half;
    const E1 = [sx + Math.cos(up) * L, sy + Math.sin(up) * L];
    const F = [E1[0] + Math.cos(fore) * L, E1[1] + Math.sin(fore) * L];
    const flatLine = (x, y) => line(ctx, [[x, y], [x + L * 0.62, y]], '#7a8089', 1.5, [4, 5]);
    flatLine(sx, sy); flatLine(...E1);
    const wedge = (x, y, a, c) => { ctx.beginPath(); ctx.moveTo(x, y); ctx.arc(x, y, L * 0.36, Math.min(0, a), Math.max(0, a)); ctx.fillStyle = c; ctx.fill(); };
    wedge(sx, sy, up, 'rgba(29,95,209,.2)'); wedge(...E1, fore, 'rgba(226,87,43,.22)');
    ctx.lineCap = 'round';
    line(ctx, [[sx, sy], E1], '#6ea1ff', L * 0.15);
    line(ctx, [E1, F], '#e2572b', L * 0.13);
    ctx.lineCap = 'butt';
    ctx.fillStyle = '#ece8df'; ctx.beginPath(); ctx.arc(...F, L * 0.13, 0, 7); ctx.fill();
    [[sx, sy], E1].forEach((q) => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(...q, L * 0.045, 0, 7); ctx.fill(); });
    const band = ([x0, y0], [x1, y1], a) => { ctx.save(); ctx.translate(x0 * 0.45 + x1 * 0.55, y0 * 0.45 + y1 * 0.55); ctx.rotate(a); ctx.fillStyle = '#ece8df'; ctx.fillRect(-L * 0.09, -L * 0.1, L * 0.18, L * 0.2); ctx.restore(); };
    band([sx, sy], E1, up); band(E1, F, fore);
    const [u, f] = [deg(-up), deg(-fore)];
    const big = w < 560 ? 17 : 22;
    [['Upper arm sensor', u, '#6ea1ff'], ['Forearm sensor', f, '#ff8a5e'], ['Elbow joint', f - u, '#ece8df']].forEach(([a, v, c], i) => {
      const x = 4 + (i * (w - 8)) / 3;
      text(ctx, a, x, 14, { size: w < 560 ? 13 : 16 });
      text(ctx, `${v}°`.replace('-', '−'), x, 14 + big * 1.35, { size: big * 1.4, weight: 640, color: c });
    });
  });
}
