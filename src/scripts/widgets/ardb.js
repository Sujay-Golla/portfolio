import { flat, reduced } from './flat.js';
import { controls } from '../stage.js';

/** CRC-16/CCITT-FALSE, the trailer ARDB puts on every publish. */
export function crc16(bytes) {
  let crc = 0xffff;
  for (const b of bytes) {
    crc ^= b << 8;
    for (let i = 0; i < 8; i++) crc = crc & 0x8000 ? ((crc << 1) ^ 0x1021) & 0xffff : (crc << 1) & 0xffff;
  }
  return crc;
}
/** Three little-endian floats followed by the CRC, high byte first. */
export function packet(x, y, z) {
  const out = new Uint8Array(14);
  const v = new DataView(out.buffer);
  [x, y, z].forEach((n, i) => v.setFloat32(i * 4, n, true));
  v.setUint16(12, crc16(out.subarray(0, 12)), false);
  return out;
}

const HZ = 5;
const SPAN = 9;
const INK = ['#ff8055', '#ece8df', '#6ea1ff'];
export default async function ardb(host) {
  const ui = controls(host);
  const bytes = ui.get('bytes');
  const cells = ui.all('cell');
  const values = ui.all('value');
  const log = [];
  let next = 1 / HZ;
  let px = 0;
  let py = 0;
  const sample = (t, p) => {
    const s = reduced.matches ? 2 : t;
    const x = p.inside ? p.x : 0.6 * Math.sin(s * 1.1);
    const y = p.inside ? -p.y : 0.5 * Math.sin(s * 0.8 + 1);
    const z = Math.min(1, Math.hypot(x - px, y - py) * 1.6) - 0.85;
    px = x;
    py = y;
    return [x, y, z];
  };
  const idle = { inside: false };
  for (let i = -SPAN * HZ; i <= 0; i++) log.push([i / HZ, sample(i / HZ, idle)]);
  const show = () => {
    const hex = [...packet(...log.at(-1)[1])].map((b) => b.toString(16).padStart(2, '0'));
    if (bytes) bytes.textContent = hex.join(' ');
    cells.forEach((c, i) => { c.textContent = hex[i]; });
    values.forEach((v, i) => { v.textContent = log.at(-1)[1][i].toFixed(3); });
  };
  show();
  return flat(host, (ctx, w, h, dt, t, p) => {
    if (t >= next) {
      next = t + 1 / HZ;
      log.push([t, sample(t, p)]);
      while (log[0][0] < t - SPAN - 1) log.shift();
      show();
    }
    const right = w - 74;
    ctx.font = "15px 'Archivo Variable', sans-serif";
    ctx.textBaseline = 'middle';
    ['X', 'Y', 'Speed'].forEach((name, k) => {
      const mid = h * (k + 0.5) / 3;
      const amp = h / 3 * 0.38;
      ctx.strokeStyle = 'rgba(236,232,223,.16)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(0, Math.round(mid) + 0.5);
      ctx.lineTo(right, Math.round(mid) + 0.5);
      ctx.stroke();
      ctx.strokeStyle = ctx.fillStyle = INK[k];
      ctx.lineWidth = 2.5;
      ctx.lineJoin = 'round';
      ctx.beginPath();
      // Sample-and-hold, because that is what arrives five times a second.
      let y = mid;
      log.forEach(([at, v], i) => {
        const x = right - (t - at) * (right / SPAN);
        if (i) ctx.lineTo(x, y);
        y = mid - v[k] * amp;
        i ? ctx.lineTo(x, y) : ctx.moveTo(x, y);
      });
      ctx.lineTo(right, y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(right, y, 5, 0, 7);
      ctx.fill();
      ctx.fillText(name, right + 12, y);
    });
  });
}
