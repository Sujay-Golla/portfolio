import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { slugify, devlogFile, projectFile, getField, edit, split } from '../src/scripts/admin/content.js';

const load = (dir) => readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => [f, readFileSync(`${dir}/${f}`, 'utf8')]);
const all = [...load('src/content/projects'), ...load('src/content/devlog')];

test('every image and video named in the content exists', () => {
  for (const [file, text] of all) {
    for (const [path] of text.matchAll(/\/(?:media|posters)\/[\w.-]+/g)) assert.ok(existsSync(`public${path}`), `${file} uses ${path}`);
    for (const [, v] of text.matchAll(/\/media\/([\w-]+)\.mp4/g)) assert.ok(existsSync(`public/media/${v}-poster.webp`), `${file}: ${v} needs a poster`);
  }
});
test('every project says where it stands', () => {
  for (const [file, text] of load('src/content/projects')) assert.ok(getField(text, 'status').length > 5, file);
});
test('a title with quotes, colons and line breaks survives a round trip', () => {
  const title = 'He said: "it\'s #1" \\ done';
  assert.equal(getField(devlogFile({ title, date: '2027-01-01', kind: 'ship', body: 'x' }), 'title'), title);
  const p = projectFile({ title, summary: 'a', status: 'b', year: '2027', body: 'text' });
  assert.equal(getField(p, 'title'), title);
  assert.equal(split(p).body.trim(), 'text');
});
test('editing changes only the fields it is given', () => {
  for (const [file, text] of all) {
    const out = edit(text, { status: 'New $& status' });
    assert.equal(getField(out, 'status'), 'New $& status', file);
    assert.equal(split(out).body.trim(), split(text).body.trim(), file);
    const other = (t) => split(t).head.split('\n').filter((l) => !l.startsWith('status:')).join('\n');
    assert.equal(other(out), other(text), file);
  }
});
test('slugs are safe file names', () => {
  assert.equal(slugify('  Café: Bot v2! '), 'cafe-bot-v2');
});
