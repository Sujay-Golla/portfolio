// Markdown helpers shared by the build and the page editor. No DOM here, so both can use them.

/** Cuts a Markdown body into its top-level blocks: headings, paragraphs, lists, tables, code. */
export function blocks(body) {
  const out = [];
  let cur = [];
  let fence = '';
  const end = () => { if (cur.length) out.push(cur.join('\n')); cur = []; };
  const item = /^(?:[-*+]|\d+[.)])\s/;
  const lines = body.replace(/\r\n/g, '\n').split('\n');
  lines.forEach((line, n) => {
    const mark = line.match(/^(```+|~~~+)/)?.[1];
    if (fence) { cur.push(line); if (line.startsWith(fence)) { fence = ''; end(); } return; }
    if (mark) { end(); fence = mark; cur.push(line); return; }
    if (!line.trim()) {
      // A list goes on after an empty line if the next line is another item or is indented.
      const next = lines.slice(n + 1).find((l) => l.trim());
      if (cur.length && item.test(cur[0]) && next && (item.test(next) || /^\s{2,}/.test(next))) cur.push(line); else end();
      return;
    }
    if (/^#{1,6}\s/.test(line)) { end(); out.push(line); return; }
    cur.push(line);
  });
  end();
  return out;
}

const IMAGE = /!\[((?:\\.|[^\]\\])*)\]\(\s*([^\s)]+)(?:\s+"((?:\\.|[^"\\])*)")?\s*\)/g;
const bare = (s = '') => s.replace(/\\([\\`*_[\]<>&|"#+.()-])/g, '$1');
/** The pictures of a block that holds nothing but pictures, or null. */
export function images(raw) {
  if (!raw.trim().startsWith('![') || raw.replace(IMAGE, '').trim()) return null;
  return [...raw.matchAll(IMAGE)].map(([, alt, src, caption]) => ({ src, alt: bare(alt), caption: bare(caption) }));
}
export const imageMd = ({ src, alt = '', caption = '' }) => `![${alt.replace(/[\\[\]]/g, '\\$&').replace(/\s+/g, ' ')}](${src}${caption ? ` "${caption.replace(/[\\"]/g, '\\$&').replace(/\s+/g, ' ')}"` : ''})`;

/** A heading keeps the name its layout knows it by, in a comment, after it is renamed: `## New <!-- Old -->`. */
export function heading(raw) {
  const [, hashes, rest] = raw.match(/^(#{1,6})\s+(.*)$/) ?? [];
  if (!hashes) return null;
  const key = rest.match(/<!--\s*(.*?)\s*-->/)?.[1];
  const text = rest.replace(/<!--.*?-->/g, '').trim();
  return { hashes, text, key: key ?? text };
}

export const escapeText = (s) => s.replace(/[\\`*_[\]<]/g, '\\$&').replace(/&(?=#?\w+;)/g, '\\&');
/** Keeps a paragraph from turning into a heading, a list or a quote because of how it starts. */
export const safeStart = (s) => s.replace(/^(#{1,6}(?=\s)|[-+>](?=\s)|>)/, '\\$1').replace(/^(\d+)([.)])(?=\s)/, '$1\\$2');

/** Row 0 is the header. The line of dashes under it is left alone. */
export function setCell(raw, r, c, value) {
  const lines = raw.split('\n');
  const n = r ? r + 1 : 0;
  const cells = lines[n].trim().replace(/^\||(?<!\\)\|$/g, '').split(/(?<!\\)\|/);
  cells[c] = ` ${value.replace(/(?<!\\)\|/g, '\\|').replace(/\s+/g, ' ').trim()} `;
  lines[n] = `|${cells.join('|')}|`;
  return lines.join('\n');
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export { esc };
/** Only web, mail and on-site addresses can be links. */
export const safeUrl = (u) => (/^(https?:\/\/|mailto:|\/(?!\/)|#)/i.test(u.trim()) ? u.trim() : '');
/** The small part of Markdown that added sections use: bold, italic, code and links. */
export function inline(md = '') {
  const held = [];
  const hold = (html) => `\u0001${held.push(html) - 1}\u0002`;
  let s = md.replace(/[\u0001\u0002]/g, '')
    .replace(/\\([\\`*_[\]<>&|"#+.()-])/g, (_, c) => hold(esc(c)))
    .replace(/`([^`]+)`/g, (_, c) => hold(`<code>${esc(c)}</code>`));
  s = esc(s)
    .replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (all, text, to) => { const u = safeUrl(to.replace(/&amp;/g, '&')); return u ? `${hold(`<a href="${esc(u)}">`)}${text}${hold('</a>')}` : text; })
    .replace(/\*\*(.+?)\*\*/gs, '<strong>$1</strong>')
    .replace(/\*(.+?)\*/gs, '<em>$1</em>');
  for (let i = 0; i < 3; i++) s = s.replace(/\u0001(\d+)\u0002/g, (_, n) => held[n]);
  return s;
}
export function toHtml(md = '') {
  return blocks(md).map((raw) => {
    const h = heading(raw);
    if (h) return `<h3>${inline(h.text)}</h3>`;
    const list = raw.match(/^([-*+]|\d+[.)])\s/);
    if (!list) return `<p>${inline(raw.replace(/\n/g, ' '))}</p>`;
    const tag = /\d/.test(list[1]) ? 'ol' : 'ul';
    return `<${tag}>${raw.split(/\n(?=(?:[-*+]|\d+[.)])\s)/).map((l) => `<li>${inline(l.replace(/^([-*+]|\d+[.)])\s+/, '').replace(/\s*\n\s*/g, ' '))}</li>`).join('')}</${tag}>`;
  }).join('\n');
}
