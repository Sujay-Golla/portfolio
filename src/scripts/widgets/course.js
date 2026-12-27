import { flat, reduced, text, line } from './flat.js';
import { damp } from '../stage.js';

// Traced from the organisers' track plan.
const START = [[248, 575], [248, 420]];
const RED = [[248, 420], [30, 310], [25, 100], [92, 62], [172, 170], [122, 315], [132, 340], [195, 300], [248, 420]];
const GREEN = [[248, 420], [350, 245], [365, 172]];
const SPUR = [[315, 305], [425, 275], [408, 228]];
const ROUTE = [...START, ...RED.slice(1), ...GREEN.slice(1)];
const lens = ROUTE.slice(1).map(([x, y], i) => Math.hypot(x - ROUTE[i][0], y - ROUTE[i][1]));
const total = lens.reduce((a, b) => a + b, 0);
const along = (d) => {
  let i = 0;
  while (i < lens.length - 1 && d > lens[i]) d -= lens[i++];
  const k = Math.min(1, d / lens[i]);
  const [a, b] = [ROUTE[i], ROUTE[i + 1]];
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
};
export default async function course(host) {
  let d = 0;
  const me = { x: 248, y: 575, a: -Math.PI / 2 };
  const trail = [];
  return flat(host, (ctx, w, h, dt) => {
    const s = Math.min(w / 466, h / 576);
    ctx.save();
    ctx.translate((w - 436 * s) / 2, (h - 616 * s) / 2);
    ctx.scale(s, s);
    ctx.lineJoin = 'round';
    ctx.fillStyle = '#e9e5da'; ctx.beginPath(); ctx.roundRect(-14, 22, 464, 572, 10); ctx.fill();
    line(ctx, GREEN.slice(0, 2), '#2f9e44', 13);
    line(ctx, SPUR, '#2f9e44', 13);
    line(ctx, RED, '#c9252b', 13);
    line(ctx, START, '#14161a', 13);
    [[64, '#2b62d9'], [45, '#c9252b'], [28, '#2f9e44']].forEach(([r, c]) => { ctx.fillStyle = c; ctx.beginPath(); ctx.arc(365, 172, r, 0, 7); ctx.fill(); });
    [[31, 140], [145, 234]].forEach(([x, y]) => { ctx.fillStyle = '#14161a'; ctx.fillRect(x - 14, y - 14, 28, 28); });
    [[231, 372, 1], [297, 333, 1], [262, 306, 0], [68, 231, 0]].forEach(([x, y, full]) => { ctx.lineWidth = 3; ctx.strokeStyle = ctx.fillStyle = '#2b62d9'; if (full) ctx.fillRect(x - 9, y - 9, 18, 18); else ctx.strokeRect(x - 9, y - 9, 18, 18); });
    if (!reduced.matches && dt) {
      d += dt * 62;
      if (d > total + 90) { d = 0; Object.assign(me, { x: 248, y: 575, a: -Math.PI / 2 }); trail.length = 0; }
      const [gx, gy] = along(Math.min(total, d + 16));
      const turn = ((Math.atan2(gy - me.y, gx - me.x) - me.a + 3 * Math.PI) % (2 * Math.PI)) - Math.PI;
      me.a += turn * Math.min(1, dt * 5);
      const [px, py] = along(Math.min(total, d));
      me.x = damp(me.x, px, 6, dt);
      me.y = damp(me.y, py, 6, dt);
      trail.push([me.x, me.y]);
      if (trail.length > 900) trail.shift();
    }
    if (trail.length > 1) line(ctx, trail, 'rgba(255,255,255,.85)', 2, [4, 5]);
    ctx.translate(me.x, me.y);
    ctx.rotate(me.a);
    ctx.fillStyle = '#14161a'; ctx.fillRect(-9, -18, 15, 6); ctx.fillRect(-9, 12, 15, 6);
    ctx.fillStyle = '#e9cf9c'; ctx.fillRect(-15, -12, 28, 24);
    ctx.fillStyle = '#f2b800'; ctx.fillRect(13, -9, 10, 3); ctx.fillRect(13, 6, 10, 3);
    ctx.restore();
    const at = (x, y) => [(w - 432 * s) / 2 + x * s, (h - 596 * s) / 2 + y * s];
    [['Obstacle', 52, 140, 'left'], ['Obstacle', 166, 234, 'left'], ['Start', 266, 560, 'left'], ['Pick up', 316, 340, 'left'], ['Drop off', 84, 232, 'left'], ['Ball', 365, 172, 'center']].forEach(([n, x, y, align]) => text(ctx, n, ...at(x, y), { align, size: 15, weight: 560, color: n === 'Ball' ? '#fff' : '#14161a' }));
  });
}
