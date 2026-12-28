// The editor's own interface: the bar, messages, dialogs and the text buttons.
import css from './edit.css?inline'; // inline, so that visitors never load it
import { flatten } from './dom.js';
import { safeUrl } from './md.js';

export function el(tag, props = {}, ...kids) { const n = Object.assign(document.createElement(tag), props); n.append(...kids); return n; }
let root;
export const layer = () => (root ??= (document.head.append(el('style', {}, css)), document.body.appendChild(el('div', { id: 'ed' }))));
const button = (label, run, className = '') => { const b = el('button', { type: 'button', className }, label); b.addEventListener('click', run); return b; };

/* The bar at the bottom */
let box;
const parts = () => { if (!box) { box = el('div', { className: 'ed-bar' }); box.setAttribute('role', 'region'); box.setAttribute('aria-label', 'Page editor'); box.append(el('p', { role: 'status' }), el('div', { className: 'ed-acts' }), el('button', { type: 'button', className: 'ed-main', hidden: true }, 'Publish')); layer().append(box); } return box.children; };
export const bar = {
  say(text, { bad = false, actions = [] } = {}) {
    const [p, acts, main] = parts();
    p.textContent = text;
    box.classList.toggle('bad', bad);
    if (actions.length) { acts.replaceChildren(...actions.map(([l, f]) => button(l, f))); main.hidden = true; }
  },
  tools(list, publish) { const [, acts, main] = parts(); acts.replaceChildren(...list.map(([l, f]) => button(l, f))); main.hidden = false; main.addEventListener('click', publish); },
  ready(on, text) { const [, , main] = parts(); main.disabled = !on; bar.say(text); },
  busy(text) { const [, , main] = parts(); main.disabled = true; bar.say(text); },
};

/* A message over the bar */
let toast;
let gone;
export function note(text, { bad = false, actions = [] } = {}) {
  toast?.remove();
  clearTimeout(gone);
  toast = el('div', { className: `ed-note${bad ? ' bad' : ''}` }, el('p', {}, text), ...actions.map(([l, f]) => button(l, () => { toast.remove(); f(); })), button('Close', () => toast.remove(), 'ed-quiet'));
  toast.setAttribute('role', bad ? 'alert' : 'status');
  layer().append(toast);
  if (!bad) gone = setTimeout(() => toast.remove(), actions.length ? 14000 : 7000);
}

/* Dialogs. Each returns a promise of what was chosen, or null. */
function modal(title, className, fill) {
  return new Promise((done) => {
    const d = el('dialog', { className: `ed-dialog ${className}` });
    let result = null;
    const finish = (v) => { result = v; d.close(); };
    const h = el('h2', {}, title);
    h.id = 'ed-title';
    d.setAttribute('aria-labelledby', h.id);
    d.append(h, ...fill(finish));
    d.addEventListener('close', () => { d.remove(); done(result); });
    d.addEventListener('click', (e) => { if (e.target === d && className !== 'ed-form') d.close(); });
    layer().append(d);
    d.showModal();
  });
}
export const dialog = (title, text, choices) => modal(title, 'ed-small', (finish) => [el('p', {}, text), el('div', { className: 'ed-row' }, ...choices.map(([l, v, c]) => button(l, () => finish(v), c)))]);
export const choose = (title, items) => modal(title, 'ed-pick', (finish) => [
  el('div', { className: 'ed-grid' }, ...items.map((i) => { const b = button('', () => finish(i.value)); b.innerHTML = i.art; b.append(el('span', {}, i.label)); return b; })),
  el('div', { className: 'ed-row' }, button('Cancel', () => finish(null))),
]);

export function form(title, fields, { wide = false } = {}) {
  return modal(title, wide ? 'ed-form' : 'ed-small', (finish) => {
    const f = el('form', { method: 'dialog' });
    const readers = {};
    for (const x of fields) {
      const label = (input, text = x.label) => el('label', {}, el('span', {}, text), input, ...(x.help ? [el('small', {}, x.help)] : []));
      if (x.list) {
        const rows = el('div', { className: 'ed-list' });
        const row = (v = {}) => {
          const r = el('div', { className: 'ed-item' }, ...x.list.map(([k, l]) => { const i = el('input', { value: v[k] ?? '', name: k, placeholder: l }); i.setAttribute('aria-label', l); return i; }));
          r.append(button('Remove', () => r.remove()));
          rows.append(r);
        };
        x.value.forEach(row);
        f.append(el('fieldset', {}, el('legend', {}, x.label), rows, button('Add a row', () => { row(); rows.lastChild.querySelector('input').focus(); })));
        readers[x.name] = () => [...rows.children].map((r) => Object.fromEntries(x.list.map(([k]) => [k, r.querySelector(`[name=${k}]`).value.trim()]))).filter((v) => Object.values(v).some(Boolean));
      } else if ('picture' in x) {
        const i = el('input', { type: 'file', accept: 'image/*' });
        const img = el('img', { src: x.picture, alt: '', hidden: !x.picture });
        i.addEventListener('change', () => { if (i.files[0]) { img.src = URL.createObjectURL(i.files[0]); img.hidden = false; } });
        f.append(el('div', { className: 'ed-cover' }, img, label(i)));
        readers[x.name] = () => i.files[0] ?? null;
      } else if (x.type === 'checkbox') {
        const i = el('input', { type: 'checkbox', checked: x.value });
        f.append(el('label', { className: 'ed-check' }, i, el('span', {}, x.label)));
        readers[x.name] = () => i.checked;
      } else {
        const i = x.options ? el('select', {}, ...x.options.map(([v, l]) => new Option(l, v, false, v === x.value))) : x.long ? el('textarea', { rows: 2, value: x.value }) : el('input', { type: x.type ?? 'text', value: x.value });
        if (x.type === 'number') i.step = 'any';
        i.required = !!x.required;
        f.append(label(i));
        readers[x.name] = () => i.value.trim();
      }
    }
    f.addEventListener('submit', (e) => { e.preventDefault(); finish(Object.fromEntries(Object.entries(readers).map(([k, r]) => [k, r()]))); });
    f.append(el('div', { className: 'ed-row' }, button('Cancel', () => finish(null)), el('button', { type: 'submit', className: 'ed-main' }, 'Done')));
    return [f];
  });
}

/* Bold, italic, code, links and lists. The bar sits over the selected text, or over the paragraph being typed in. */
export function formatBar(changed) {
  const b = el('div', { className: 'ed-tools ed-format', hidden: true });
  layer().append(b);
  let range;
  let host;
  const hold = (label, name, run) => { const x = button(label, run); x.addEventListener('mousedown', (e) => e.preventDefault()); x.ariaLabel = name; x.title = name; return x; };
  const done = () => { if (host && 'rich' in host.dataset) flatten(host); host?.dispatchEvent(new InputEvent('input', { bubbles: true })); changed(); place(); };
  const cmd = (c, v) => () => {
    const s = getSelection();
    const r = s.getRangeAt(0);
    const count = (node, offset) => { const x = document.createRange(); x.setStart(host, 0); x.setEnd(node, offset); return x.toString().length; };
    const was = [count(r.startContainer, r.startOffset), count(r.endContainer, r.endOffset)];
    document.execCommand('styleWithCSS', false, false);
    document.execCommand(c, false, v);
    done();
    if (!/List$/.test(c) || !was[1]) return;
    // Making a list can move the cursor, so it goes back to the same letters.
    const find = (n) => { const w = document.createTreeWalker(host, 4); for (let t; (t = w.nextNode()); n -= t.length) if (n <= t.length) return [t, n]; return [host, host.childNodes.length]; };
    s.setBaseAndExtent(...find(was[0]), ...find(was[1]));
  };
  const code = () => {
    const s = getSelection();
    const inCode = s.anchorNode.parentElement.closest('code');
    if (inCode) inCode.replaceWith(...inCode.childNodes);
    else { const c = el('code', {}, s.toString()); const r = s.getRangeAt(0); r.deleteContents(); r.insertNode(c); s.selectAllChildren(c); }
    done();
  };
  const link = () => {
    const now = getSelection().anchorNode.parentElement.closest('a');
    range = getSelection().getRangeAt(0).cloneRange();
    const i = el('input', { type: 'text', value: now?.getAttribute('href') ?? '', placeholder: 'https://' });
    i.setAttribute('aria-label', 'Link address');
    const back = () => { const s = getSelection(); s.removeAllRanges(); s.addRange(range); };
    const set = () => {
      const to = safeUrl(/^[\w-]+(\.[\w-]+)+/.test(i.value.trim()) ? `https://${i.value.trim()}` : i.value);
      if (i.value.trim() && !to) { i.setCustomValidity('Links start with https://'); i.reportValidity(); return; }
      host.focus({ preventScroll: true });
      back();
      if (now) now.replaceWith(...(to ? [Object.assign(now, { href: to })] : now.childNodes)); else if (to) document.execCommand('createLink', false, to);
      buttons(); done();
    };
    i.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); set(); } if (e.key === 'Escape') { host.focus({ preventScroll: true }); back(); buttons(); } });
    i.addEventListener('input', () => i.setCustomValidity(''));
    b.replaceChildren(i, button('Set link', set));
    i.focus();
  };
  const buttons = () => b.replaceChildren(
    hold('B', 'Bold', cmd('bold')), hold('I', 'Italic', cmd('italic')), hold('Code', 'Code', code), hold('Link', 'Link', link),
    ...(host && 'format' in host.dataset && host.matches('.prose, [data-rich]') ? [hold('List', 'Bulleted list', cmd('insertUnorderedList')), hold('1. 2. 3.', 'Numbered list', cmd('insertOrderedList'))] : []),
  );
  function place() {
    if (b.contains(document.activeElement)) return;
    const s = getSelection();
    const from = s.anchorNode && (s.anchorNode.nodeType === 1 ? s.anchorNode : s.anchorNode.parentElement);
    const h = from?.closest('[data-format]');
    if (!h || (s.isCollapsed && document.activeElement !== h) || !h.contains(s.focusNode) || h.tagName === 'PRE') { b.hidden = true; return; }
    if (h !== host || b.hidden) { host = h; buttons(); }
    // Code and links need words to act on.
    for (const x of b.children) x.disabled = s.isCollapsed && ((x.title === 'Link' && !from.closest('a')) || (x.title === 'Code' && !from.closest('code')));
    const at = s.isCollapsed ? (from.closest('p, li, dd') ?? h) : s.getRangeAt(0);
    const r = at.getBoundingClientRect();
    b.hidden = false;
    b.style.top = `${r.top + scrollY - b.offsetHeight - 8}px`;
    b.style.left = `${Math.min(Math.max(8, r.left + scrollX), innerWidth - b.offsetWidth - 16)}px`;
  }
  document.addEventListener('selectionchange', place);
}

/* Small drawings of the templates */
const T = (x, y, w, n = 3) => Array.from({ length: n }, (_, i) => `<rect class="t" x="${x}" y="${y + i * 7}" width="${i === n - 1 ? w * 0.65 : w}" height="3"/>`).join('');
const H = (x, y, w) => `<rect class="h" x="${x}" y="${y}" width="${w}" height="7"/>`;
const P = (x, y, w, h) => `<rect class="p" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
const ART = {
  text: H(12, 18, 60) + T(12, 34, 100, 4),
  split: H(12, 22, 44) + T(12, 38, 50, 3) + P(74, 14, 74, 54),
  gallery: P(12, 20, 36, 42) + P(52, 20, 52, 42) + P(108, 20, 40, 42),
  picture: P(12, 12, 136, 58),
  columns: H(12, 20, 40) + T(12, 34, 58, 4) + H(88, 20, 40) + T(88, 34, 58, 4),
  numbers: [12, 60, 108].map((x) => `<rect class="h" x="${x}" y="24" width="34" height="18"/><rect class="t" x="${x}" y="50" width="30" height="3"/>`).join(''),
  steps: H(12, 16, 38) + [16, 36, 56].map((y) => `<circle class="h" cx="70" cy="${y + 4}" r="4"/><rect class="t" x="82" y="${y}" width="62" height="3"/><rect class="t" x="82" y="${y + 7}" width="44" height="3"/>`).join(''),
  table: H(12, 12, 48) + [30, 44, 58].map((y) => `<rect class="h" x="12" y="${y}" width="30" height="4"/><rect class="t" x="62" y="${y}" width="78" height="4"/><rect class="t" x="12" y="${y + 9}" width="136" height="1"/>`).join(''),
  code: H(12, 22, 40) + T(12, 38, 48, 3) + `<rect class="d" x="72" y="14" width="76" height="54"/>` + [24, 34, 44, 54].map((y, i) => `<rect class="c" x="${80 + (i % 2) * 8}" y="${y}" width="${40 - i * 5}" height="3"/>`).join(''),
  youtube: P(32, 12, 96, 54) + '<path class="play" d="M74 29v20l17-10z"/>',
};
export const thumb = (type) => `<svg viewBox="0 0 160 82" aria-hidden="true">${ART[type]}</svg>`;
