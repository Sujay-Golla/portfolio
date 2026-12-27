import { flat, reduced, text, line } from './flat.js';

// Rates from the firmware: sensors at 100 Hz, control at 50 Hz, screen at 10 Hz. Block widths are only there to be seen.
const ROWS = [['Core 0', 'Read four sensors, every 10 ms', 10, '#6ea1ff'], ['Core 1', 'Move six servos, every 20 ms', 20, '#e2572b'], ['', 'Redraw the screen, every 100 ms', 100, '#ece8df']];
export default async function cores(host) {
  return flat(host, (ctx, w, h, dt, t) => {
    const span = w < 600 ? 100 : 200;
    const px = w / span;
    const now = reduced.matches ? span * 0.6 : (t * 26) % span;
    const rh = (h - 34) / 3;
    ROWS.forEach(([core, what, every, c], i) => {
      const y = i * rh;
      if (core) text(ctx, core, 0, y + 14, { size: 17, weight: 640 });
      text(ctx, what, core ? 68 : 68, y + 14, { size: w < 420 ? 14 : 16 });
      for (let k = 0; k < span; k += every) {
        const on = now >= k && now < k + Math.max(6, every * 0.6);
        ctx.globalAlpha = on ? 1 : k < now ? 0.62 : 0.24;
        ctx.fillStyle = c;
        ctx.fillRect(k * px, y + 32, Math.min(every, every === 100 ? 24 : every) * px * 0.62, rh - 50);
      }
      ctx.globalAlpha = 1;
    });
    line(ctx, [[now * px, 26], [now * px, h - 30]], '#ece8df', 2);
    for (let k = 0; k <= span; k += span / 4) text(ctx, `${k} ms`, k * px, h - 10, { align: k === 0 ? 'left' : k === span ? 'right' : 'center' });
  });
}
