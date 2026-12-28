import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { slugify, devlogFile, projectFile } from '../src/scripts/admin/content.js';
import { Doc } from '../src/scripts/edit/doc.js';

const load = (dir) => readdirSync(dir).filter((f) => f.endsWith('.md')).map((f) => [f, readFileSync(`${dir}/${f}`, 'utf8')]);
const all = [...load('src/content/projects'), ...load('src/content/devlog')];

test('every image and video named in the content exists', () => {
  for (const [file, text] of all) {
    for (const [path] of text.matchAll(/\/(?:media|posters)\/[\w.-]+/g)) assert.ok(existsSync(`public${path}`), `${file} uses ${path}`);
    for (const [, v] of text.matchAll(/\/media\/([\w-]+)\.mp4/g)) assert.ok(existsSync(`public/media/${v}-poster.webp`), `${file}: ${v} needs a poster`);
  }
});
test('every project says where it stands', () => {
  for (const [file, text] of load('src/content/projects')) assert.ok(new Doc(text).data.status?.trim(), file);
});
test('a title with quotes, colons and line breaks survives a round trip', () => {
  const title = 'He said: "it\'s #1" \\ done';
  assert.equal(new Doc(devlogFile({ title, date: '2027-01-01', kind: 'ship', body: 'x' })).data.title, title);
  const p = new Doc(projectFile({ title, summary: 'a', status: 'b', year: '2027', body: 'text' }));
  assert.equal(p.data.title, title);
  assert.equal(p.body.trim(), 'text');
});
test('slugs are safe file names', () => {
  assert.equal(slugify('  Café: Bot v2! '), 'cafe-bot-v2');
});
