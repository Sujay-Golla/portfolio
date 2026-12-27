// Screens refresh 60, 120, 165 or 240 times a second. Drawing about 60 pictures is enough for all of them, so a fast
// screen doesn't keep the graphics card at full load. This finds the screen's rhythm and picks every nth beat of it.
const REST = 60e3; // after a minute without a hand on the page, half as many will do

export function beat() {
  let gap = 1000 / 60; // between two frames of the screen, in milliseconds
  let every = 1;
  let gaps = [];
  let seen = 0;
  let drawn = -1e9;
  let touched = performance.now();
  for (const e of ['pointermove', 'pointerdown', 'keydown', 'scroll', 'touchstart']) addEventListener(e, () => { touched = performance.now(); }, { passive: true });
  const resting = () => seen - touched > REST;
  return {
    get resting() { return resting(); },
    get gap() { return gap; },
    /** Milliseconds from one picture to the next. */
    get target() { return gap * every; },
    /** Whether this frame of the screen gets a new picture. */
    due(now) {
      const d = now - seen;
      seen = now;
      if (d > 2 && d < 100) gaps.push(d);
      if (gaps.length >= 48) { gaps.sort((a, b) => a - b); gap = gaps[8]; gaps = []; every = Math.max(1, Math.round(1000 / gap / 66)); }
      if (now - drawn < gap * every * (resting() ? 2 : 1) - gap / 2) return false;
      drawn = now;
      return true;
    },
  };
}
