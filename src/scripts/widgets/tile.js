import { flat, reduced, text, line } from './flat.js';

// The chosen design, in millimetres.
const D = { mag: 8.37, pitch: 16.91, gap: 2.54, coil: 25.33, hole: 6, h: 7.96, tile: 27.29 };
export default async function tile(host) {
  return flat(host, (ctx, w, h, dt, t) => {
    const small = w < 640;
    const s = Math.min((w - (small ? 16 : 190)) / 84, (h - 90) / 27);
    const cx = small ? w / 2 : (w - 170) / 2;
    const y0 = 40 + D.mag * s;
    const bob = reduced.matches ? 0 : Math.sin(t * 1.6) * 0.12 * s;
    const slide = reduced.matches ? 0 : Math.sin(t * 0.5) * 6 * s;
    const yc = y0 + D.gap * s;
    for (let i = -1; i <= 1; i++) {
      const mid = cx + i * D.tile * s;
      for (const side of [-1, 1]) {
        const x = side < 0 ? mid - (D.coil / 2) * s : mid + (D.hole / 2) * s;
        const cw = ((D.coil - D.hole) / 2) * s;
        ctx.save();
        ctx.beginPath();
        ctx.rect(x, yc, cw, D.h * s);
        ctx.clip();
        ctx.fillStyle = '#7d3f16';
        ctx.fillRect(x, yc, cw, D.h * s);
        const r = 0.46 * s;
        ctx.fillStyle = '#d98b4a';
        for (let a = x + r; a < x + cw; a += r * 2) for (let b = yc + r; b < yc + D.h * s; b += r * 2) { ctx.beginPath(); ctx.arc(a, b, r * 0.86, 0, 7); ctx.fill(); }
        ctx.restore();
      }
    }
    ctx.fillStyle = '#3a3e46';
    ctx.fillRect(cx - 41 * s, yc + D.h * s, 82 * s, 1.6 * s);
    ctx.save();
    ctx.translate(slide, bob);
    ctx.fillStyle = 'rgba(236,232,223,.12)';
    ctx.fillRect(cx - 2 * D.pitch * s, y0 - (D.mag + 1.6) * s, 4 * D.pitch * s, 1.6 * s);
    for (let i = 0; i < 4; i++) {
      const x = cx + (i - 1.5) * D.pitch * s - (D.mag / 2) * s;
      ctx.fillStyle = i % 2 ? '#8b9098' : '#c9cdd3';
      ctx.fillRect(x, y0 - D.mag * s, D.mag * s, D.mag * s);
      text(ctx, i % 2 ? 'S' : 'N', x + (D.mag / 2) * s, y0 - (D.mag / 2) * s, { size: Math.max(13, 3 * s), weight: 640, align: 'center', color: i % 2 ? '#fff' : '#14161a' });
    }
    ctx.restore();
    const dim = (ya, yb, label) => {
      const x = cx + 42.5 * s;
      line(ctx, [[x, ya], [x + 18, ya]], '#ece8df');
      line(ctx, [[x, yb], [x + 18, yb]], '#ece8df');
      line(ctx, [[x + 12, ya], [x + 12, yb]], '#ece8df');
      text(ctx, label, x + 28, (ya + yb) / 2);
    };
    if (small) {
      text(ctx, 'Magnet 8.4 mm, gap 2.5 mm, coil 8.0 mm', cx, yc + (D.h + 1.6) * s + 26, { align: 'center' });
    } else {
      dim(y0 - D.mag * s, y0, 'Magnet, 8.4 mm');
      dim(y0 + 1, yc - 1, 'Air gap, 2.5 mm');
      dim(yc, yc + D.h * s, 'Coil, 8.0 mm');
    }
    const by = yc + (D.h + 1.6) * s + (small ? 54 : 26);
    line(ctx, [[cx - (D.tile / 2) * s, by - 8], [cx - (D.tile / 2) * s, by], [cx + (D.tile / 2) * s, by], [cx + (D.tile / 2) * s, by - 8]], '#ece8df');
    if (!small) text(ctx, 'One coil every 27.3 mm', cx, by + 18, { align: 'center' });
  });
}
