import { flat, reduced, text } from './flat.js';

const TAU = Math.PI * 2;
// One slice through an object, as distance from its centre at each angle.
const edge = (a) => 1 + 0.13 * Math.sin(a * 2 + 0.6) + 0.07 * Math.sin(a * 3 + 2) + 0.03 * Math.sin(a * 5);
const HOLES = [[0.55, 0.2], [2.72, 0.13], [4.3, 0.2]]; // angle, half width
/** Why holes matter: pour water in, and only a closed outline holds it. */
export default async function leak(host) {
  let level = 0;
  const drops = [];
  return flat(host, (ctx, w, h, dt, t) => {
    const small = w < 640;
    const cw = small ? w : w / 2;
    const ch = small ? h / 2 : h;
    const R = Math.min(cw * 0.36, (ch - 70) * 0.42);
    const s = reduced.matches ? 6 : t;
    const cycle = (s % 11) / 7;
    level = Math.min(1, cycle);
    [false, true].forEach((closed, k) => {
      const cx = small ? w / 2 : cw * (k + 0.5);
      const cy = (small ? k * ch : 0) + (ch - 50) / 2;
      const at = (a, r = 1) => [cx + Math.cos(a) * edge(a) * R * r, cy + Math.sin(a) * edge(a) * R * r];
      const path = () => { ctx.beginPath(); for (let a = 0; a <= TAU + 0.02; a += 0.03) ctx.lineTo(...at(a)); };
      const floor = cy + R * 1.2;
      const top = cy - R * 1.2;
      const lip = at(HOLES[0][0] + HOLES[0][1])[1];
      let y = floor - level * (floor - top);
      if (!closed) y = Math.max(y, lip + 2);
      ctx.save();
      path(); ctx.clip();
      ctx.fillStyle = 'rgba(255,255,255,.05)'; ctx.fillRect(cx - R * 2, cy - R * 2, R * 4, R * 4);
      ctx.fillStyle = '#2f7fd0';
      ctx.beginPath();
      ctx.moveTo(cx - R * 1.6, floor);
      for (let x = -1.6; x <= 1.6; x += 0.05) ctx.lineTo(cx + x * R, y + (closed && level >= 1 ? 0 : Math.sin(x * 9 + s * 3) * 2.5));
      ctx.lineTo(cx + R * 1.6, floor);
      ctx.fill();
      ctx.restore();
      // The outline, drawn as the scan's points joined up where the surface is known.
      ctx.lineWidth = 5; ctx.lineCap = 'round'; ctx.strokeStyle = '#ece8df';
      const gaps = closed ? [] : HOLES;
      let on = false;
      ctx.beginPath();
      for (let a = 0; a <= TAU + 0.02; a += 0.02) {
        const hole = gaps.some(([c, d]) => Math.abs(a - c) < d);
        if (hole) { on = false; continue; }
        if (on) ctx.lineTo(...at(a)); else ctx.moveTo(...at(a));
        on = true;
      }
      ctx.stroke();
      ctx.lineCap = 'butt';
      if (!closed && dt && y <= lip + 3) {
        const [hx, hy] = at(HOLES[0][0] + HOLES[0][1] * 0.6);
        for (let i = 0; i < 2; i++) drops.push({ x: hx, y: hy, vx: 60 + Math.random() * 45, vy: -10 + Math.random() * 20, end: cy + ch / 2 - 40 });
      }
      text(ctx, closed ? 'Closed, so it has a volume' : 'With gaps, so it has none', cx, (small ? k * ch : 0) + ch - 18, { align: 'center', size: small ? 16 : 19, weight: 560 });
    });
    ctx.fillStyle = '#2f7fd0';
    for (let i = drops.length - 1; i >= 0; i--) {
      const d = drops[i];
      d.vy += 420 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.y > d.end) { drops.splice(i, 1); continue; }
      ctx.beginPath(); ctx.arc(d.x, d.y, 3.4, 0, TAU); ctx.fill();
    }
  });
}
