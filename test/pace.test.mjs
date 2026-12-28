import assert from 'node:assert/strict';
import { test } from 'node:test';

globalThis.addEventListener = () => {};
const { beat } = await import('../src/scripts/beat.js');

// Plays `seconds` of a screen refreshing at `hz` and counts the pictures drawn in the last second.
const drawn = (hz, seconds = 3) => {
  const b = beat();
  const from = performance.now();
  let n = 0;
  for (let i = 0; i < hz * seconds; i++) if (b.due(from + (i * 1000) / hz + (i % 3) * 0.2) && i >= hz * (seconds - 1)) n++;
  return n;
};

test('fast screens get about 60 pictures a second, ordinary ones every frame', () => {
  for (const [hz, want] of [[60, 60], [75, 75], [120, 60], [144, 72], [165, 55], [240, 60], [360, 72]]) assert.ok(Math.abs(drawn(hz) - want) <= 2, `${hz} Hz drew ${drawn(hz)}`);
});

test('a machine that cannot keep up draws every frame it gets', () => assert.ok(drawn(25) >= 24));

test('after a minute untouched, half as many', () => {
  const b = beat();
  const from = performance.now();
  let n = 0;
  for (let i = 0; i < 60 * 70; i++) if (b.due(from + (i * 1000) / 60) && i >= 60 * 69) n++;
  assert.ok(Math.abs(n - 30) <= 2, `drew ${n}`);
});

// A made-up card that needs `cost(level, width)` milliseconds for a picture, and says nothing about it.
const settle = async (cost, coarse = false, says = null) => {
  const { pace } = await import('../src/scripts/room/pace.js');
  // With `says`, the card has a clock, and that is what it reports.
  const gl = {
    getExtension: (e) => (says !== null && /timer/.test(e) ? { TIME_ELAPSED_EXT: 1, GPU_DISJOINT_EXT: 2 } : null),
    getParameter: (v) => (v === 2 ? false : 'Some card'),
    createQuery: () => ({}), beginQuery() {}, endQuery() {}, deleteQuery() {}, QUERY_RESULT: 3, QUERY_RESULT_AVAILABLE: 4,
    getQueryParameter: (q, v) => (v === 4 ? true : says * 1e6),
  };
  const p = pace({ getContext: () => gl }, { coarse, change() {} });
  p.watch();
  let t = performance.now();
  for (let i = 0; i < 60 * 30; i++) { const ms = Math.max(1000 / 60, cost(p.tier, p.ease)); t += ms; p.due(t); p.begin(ms); p.end(); }
  return p;
};

test('a card that is too slow even for the lowest level gets a smaller picture, and no smaller than half', async () => {
  const slow = await settle((level, width) => (level + 1) * 30 * width ** 2);
  assert.equal(slow.tier, 0);
  assert.ok(slow.ease < 0.9 && slow.ease >= 0.5, `width ${slow.ease}`);
  // Slow however little there is to draw: that is the screen, not the card.
  const screen = await settle(() => 1000 / 30);
  assert.deepEqual([screen.tier, screen.ease], [1, 1]);
  const quick = await settle(() => 5);
  assert.deepEqual([quick.tier, quick.ease], [3, 1]);
});

test('a phone that is late gets less to draw, even when its clock says the card is hardly busy', async () => {
  const slow = await settle((level, width) => (level + 1) * 60 * width ** 2, true, 3);
  assert.equal(slow.tier, 0);
  assert.ok(slow.ease < 0.8, `width ${slow.ease}`);
  // Late whatever it draws, as when it saves its battery: it keeps its level.
  const saving = await settle(() => 1000 / 30, true, 3);
  assert.deepEqual([saving.tier, saving.ease], [1, 1]);
  // So slow that every picture takes a third of a second.
  const crawling = await settle((level, width) => 330 * width ** 2, true, 3);
  assert.equal(crawling.ease, 0.5);
});
