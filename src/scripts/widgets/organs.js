import { flat, reduced, text, line } from './flat.js';
import { damp } from '../stage.js';
import { ORGANS } from '../organs-data.js';

// A body as stacked rings: height, centre x, half width, half depth.
const rings = [];
const tube = (y0, y1, f) => { for (let y = y0; y <= y1; y += 0.032) { const r = f((y - y0) / (y1 - y0)); rings.push([y, ...r]); } };
tube(0.7, 0.97, (k) => { const r = Math.sqrt(Math.max(0, 1 - (k * 2 - 1) ** 2)); return [0, 0.028 + 0.075 * r, 0.03 + 0.09 * r]; });
tube(0.6, 0.69, () => [0, 0.05, 0.052]);
tube(-0.12, 0.59, (k) => [0, 0.17 - 0.035 * Math.sin(k * 3.1) + 0.03 * Math.max(0, k - 0.6) - 0.13 * Math.max(0, k - 0.9) * 8, 0.1 - 0.012 * Math.sin(k * 3.1)]);
tube(-0.3, -0.13, () => [0, 0.17, 0.105]);
for (const s of [-1, 1]) {
  tube(-0.9, -0.31, (k) => [s * (0.1 - 0.01 * (1 - k)), 0.036 + 0.05 * k, 0.04 + 0.05 * k]);
  tube(-0.16, 0.52, (k) => [s * (0.33 - 0.12 * k), 0.026 + 0.025 * k, 0.028 + 0.025 * k]);
}
/** The app's 39 anatomical targets at their real positions, inside a body drawn from rings. */
export default async function organs(host) {
  let hot = 0;
  let wait = 0;
  let yaw = 0;
  const list = [...document.querySelectorAll('[data-organ]')];
  let held = null;
  if (host.dataset.key === 'organs-list') list.forEach((el) => { el.addEventListener('pointerenter', () => { held = +el.dataset.organ; }); el.addEventListener('pointerleave', () => { held = null; }); });
  return flat(host, (ctx, w, h, dt, t, p) => {
    const S = Math.min(h / 2.06, w / 0.95);
    const cx = w / 2;
    const cy = h * 0.52;
    const goal = p.inside ? p.x * 0.9 : reduced.matches ? 0.4 : Math.sin(t * 0.5) * 0.7;
    yaw = dt ? damp(yaw, goal, 4, dt) : goal;
    const P = (x, y, z) => [cx + (x * Math.cos(yaw) + z * Math.sin(yaw)) * S, cy - y * S + (z * Math.cos(yaw) - x * Math.sin(yaw)) * S * 0.12];
    ctx.lineWidth = 1.2;
    for (const [y, x, a, b] of rings) {
      const [px, py] = P(x, y, 0);
      ctx.beginPath();
      ctx.ellipse(px, py, Math.hypot(a * Math.cos(yaw), b * Math.sin(yaw)) * S, Math.max(1, b * S * 0.12), 0, 0, 7);
      ctx.strokeStyle = 'rgba(255,196,212,.42)';
      ctx.stroke();
    }
    const pts = ORGANS.map(([, x, y, z]) => P(x, y, z));
    wait -= dt;
    if (held !== null) hot = held;
    else if (p.inside) {
      const [mx, my] = [((p.x + 1) * w) / 2, ((p.y + 1) * h) / 2];
      let near = Infinity;
      pts.forEach(([x, y], i) => { const q = Math.hypot(x - mx, y - my); if (q < near) { near = q; hot = i; } });
    } else if (wait < 0 && !reduced.matches) { hot = (hot + 7) % ORGANS.length; wait = 1.4; }
    pts.forEach(([x, y], i) => {
      ctx.beginPath(); ctx.arc(x, y, i === hot ? 11 : 4.5, 0, 7);
      ctx.fillStyle = i === hot ? '#ffd23e' : '#fff'; ctx.fill();
    });
    list.forEach((el) => el.classList.toggle('on', +el.dataset.organ === hot));
    const [x, y] = pts[hot];
    const tx = Math.min(w - 8, cx + S * 0.44);
    const n = ORGANS[hot][0];
    const name = n[0].toUpperCase() + n.slice(1);
    const size = w < 420 ? 17 : 22;
    ctx.font = `600 ${size}px 'Archivo Variable', sans-serif`;
    const right = tx + ctx.measureText(name).width > w ? w - ctx.measureText(name).width - 4 : tx;
    line(ctx, [[x + 13, y], [right - 10, y]], '#ffd23e', 1.5);
    text(ctx, name, right, y, { size, weight: 600, color: '#fff' });
  });
}
