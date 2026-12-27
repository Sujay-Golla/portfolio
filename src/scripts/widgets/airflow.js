import { flat, reduced, text, line, arrow } from './flat.js';

/** Side view: the same propellers with the lower shell on and off. */
export default async function airflow(host) {
  return flat(host, (ctx, w, h, dt, t) => {
    const stack = w < 640;
    const s = reduced.matches ? 0.4 : t;
    [true, false].forEach((closed, k) => {
      const cw = stack ? w : w / 2;
      const ch = stack ? h / 2 : h;
      const cx = stack ? w / 2 : cw * (k + 0.5);
      const top = stack ? ch * k : 0;
      const r = Math.min(cw * 0.36, ch * 0.42);
      const cy = top + ch * 0.44;
      const ink = '#ece8df';
      ctx.lineWidth = 3;
      ctx.strokeStyle = ink;
      ctx.beginPath();
      ctx.ellipse(cx, cy, r, r * 0.72, 0, Math.PI, 0);
      ctx.stroke();
      // Eye holes let some air in.
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx - r * 0.42, cy - r * 0.36, r * 0.13, r * 0.17, 0.3, 0, 7);
      ctx.ellipse(cx + r * 0.42, cy - r * 0.36, r * 0.13, r * 0.17, -0.3, 0, 7);
      ctx.stroke();
      ctx.restore();
      if (closed) {
        ctx.fillStyle = 'rgba(88,178,238,.14)';
        ctx.beginPath();
        ctx.ellipse(cx, cy, r, r * 0.42, 0, 0, Math.PI);
        ctx.fill();
        ctx.stroke();
      }
      line(ctx, [[cx - r * 0.88, cy - r * 0.02], [cx + r * 0.88, cy - r * 0.02]], ink, 5);
      ctx.fillStyle = ink;
      ctx.fillRect(cx - r * 0.2, cy, r * 0.4, r * 0.16);
      for (const m of [-0.58, 0.58]) {
        const px = cx + m * r;
        ctx.fillRect(px - 5, cy - r * 0.13, 10, r * 0.12);
        const sweep = Math.abs(Math.cos(s * 9 + m)) * 0.7 + 0.3;
        line(ctx, [[px - r * 0.27 * sweep, cy - r * 0.14], [px + r * 0.27 * sweep, cy - r * 0.14]], '#ff7a1a', 5);
        for (let i = -1; i <= 1; i++) {
          for (let j = 0; j < (closed ? 2 : 4); j++) {
            const f = (s * 0.8 + j / (closed ? 2 : 4) + i * 0.13 + 1) % 1;
            const x = px + i * r * 0.17;
            if (closed) {
              const d = f * r * 0.24;
              const out = Math.max(0, f - 0.55) * r * 0.3 * (i || (m > 0 ? 1 : -1));
              ctx.globalAlpha = Math.sin(f * Math.PI);
              arrow(ctx, x + out, cy + r * 0.06 + d * 0.55, out * 0.4, r * 0.09, '#58b2ee', 2.5);
            } else {
              ctx.globalAlpha = Math.sin(f * Math.PI);
              arrow(ctx, x, cy + r * 0.06 + f * r * 0.85, 0, r * 0.17, '#58b2ee', 2.5);
            }
            ctx.globalAlpha = 1;
          }
        }
      }
      text(ctx, closed ? 'Lower shell on' : 'Lower shell off', cx, top + ch - 34, { size: 18, weight: 600, align: 'center' });
      text(ctx, closed ? 'Air is turned back inside' : 'Air has a way out', cx, top + ch - 11, { size: 15, align: 'center', color: '#aaa69d' });
    });
  });
}
