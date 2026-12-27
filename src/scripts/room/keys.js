// Layout of the keyboard, and where each drawn label sits in public/room/clutter.webp (pixels: x, y, width, height).
const row = (y, x, list) => list.map(([l, w = 1, tone = 0]) => { const k = [x, y, w, l, tone]; x += w; return k; });
const plain = (s) => [...s].map((l) => [l]);
/** [x, y, width, label, tone] in key units. Tone 0 is light, 1 dark, 2 orange. */
export const KEYS = [
  ...row(0, 0, [['esc', 1, 2], ...plain('1234567890-='), ['bksp', 2, 1], ['del', 1, 1]]),
  ...row(1, 0, [['tab', 1.5, 1], ...plain('QWERTYUIOP[]'), ['\\', 1.5, 1], ['home', 1, 1]]),
  ...row(2, 0, [['caps', 1.75, 1], ...plain("ASDFGHJKL;'"), ['enter', 2.25, 2], ['pgup', 1, 1]]),
  ...row(3, 0, [['shift', 2.25, 1], ...plain('ZXCVBNM,./'), ['shift', 1.75, 1], ['↑', 1, 1], ['pgdn', 1, 1]]),
  ...row(4, 0, [['ctrl', 1.25, 1], ['opt', 1.25, 1], ['alt', 1.25, 1], ['', 7.25], ['fn', 1, 1], ['ctrl', 1, 1], ['←', 1, 1], ['↓', 1, 1], ['→', 1, 1]]),
];
export const ART = {
  keys: [0, 0, 1536, 480],
  meter: [0, 500, 400, 800],
  book0: [420, 500, 150, 800], book1: [580, 500, 120, 800], book2: [710, 500, 90, 800], book3: [810, 500, 130, 800], book4: [950, 500, 160, 800],
  iron: [1130, 500, 480, 230],
  tag0: [1130, 750, 300, 90], tag1: [1130, 850, 300, 90],
  plot: [1540, 750, 500, 640],
};
