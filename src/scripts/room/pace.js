// Fits the room to the machine it runs on: picks one of four levels of detail, first by the name of the graphics card,
// then by how long that card really takes.
import { beat } from '../beat.js';
import { clamp } from '../math.js';

const TOP = 3;
const memory = {
  get() { try { const v = localStorage.getItem('room-level'); return v === null ? null : +v; } catch { return null; } },
  set(v) { try { localStorage.setItem('room-level', v); } catch { /* private window */ } },
};

export function cardName(gl) {
  const more = gl.getExtension('WEBGL_debug_renderer_info');
  return String(gl.getParameter(more ? more.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
}
/** A first guess. It only has to be close, because the timing below corrects it. */
export function guess(name, coarse) {
  if (coarse) return /Apple|Adreno \(TM\) [78]|Immortalis|Mali-G7[1-9]|Xclipse/.test(name) ? 2 : 1;
  if (/RTX|GTX 1[06]|Radeon (RX|Pro)|Arc\b.*[AB]\d{3}|Apple M\d/.test(name)) return 3;
  if (/GTX|Quadro|Iris|Radeon|Vega|Arc|Apple/.test(name)) return 2;
  return 1;
}

export function pace(renderer, { coarse, change }) {
  const gl = renderer.getContext();
  const clock = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const name = cardName(gl);
  const top = coarse ? 2 : TOP;
  let tier = clamp(memory.get() ?? guess(name, coarse), 0, top);
  let best = top; // without a clock on the card, a level that was too much is not tried again
  let [pinned, watching] = [false, false];

  const rhythm = beat();

  // How long the card takes, measured on every eighth picture.
  let count = 0;
  let open = null;
  let asked = [];
  let [load, sum, n] = [null, 0, 0];
  const collect = () => {
    const broken = gl.getParameter(clock.GPU_DISJOINT_EXT);
    asked = asked.filter((q) => {
      if (!broken && !gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) return true;
      if (!broken) { const ms = gl.getQueryParameter(q, gl.QUERY_RESULT) / 1e6; load = load === null ? ms : load + (ms - load) * 0.25; }
      gl.deleteQuery(q);
      return false;
    });
  };

  const step = (v) => { tier = clamp(v, 0, top); load = null; memory.set(tier); change(); };
  let patience = 1;
  let calm = 0;
  const judge = (ms) => {
    if (!watching || pinned || ms > 250) return;
    if (rhythm.resting) { sum = n = 0; return; }
    sum += ms;
    if (++n < 60) return;
    const mean = sum / n;
    sum = n = 0;
    const { target } = rhythm;
    const late = mean > Math.max(target * 1.3, 21);
    if (clock && load !== null) {
      if (load > target * 0.8 || (late && (load > target * 0.5 || mean > 36))) { if (tier) { patience *= 2; calm = 0; step(tier - 1); } } else if (!late && load < target * 0.32 && tier < top && ++calm >= patience) { calm = 0; step(tier + 1); }
    } else if (late && tier) { best = tier - 1; step(best); } else if (!late && tier < best) step(tier + 1);
  };

  return {
    name,
    get tier() { return tier; },
    /** Milliseconds the graphics card spends on one picture, or null where the browser won't say. */
    get load() { return load; },
    get screen() { return 1000 / rhythm.gap; },
    get rate() { return 1000 / rhythm.target; },
    due: rhythm.due,
    begin(ms) {
      judge(ms);
      if (!clock || count++ % 8) return;
      collect();
      if (asked.length > 3) return;
      open = gl.createQuery();
      gl.beginQuery(clock.TIME_ELAPSED_EXT, open);
    },
    end() { if (open) { gl.endQuery(clock.TIME_ELAPSED_EXT); asked.push(open); open = null; } },
    /** Everything has arrived, so slow pictures are the machine's own from here on. */
    watch() { watching = true; load = null; },
    /** Stay on one level, for testing. */
    pin(v) { pinned = true; if (open) this.end(); tier = clamp(v, 0, TOP); change(); },
  };
}
