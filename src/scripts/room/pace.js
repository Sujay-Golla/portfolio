// Fits the room to the machine it runs on: picks one of four levels of detail, first by the name of the graphics card,
// then by how long that card really takes.
import { beat } from '../beat.js';

const clamp = (x, a, b) => Math.min(b, Math.max(a, x)); // not from math.js, which needs a browser

const TOP = 3;
const EASIEST = 0.5;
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
  if (coarse) return /Adreno \(TM\) ([2-5]|6[01]\d)|Mali-(T|G[35])|PowerVR/.test(name) ? 0 : 1;
  if (/RTX|GTX 1[06]|Radeon (RX|Pro)|Arc\b.*[AB]\d{3}|Apple M\d/.test(name)) return 3;
  if (/GTX|Quadro|Iris|Radeon|Vega|Arc|Apple/.test(name)) return 2;
  return 1;
}

/** `give` is called when a phone can't keep up whatever is left out. */
export function pace(renderer, { coarse, change, give }) {
  const gl = renderer.getContext();
  const clock = gl.getExtension('EXT_disjoint_timer_query_webgl2');
  const name = cardName(gl);
  const top = coarse ? 1 : TOP; // contact shadows and a lens are lost on a small screen, and cost as much as the rest together
  let tier = clamp(memory.get() ?? guess(name, coarse), 0, top);
  let best = top; // without a clock on the card, a level that was too much is not tried again
  let [pinned, watching] = [false, false];
  let ease = 1; // below the lowest level, the picture gets smaller instead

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
  const less = () => { if (tier) step(tier - 1); else if (ease > EASIEST) { ease = Math.max(EASIEST, ease * 0.8); load = null; change(); } };
  const more = () => { if (ease < 1) { ease = Math.min(1, ease / 0.8); load = null; change(); } else step(tier + 1); };
  let patience = 1;
  let calm = 0;
  let [tried, blamed] = [null, false];
  const judge = (ms) => {
    if (!watching || pinned || ms > (coarse ? 3000 : 250)) return; // longer than that is a page that was away
    if (rhythm.resting) { sum = n = 0; return; }
    sum += ms;
    if (++n < 60 && (n < 5 || sum < 2000)) return; // no need to sit through sixty slow ones
    const mean = sum / n;
    sum = n = 0;
    // When every picture is slow, their rate looks like the screen's own. No phone's screen is slower than 60 Hz, unless it
    // is saving its battery, which shows below when less to draw changes nothing.
    const target = coarse ? Math.min(rhythm.target, 1000 / 60) : rhythm.target;
    const late = mean > Math.max(target * 1.3, 21);
    // Ten pictures a second or fewer: no time for small steps.
    if (coarse && mean > 100) {
      if (tier || ease > EASIEST) { tried = { mean, tier, ease }; best = 0; ease = EASIEST; step(0); } else give?.();
      return;
    }
    // Phones slow their cards down to save power, and some clocks leave out half of the work. When pictures come late and the
    // card says it is hardly busy, the clock is no help.
    const unsure = coarse && late && load !== null && load < target * 0.8;
    if (clock && load !== null && !unsure) {
      if (load > target * 0.8 || (late && (load > target * 0.5 || mean > 36))) { patience = Math.min(patience * 2, 64); calm = 0; less(); } else if (!late && load < target * (ease < 1 ? 0.45 : 0.32) && (tier < top || ease < 1) && !tried && ++calm >= patience) { calm = 0; more(); }
    } else if (mean > 21) {
      // Without a clock to go by, try less. If that changes nothing, the screen itself is slow, as on a phone saving its battery.
      // No screen is slower than 25 a second, though, so then it goes on.
      if (blamed) return;
      if (tried && mean > tried.mean * 0.93 && mean < 40) { blamed = true; ease = tried.ease; step(tried.tier); return; }
      if (tier || ease > EASIEST) tried = { mean, tier, ease };
      best = Math.max(0, tier - 1);
      less();
    } else if (tier < best && ease === 1) step(tier + 1);
  };

  return {
    name,
    get tier() { return tier; },
    /** How much of its usual width the picture has, from a half to 1. */
    get ease() { return ease; },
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
    watch() { if (!watching) { watching = true; load = null; } },
    /** Stay on one level, for testing. */
    pin(v) { pinned = true; ease = 1; if (open) this.end(); tier = clamp(v, 0, TOP); change(); },
  };
}
