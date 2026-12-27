import { flat, text, line } from './flat.js';
import designs from '../../data/maglev-designs.json';

/** 96 simulated tile designs. The search stopped counting at 400 degrees. */
export default async function heat(host) {
  return flat(host, (ctx, w, h, dt, t, p) => {
    const L = 46;
    const B = 56;
    const T = 34;
    const X = (v) => L + (Math.min(v, 12) / 12) * (w - L - 14);
    const Y = (c) => T + (1 - (c - 40) / 380) * (h - T - B);
    ctx.fillStyle = 'rgba(196,113,58,.16)';
    ctx.fillRect(X(1.5), Y(80), X(12) - X(1.5), Y(40) - Y(80));
    [100, 200, 300, 400].forEach((c) => { line(ctx, [[L, Y(c)], [w - 14, Y(c)]], '#33302d'); text(ctx, `${c}`, L - 10, Y(c), { align: 'right', color: '#aaa69d' }); });
    line(ctx, [[L, Y(40)], [w - 14, Y(40)]], '#ece8df');
    line(ctx, [[L, Y(80)], [w - 14, Y(80)]], '#ff8055', 1.5);
    text(ctx, '80 °C limit', w - 16, Y(80) - 12, { align: 'right', color: '#ff8a5e', weight: 600 });
    text(ctx, 'Hottest coil while hovering, °C', 0, 10, { color: '#aaa69d' });
    [0, 3, 6, 9, 12].forEach((v) => text(ctx, v === 12 ? '12+' : v ? `${v}×` : '0', X(v), Y(40) + 18, { align: v === 12 ? 'right' : 'center', color: '#aaa69d' }));
    text(ctx, 'Lift available ÷ weight', X(6), Y(40) + 41, { align: 'center', color: '#aaa69d' });
    let hit = null;
    let near = 22;
    const px = ((p.x + 1) / 2) * w;
    const py = ((p.y + 1) / 2) * h;
    designs.forEach((d, i) => {
      // Designs at the 400 degree stop are spread a little so that they can be told apart.
      const y = Y(d[1]) + (d[1] >= 400 ? ((i * 37) % 23) - 11 : 0);
      const e = Math.hypot(X(d[0]) - px, y - py);
      if (p.inside && e < near) { near = e; hit = [d, y]; }
      ctx.beginPath();
      ctx.arc(X(d[0]), y, d[4] ? 10 : 5.5, 0, 7);
      ctx.fillStyle = d[4] ? '#ff8055' : 'rgba(236,232,223,.42)';
      ctx.fill();
    });
    const best = designs.find((d) => d[4]);
    const say = hit ? hit[0] : best;
    const [bx, by] = hit ? [X(hit[0][0]), hit[1]] : [X(best[0]), Y(best[1])];
    const note = hit && !hit[0][4] ? `${say[0].toFixed(1)}× lift, ${say[1] >= 400 ? 'over 400' : Math.round(say[1])} °C, ${Math.round(say[2])} W` : 'The one that passed: 3.1× lift, 78 °C, 2.9 W';
    ctx.font = "600 15px 'Archivo Variable', sans-serif";
    const tw = ctx.measureText(note).width + 24;
    const tx = Math.max(L, Math.min(w - tw - 4, bx - 20));
    const ty = by - 60 < T ? by + 20 : by - 60;
    ctx.fillStyle = '#ece8df';
    ctx.fillRect(tx, ty, tw, 34);
    text(ctx, note, tx + 12, ty + 18, { color: '#14161a', weight: 600 });
    line(ctx, [[bx, ty > by ? ty : ty + 34], [bx, ty > by ? by + 8 : by - 11]], '#ece8df', 1.5);
  });
}
