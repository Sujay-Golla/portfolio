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
