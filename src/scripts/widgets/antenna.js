import { flat, reduced, text, line } from './flat.js';

/** The ring antenna around the diamond. A drawing: only the arrangement comes from the design. */
export default async function antenna(host) {
  return flat(host, (ctx, w, h, dt, t) => {
    const s = reduced.matches ? 0.6 : t;
    const R = Math.min(w * 0.3, h * 0.25);
    const cx = w * 0.5;
    const cy = h * 0.4;
    const copper = '#e0985a';
    const amp = Math.sin(s * 2.2);
    // Field lines looping round the conductor, breathing with the current.
    for (let i = 0; i < 24; i++) {
      const a = Math.PI / 2 + 0.24 + (i / 23) * (Math.PI * 2 - 0.48);
      const [x, y] = [cx + Math.cos(a) * R, cy + Math.sin(a) * R];
      for (let k = 1; k <= 3; k++) {
        ctx.beginPath();
        ctx.ellipse(x, y, R * 0.13 * k, R * 0.05 * k, a, 0, 7);
        ctx.strokeStyle = `rgba(143,232,200,${(0.42 - k * 0.1) * (0.35 + 0.65 * Math.abs(amp))})`;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    }
    const gap = 0.13;
    ctx.beginPath(); ctx.arc(cx, cy, R, Math.PI / 2 + gap, Math.PI / 2 - gap + Math.PI * 2);
    ctx.strokeStyle = copper; ctx.lineWidth = R * 0.15; ctx.stroke();
    const y0 = cy + R * 0.96;
    const y1 = y0 + R * 0.62;
    const dx = Math.sin(gap) * R + R * 0.04;
    const yb = Math.min(h - 40, y1 + R * 0.8);
    line(ctx, [[cx - dx, y0], [cx - dx, yb]], copper, R * 0.09);
    line(ctx, [[cx + dx, y0], [cx + dx, yb]], copper, R * 0.09);
    // L-network: one part in line, one across.
    ctx.fillStyle = '#f4f1ea';
    ctx.fillRect(cx - dx - R * 0.08, y1, R * 0.16, R * 0.26);
    ctx.fillRect(cx - dx, y1 + R * 0.4, dx * 2, R * 0.13);
    // Diamond, brighter when the microwaves are on resonance.
    const glow = 0.5 + 0.5 * amp;
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, R * 0.8);
    g.addColorStop(0, `rgba(255,70,70,${0.55 - glow * 0.35})`);
    g.addColorStop(1, 'rgba(255,70,70,0)');
    ctx.fillStyle = g; ctx.fillRect(cx - R, cy - R, R * 2, R * 2);
    ctx.save(); ctx.translate(cx, cy); ctx.rotate(Math.PI / 4);
    const q = R * 0.42;
    ctx.fillStyle = '#dff6ee'; ctx.fillRect(-q / 2, -q / 2, q, q);
    ctx.fillStyle = `rgba(230,40,50,${0.62 - glow * 0.4})`; ctx.fillRect(-q / 2, -q / 2, q, q);
    ctx.fillStyle = 'rgba(255,255,255,.55)'; ctx.fillRect(-q / 2, -q / 2, q, q * 0.16);
    ctx.restore();
    const lab = (s1, x, y, tx, ty, align) => { line(ctx, [[x, y], [tx + (align === 'left' ? -8 : 8), ty]], '#fff'); ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 3, 0, 7); ctx.fill(); text(ctx, s1, tx, ty, { align, size: 16, weight: 520, color: '#fff' }); };
    const right = Math.min(w - 118, cx + R * 0.72);
    lab('Matching parts', cx + dx * 0.6, y1 + R * 0.46, right - 10, y1 + R * 0.62, 'left');
    lab('Ring antenna', cx + R * 0.76, cy + R * 0.66, right, cy + R * 1.18, 'left');
    lab('Diamond', cx - R * 0.16, cy + R * 0.12, Math.max(72, cx - R * 0.8), cy + R * 1.28, 'right');
  });
}
