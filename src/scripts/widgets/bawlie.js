import { flat, reduced, text, line } from './flat.js';
import { damp, clamp } from '../stage.js';

const PARTS = [
  ['Arduino Nano', -0.31, -0.42, true], ['MPU-6050', 0, -0.23, true], ['Drive arm', -0.45, 0.03, true], ['Steering weight', -0.44, 0.6, true],
  ['Motor driver', 0.01, -0.58], ['Battery', 0.27, -0.44], ['Gear motor', 0.14, -0.05], ['Servo', 0.2, 0.44],
];
/** The team's cutaway drawing, seen from the front. Swinging the weight leans the ball. */
export default async function bawlie(host) {
  let swing = 0;
  let lean = 0;
  let roll = 0;
  return flat(host, (ctx, w, h, dt, t, p) => {
    const s = reduced.matches ? 1 : t;
    const want = p.inside ? clamp(p.x * 1.4, -1, 1) : Math.sin(s * 0.8);
    swing = dt ? damp(swing, want * 0.62, 5, dt) : want * 0.62;
    lean = dt ? damp(lean, swing * 0.32, 2.2, dt) : swing * 0.32;
    if (!reduced.matches) roll += dt * 0.7;
    const wide = w > 900;
    const R = wide ? Math.min(w * 0.17, h * 0.33) : Math.min(w * 0.42, h * 0.42);
    const mid = w / 2;
    const cx = mid + lean * R * 0.5;
    const cy = wide ? h * 0.42 : h * 0.46;
    const ground = cy + R * 0.95;
    ctx.fillStyle = '#cda766';
    ctx.beginPath();
    ctx.moveTo(0, h);
    ctx.lineTo(0, ground);
    for (let x = 0; x <= w; x += 8) ctx.lineTo(x, ground + Math.sin(x * 0.021) * 5 + Math.sin(x * 0.053 + 1) * 2.5 + 14 * Math.exp(-(((x - cx) / (R * 0.45)) ** 2)));
    ctx.lineTo(w, h);
    ctx.fill();

    const at = (x, y) => [cx + (x * Math.cos(lean) - y * Math.sin(lean)) * R, cy + (x * Math.sin(lean) + y * Math.cos(lean)) * R];
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(lean);
    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath(); ctx.arc(0, 0, R, 0, 7); ctx.fill();
    // The ribs move down the shell as it rolls towards you.
    for (let i = 0; i < 9; i++) {
      const a = ((roll + (i / 9) * Math.PI) % Math.PI) - Math.PI / 2;
      ctx.beginPath();
      ctx.ellipse(0, 0, R * 0.985, Math.abs(Math.sin(a)) * R * 0.985, 0, a > 0 ? 0 : Math.PI, a > 0 ? Math.PI : Math.PI * 2);
      ctx.strokeStyle = 'rgba(236,232,223,.13)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    const box = (x, y, bw, bh, c) => { ctx.fillStyle = c; ctx.fillRect(x * R, y * R, bw * R, bh * R); };
    box(-0.9, 0, 1.8, 0.09, '#6b7078');
    box(-0.95, -0.26, 0.12, 0.6, '#4a4f57');
    box(0.83, -0.26, 0.12, 0.6, '#4a4f57');
    box(-0.38, -0.66, 0.17, 0.5, '#0a7a85');
    box(0.19, -0.78, 0.15, 0.7, '#e8821e');
    box(-0.2, -0.82, 0.39, 1.12, '#f5c518');
    box(-0.1, -0.74, 0.21, 0.33, '#ff5a5f');
    box(-0.07, -0.33, 0.14, 0.24, '#6ea1ff');
    box(-0.28, 0.32, 0.56, 0.25, '#2a2d33');
    ctx.rotate(-swing);
    box(-0.05, 0.55, 0.1, 0.16, '#eceef0');
    ctx.beginPath();
    ctx.arc(0, 0, R * 0.76, Math.PI / 2 - 0.68, Math.PI / 2 + 0.68);
    ctx.lineWidth = R * 0.12;
    ctx.lineCap = 'round';
    ctx.strokeStyle = '#ece8df';
    ctx.stroke();
    ctx.restore();
    ctx.lineCap = 'butt';
    ctx.beginPath(); ctx.arc(cx, cy, R, 0, 7);
    ctx.lineWidth = Math.max(4, R * 0.022);
    ctx.strokeStyle = '#ece8df';
    ctx.stroke();

    if (!wide) return;
    for (const left of [true, false]) {
      const col = PARTS.filter((x) => !!x[3] === left);
      col.forEach(([name, x, y], i) => {
        let q = at(x, y);
        if (name === 'Steering weight') { const a = lean - swing + 0.45; q = [cx - Math.sin(a) * R * 0.76, cy + Math.cos(a) * R * 0.76]; }
        const ty = left ? cy - R * 0.2 + i * R * 0.33 : cy - R * 0.86 + i * R * 0.46;
        const tx = left ? mid - R * 1.72 : mid + R * 1.72;
        ctx.font = "400 16px 'Archivo Variable', sans-serif";
        const tw = ctx.measureText(name).width + 10;
        const e = left ? tx + tw : tx - tw;
        line(ctx, [[e, ty], [left ? Math.max(e, mid - R * 1.12) : Math.min(e, mid + R * 1.12), ty], q], '#ece8df');
        ctx.beginPath(); ctx.arc(...q, 3.5, 0, 7); ctx.fillStyle = '#fff'; ctx.fill(); ctx.strokeStyle = '#ece8df'; ctx.lineWidth = 1.5; ctx.stroke();
        text(ctx, name, tx, ty, { size: 16, weight: 520, align: left ? 'left' : 'right' });
      });
    }
  });
}
