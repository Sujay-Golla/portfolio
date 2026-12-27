import { flat, text, line } from './flat.js';
import { controls, damp } from '../stage.js';

const D = 2.87; // GHz, zero-field splitting
const G = 0.02803; // GHz per millitesla
/** The two resonances of one NV axis, as Lorentzian dips. Textbook physics, not a measurement. */
export default async function odmr(host) {
  const ui = controls(host);
  const slide = ui.get('field');
  const out = ui.get('split');
  let b = +slide.value;
  slide.addEventListener('input', () => { out.textContent = `${(2 * G * slide.value * 1000).toFixed(0)} MHz apart`; });
  return flat(host, (ctx, w, h, dt) => {
    b = dt ? damp(b, +slide.value, 9, dt) : +slide.value;
    const [l, r, top, bot] = [8, w - 8, 34, h - 44];
    const X = (f) => l + ((f - 2.7) / 0.34) * (r - l);
    const dip = (f, f0) => 1 / (1 + ((f - f0) / 0.0045) ** 2);
    const Y = (f) => top + (bot - top) * (0.08 + 0.4 * (dip(f, D - G * b) + dip(f, D + G * b)));
    const small = w < 600;
    for (let f = 2.7; f <= 3.041; f += small ? 0.1 : 0.05) {
      line(ctx, [[X(f), top], [X(f), bot]], 'rgba(236,232,223,.12)');
      if (!small || f < 2.95) text(ctx, `${f.toFixed(2)}`, X(f), bot + 20, { align: f < 2.71 ? 'left' : 'center' });
    }
    text(ctx, 'GHz', r, bot + 20, { align: 'right' });
    line(ctx, [[X(D), top], [X(D), bot]], '#ece8df', 1, [3, 5]);
    text(ctx, 'No field, 2.87', X(D), top - 16, { align: 'center' });
    const pts = [];
    for (let x = l; x <= r; x += 1.5) pts.push([x, Y(2.7 + ((x - l) / (r - l)) * 0.34)]);
    ctx.beginPath(); ctx.moveTo(l, bot); pts.forEach((q) => ctx.lineTo(...q)); ctx.lineTo(r, bot); ctx.fillStyle = 'rgba(255,90,95,.12)'; ctx.fill();
    line(ctx, pts, '#ff5a5f', 3);
    text(ctx, 'Brightness of the diamond', l, top + 4, { weight: 560 });
  });
}
