// Finishes every page after it is drawn: puts in the sections, texts and pictures that were added or changed in the page
// editor (src/edits), and leaves the marks the editor needs to find its way back to the source.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { parse, ELEMENT_NODE, TEXT_NODE } from 'ultrahtml';
import { figure, section, place } from './scripts/edit/sections.js';
import { url } from './lib.js';

const roles = ['robotics', 'electrical', 'embedded', 'software'];
/** The file in src/edits that a page's changes live in. The role pages are the home page in another order, so they share one. */
function scopeOf(path) {
  const p = path.slice(import.meta.env.BASE_URL.replace(/\/$/, '').length).replace(/^\/|\/$/g, '');
  if (!p || roles.includes(p)) return 'home';
  return p === 'resume' || /^(projects|devlog)\/[\w.-]+$/.test(p) ? p : null;
}
const blob = (path) => {
  if (!existsSync(path)) return null;
  const data = readFileSync(path);
  return createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');
};

// Text written straight into a layout. It is recognized by its original words, so a change to those words in the layout
// wins over an older edit made on the site.
const INLINE = new Set(['a', 'b', 'strong', 'em', 'i', 'code', 'br', 'small', 'sup', 'sub', 'span']);
const SKIP = new Set(['script', 'style', 'svg', 'nav', 'button', 'select', 'template', 'label', 'video', 'iframe', 'title']);
const SKIP_CLASS = /\b(scene|btn|onward|notes|latest|plist|logs|switch|hud|list|meta|vh|added|graphics|skip|link|go|more)\b/;
const own = (n) => Object.keys(n.attributes).some((k) => k.startsWith('data-') && !k.startsWith('data-astro-') && k !== 'data-s');
const elements = (n) => n.children.filter((c) => c.type === ELEMENT_NODE);
const plain = (n) => elements(n).every((c) => INLINE.has(c.name) && !own(c) && plain(c));
const hash = (s) => createHash('sha1').update(s.replace(/ data-astro-[\w-]+(="[^"]*")?/g, '').replace(/\s+/g, ' ').trim()).digest('hex').slice(0, 8);

export function finish(html, scope) {
  const file = `src/edits/${scope}.json`;
  const edits = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  const tree = parse(html);
  const cuts = [];
  const seen = { text: new Set(), images: new Set() };
  const built = [];
  const count = new Map();
  const insert = (pos, text) => cuts.push([pos, pos, text]);
  const mark = (n, text) => insert(n.loc[0].start + 1 + n.name.length, text);

  (function walk(n, inside) {
    if (n.type !== ELEMENT_NODE) return (n.children ?? []).forEach((c) => walk(c, inside));
    const a = n.attributes;
    if (n.name === 'main') inside = true;
    if (!inside) return n.children.forEach((c) => walk(c, false));
    if ('data-s' in a) {
      built.push([a['data-s'], n.loc[1].end]);
      if (edits.hidden?.includes(a['data-s'])) mark(n, ' hidden data-hidden');
    }
    if (n.name === 'img' && a.src?.includes('/media/') && !own(n) && !SKIP_CLASS.test(a.class ?? '')) {
      const id = hash(a.src);
      const now = edits.images?.[id];
      if (!now) mark(n, ` data-i="${id}"`);
      else {
        seen.images.add(id);
        const open = html.slice(n.loc[0].start, n.loc[0].end);
        cuts.push([n.loc[0].start, n.loc[0].end, open.replace('<img', `<img data-i="${id}"`).replace(/ src="[^"]*"/, () => ` src="${url(now.src)}"`).replace(/ alt="[^"]*"/, () => ` alt="${now.alt.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`)]);
      }
      return;
    }
    if (SKIP.has(n.name) || SKIP_CLASS.test(a.class ?? '') || own(n) && !('data-s' in a) && !/^(section|article|div|figure)$/.test(n.name) || 'data-b' in a || 'data-f' in a || 'data-k' in a || a['aria-hidden'] === 'true') return;
    if (n.children.some((c) => c.type === TEXT_NODE && /\p{L}|\d/u.test(c.value)) && plain(n) && n.name !== 'a') {
      const [from, to] = [n.loc[0].end, n.loc[1].start];
      // The same words twice on a page are two different texts.
      const words = hash(html.slice(from, to));
      const nth = count.set(words, (count.get(words) ?? 0) + 1).get(words);
      const id = nth > 1 ? `${words}-${nth}` : words;
      mark(n, ` data-t="${id}"`);
      if (edits.text?.[id]) { seen.text.add(id); cuts.push([from, to, edits.text[id].now]); }
      return;
    }
    n.children.forEach((c) => walk(c, true));
  })(tree, false);

  for (const kind of ['text', 'images']) for (const id of Object.keys(edits[kind] ?? {})) if (!seen[kind].has(id)) unused.set(`${file} ${id}`, edits[kind][id].was ?? edits[kind][id].src);
  const spots = place(edits.added ?? [], built.map(([id]) => id));
  for (const [id, end] of built) insert(end, spots.get(id).map((b) => section(b, { show: url, link: url })).join(''));

  // Later cuts first, so that earlier positions stay right.
  let out = html;
  cuts.map((c, i) => [...c, i]).sort((x, y) => y[0] - x[0] || y[3] - x[3]).forEach(([from, to, text]) => { out = out.slice(0, from) + text + out.slice(to); });

  const sources = new Set([file, 'src/site.json']);
  for (const [, id] of out.matchAll(/ data-k="((?:projects|devlog)\/[^":]+):/g)) sources.add(`src/content/${id}.md`);
  if (/^(projects|devlog)\//.test(scope)) sources.add(`src/content/${scope}.md`);
  const about = { scope, sources: Object.fromEntries([...sources].map((p) => [p, blob(p)])) };
  return out.replace('</body>', `<script type="application/json" id="page-source">${JSON.stringify(about)}</script></body>`);
}
const unused = new Map();
process.on('exit', () => { for (const [k, v] of unused) if (!/home\.json/.test(k)) console.warn(`An edit made on the site no longer matches anything: ${k} (${v})`); });

export const onRequest = async (ctx, next) => {
  const res = await next();
  const scope = scopeOf(ctx.url.pathname);
  if (!scope || !res.headers.get('content-type')?.includes('text/html')) return res;
  const headers = new Headers(res.headers);
  headers.delete('content-length');
  return new Response(finish(await res.text(), scope), { status: res.status, headers });
};
