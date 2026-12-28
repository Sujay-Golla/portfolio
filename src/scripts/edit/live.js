// The page editor. It opens on the real page for whoever is signed in, and saves to the repository through GitHub.
//   Text and pictures that come from src/content go back to their Markdown file.
//   Text and pictures written into a layout, and sections added here, go to src/edits/<page>.json.
import site from '../../site.json';
import { github } from '../admin/github.js';
import { token } from '../admin/token.js';
import { prepare, upload } from '../admin/photo.js';
import { slugify } from '../admin/content.js';
import { blockMd, cleanHtml, line, plain, richMd } from './dom.js';
import { Doc } from './doc.js';
import { heading } from './md.js';
import { figure, place, rows, section, spec, TEMPLATES } from './sections.js';
import { url } from './base.js';
import { bar, choose, dialog, el, form, formatBar, layer, note, thumb } from './ui.js';

const about = JSON.parse(document.getElementById('page-source').textContent);
const { scope, sources } = about;
const EDITS = `src/edits/${scope}.json`;
const main = document.getElementById('main');
const kind = scope.split('/')[0];
const pageDoc = /^(projects|devlog)\//.test(scope) ? scope : null;
const $$ = (s, from = main) => [...from.querySelectorAll(s)];

let api;
let edits;
let editsText = '';
let siteData;
let siteText = '';
const docs = new Map(); // 'projects/dum-e' -> Doc
const shas = { ...sources }; // the version of each file this page is based on
const uploads = new Map(); // address on the site -> { blob, url, saved }
const show = (src) => uploads.get(src)?.url ?? url(src);

/* Starting */

/** A small button for the signed-in owner. Opens the editor straight away if they were editing the page before this one. */
export function offer() {
  if (sessionStorage.getItem('editing') || location.hash === '#edit') return start();
  const b = el('button', { className: 'ed-open', type: 'button' }, 'Edit this page');
  b.addEventListener('click', () => { sessionStorage.setItem('editing', 'yes'); if (scope === 'home' && !document.documentElement.classList.contains('simple')) location.reload(); else { b.remove(); start(); } });
  layer().append(b);
}

async function start() {
  sessionStorage.setItem('editing', 'yes');
  if (location.hash === '#edit') history.replaceState(null, '', location.pathname);
  bar.say('Opening the editor...');
  try {
    api = github(site.repo, token.get());
    const now = await api.files();
    const old = Object.keys(sources).filter((p) => (now.get(p) ?? null) !== sources[p]);
    if (old.length) return catchUp(now);
    const texts = new Map(await Promise.all(Object.entries(sources).filter(([, sha]) => sha).map(async ([p, sha]) => [p, await api.read(sha)])));
    for (const [p, text] of texts) if (p.startsWith('src/content/')) docs.set(p.slice(12, -3), new Doc(text));
    editsText = texts.get(EDITS) ?? '';
    edits = { text: {}, images: {}, hidden: [], added: [], ...(editsText ? JSON.parse(editsText) : {}) };
    siteText = texts.get('src/site.json');
    siteData = JSON.parse(siteText);
  } catch (e) {
    if (/token/.test(e.message)) token.clear();
    bar.say(e.message, { bad: true, actions: [['Go to site admin', () => { location.href = url('/admin/'); }]] });
    return;
  }
  open();
}

/** This page was built before the last save. Waits for the new one, because its text would no longer match the files. */
async function catchUp(now) {
  bar.say('Your last change is still being published. Editing opens by itself when it’s ready, usually within two minutes.', { actions: [['Stop editing', leave]] });
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 6000));
    const live = await pageNow();
    if (live && Object.entries(live.sources).every(([p, sha]) => (now.get(p) ?? null) === sha)) return location.reload();
  }
  bar.say('This is taking longer than usual.', { bad: true, actions: [['See what GitHub is doing', () => window.open(`${site.repo.owner && `https://github.com/${site.repo.owner}/${site.repo.name}`}/actions`, '_blank', 'noopener')], ['Stop editing', leave]] });
}
async function pageNow() {
  try {
    const html = await (await fetch(`${location.pathname}?t=${Date.now()}`, { cache: 'no-store' })).text();
    return JSON.parse(new DOMParser().parseFromString(html, 'text/html').getElementById('page-source').textContent);
  } catch { return null; }
}

/* Text. Each box you type in gets a reader that puts its text back where it came from. */

const touched = new Set();
const invalid = (m) => { throw new Error(m); };
function editable(box, read, { rich = false, format = false, hint = '' } = {}) {
  box.contentEditable = rich || format ? 'true' : 'plaintext-only';
  if (box.contentEditable === 'inherit') box.contentEditable = 'true';
  box.classList.add('ed-text');
  box.spellcheck = true;
  if (format) box.dataset.format = '';
  if (rich) box.dataset.rich = '';
  if (hint) box.dataset.hint = hint;
  const empty = () => box.classList.toggle('ed-empty', !box.textContent.trim() && !box.querySelector('figure, table, li'));
  empty();
  box.addEventListener('input', () => { touched.add(read); empty(); changed(); });
  box.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || rich || e.isComposing) return;
    e.preventDefault();
    if (box.tagName === 'PRE') document.execCommand('insertLineBreak');
  });
  if (rich) box.addEventListener('focus', () => { if (!box.textContent.trim() && !box.firstElementChild) { box.innerHTML = '<p><br></p>'; getSelection().setPosition(box.firstChild, 0); } });
  box.addEventListener('paste', (e) => {
    // Pasted text takes the look of the page, not of where it came from.
    e.preventDefault();
    const text = e.clipboardData.getData('text/plain').replace(/\r\n/g, '\n');
    if (box.tagName === 'PRE') return void document.execCommand('insertText', false, text);
    const parts = rich ? text.split(/\n\s*\n/) : [text];
    parts.filter((p) => p.trim()).forEach((p, i) => { if (i) document.execCommand('insertParagraph'); document.execCommand('insertText', false, p.replace(/\s*\n\s*/g, ' ')); });
  });
}
/** One value from a header, such as projects/dum-e:status. The same value elsewhere on the page follows along. */
function field(box) {
  const [id, name] = box.dataset.k.split(':');
  editable(box, () => {
    const v = plain(box);
    if (id === 'site') siteData[name] = v; else docs.get(id).set(name, v);
  });
  box.addEventListener('input', () => $$(`[data-k="${CSS.escape(box.dataset.k)}"]`, document).forEach((o) => { if (o !== box) o.textContent = box.textContent; }));
}

const own = new WeakMap(); // a paragraph on the page -> what it looked like, and its Markdown
/** The text of one section: several blocks of the Markdown body, which can be split, joined, added and removed. */
function prose(box) {
  const doc = docs.get(pageDoc);
  const text = [...box.children].filter((c) => c.dataset.b && c.tagName !== 'TABLE');
  const ids = text.map((c) => Number(c.dataset.b));
  text.forEach((c) => own.set(c, { html: c.innerHTML, md: doc.blocks[c.dataset.b].raw }));
  $$('table, .gal, figure', box).forEach((c) => { c.contentEditable = 'false'; });
  const title = box.closest('.part')?.querySelector('h2 [data-b]');
  if (!ids.length && !title) return;
  const read = (keep) => {
    const got = new Map(ids.map((i) => [i, []]));
    let at = ids[0];
    for (const n of box.childNodes) {
      if (n.nodeType === 3 ? !n.data.trim() : n.nodeType !== 1 || n.matches('table, .gal, figure')) continue;
      if (ids.includes(Number(n.dataset?.b ?? -1))) at = Number(n.dataset.b);
      const before = own.get(n);
      const md = before && before.html === n.innerHTML ? before.md : blockMd(n);
      if (keep && n.nodeType === 1) own.set(n, { html: n.innerHTML, md });
      if (md) (got.get(at) ?? got.set(at, []).get(at)).push(md);
    }
    if (ids.length) got.forEach((mds, i) => doc.setBlock(i, mds.join('\n\n')));
    else doc.setTail(Number(title.dataset.b), (got.get(undefined) ?? []).join('\n\n'));
  };
  box.edReset = () => read(true);
  editable(box, () => read(false), { rich: true, format: true, hint: 'Write here' });
}

function textAll() {
  document.execCommand('defaultParagraphSeparator', false, 'p');
  $$('[data-k]', document).forEach((b) => (/^(IMG|VIDEO)$/.test(b.tagName) || b.tagName === 'FIGURE' ? 0 : field(b)));
  if (pageDoc) {
    const doc = docs.get(pageDoc);
    $$('span[data-b]').forEach((b) => editable(b, () => doc.setHeading(Number(b.dataset.b), line(b)), { hint: heading(doc.blocks[b.dataset.b].raw)?.key }));
    $$('.prose:not(.added *)').forEach(prose);
    $$('[data-cell]').forEach((b) => { 
      const [n, r, c] = b.dataset.cell.split('.').map(Number);
      let first = line(b);
      b.edReset = () => { first = line(b); };
      editable(b, () => { const now = line(b); doc.setCell(n, r, c, now === first ? null : now); }, { format: true });
    });
  }
  $$('[data-t]').forEach((b) => {
    const id = b.dataset.t;
    const first = cleanHtml(b);
    const before = edits.text[id];
    editable(b, () => {
      const now = cleanHtml(b);
      if (now === first) { if (before) edits.text[id] = before; else delete edits.text[id]; } else edits.text[id] = { was: before?.was ?? first, now };
    }, { format: true });
  });
}

/* Pictures. Every one on the page has a handle that can read and change it. */

const handles = new Map(); // element -> { list, item } for pictures in a list, or { get, set } for the only one of its kind
const sizes = new Map(); // address -> { w, h, paper }
const stem = (file) => `${scope.split('/').pop()}-${slugify(file.name.replace(/\.\w+$/, '')).slice(0, 24) || 'picture'}`;
const full = (i) => ({ ...i, ...(sizes.get(i.src) ?? {}), ...(i.w ? { w: i.w, h: i.h, paper: i.paper } : {}) });

function pictures() {
  const doc = docs.get(pageDoc);
  $$('figure[data-f], figure[data-k]').forEach((f) => {
    const [n, i] = f.dataset.f ? f.dataset.f.split('.').map(Number) : [];
    const list = f.dataset.f ? doc.blocks[n].pics : doc.value('images');
    const item = list[f.dataset.f ? i : Number(f.dataset.k.split('.').pop())];
    const s = f.style;
    sizes.set(item.src, { w: Number(s.getPropertyValue('--r')) * Number(s.getPropertyValue('--h')), h: Number(s.getPropertyValue('--h')), paper: f.classList.contains('paper') });
    handles.set(f, { list, item });
  });
  // Bound together afterwards, so that no list changes while its places are being read.
  for (const [f, h] of handles) if (h.list) caption(f, h);
  $$('img[data-k], video[data-k]').forEach((p) => {
    const [id, name] = p.dataset.k.split(':');
    const d = docs.get(id);
    const alt = name === 'video' ? 'videoAlt' : 'coverAlt';
    handles.set(p, { video: name === 'video', get: () => ({ src: d.value(name), alt: d.value(alt) ?? '' }), set: (i) => { d.set(name, i.src); d.set(alt, i.alt); } });
  });
  $$('img[data-i]').forEach((p) => {
    const first = { src: url.off(p.getAttribute('src')), alt: p.alt };
    handles.set(p, { get: () => edits.images[p.dataset.i] ?? first, set: (i) => { edits.images[p.dataset.i] = { src: i.src, alt: i.alt }; } });
  });
  for (const p of handles.keys()) dropzone(p);
}
/** Caption under a picture. An empty one is only there while editing. */
function caption(f, h) {
  if (!h.item.src) return;
  let c = f.querySelector('figcaption');
  if (!c) f.append(c = document.createElement('figcaption'));
  editable(c, () => { const v = plain(c); if (v) h.item.caption = v; else delete h.item.caption; }, { hint: 'Add a caption' });
}
/** Draws a listed picture again after it changed. */
function redraw(f, h) {
  const box = document.createElement('div');
  box.innerHTML = figure(full(h.item), {}, show);
  const n = box.firstChild;
  for (const c of f.classList) if (!['shot', 'paper', 'empty'].includes(c)) n.classList.add(c);
  f.replaceWith(n);
  handles.delete(f);
  handles.set(n, h);
  caption(n, h);
  dropzone(n);
  relay(n.closest('.gal'));
  return n;
}
/** Lines a gallery up again. */
function relay(gal) {
  if (!gal) return;
  const figs = $$('figure', gal);
  const num = (f, k) => Number(f.style.getPropertyValue(k));
  let at = 0;
  const lines = rows(figs.map((f) => num(f, '--r'))).map((n) => {
    const part = figs.slice(at, at += n);
    const tall = Math.min(720, ...part.map((f) => Math.max(320, num(f, '--h') * 1.2)));
    const r = el('div', { className: 'gal-row' });
    r.style.setProperty('--w', `${Math.round(part.reduce((s, f) => s + num(f, '--r'), 0) * tall + (n - 1) * 24)}px`);
    r.append(...part);
    return r;
  });
  gal.replaceChildren(...lines);
}

const pick = (accept, many = false) => new Promise((done) => {
  const i = el('input', { type: 'file', accept, multiple: many });
  i.addEventListener('change', () => done([...i.files]));
  i.addEventListener('cancel', () => done([]));
  i.click();
});
async function take(file) {
  bar.say(`Preparing ${file.name}...`);
  const { img, files } = await prepare(file, stem(file));
  for (const f of files) uploads.set(f.src, { blob: f.blob, url: URL.createObjectURL(f.blob) });
  const { src, ...size } = img;
  sizes.set(src, size);
  return img;
}
async function guard(work) { try { await work(); } catch (e) { changed(); note(e.message, { bad: true }); } }

async function replace(p, files) {
  const h = handles.get(p);
  const onlyVideo = h.video;
  files ??= await pick(onlyVideo ? 'video/mp4' : h.list ? 'image/*,video/mp4' : 'image/*', !!h.added && !h.item.src);
  if (!files.length) return;
  await guard(async () => {
    const isVideo = /^video\//.test(files[0].type);
    if (onlyVideo && !isVideo) invalid('This place holds a video. Choose an .mp4 file.');
    if (!h.list && !onlyVideo && isVideo) invalid('This place holds a picture. Choose an image file.');
    if (h.list) {
      // Several files chosen for an empty place fill the empty places after it, then add new ones.
      const slots = [h.item, ...(h.item.src ? [] : h.list.slice(h.list.indexOf(h.item) + 1).filter((i) => !i.src))];
      const grows = h.added && TEMPLATES[h.added.type].add === 'images';
      let last = h.item;
      for (const [n, file] of files.entries()) {
        const img = await take(file);
        let item = slots[n];
        if (!item) { if (!grows) break; item = { src: '', alt: '', caption: '' }; h.list.splice(h.list.indexOf(last) + 1, 0, item); }
        Object.assign(item, h.added ? img : { src: img.src });
        if (n || !item.alt) item.alt = '';
        else item.alt = '';
        last = item;
      }
      if (h.added) draw(); else p = redraw(p, h);
    } else {
      const img = await take(files[0]);
      h.set({ src: img.src, alt: '' });
      $$(`[data-k="${CSS.escape(p.dataset.k ?? '-')}"], [data-i="${p.dataset.i ?? '-'}"]`).forEach((o) => {
        if (o.tagName === 'VIDEO') o.poster = show(img.src.replace('.mp4', '-poster.webp'));
        o.src = show(img.src);
      });
      if (p.tagName === 'VIDEO') docs.get(p.dataset.k.split(':')[0]).set('cover', img.src.replace('.mp4', '-poster.webp'));
    }
    changed();
    note('Picture replaced. Add a short description so that people who can’t see it know what it shows.', { actions: [['Describe it', () => describe(h)]] });
  });
}
async function describe(h) {
  const now = h.list ? h.item : h.get();
  const out = await form('Describe this picture', [{ name: 'alt', label: 'What does it show?', value: now.alt ?? '', help: 'One sentence. It’s read aloud to people who can’t see the picture, and shown if the picture doesn’t load.' }]);
  if (!out) return;
  if (h.list) h.item.alt = out.alt; else h.set({ ...now, alt: out.alt });
  for (const [p, o] of handles) if (o === h || (h.list && o.item === h.item)) { const m = p.matches('img, video') ? p : p.querySelector('img, video'); if (m?.tagName === 'IMG') m.alt = out.alt; else m?.setAttribute('aria-label', out.alt); }
  changed();
}
/** Swaps a picture with its neighbour in the same gallery. */
function shift(p, by) {
  const figs = $$('figure', p.closest('.gal'));
  const q = figs[figs.indexOf(p) + by];
  if (!q) return;
  const [a, b] = [handles.get(p), handles.get(q)];
  flush();
  const [x, y] = [{ ...a.item }, { ...b.item }];
  for (const [to, from] of [[a.item, y], [b.item, x]]) { for (const k of Object.keys(to)) delete to[k]; Object.assign(to, from); }
  if (a.added) draw(); else { redraw(p, a); redraw(q, b); }
  changed();
}
async function another(p) {
  const h = handles.get(p);
  const files = await pick('image/*,video/mp4', true);
  if (!files.length) return;
  await guard(async () => {
    flush();
    let after = p;
    let last = h.item;
    for (const file of files) {
      const img = await take(file);
      const item = h.added ? { ...img, alt: '', caption: '' } : { src: img.src, alt: '' };
      h.list.splice(h.list.indexOf(last) + 1, 0, item);
      last = item;
      if (!h.added) { const f = el('figure'); after.after(f); after = redraw(f, { list: h.list, item }); }
    }
    if (h.added) draw();
    changed();
  });
}
function removePicture(p) {
  const h = handles.get(p);
  flush();
  const n = h.list.indexOf(h.item);
  h.list.splice(n, 1);
  const gal = p.closest('.gal');
  if (h.added) draw(); else {
    const next = p.nextElementSibling ?? p.parentElement.nextElementSibling?.firstElementChild ?? null;
    p.remove();
    handles.delete(p);
    relay(gal);
    note('Picture removed.', { actions: [['Undo', () => { h.list.splice(n, 0, h.item); const f = el('figure'); if (next?.isConnected) next.before(f); else (gal?.lastElementChild ?? gal)?.append(f); if (!f.isConnected) return; redraw(f, h); changed(); }]] });
    changed();
    return;
  }
  note('Picture removed.', { actions: [['Undo', () => { h.list.splice(n, 0, h.item); draw(); changed(); }]] });
  changed();
}
function dropzone(p) {
  p.addEventListener('dragover', (e) => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); p.classList.add('ed-over'); } });
  p.addEventListener('dragleave', () => p.classList.remove('ed-over'));
  p.addEventListener('drop', (e) => { e.preventDefault(); p.classList.remove('ed-over'); const f = [...e.dataTransfer.files]; if (f.length) replace(p, f); });
}

/* Sections added from the templates */

const builtIds = () => $$('[data-s]').map((s) => s.dataset.s);
const put = (o, path, v) => { const keys = path.split('.'); const last = keys.pop(); keys.reduce((x, k) => x[k], o)[last] = v; };
/** Reads boxes that were typed in but not read yet. */
const flush = () => { touched.forEach((read) => read()); touched.clear(); };

function draw() {
  $$('.added').forEach((s) => s.remove());
  for (const p of handles.keys()) if (!p.isConnected) handles.delete(p);
  for (const [id, list] of place(edits.added, builtIds())) {
    let after = main.querySelector(`[data-s="${CSS.escape(id)}"]`);
    for (const b of list) {
      const box = el('template');
      box.innerHTML = section(b, { edit: true, show, link: url });
      const s = box.content.firstChild;
      after.after(s);
      after = s;
      bind(s, b);
    }
  }
}
function bind(s, b) {
  $$('[data-p]', s).forEach((box) => {
    const rich = 'rich' in box.dataset;
    const code = box.tagName === 'PRE';
    editable(box, () => put(b, box.dataset.p, code ? box.innerText.replace(/\n$/, '') : rich ? richMd(box) : line(box)), { rich, format: rich || box.tagName === 'DD', hint: box.dataset.hint });
  });
  $$('[data-pf]', s).forEach((f) => {
    const item = b.images[f.dataset.pf];
    const h = { list: b.images, item, added: b };
    handles.set(f, h);
    caption(f, h);
    dropzone(f);
    f.querySelector(':scope > button')?.addEventListener('click', () => replace(f));
  });
  $$('[data-drop-item]', s).forEach((x) => x.addEventListener('click', () => {
    flush();
    const n = Number(x.dataset.dropItem);
    const [gone] = b.items.splice(n, 1);
    draw(); changed();
    note(`Removed one ${TEMPLATES[b.type].word}.`, { actions: [['Undo', () => { b.items.splice(n, 0, gone); draw(); changed(); }]] });
  }));
  s.querySelector('[data-url]')?.addEventListener('change', (e) => { flush(); b.url = e.target.value.trim(); draw(); changed(); });
}
async function add(after, before) {
  const type = await choose('Add a section', Object.entries(TEMPLATES).map(([value, t]) => ({ value, label: t.name, art: thumb(value) })));
  if (!type) return;
  flush();
  const b = { id: Math.random().toString(36).slice(2, 8), type, after, ...TEMPLATES[type].make() };
  const at = before ? edits.added.indexOf(before) + 1 : edits.added.findIndex((x) => x.after === after);
  edits.added.splice(at < 0 ? edits.added.length : at, 0, b);
  draw(); changed();
  const s = main.querySelector(`[data-added="${b.id}"]`);
  s.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  s.querySelector('.ed-text')?.focus({ preventScroll: true });
}
function move(b, by) {
  flush();
  const ids = builtIds();
  const spots = place(edits.added, ids);
  const home = [...spots].find(([, l]) => l.includes(b))[0];
  const list = spots.get(home);
  const n = list.indexOf(b);
  edits.added = [...spots].flatMap(([id, l]) => l.map((x) => { x.after = id; return x; }));
  const swap = list[n + by];
  if (swap) {
    const [i, j] = [edits.added.indexOf(b), edits.added.indexOf(swap)];
    [edits.added[i], edits.added[j]] = [edits.added[j], edits.added[i]];
  } else {
    // Past the end of its group: it hops over the built-in section next to it.
    const to = ids[ids.indexOf(home) + by];
    if (!to || (by < 0 && to === 'cover')) return;
    edits.added.splice(edits.added.indexOf(b), 1);
    b.after = to;
    const first = edits.added.findIndex((x) => x.after === to);
    if (by > 0) edits.added.splice(first < 0 ? edits.added.length : first, 0, b);
    else { const last = edits.added.findLastIndex((x) => x.after === to); edits.added.splice(last < 0 ? edits.added.length : last + 1, 0, b); }
  }
  draw(); changed();
  main.querySelector(`[data-added="${b.id}"]`).scrollIntoView({ block: 'nearest' });
}

/* The buttons that float over the page. They sit in their own layer, so they can't push the page around. */

let tools;
let hovered;
let pictured;
function floats() {
  tools = layer();
  const adders = el('div');
  const sec = el('div', { className: 'ed-tools ed-section', hidden: true });
  const pic = el('div', { className: 'ed-tools ed-picture', hidden: true });
  tools.append(adders, sec, pic);
  const btn = (label, run, extra = {}) => { const b = el('button', { type: 'button', ...extra }, label); b.addEventListener('click', run); return b; };
  const at = (n) => { const r = n.getBoundingClientRect(); return { top: r.top + scrollY, left: r.left + scrollX, right: r.right + scrollX, bottom: r.bottom + scrollY, width: r.width }; };

  const all = () => $$('[data-s], [data-added]');
  const canAdd = kind !== 'resume';
  function boundaries() {
    if (!canAdd) return;
    const spots = all().filter((s) => s.offsetHeight && s.dataset.s !== 'cover');
    while (adders.children.length > spots.length) adders.lastChild.remove();
    spots.forEach((s, i) => {
      const b = adders.children[i] ?? adders.appendChild(btn('Add section', () => { const t = b.edFor; const own = edits.added.find((x) => x.id === t.dataset.added); add(own ? own.after : t.dataset.s, own); }, { className: 'ed-add' }));
      b.edFor = s;
      b.style.top = `${at(s).bottom + 28}px`; // clear of a caption at the end of the section
    });
    follow();
  }
  function follow() {
    if (hovered && !hovered.isConnected) { hovered = null; sec.hidden = true; }
    if (pictured && !pictured.isConnected) { pictured = null; pic.hidden = true; }
    if (hovered) { const r = at(hovered); sec.style.top = `${Math.min(Math.max(r.top + 52, scrollY + 10), r.bottom - 60)}px`; sec.style.right = `${Math.max(12, (document.documentElement.clientWidth - 1240) / 2)}px`; }
    if (pictured) { const r = at(pictured.querySelector?.('img, video') ?? pictured); pic.style.top = `${Math.max(r.top + 10, Math.min(scrollY + 64, r.bottom - 60))}px`; pic.style.left = `${Math.max(8, r.left + 10)}px`; pic.style.maxWidth = `${Math.max(200, r.width - 20)}px`; }
  }
  function overSection(s) {
    if (s === hovered) return;
    hovered = s;
    const b = edits.added.find((x) => x.id === s.dataset.added);
    if (b) {
      const t = TEMPLATES[b.type];
      const redo = (f) => () => { flush(); f(); draw(); changed(); hovered = null; overSection(main.querySelector(`[data-added="${b.id}"]`) ?? s); follow(); };
      sec.replaceChildren(
        ...(t.add ? [btn(`Add ${t.word}`, t.add === 'images' ? () => another($$('[data-pf]', hovered).at(-1) ?? hovered) : redo(() => { if (b.items.length < (t.max ?? 40)) b.items.push(t.item()); else note(`This section holds up to ${t.max}.`); }))] : []),
        ...(t.flip ? [btn('Swap sides', redo(() => { b.flip = !b.flip; }))] : []),
        btn(b.tint ? 'Plain background' : 'Tinted background', redo(() => { b.tint = !b.tint; })),
        btn('Move up', () => move(b, -1)), btn('Move down', () => move(b, 1)),
        btn('Duplicate', redo(() => { const c = { ...structuredClone(b), id: Math.random().toString(36).slice(2, 8) }; edits.added.splice(edits.added.indexOf(b) + 1, 0, c); })),
        btn('Delete', () => { flush(); const n = edits.added.indexOf(b); edits.added.splice(n, 1); draw(); changed(); note('Section deleted.', { actions: [['Undo', () => { edits.added.splice(n, 0, b); draw(); changed(); }]] }); }, { className: 'ed-danger' }),
      );
      if (t.add === 'images' && !b.images.length) sec.firstChild.replaceWith(btn('Add picture', redo(() => b.images.push(t.item()))));
    } else {
      const id = s.dataset.s;
      const off = edits.hidden.includes(id);
      if (id === 'cover' || id === 'entry' || !canAdd) { sec.replaceChildren(); sec.hidden = true; return; }
      sec.replaceChildren(btn(off ? 'Show this section' : 'Hide this section', () => {
        edits.hidden = off ? edits.hidden.filter((x) => x !== id) : [...edits.hidden, id];
        s.classList.toggle('ed-hidden', !off);
        hovered = null; overSection(s); follow(); changed();
        if (!off) note('Visitors won’t see this section after you publish. It stays faded here so you can bring it back.');
      }));
    }
    sec.hidden = false;
  }
  function overPicture(p) {
    if (p === pictured) return;
    pictured = p;
    const h = handles.get(p);
    if (h.list && !h.item.src) {
      pic.replaceChildren(...(h.list.length > 1 ? [btn('Remove', () => removePicture(pictured), { className: 'ed-danger' })] : []));
      pic.hidden = !pic.children.length;
      return;
    }
    const gal = p.closest('.gal');
    const figs = gal ? $$('figure', gal) : [];
    const grows = gal && h.list && (!h.added || TEMPLATES[h.added.type].add === 'images');
    pic.replaceChildren(
      btn(h.video ? 'Replace video' : 'Replace', () => replace(pictured)),
      btn('Describe', () => describe(h)),
      ...(grows ? [btn('Add another', () => another(pictured))] : []),
      ...(figs.indexOf(p) > 0 ? [btn('◀', () => shift(pictured, -1), { ariaLabel: 'Move earlier' })] : []),
      ...(figs.length > 1 && figs.indexOf(p) < figs.length - 1 ? [btn('▶', () => shift(pictured, 1), { ariaLabel: 'Move later' })] : []),
      ...(h.list ? [btn('Remove', () => removePicture(pictured), { className: 'ed-danger' })] : []),
    );
    pic.hidden = false;
  }
  const seek = (e) => {
    const t = e.target;
    if (!(t instanceof Element) || t.closest('#ed')) return;
    const p = [...handles.keys()].find((x) => x.contains(t)) ?? underneath(e);
    if (p) overPicture(p); else if (pictured) { pictured = null; pic.hidden = true; }
    const s = t.closest('[data-s], [data-added]');
    if (s) overSection(s); else if (hovered) { hovered = null; sec.hidden = true; }
    follow();
  };
  // A cover picture lies under the title and text, so it's found by position.
  const underneath = (e) => (e.clientX === undefined || e.target.closest('.ed-text') ? null : [...handles.keys()].find((x) => !handles.get(x).list && inside(x.getBoundingClientRect(), e)));
  const inside = (r, e) => e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom;
  document.addEventListener('pointerover', seek);
  document.addEventListener('focusin', seek);
  document.addEventListener('scroll', follow, { passive: true });
  new ResizeObserver(boundaries).observe(document.body);
  new MutationObserver(boundaries).observe(main, { childList: true, subtree: true });
  addEventListener('load', boundaries);
  boundaries();
}

/* Page details: the values that have no place of their own on the page */

async function details() {
  flush();
  const d = docs.get(pageDoc);
  const get = (f) => d.value(f);
  if (kind === 'devlog') {
    const projects = [...(await api.files()).keys()].map((p) => p.match(/^src\/content\/projects\/(.+)\.md$/)?.[1]).filter(Boolean);
    const out = await form('Entry details', [
      { name: 'kind', label: 'Kind', options: [['devlog', 'Devlog'], ['ship', 'Ship']], value: get('kind') ?? 'devlog' },
      { name: 'project', label: 'Project', options: [['', 'None'], ...projects.map((p) => [p, p])], value: get('project') ?? '' },
      { name: 'date', label: 'Date', type: 'date', value: String(get('date')).slice(0, 10), required: true },
      { name: 'hours', label: 'Hours', type: 'number', value: get('hours') ?? '' },
      { name: 'draft', label: 'Hide this entry from visitors', type: 'checkbox', value: !!get('draft') },
    ], { wide: true });
    if (!out) return;
    d.set('kind', out.kind); d.set('project', out.project || undefined); d.set('date', out.date); d.set('hours', out.hours ? Number(out.hours) : undefined);
    if (out.draft || get('draft')) d.set('draft', out.draft || undefined);
    changed();
    return note('Details changed. The date, kind and hours on the page follow after you publish.');
  }
  const hero = { src: get('cover') };
  const out = await form('Project details', [
    { name: 'draft', label: 'Hide this project from visitors', type: 'checkbox', value: !!get('draft') },
    { name: 'team', label: 'Who you worked with', value: get('team') ?? '' },
    { name: 'facts', label: 'Facts under the cover', list: [['label', 'Name'], ['value', 'Value']], value: get('facts') ?? [] },
    { name: 'links', label: 'Links', list: [['label', 'Text'], ['url', 'Address']], value: get('links') ?? [] },
    { name: 'band', label: 'Light color', type: 'color', value: get('band') ?? '#f1f2f3' },
    { name: 'order', label: 'Place in the project list', type: 'number', value: get('order') ?? 100, help: '1 comes first.' },
    { name: 'cover', label: 'Picture for cards and link previews', picture: hero.src ? show(hero.src) : '' },
    ...['robotics', 'electrical', 'embedded', 'software'].map((r) => ({ name: r, label: `What the ${r[0].toUpperCase() + r.slice(1)} page says about it`, value: get(`angles.${r}`) ?? '', long: true, help: r === 'robotics' ? 'Leave one empty to use the summary there.' : '' })),
  ], { wide: true });
  if (!out) return;
  const bad = out.links.find((l) => !/^(https?:\/\/|mailto:|\/)/.test(l.url));
  if (bad) return note(`“${bad.url || bad.label}” isn’t a full address. Links start with https://. Nothing was changed.`, { bad: true });
  await guard(async () => {
    if (out.cover) d.set('cover', (await take(out.cover)).src);
    d.set('team', out.team || undefined);
    if (out.facts.length || get('facts')) d.set('facts', out.facts);
    if (out.links.length || get('links')) d.set('links', out.links);
    if (out.band.toLowerCase() !== (get('band') ?? '#f1f2f3').toLowerCase()) d.set('band', out.band);
    if (Number(out.order) !== (get('order') ?? 100)) d.set('order', Number(out.order));
    if (out.draft || get('draft')) d.set('draft', out.draft || undefined);
    for (const r of ['robotics', 'electrical', 'embedded', 'software']) if (out[r] !== (get(`angles.${r}`) ?? '')) d.set(`angles.${r}`, out[r] || undefined);
    $$('.project, .cover').forEach((x) => x.style.setProperty('--band', out.band));
    const dl = main.querySelector('dl.spec');
    if (dl) { dl.innerHTML = spec(d.data, pageDoc, url); $$('[data-k]', dl).forEach(field); }
    changed();
  });
}

/* Publishing */

/** The files that differ from what is on the site. */
function compile(check = false) {
  flush();
  const out = [];
  for (const [id, d] of docs) {
    const text = d.toString();
    if (text === d.text) continue;
    if (check) d.check(id.split('/')[0]);
    out.push({ path: `src/content/${id}.md`, text, done: () => d.saved(text) });
  }
  const kept = Object.fromEntries(Object.entries(edits).filter(([, v]) => (Array.isArray(v) ? v.length : Object.keys(v).length)));
  const was = editsText ? JSON.stringify(JSON.parse(editsText)) : '{}';
  if (JSON.stringify(kept) !== was) { const text = `${JSON.stringify(kept, null, 2)}\n`; out.push({ path: EDITS, text, done: () => { editsText = text; } }); }
  const s = `${JSON.stringify(siteData, null, 2)}\n`;
  if (JSON.stringify(siteData) !== JSON.stringify(JSON.parse(siteText))) out.push({ path: 'src/site.json', text: s, done: () => { siteText = s; } });
  return out;
}
let timer;
let dirty = false;
let busy = false;
function changed() {
  clearTimeout(timer);
  timer = setTimeout(check, 250);
}
function check() {
  if (busy) return;
  try { dirty = compile().length > 0; } catch { dirty = true; }
  bar.ready(dirty, dirty ? 'You have unpublished changes.' : 'Click any text or picture to change it.');
}
async function publish() {
  if (busy) return;
  busy = true;
  bar.busy('Publishing...');
  try {
    const files = compile(true);
    if (!files.length) { busy = false; return check(); }
    const all = files.map((f) => f.text).join('\n');
    const media = await Promise.all([...uploads].filter(([src, u]) => !u.saved && (all.includes(src) || all.includes(src.replace('-poster.webp', '.mp4')))).map(async ([src, u]) => [u, await upload({ src, blob: u.blob })]));
    const known = Object.fromEntries(files.map((f) => [f.path, shas[f.path] ?? null]));
    const title = pageDoc ? docs.get(pageDoc).data.title : scope === 'home' ? 'the home page' : 'the resume';
    const now = await api.save([...media.map(([, f]) => f), ...files.map(({ path, text }) => ({ path, text }))], `Edit ${title} on the site`, known);
    files.forEach((f) => { f.done(); shas[f.path] = now[f.path]; });
    media.forEach(([u]) => { u.saved = true; });
    $$('.ed-text').forEach((b) => b.edReset?.());
    dirty = false;
    note('Published. Visitors will see it in a minute or two. You can keep editing.');
    watchLive();
  } catch (e) {
    note(`Nothing was published. ${e.message}`, { bad: true });
  }
  busy = false;
  check();
}
let watching = 0;
async function watchLive() {
  const me = ++watching;
  for (let i = 0; i < 50 && me === watching; i++) {
    await new Promise((r) => setTimeout(r, 7000));
    const live = await pageNow();
    if (live && Object.entries(live.sources).every(([p, sha]) => (shas[p] ?? null) === sha)) { if (me === watching) note('Your changes are live on the site.'); return; }
  }
  if (me === watching) note('Your changes are saved, but the site hasn’t updated yet. GitHub shows why.', { bad: true, actions: [['Open GitHub', () => window.open(`https://github.com/${site.repo.owner}/${site.repo.name}/actions`, '_blank', 'noopener')]] });
}
function leave() { dirty = false; sessionStorage.removeItem('editing'); location.reload(); }
async function sure(what, then) {
  check();
  if (!dirty) return then();
  if (await dialog('You have unpublished changes', `${what} loses them.`, [['Keep editing', false], [what, true, 'ed-danger']])) { dirty = false; then(); }
}

function open() {
  document.documentElement.classList.add('editing');
  edits.hidden.forEach((id) => { const s = main.querySelector(`[data-s="${CSS.escape(id)}"]`); if (s) { s.hidden = false; s.classList.add('ed-hidden'); } });
  // Sections the build already drew are drawn again here, this time with their parts marked for editing.
  textAll();
  pictures();
  draw();
  floats();
  formatBar(changed);
  bar.tools([
    ...(pageDoc ? [[kind === 'projects' ? 'Project details' : 'Entry details', details]] : []),
    ['All pages', () => sure('Leaving', () => { location.href = url('/admin/'); })],
    ['Stop editing', () => sure('Stopping', leave)],
  ], publish);
  check();
  addEventListener('beforeunload', (e) => { if (dirty || busy) e.preventDefault(); });
  document.addEventListener('keydown', (e) => { if ((e.ctrlKey || e.metaKey) && e.key === 's') { e.preventDefault(); publish(); } });
  for (const t of ['dragover', 'drop']) addEventListener(t, (e) => { if (e.dataTransfer?.types.includes('Files') && !e.defaultPrevented) e.preventDefault(); });
}
