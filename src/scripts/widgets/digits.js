import { flat, reduced } from './flat.js';
import { DIGITS } from '../digits.js';

const near = (from, to) => from + ((((to - from) % 360) + 540) % 360) - 180;
/** All ten digits as dials. One of them is always turning into the next number. */
export default async function digits(host) {
  const now = DIGITS.map((d) => d.map((p) => [...p]));
  return flat(host, (ctx, w, h, dt, t, p) => {
    const cols = w > 760 ? 10 : 5;
    const rows = 10 / cols;
    const cell = Math.min(w / cols / 2.45, h / rows / 3.35);
    const gapX = (w - cols * cell * 2) / (cols - 1);
    const rowH = h / rows;
    const over = p.inside ? Math.floor((((p.x + 1) / 2) * w) / (w / cols)) + cols * Math.floor((((p.y + 1) / 2) * h) / rowH) : -1;
    const beat = reduced.matches ? 0 : Math.floor(t / 1.6);
    DIGITS.forEach((_, d) => {
      const shown = over === d ? (d + 1 + beat) % 10 : d;
      const x0 = (d % cols) * (cell * 2 + gapX);
      const y0 = Math.floor(d / cols) * rowH;
      for (let i = 0; i < 6; i++) {
        const cx = x0 + (i % 2 + 0.5) * cell;
        const cy = y0 + (Math.floor(i / 2) + 0.5) * cell;
        ctx.beginPath();
        ctx.arc(cx, cy, cell * 0.46, 0, 7);
        ctx.fillStyle = '#26272b';
        ctx.fill();
        ctx.strokeStyle = '#f3e7c4';
        ctx.lineWidth = cell * 0.1;
        ctx.lineCap = 'butt';
        now[d][i].forEach((a, k) => {
          const to = near(a, DIGITS[shown][i][k]);
          now[d][i][k] = a + (to - a) * (dt ? 1 - Math.exp(-5 * dt) : 1);
          const r = (now[d][i][k] * Math.PI) / 180;
          ctx.beginPath();
          ctx.moveTo(cx - Math.sin(r) * cell * 0.05, cy + Math.cos(r) * cell * 0.05);
          ctx.lineTo(cx + Math.sin(r) * cell * 0.42, cy - Math.cos(r) * cell * 0.42);
          ctx.stroke();
        });
      }
    });
  });
}
