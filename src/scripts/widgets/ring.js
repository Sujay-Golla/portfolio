import { flat, reduced, text } from './flat.js';

const TAU = Math.PI * 2;
/** The match program from the robot, run on a drawing. Distances are fractions of the ring's radius. */
export default async function ring(host) {
  const start = () => ({ me: { x: -0.45, y: 0.25, a: -0.4 }, foe: { x: 0.45, y: -0.2, a: 2.6 }, act: 'look', left: 0.2, next: [] });
  let g = start();
  let out = 0;
  const SAY = { look: 'Turning in small steps, looking for the other robot', wait: 'Turning in small steps, looking for the other robot', ram: 'Target under 10 cm away. Both motors at full power', stop: 'White edge under the sensor. Stop', back: 'Back away from the edge', turn: 'Turn, then search again' };
  const sees = () => {
    const dx = g.foe.x - g.me.x;
    const dy = g.foe.y - g.me.y;
    const off = Math.abs(((Math.atan2(dy, dx) - g.me.a + 3 * Math.PI) % TAU) - Math.PI);
    return Math.hypot(dx, dy) < 0.72 && off < 0.3;
  };
  const edge = () => Math.hypot(g.me.x + Math.cos(g.me.a) * 0.15, g.me.y + Math.sin(g.me.a) * 0.15) > 0.9;
  const step = (dt, t, p, R, w, h) => {
    if (out > 0) { out -= dt; if (out <= 0) g = start(); return; }
    const { me, foe } = g;
    g.left -= dt;
    if (g.left <= 0) {
      if (g.next.length) [g.act, g.left] = g.next.shift();
      else if (edge()) { [g.act, g.left] = ['stop', 0.6]; g.next = [['back', 1], ['turn', 0.75]]; }
      else if (sees()) [g.act, g.left] = ['ram', 1];
      else [g.act, g.left, g.next] = ['look', 0.15, [['wait', 0.3]]];
    }
    if (g.act === 'ram' && edge() && Math.hypot(foe.x - me.x, foe.y - me.y) > 0.42) g.left = 0;
    const v = { ram: 0.95, back: -0.42 }[g.act] ?? 0;
    me.a += ({ look: 2.6, turn: 2.6 }[g.act] ?? 0) * dt;
    me.x += Math.cos(me.a) * v * dt;
    me.y += Math.sin(me.a) * v * dt;
    // The other robot wanders, or follows the cursor.
    const goal = p.inside ? [(p.x * w) / 2 / R, (p.y * h) / 2 / R] : [0.55 * Math.cos(t * 0.35), 0.5 * Math.sin(t * 0.5)];
    const n = Math.hypot(...goal);
    if (n > 0.8) { goal[0] *= 0.8 / n; goal[1] *= 0.8 / n; }
    const d = Math.hypot(goal[0] - foe.x, goal[1] - foe.y);
    if (d > 0.04) {
      const turn = ((Math.atan2(goal[1] - foe.y, goal[0] - foe.x) - foe.a + 3 * Math.PI) % TAU) - Math.PI;
      foe.a += Math.max(-3 * dt, Math.min(3 * dt, turn));
      foe.x += Math.cos(foe.a) * 0.3 * dt;
      foe.y += Math.sin(foe.a) * 0.3 * dt;
    }
    const gx = foe.x - me.x;
    const gy = foe.y - me.y;
    const gap = Math.hypot(gx, gy) || 1;
    if (gap < 0.3) {
      const k = 0.3 - gap;
      const share = g.act === 'ram' ? 1 : 0.5;
      foe.x += (gx / gap) * k * share; foe.y += (gy / gap) * k * share;
      me.x -= (gx / gap) * k * (1 - share); me.y -= (gy / gap) * k * (1 - share);
    }
    if (Math.hypot(foe.x, foe.y) > 1.08) out = 1.6;
    else if (Math.hypot(me.x, me.y) > 1.08) out = 1.2;
  };
  return flat(host, (ctx, w, h, dt, t, p) => {
    const R = Math.min(w / 2 - 12, (h - 60) / 2 - 8);
    const cx = w / 2;
    const cy = R + 10;
    const q = { inside: p.inside, x: p.x, y: ((p.y + 1) * h / 2 - cy) / (h / 2) };
    if (!reduced.matches) step(dt, t, q, R, w, h);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, TAU); ctx.fill();
    ctx.fillStyle = '#26282c'; ctx.beginPath(); ctx.arc(cx, cy, R * 0.92, 0, TAU); ctx.fill();
    const bot = ({ x, y, a }, body, wedge, eyes) => {
      ctx.save();
      ctx.translate(cx + x * R, cy + y * R);
      ctx.rotate(a);
      const k = R * 0.14;
      if (eyes) {
        ctx.fillStyle = g.act === 'ram' ? 'rgba(255,122,26,.4)' : 'rgba(255,255,255,.13)';
        ctx.beginPath(); ctx.moveTo(0, 0); ctx.arc(0, 0, R * 0.72, -0.3, 0.3); ctx.fill();
      }
      ctx.fillStyle = '#0b0c0e';
      ctx.fillRect(-k * 0.75, -k * 1.15, k * 0.8, k * 0.3);
      ctx.fillRect(-k * 0.75, k * 0.85, k * 0.8, k * 0.3);
      ctx.fillStyle = body; ctx.fillRect(-k, -k * 0.9, k * 1.5, k * 1.8);
      ctx.fillStyle = wedge; ctx.fillRect(k * 0.5, -k * 0.9, k * 0.6, k * 1.8);
      if (eyes) { ctx.fillStyle = '#50565f'; [-0.35, 0.35].forEach((v) => { ctx.beginPath(); ctx.arc(k * 0.2, v * k, k * 0.2, 0, TAU); ctx.fill(); }); }
      ctx.restore();
    };
    bot(g.foe, '#c4262c', '#8e151b');
    bot(g.me, '#f4f3ef', '#cfcfca', true);
    text(ctx, out > 0 ? (Math.hypot(g.foe.x, g.foe.y) > 1 ? 'The other robot is out' : 'Out. Starting again') : SAY[g.act], cx, h - 22, { size: w < 500 ? 15 : 18, weight: 560, align: 'center' });
  });
}
