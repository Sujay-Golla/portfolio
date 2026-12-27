// Small helpers that don't need three.js, so the page can start on its downloads before that has arrived.
const still = matchMedia('(prefers-reduced-motion: reduce)');
/** True when nothing should move by itself: the visitor's system asks for that, or they picked Low graphics. */
export const reduced = { get matches() { return still.matches || document.documentElement.classList.contains('simple'); } };
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
// Frame-rate independent approach: `rate` is how many e-folds happen per second.
export const damp = (a, b, rate, dt) => lerp(a, b, 1 - Math.exp(-rate * dt));
export const rad = (d) => (d * Math.PI) / 180;
export const deg = (r) => (r * 180) / Math.PI;
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
/** Adds the deploy folder to a path. Complete addresses stay as they are. */
export const asset = (p) => (/^(\/|https?:|blob:)/.test(p) ? p : `${base}/${p}`);
