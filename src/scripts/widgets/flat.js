import { reduced } from '../stage.js';

/** A 2D canvas with the same start/stop/render interface as the 3D stage. */
export function flat(host, draw) {
  const canvas = document.createElement('canvas');
  const ctx = canvas.getContext('2d');
  host.append(canvas);
  const pointer = { x: 0, y: 0, inside: false };
  host.addEventListener('pointermove', (e) => {
    const r = canvas.getBoundingClientRect();
    pointer.x = ((e.clientX - r.left) / r.width) * 2 - 1;
    pointer.y = ((e.clientY - r.top) / r.height) * 2 - 1;
    pointer.inside = true;
  });
  host.addEventListener('pointerleave', () => { pointer.inside = false; });
  let running = false;
  let raf = 0;
  let prev = 0;
  let time = 0;
  const stage = {
    pointer, canvas,
    render(dt) {
      const w = host.clientWidth;
      const h = host.clientHeight;
      const r = Math.min(devicePixelRatio, 2);
      if (canvas.width !== Math.round(w * r) || canvas.height !== Math.round(h * r)) {
        canvas.width = Math.round(w * r);
        canvas.height = Math.round(h * r);
      }
      ctx.setTransform(r, 0, 0, r, 0, 0);
      ctx.clearRect(0, 0, w, h);
      time += dt;
      draw(ctx, w, h, dt, time, pointer);
    },
    start() {
      if (running) return;
      running = true;
      prev = performance.now();
      const tick = (now) => {
        if (!running) return;
        stage.render(Math.max(0, Math.min(0.05, (now - prev) / 1000)));
        prev = now;
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
    },
    stop() { running = false; cancelAnimationFrame(raf); },
  };
  new ResizeObserver(() => { if (!running) stage.render(0); }).observe(host);
  return stage;
}
export { reduced };
/** Draws a line of text in the site's typeface. */
export function text(ctx, s, x, y, { size = 15, weight = 400, align = 'left', color = '#ece8df', base = 'middle' } = {}) {
  ctx.font = `${weight} ${size}px 'Archivo Variable', sans-serif`;
  ctx.textAlign = align;
  ctx.textBaseline = base;
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
export const line = (ctx, pts, color, width = 1, dash = []) => {
  ctx.beginPath();
  pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.setLineDash(dash);
  ctx.stroke();
  ctx.setLineDash([]);
};
export function arrow(ctx, x, y, dx, dy, color, width = 2) {
  const n = Math.hypot(dx, dy);
  if (n < 1) return;
  const [u, v] = [dx / n, dy / n];
  const k = Math.min(8, n * 0.5);
  line(ctx, [[x, y], [x + dx, y + dy]], color, width);
  line(ctx, [[x + dx - k * (u + v * 0.7), y + dy - k * (v - u * 0.7)], [x + dx, y + dy], [x + dx - k * (u - v * 0.7), y + dy - k * (v + u * 0.7)]], color, width);
}
