// One Markdown file being edited: its header values and its body blocks. Everything you don't touch is written back
// exactly as it was.
import { parseDocument, isMap, isSeq } from 'yaml';
import { split } from '../admin/content.js';
import { blocks, heading, images, imageMd, setCell } from './md.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const get = (o, keys) => keys.reduce((v, k) => v?.[k], o);

export class Doc {
  constructor(text) {
    this.text = text;
    const { head, body } = split(text);
    this.head = head;
    this.body = body;
    this.data = parseDocument(head).toJS() ?? {};
    this.was = structuredClone(this.data);
    // Blocks keep their number for as long as the page is open, even when one becomes two or none.
    this.blocks = blocks(body).map((raw) => ({ raw, was: raw, pics: images(raw) }));
  }
  value(field) { return get(this.data, field.split('.')); }
  set(field, value) {
    const keys = field.split('.');
    const last = keys.pop();
    const into = keys.length ? keys.reduce((v, k) => (v[k] ??= {}), this.data) : this.data;
    if (value === undefined) delete into[last]; else into[last] = value;
  }
  setBlock(n, raw) { this.blocks[n].raw = raw; }
  /** Renames a heading but leaves the name its layout looks for. */
  setHeading(n, text) {
    const h = heading(this.blocks[n].was);
    if (!text.trim()) throw new Error(`The heading “${h.text}” is empty. Write something or put it back.`);
    this.blocks[n].raw = text === h.text ? this.blocks[n].was : `${h.hashes} ${text}${text === h.key ? '' : ` <!-- ${h.key} -->`}`;
  }
  /** Text written under a heading that had none. */
  setTail(n, md) { this.blocks[n].tail = md; }
  /** `null` puts a table cell back as it was. */
  setCell(n, r, c, value) {
    const b = this.blocks[n];
    b.cells ??= new Map();
    if (value === null) b.cells.delete(`${r}.${c}`); else b.cells.set(`${r}.${c}`, value);
    b.raw = [...b.cells].reduce((raw, [at, v]) => setCell(raw, ...at.split('.').map(Number), v), b.was);
  }
  toString() {
    let { head, body } = this;
    if (!same(this.data, this.was)) {
      const doc = parseDocument(head);
      const flow = (v) => { const node = doc.createNode(v); if (isSeq(node)) node.items.forEach((i) => { if (isMap(i)) i.flow = true; }); return node; };
      const put = (keys, now, was) => {
        if (same(now, was)) return;
        if (now === undefined) doc.deleteIn(keys);
        else if (was && now && typeof now === 'object' && typeof was === 'object' && Array.isArray(now) === Array.isArray(was) && (!Array.isArray(now) || now.length === was.length)) {
          for (const k of new Set([...Object.keys(was), ...Object.keys(now)])) put([...keys, Array.isArray(now) ? Number(k) : k], now[k], was[k]);
        } else {
          const old = doc.getIn(keys, true);
          // Keep a written date a date, and a quoted text quoted.
          if (old && typeof now === 'string') { old.value = now; delete old.source; } else doc.setIn(keys, flow(now));
        }
      };
      put([], this.data, this.was);
      head = doc.toString({ lineWidth: 0, flowCollectionPadding: true }).trimEnd();
    }
    if (this.blocks.some((b) => b.raw !== b.was || (b.tail ?? '') !== (b.tailWas ?? '') || b.pics && !same(b.pics, images(b.was)))) {
      body = `${this.blocks.flatMap((b) => [b.pics && !same(b.pics, images(b.was)) ? b.pics.map(imageMd).join(' ') : b.raw, b.tail ?? '']).map((r) => r.trimEnd()).filter((r) => r.trim()).join('\n\n')}\n`;
    }
    return head === this.head && body === this.body ? this.text : `---\n${head}\n---\n${body}`;
  }
  /** What visitors would miss. The site can't be built without these. */
  check(kind) {
    const need = kind === 'projects' ? { title: 'title', summary: 'summary', status: 'status line', year: '“When” line' } : { title: 'title' };
    for (const [k, name] of Object.entries(need)) if (!String(this.data[k] ?? '').trim()) throw new Error(`The ${name} is empty. Write something before you publish.`);
  }
  saved(text) { const next = new Doc(text); Object.assign(this, { text, head: next.head, body: next.body, was: structuredClone(this.data) }); for (const b of this.blocks) { if (b.pics) b.raw = b.pics.map(imageMd).join(' '); b.was = b.raw; b.tailWas = b.tail; b.cells = undefined; } }
}
