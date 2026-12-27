import { flat, reduced, text } from './flat.js';
import { asset, controls, damp, clamp } from '../stage.js';

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const PLACES = [['Quebec', 49.6, -69], ['New Brunswick', 46.9, -66.6], ['Newfoundland', 48.9, -56.9], ['Gulf of St. Lawrence', 48.55, -61.6]];
/** The trained XGBoost model's prediction for each quarter-degree cell and month of 2024. */
export default async function whale(host) {
  const d = await (await fetch(asset('data/whale.json'))).json();
  const raw = Uint8Array.from(atob(d.grid), (c) => c.charCodeAt(0));
  const [lat0, lat1, nr] = d.lat;
  const [lon0, lon1, nc] = d.lon;
  const size = nr * nc;
  const now = new Float32Array(size);
  const ui = controls(host);
  const slide = ui.get('month');
  const name = ui.get('monthname');
  let auto = !reduced.matches;
  let wait = 2.4;
  let m = +slide.value;
  const set = (v) => { m = v; slide.value = v; name.textContent = `${MONTHS[v]} 2024`; };
  slide.addEventListener('input', () => { auto = false; set(+slide.value); });
  set(m);
  const mix = (k) => { // pale blue, through yellow, to orange
    const s = [[70, 122, 158], [120, 196, 196], [255, 226, 122], [255, 138, 52]];
    const f = clamp(k, 0, 1) * 3;
    const i = Math.min(2, f | 0);
    return `rgb(${s[i].map((v, j) => Math.round(v + (s[i + 1][j] - v) * (f - i)))})`;
  };
  return flat(host, (ctx, w, h, dt) => {
    wait -= dt;
    if (auto && wait < 0) { wait = 1.5; set((m + 1) % 12); }
    const asp = ((lon1 - lon0) * Math.cos((48 * Math.PI) / 180)) / (lat1 - lat0);
    const mw = Math.min(w - 16, (h - 16) * asp);
    const mh = mw / asp;
    const X = (lon) => (w - mw) / 2 + ((lon - lon0) / (lon1 - lon0)) * mw;
    const Y = (lat) => (h - mh) / 2 + ((lat1 - lat) / (lat1 - lat0)) * mh;
    const dot = Math.min(mw / nc, mh / nr);
    for (let i = 0; i < size; i++) {
      const v = raw[m * size + i];
      const goal = v ? (v - 1) / 254 : -0.12;
      now[i] = dt ? damp(now[i], goal, 5, dt) : goal;
      const k = now[i];
      if (k < -0.05) continue;
      const lat = lat0 + (((i / nc) | 0) / (nr - 1)) * (lat1 - lat0);
      const lon = lon0 + ((i % nc) / (nc - 1)) * (lon1 - lon0);
      ctx.fillStyle = mix(k);
      ctx.beginPath();
      ctx.ellipse(X(lon), Y(lat), dot * (0.16 + 0.44 * clamp(k * 1.15, 0, 1)), dot * (0.16 + 0.44 * clamp(k * 1.15, 0, 1)), 0, 0, 7);
      ctx.fill();
    }
    PLACES.slice(0, w < 600 ? 1 : 3).forEach(([n, a, b]) => text(ctx, n, X(b), Y(a), { size: w < 600 ? 14 : 17, align: 'center', color: 'rgba(255,255,255,.86)' }));
  });
}
