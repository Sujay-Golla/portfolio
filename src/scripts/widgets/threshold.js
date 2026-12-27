import { flat, text } from './flat.js';
import { asset, controls, damp } from '../stage.js';

/** Moving the cut-off on the real test set: what is found, and what it costs. */
export default async function threshold(host) {
  const d = await (await fetch(asset('data/whale.json'))).json();
  const ui = controls(host);
  const slide = ui.get('cut');
  slide.max = d.th.length - 1;
  const best = d.th.reduce((a, r, i) => (r[1] / d.P >= 0.8 ? i : a), 0);
  slide.value = best;
  const now = [0, 0];
  return flat(host, (ctx, w, h, dt) => {
    const [cut, tp, fp] = d.th[+slide.value];
    const goal = [(100 * tp) / d.P, (100 * tp) / (tp + fp)];
    now.forEach((v, i) => { now[i] = dt ? damp(v, goal[i], 10, dt) : goal[i]; });
    ui.get('cutval').textContent = cut.toFixed(2);
    const small = w < 440;
    const gap = small ? 0 : 40;
    const gw = small ? w : (w - gap) / 2;
    const head = small ? 62 : 84;
    const cell = Math.min(gw / 10, small ? (h / 2 - head - 12) / 10 : (h - head) / 10);
    [[['of every 100 whale', 'records are found'], '#58b2ee'], [['of every 100', 'alarms are real'], '#e2572b']].forEach(([what, c], k) => {
      const x0 = small ? 0 : k * (gw + gap);
      const y0 = small ? k * (h / 2) : 0;
      const n = Math.round(now[k]);
      text(ctx, String(n), x0, y0 + (small ? 24 : 32), { size: small ? 46 : 68, weight: 660, color: c });
      const off = ctx.measureText(String(n)).width + 14;
      what.forEach((s, j) => text(ctx, s, x0 + off, y0 + (small ? 16 : 22) + j * (small ? 19 : 22), { size: small ? 15 : 17 }));
      for (let i = 0; i < 100; i++) {
        ctx.beginPath();
        ctx.arc(x0 + ((i % 10) + 0.5) * cell, y0 + head + (((i / 10) | 0) + 0.5) * cell, cell * 0.38, 0, 7);
        ctx.fillStyle = i < n ? c : '#2f333b';
        ctx.fill();
      }
    });
  });
}
