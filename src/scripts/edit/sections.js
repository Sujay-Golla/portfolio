// The section templates. The build and the page editor both draw them from here, so what you see while editing
// is what the site will show. A section is plain data in src/edits/<page>.json; all formatting lives in this file
// and in src/styles/project.css.
import { inline, toHtml, esc, safeUrl } from './md.js';

const attr = (o) => Object.entries(o).filter(([, v]) => v !== undefined && v !== false && v !== '').map(([k, v]) => ` ${k}="${v === true ? '' : esc(String(v))}"`).join('');

/** One picture or video with its caption. `--r` is its shape, which the gallery uses to line pictures up. */
export function figure({ src, alt = '', caption = '', w = 4, h = 3, paper = false }, extra = {}, show = (s) => s) {
  const r = +(w / h).toFixed(4);
  const { class: c = '', ...rest } = extra;
  const el = /\.mp4$/.test(src)
    ? `<video${attr({ src: show(src), poster: show(src.replace('.mp4', '-poster.webp')), 'aria-label': alt, controls: true, muted: true, loop: true, playsinline: true, preload: 'none' })}></video>`
    : `<img src="${esc(show(src))}" alt="${esc(alt)}" width="${w}" height="${h}" loading="lazy" decoding="async">`;
  return `<figure class="${`shot ${paper ? 'paper ' : ''}${c}`.trim()}" style="--r:${r};--h:${h}"${attr(rest)}>${paper ? `<div class="mat">${el}</div>` : el}${caption ? `<figcaption>${esc(caption)}</figcaption>` : ''}</figure>`;
}

/** Splits shapes into rows so that every row comes out about as wide as the page. Returns how many go in each row. */
export function rows(ratios, target = 2.6) {
  const n = ratios.length;
  const best = [0];
  const from = [0];
  for (let i = 1; i <= n; i++) {
    best[i] = Infinity;
    for (let j = i - 1; j >= 0 && i - j <= 5; j--) {
      const sum = ratios.slice(j, i).reduce((a, b) => a + b, 0);
      const cost = best[j] + (sum < target ? 1.6 : 1) * Math.log(sum / target) ** 2;
      if (cost < best[i]) { best[i] = cost; from[i] = j; }
    }
  }
  const out = [];
  for (let i = n; i > 0; i = from[i]) out.unshift(i - from[i]);
  return out;
}

/** Pictures side by side at the same height, whole and in line. Takes finished <figure> strings. */
export function gallery(figs) {
  const num = (f, k) => Number(f.match(new RegExp(`--${k}:([\\d.]+)`))?.[1] ?? 1);
  const ratios = figs.map((f) => num(f, 'r'));
  let at = 0;
  return `<div class="gal">${rows(ratios).map((n) => {
    const part = figs.slice(at, at + n);
    const sum = ratios.slice(at, at + n).reduce((a, b) => a + b, 0);
    at += n;
    // Never drawn much larger than the file, so small pictures stay sharp.
    const tall = Math.min(720, ...part.map((f) => Math.max(320, num(f, 'h') * 1.2)));
    return `<div class="gal-row" style="--w:${Math.round(sum * tall + (n - 1) * 24)}px">${part.join('')}</div>`;
  }).join('')}</div>`;
}

// What each template starts with, and the words the editor uses for it.
const pic = () => ({ src: '', alt: '', caption: '' });
export const TEMPLATES = {
  text: { name: 'Heading and text', make: () => ({ title: '', text: '' }) },
  split: { name: 'Text beside a picture', make: () => ({ title: '', text: '', images: [pic()] }), flip: true },
  gallery: { name: 'Pictures in a row', make: () => ({ title: '', images: [pic(), pic(), pic()] }), add: 'images', word: 'picture', item: pic },
  picture: { name: 'One large picture or video', make: () => ({ images: [pic()] }) },
  columns: { name: 'Text in columns', make: () => ({ items: [{ title: '', text: '' }, { title: '', text: '' }] }), add: 'items', word: 'column', max: 4, item: () => ({ title: '', text: '' }) },
  numbers: { name: 'Big numbers', make: () => ({ items: [{ title: '', text: '' }, { title: '', text: '' }, { title: '', text: '' }] }), add: 'items', word: 'number', max: 4, item: () => ({ title: '', text: '' }) },
  steps: { name: 'Steps or timeline', make: () => ({ title: '', items: [{ title: '', text: '' }, { title: '', text: '' }, { title: '', text: '' }] }), add: 'items', word: 'step', item: () => ({ title: '', text: '' }) },
  table: { name: 'Two-column table', make: () => ({ title: '', items: [{ title: '', text: '' }, { title: '', text: '' }, { title: '', text: '' }] }), add: 'items', word: 'row', item: () => ({ title: '', text: '' }) },
  code: { name: 'Text beside code', make: () => ({ title: '', text: '', code: '' }), flip: true },
  youtube: { name: 'YouTube video', make: () => ({ url: '', caption: '' }) },
};
export const youtubeId = (u = '') => u.match(/(?:youtu\.be\/|[?&]v=|\/(?:embed|shorts|live)\/)([\w-]{11})/)?.[1] ?? '';

/** Draws one added section. With `edit`, empty places stay visible and every part says which value it holds. */
export function section(b, { edit = false, show, link = (u) => u } = {}) {
  const has = (v) => edit || !!v?.trim();
  const at = (path, hint) => (edit ? ` data-p="${path}" data-hint="${esc(hint)}"` : '');
  const md = (s) => toHtml(s).replace(/href="(\/[^"]*)"/g, (_, u) => `href="${link(u)}"`);
  const line = (tag, path, v, hint, c = '') => (has(v) ? `<${tag}${c && ` class="${c}"`}${at(path, hint)}>${inline(v)}</${tag}>` : '');
  const body = (path, v, hint, c = 'prose') => (has(v) ? `<div class="${c}"${edit ? ' data-rich' : ''}${at(path, hint)}>${md(v)}</div>` : '');
  const title = line('h2', 'title', b.title, 'Heading');
  const part = (x) => (x ? `<div class="part">${x}</div>` : '');
  const figs = (b.images ?? []).map((i, n) => {
    if (i.src) return figure(i, edit ? { 'data-pf': n } : {}, show);
    return edit ? `<figure class="shot empty" style="--r:1.5;--h:800" data-pf="${n}"><button type="button">Add a picture or video</button></figure>` : '';
  }).filter(Boolean);
  const items = (b.items ?? []).map((x, n) => ({ ...x, n })).filter((x) => edit || x.title?.trim() || x.text?.trim());
  const drop = (x) => (edit ? `<button type="button" class="ed-drop" data-drop-item="${x.n}" aria-label="Remove this ${TEMPLATES[b.type].word}"></button>` : '');
  const T = (x, tag, hint) => line(tag, `items.${x.n}.title`, x.title, hint);
  const X = (x, hint) => body(`items.${x.n}.text`, x.text, hint);
  const inner = {
    text: () => ((title || has(b.text)) && `<div class="c8">${part(title + body('text', b.text, 'Write here'))}</div>`),
    split: () => {
      const words = part(title + body('text', b.text, 'Write here'));
      if (!figs.length) return words && `<div class="c8">${words}</div>`;
      const p = `<div class="c7 mid">${gallery(figs)}</div>`;
      return b.flip ? `${p}<div class="c5 mid">${words}</div>` : `<div class="c5 mid">${words}</div>${p}`;
    },
    gallery: () => (title || figs.length) && `${title && `<div class="part">${title}</div>`}${figs.length ? gallery(figs) : ''}`,
    picture: () => figs.length && gallery(figs.slice(0, 1)),
    columns: () => items.length && `<div class="cols">${items.map((x) => `<div class="part">${T(x, 'h2', 'Heading')}${X(x, 'Write here')}${drop(x)}</div>`).join('')}</div>`,
    numbers: () => items.length && `<div class="figures">${items.map((x) => `<div>${line('p', `items.${x.n}.title`, x.title, '42 mm', 'n')}${line('p', `items.${x.n}.text`, x.text, 'What it measures', 'soft')}${drop(x)}</div>`).join('')}</div>`,
    steps: () => (title || items.length) && `<div class="c4">${part(title)}</div><ol class="c7 f6 steplist">${items.map((x) => `<li>${T(x, 'h3', 'Step, or a date')}${X(x, 'What happened')}${drop(x)}</li>`).join('')}</ol>`,
    table: () => (title || items.length) && `${title && `<div class="part">${title}</div>`}<dl class="pairs">${items.map((x) => `<div>${T(x, 'dt', 'Name')}${line('dd', `items.${x.n}.text`, x.text, 'Value or note')}${drop(x)}</div>`).join('')}</dl>`,
    code: () => {
      const words = part(title + body('text', b.text, 'Write here'));
      const pre = has(b.code) ? `<pre class="c7 code"${at('code', 'Paste code here')}>${esc(b.code)}</pre>` : '';
      return (words || pre) && (b.flip ? `${pre}<div class="c5">${words}</div>` : `<div class="c5">${words}</div>${pre}`);
    },
    youtube: () => {
      const id = youtubeId(b.url);
      if (!id && !edit) return '';
      const frame = id ? `<iframe src="https://www.youtube-nocookie.com/embed/${id}" title="${esc(b.caption || 'YouTube video')}" loading="lazy" allow="fullscreen; picture-in-picture" allowfullscreen></iframe>` : '<div class="wait"></div>';
      return `<figure class="tube">${edit ? `<label class="ed-url">YouTube link<input type="url" data-url value="${esc(b.url)}" placeholder="https://youtu.be/..."></label>` : ''}${frame}${line('figcaption', 'caption', b.caption, 'Caption')}</figure>`;
    },
  }[b.type]?.();
  if (!inner) return '';
  const id = ` data-added="${esc(b.id)}"`;
  return b.tint ? `<section class="full added"${id}><div class="wrap g">${inner}</div></section>` : `<section class="wrap sect g added"${id}>${inner}</section>`;
}

/** The facts under a project's cover. */
export function spec(d, id, link = (u) => u) {
  const k = (f) => ` data-k="${id}:${f}"`;
  const cell = (label, value, a = '', b = '') => `<div><dt${a}>${esc(label)}</dt><dd${b}>${esc(value)}</dd></div>`;
  return [
    cell('When', d.year, '', k('year')),
    d.team && cell('With', d.team, '', k('team')),
    ...(d.facts ?? []).map((f, i) => cell(f.label, f.value, k(`facts.${i}.label`), k(`facts.${i}.value`))),
    d.links?.length && `<div><dt>Links</dt>${d.links.map((l, i) => `<dd><a href="${esc(link(l.url))}"${k(`links.${i}.label`)}>${esc(l.label)}</a></dd>`).join('')}</div>`,
  ].filter(Boolean).join('');
}

/** Which added sections follow each built-in one. If a layout loses the one a section followed, it goes last. */
export function place(added, ids) {
  const out = new Map(ids.map((id) => [id, []]));
  for (const b of added) (out.get(b.after) ?? out.get(ids.at(-1)))?.push(b);
  return out;
}
export { safeUrl };
