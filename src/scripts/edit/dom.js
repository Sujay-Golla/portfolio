// Turns what was typed on the page back into Markdown.
import { escapeText, safeStart, safeUrl } from './md.js';
import { url } from './base.js';

const wrap = (s, m) => { const [, a, x, b] = s.match(/^(\s*)([\s\S]*?)(\s*)$/); return x ? a + m + x + m + b : a + b; };
export function inlineMd(node) {
  let out = '';
  for (const n of node.childNodes) {
    if (n.nodeType === 3) { out += escapeText(n.data.replace(/[\s\u00a0]+/g, ' ')); continue; }
    if (n.nodeType !== 1) continue;
    const t = n.tagName;
    if (t === 'BR') out += ' ';
    else if (t === 'CODE') out += n.textContent.trim() ? `\`${n.textContent.replace(/`/g, "'").trim()}\`` : '';
    else if (t === 'B' || t === 'STRONG') out += wrap(inlineMd(n), '**');
    else if (t === 'I' || t === 'EM') out += wrap(inlineMd(n), '*');
    else if (t === 'A') { const to = safeUrl(url.off(n.getAttribute('href') ?? '')); const s = inlineMd(n); out += to && s.trim() ? `[${s.trim()}](${to.replace(/\s/g, '%20').replace(/\)/g, '%29')})` : s; }
    else if (!/^(UL|OL|BUTTON)$/.test(t)) out += inlineMd(n);
  }
  return out.replace(/ {2,}/g, ' ');
}
export const line = (node) => inlineMd(node).trim();
const BLOCK = 'p, div, ul, ol, pre, blockquote, table, figure, h1, h2, h3, h4, h5, h6';
const holds = (n) => /^(P|DIV)$/.test(n.tagName) && [...n.children].some((c) => c.matches(BLOCK));
export function blockMd(n) {
  if (n.nodeType === 3) return safeStart(escapeText(n.data.replace(/\s+/g, ' ').trim()));
  const t = n.tagName;
  if (holds(n)) { const c = document.createElement('div'); c.append(n.cloneNode(true)); return richMd(c); }
  if (t === 'UL' || t === 'OL') return [...n.children].filter((li) => li.tagName === 'LI').map((li) => {
    const sub = [...li.children].filter((c) => /^(UL|OL)$/.test(c.tagName)).map((c) => `\n${blockMd(c).replace(/^/gm, '   ')}`).join('');
    return line(li) + sub;
  }).filter(Boolean).map((s, i) => `${t === 'OL' ? `${i + 1}.` : '-'} ${s}`).join('\n');
  if (/^H\d$/.test(t)) { const s = line(n); return s && `### ${s}`; }
  if (t === 'BLOCKQUOTE') return `> ${line(n)}`;
  if (t === 'PRE') return `\`\`\`\n${n.textContent.trimEnd()}\n\`\`\``;
  return safeStart(line(n));
}
/** Browsers put a new list inside the paragraph it came from. This lifts blocks out again and keeps the cursor. */
export function flatten(el) {
  for (let n; (n = [...el.children].find(holds));) {
    const s = getSelection();
    const at = el.contains(s.anchorNode) && [s.anchorNode, s.anchorOffset, s.focusNode, s.focusOffset];
    const out = [];
    for (const c of [...n.childNodes]) {
      if (c.nodeType === 1 && c.matches(BLOCK)) { out.push(c); continue; }
      if (c.nodeType === 3 && !c.data.trim()) continue;
      if (!out.length || out.at(-1).matches(BLOCK) && !out.at(-1).fresh) out.push(Object.assign(document.createElement('p'), { fresh: true }));
      out.at(-1).append(c);
    }
    if (out.length && n.dataset.b) out[0].dataset.b = n.dataset.b;
    n.replaceWith(...out);
    if (at && el.contains(at[0]) && el.contains(at[2])) s.setBaseAndExtent(...at);
  }
}
/** All blocks of a text box as Markdown. */
export function richMd(el) {
  if ([...el.children].some(holds)) { const c = document.createElement('div'); c.append(...[...el.childNodes].map((n) => n.cloneNode(true))); flatten(c); el = c; }
  return [...el.childNodes].filter((n) => n.nodeType === 1 || (n.nodeType === 3 && n.data.trim())).map(blockMd).filter(Boolean).join('\n\n');
}

const KEEP = /^(A|B|STRONG|EM|I|CODE|BR|SMALL|SUP|SUB|SPAN)$/;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
/** The inside of an element with only plain formatting left in it. */
export function cleanHtml(el, pre = el.tagName === 'PRE') {
  let out = '';
  for (const n of el.childNodes) {
    if (n.nodeType === 3) out += esc(pre ? n.data : n.data.replace(/[\s\u00a0]+/g, ' '));
    if (n.nodeType !== 1) continue;
    const t = n.tagName.toLowerCase();
    if (t === 'br') { out += pre ? '\n' : ' '; continue; }
    const attrs = [...n.attributes].filter((a) => a.name === 'class' || a.name.startsWith('data-astro-') || (a.name === 'href' && safeUrl(a.value))).map((a) => ` ${a.name}="${esc(a.value).replace(/"/g, '&quot;')}"`).join('');
    const inside = cleanHtml(n, pre);
    if (!KEEP.test(n.tagName) || (t === 'span' && !attrs)) out += (pre && t === 'div' ? '\n' : '') + inside;
    else if (inside) out += `<${t}${attrs}>${inside}</${t}>`;
  }
  return out;
}
export const plain = (el) => el.textContent.replace(/[\s\u00a0]+/g, ' ').trim();
