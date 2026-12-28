import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { blocks, images, heading, inline, toHtml, setCell, escapeText, safeStart } from '../src/scripts/edit/md.js';
import { TEMPLATES, section, place, rows } from '../src/scripts/edit/sections.js';
import { Doc } from '../src/scripts/edit/doc.js';

const files = ['projects', 'devlog'].flatMap((d) => readdirSync(`src/content/${d}`).map((f) => [`${d}/${f}`, readFileSync(`src/content/${d}/${f}`, 'utf8')]));

test('a file nobody changed is written back exactly', () => {
  for (const [name, text] of files) assert.equal(new Doc(text).toString(), text, name);
});
test('changing one header value leaves every other line alone', () => {
  for (const [name, text] of files) {
    const d = new Doc(text);
    d.set('title', 'It\'s "new": #1');
    const [a, b] = [text.split('\n'), d.toString().split('\n')];
    assert.equal(a.length, b.length, name);
    assert.deepEqual(b.filter((l, i) => l !== a[i]).length, 1, `${name}\n${b.filter((l, i) => l !== a[i]).join('\n')}`);
    assert.equal(new Doc(d.toString()).data.title, 'It\'s "new": #1');
  }
});
test('facts and links can be changed, added and removed', () => {
  const d = new Doc('---\ntitle: a\nfacts:\n  - { label: Size, value: 1 m }\n  - { label: Drive, value: One motor }\nlinks:\n  - { label: Code, url: "https://example.com/a" }\n---\nText\n');
  d.set('facts.1.value', 'Two: motors');
  d.data.links.push({ label: 'Video', url: 'https://example.com' });
  const e = new Doc(d.toString());
  assert.equal(e.data.facts[1].value, 'Two: motors');
  assert.equal(e.data.links.length, 2);
  assert.equal(e.body, d.body);
});
test('changing one paragraph leaves the other blocks alone', () => {
  for (const [name, text] of files) {
    const d = new Doc(text);
    if (!d.blocks.length) continue;
    d.setBlock(0, 'New *words*');
    const e = new Doc(d.toString());
    assert.deepEqual(e.blocks.slice(1).map((b) => b.raw), d.blocks.slice(1).map((b) => b.raw), name);
    assert.equal(e.blocks[0].raw, 'New *words*');
    assert.equal(e.head, d.head, name);
  }
});
test('a renamed heading keeps the name its layout looks for', () => {
  const d = new Doc('---\ntitle: a\n---\n## Next\n\nText\n');
  d.setHeading(0, 'What comes next');
  assert.match(d.toString(), /## What comes next <!-- Next -->/);
  const e = new Doc(d.toString());
  assert.equal(heading(e.blocks[0].raw).key, 'Next');
  e.setHeading(0, 'Next');
  assert.match(e.toString(), /## Next\n/);
});
test('pictures and table cells survive a change', () => {
  const [p] = images('![a \\[b\\]](/media/x.webp "He said \\"hi\\"")');
  assert.deepEqual(p, { src: '/media/x.webp', alt: 'a [b]', caption: 'He said "hi"' });
  const d = new Doc('---\ntitle: a\n---\n![a](/media/x.webp "one") ![b](/media/y.webp)\n');
  d.blocks[0].pics[1].caption = 'say "two"';
  assert.deepEqual(new Doc(d.toString()).blocks[0].pics[1], { src: '/media/y.webp', alt: 'b', caption: 'say "two"' });
  assert.equal(setCell('| a | b |\n| --- | --- |\n| 1 | 2 |', 1, 1, 'x|y'), '| a | b |\n| --- | --- |\n| 1 | x\\|y |');
});
test('typed text can not turn into markup', () => {
  for (const t of ['# not a heading', '1. not a list', '- nor this', 'a * b * c', '<img src=x onerror=alert(1)>', '[x](javascript:alert(1))', 'snake_case_name', 'a \\ b', '&lt;b&gt;']) {
    const html = toHtml(safeStart(escapeText(t)));
    assert.doesNotMatch(html, /<(h\d|li|em|strong|a|img)\b/, t);
    assert.match(html, /^<p>/, t);
  }
  assert.doesNotMatch(inline('[x](javascript:alert(1))'), /href/);
  assert.equal(blocks('a\n\n- b\n\n- c\n\nd\n## e\nf').length, 5);
});
test('every template draws, with and without content, and lines stay in rows', () => {
  const fill = (v) => (typeof v === 'string' ? 'Words' : Array.isArray(v) ? v.map(fill) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'src' ? '/media/x.webp' : fill(x)])));
  for (const [type, t] of Object.entries(TEMPLATES)) {
    const empty = { id: 'a', type, ...t.make() };
    assert.equal(section(empty), '', `${type} should not show when it is empty`);
    assert.match(section(empty, { edit: true }), /data-added="a"/, type);
    const full = { ...empty, ...fill(t.make()), id: 'a', type, url: 'https://youtu.be/gkjLtGN1tb8' };
    for (const tint of [false, true]) {
      const html = section({ ...full, tint });
      assert.match(html, /^<section class="(full|wrap sect g) added/, type);
      assert.doesNotMatch(html, /data-(p|pf|hint|rich)/, type);
      assert.equal(html.match(/<(section|div|figure|dl|ol)\b/g).length, html.match(/<\/(section|div|figure|dl|ol)>/g).length, type);
    }
  }
  assert.equal(rows([1, 1, 1, 1, 1, 1, 1]).reduce((a, b) => a + b), 7);
  const spots = place([{ id: 1, after: 'b' }, { id: 2, after: 'gone' }], ['a', 'b', 'c']);
  assert.deepEqual([...spots.values()].map((l) => l.map((x) => x.id)), [[], [1], [2]]);
});
test('files the page editor wrote are sound', () => {
  const walk = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${d}/${e.name}`) : e.name.endsWith('.json') ? [`${d}/${e.name}`] : [])) : []);
  for (const f of walk('src/edits')) {
    const e = JSON.parse(readFileSync(f, 'utf8'));
    for (const { src } of Object.values(e.images ?? {})) assert.ok(existsSync(`public${src}`), `${f} uses ${src}`);
    for (const b of e.added ?? []) {
      assert.ok(TEMPLATES[b.type], `${f}: ${b.type}`);
      for (const i of b.images ?? []) if (i.src) assert.ok(existsSync(`public${i.src}`), `${f} uses ${i.src}`);
    }
  }
});
