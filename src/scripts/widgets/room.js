import { flat, reduced, text, line } from './flat.js';

// Room 5.2 by 2.3 in the proportions of Sujay's planning sketch, with cameras in opposite corners.
const W = 5.2;
const H = 2.3;
const CAMS = [[0.12, 0.12, 0.42], [W - 0.12, H - 0.12, Math.PI + 0.42]];
const RADAR = [2.35, 0.34];
const noise = () => (Math.random() + Math.random() + Math.random() - 1.5) * 1.15;

/** Constant-velocity Kalman filter on one axis. */
class Axis {
  constructor(x) { this.x = x; this.v = 0; this.p = [1, 0, 0, 1]; }
  predict(dt, q = 1.6) {
    this.x += this.v * dt;
    const [a, b, c, d] = this.p;
    this.p = [a + dt * (b + c) + dt * dt * d + (q * dt ** 3) / 3, b + dt * d + (q * dt * dt) / 2, c + dt * d + (q * dt * dt) / 2, d + q * dt];
  }
  update(z, r) {
    const [a, b, c, d] = this.p;
    const s = a + r;
    const [k, l] = [a / s, c / s];
    const e = z - this.x;
    this.x += k * e;
    this.v += l * e;
    this.p = [a - k * a, b - k * b, c - l * a, d - l * b];
  }
}
export default async function room(host) {
  const me = [2.6, 1.4];
  const fx = new Axis(me[0]);
  const fy = new Axis(me[1]);
  const trail = [];
  let cam = [];
  let blip = null;
  let tCam = 0;
  let tRad = 0;
  return flat(host, (ctx, w, h, dt, t, p) => {
    const small = w < 700;
    const s = Math.min((w - 8) / W, (h - (small ? 76 : 60)) / H);
    const x0 = (w - W * s) / 2;
    const X = (x) => x0 + x * s;
    const Y = (y) => 8 + y * s;
    const at = p.inside ? [(((p.x + 1) / 2) * w - x0) / s, (((p.y + 1) / 2) * h - 8) / s] : reduced.matches ? [3.1, 1.4] : [2.6 + 1.7 * Math.sin(t * 0.5), 1.45 + 0.5 * Math.sin(t * 0.83)];
    const goal = [Math.max(0.35, Math.min(W - 0.35, at[0])), Math.max(0.8, Math.min(H - 0.3, at[1]))];
    // A person walks at up to 1.4 m/s, so the track has something to follow.
    const d = Math.hypot(goal[0] - me[0], goal[1] - me[1]);
    const go = Math.min(1, (1.4 * dt) / (d || 1));
    me[0] += (goal[0] - me[0]) * go;
    me[1] += (goal[1] - me[1]) * go;
    if (dt) { fx.predict(dt); fy.predict(dt); }
    tCam -= dt;
    tRad -= dt;
    if (tCam <= 0) { tCam = 1 / 15; cam = CAMS.map(() => [me[0] + noise() * 0.1, me[1] + noise() * 0.1]); cam.forEach(([x, y]) => { fx.update(x, 0.01); fy.update(y, 0.01); }); }
    if (tRad <= 0) { tRad = 0.1; blip = [me[0] + noise() * 0.22, me[1] + noise() * 0.22]; fx.update(blip[0], 0.05); fy.update(blip[1], 0.05); }
    trail.push([fx.x, fy.x]);
    if (trail.length > 150) trail.shift();

    ctx.fillStyle = '#191b20';
    ctx.fillRect(X(0), Y(0), W * s, H * s);
    ctx.save();
    ctx.beginPath();
    ctx.rect(X(0), Y(0), W * s, H * s);
    ctx.clip();
    CAMS.forEach(([x, y, a]) => {
      ctx.beginPath();
      ctx.moveTo(X(x), Y(y));
      ctx.arc(X(x), Y(y), 7 * s, a - 0.5, a + 0.5);
      ctx.fillStyle = 'rgba(88,178,238,.12)';
      ctx.fill();
    });
    for (let r = 0.5; r < 5; r += 0.5) {
      ctx.beginPath();
      ctx.arc(X(RADAR[0]), Y(RADAR[1]), r * s, Math.PI / 2 - 1.05, Math.PI / 2 + 1.05);
      ctx.strokeStyle = 'rgba(255,122,26,.35)';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
    line(ctx, [[X(0), Y(0)], [X(W), Y(0)], [X(W), Y(H)], [X(0), Y(H)], [X(0), Y(0)]], '#ece8df', 3);
    ctx.fillStyle = '#363a42';
    ctx.fillRect(X(1.65), Y(0) + 2, 1.5 * s, 0.55 * s);
    ctx.fillRect(X(W - 0.62), Y(0.7), 0.62 * s - 2, 0.9 * s);
    text(ctx, small ? 'Desk' : 'Desk and base station', X(1.75), Y(0.2), { size: 14 });
    if (!small) text(ctx, 'Table', X(W - 0.55), Y(1.15), { size: 14 });
    ctx.fillStyle = '#ff7a1a';
    ctx.fillRect(X(RADAR[0]) - 8, Y(RADAR[1]) - 4, 16, 8);
    CAMS.forEach(([x, y]) => { ctx.fillStyle = '#58b2ee'; ctx.fillRect(X(x) - 7, Y(y) - 7, 14, 14); });
    CAMS.forEach(([x, y]) => line(ctx, [[X(x), Y(y)], [X(me[0]), Y(me[1])]], 'rgba(88,178,238,.75)', 1.5));
    cam.forEach(([x, y]) => { ctx.strokeStyle = '#58b2ee'; ctx.lineWidth = 2; ctx.strokeRect(X(x) - 13, Y(y) - 13, 26, 26); });
    if (blip) { ctx.beginPath(); ctx.arc(X(blip[0]), Y(blip[1]), 6, 0, 7); ctx.fillStyle = '#ff7a1a'; ctx.fill(); }
    line(ctx, trail.map(([x, y]) => [X(x), Y(y)]), '#ece8df', 2.5);
    ctx.beginPath();
    ctx.arc(X(fx.x), Y(fy.x), 6, 0, 7);
    ctx.fillStyle = '#ece8df';
    ctx.fill();
    const key = [['#58b2ee', 'Camera'], ['#ff7a1a', 'Radar'], ['#ece8df', 'Filtered track']];
    let x = X(0);
    key.forEach(([c, name]) => { ctx.fillStyle = c; ctx.fillRect(x, Y(H) + 24, 12, 12); text(ctx, name, x + 19, Y(H) + 31); x += 19 + ctx.measureText(name).width + 26; });
  });
}
