import { getCollection } from 'astro:content';
import { parse, ELEMENT_NODE } from 'ultrahtml';
import site from './site.json';
import { info } from './media.js';
import { blocks, images } from './scripts/edit/md.js';
import { figure, gallery } from './scripts/edit/sections.js';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');
/** Adds the deploy folder (for example /portfolio) to an internal path. */
export const url = (p) => (/^\/(?!\/)/.test(p) ? base + p : p);

export const everyProject = async () => (await getCollection('projects')).sort((a, b) => a.data.order - b.data.order);
/** What visitors are shown. A hidden entry still has a page, so that it can be edited there, but nothing links to it. */
export const projects = async () => (await everyProject()).filter((p) => !p.data.draft);
export const everyDevlog = async () => (await getCollection('devlog')).sort((a, b) => b.data.date - a.data.date);
export const devlog = async () => (await everyDevlog()).filter((p) => !p.data.draft);
export const day = (d) => d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

/** Tells the page editor where a value comes from: `at(p, 'status')` marks an element that shows a project's status. */
export const at = (entry, field) => ({ 'data-k': `${entry.collection}/${entry.id}:${field}` });

/** The figure for a picture named in the content, with its real shape. */
export const pictured = (img, extra) => figure({ ...info(img.src), ...img }, extra, url);

/** Marks each top-level element of rendered Markdown with the number of the block it came from (data-b), so the page
 *  editor can write a change back to the right place. Pictures become figures, and several in a row become a gallery. */
export function prose(html = '', body = '') {
  const source = blocks(body);
  const top = parse(html).children.filter((n) => n.type === ELEMENT_NODE);
  const matched = source.length === top.length;
  if (body && !matched) console.warn(`This text can't be edited on its page, because its Markdown has ${source.length} blocks and its HTML has ${top.length}: ${body.slice(0, 60)}`);
  return top.map((n, b) => {
    const raw = html.slice(n.loc[0].start, n.loc.at(-1).end);
    const pics = matched && images(source[b]);
    if (pics) {
      const figs = pics.map((img, i) => pictured(img, { 'data-f': `${b}.${i}` }));
      return figs.length > 1 ? gallery(figs) : figs[0];
    }
    const mark = matched ? ` data-b="${b}"` : '';
    let r = -1;
    let c;
    return raw.replace(/^<(\w+)/, `<$1${mark}`)
      .replace(/<tr>|<t[hd](?=[ >])/g, (t) => { if (t === '<tr>') { r++; c = 0; return t; } return matched ? `${t} data-cell="${b}.${r}.${c++}"` : t; });
  }).join('\n').replace(/\b(href)="(\/(?!\/)[^"]*)"/g, (_, a, p) => `${a}="${url(p)}"`);
}

/** Splits a project's Markdown at its ## headings so a layout can place each part.
 *  s('Heading') gives { title, html, figs } and rest() gives whatever was not placed. A heading that was renamed on the
 *  site keeps its old name in a comment, `## New name <!-- Heading -->`, and is still found by it. */
export function sections(p) {
  const all = prose(p.rendered?.html, p.body).split(/(?=<h2[ >])/).map((chunk) => {
    const [, b, inner = ''] = chunk.match(/^<h2(?: data-b="(\d+)")?[^>]*>([\s\S]*?)<\/h2>/) ?? [];
    const text = inner.replace(/<!--[\s\S]*?-->/g, '').trim();
    const name = inner.match(/<!--\s*([\s\S]*?)\s*-->/)?.[1] ?? text;
    const figs = [];
    const html = chunk.replace(/^<h2[^>]*>[\s\S]*?<\/h2>/, '').replace(/<figure[ >][\s\S]*?<\/figure>/g, (f) => { figs.push(f); return ''; }).replace(/<div class="gal">(?:\s*<div class="gal-row"[^>]*>\s*<\/div>)*\s*<\/div>/g, '').trim();
    return { name, title: text && (b ? `<span data-b="${b}">${text}</span>` : text), html, figs };
  });
  const placed = new Set();
  const s = (name = '') => {
    const hit = all.find((x) => x.name === name);
    if (hit) placed.add(hit);
    return hit ?? { title: '', html: '', figs: [] };
  };
  s.rest = () => all.filter((x) => !placed.has(x) && (x.html || x.figs.length));
  return s;
}

// `bench` is the order the home page visits the bench in. Projects left out follow in their usual order.
export const roles = {
  all: { path: '/', label: 'Everything', title: 'I build robots, and the boards and firmware that run them.', bench: ['dum-e', 'koganeee', 'flight-controller', 'gift-of-time', 'maglev'] },
  robotics: { path: '/robotics/', label: 'Robotics', title: 'I build robot arms, drones and the control code that moves them.', bench: ['dum-e', 'koganeee', 'boxing-sim', 'bawlie', 'sumobot'] },
  electrical: { path: '/electrical/', label: 'Electrical', title: 'I design boards, coils and antennas, then bring them up on the bench.', bench: ['flight-controller', 'maglev', 'koganeee', 'gift-of-time'] },
  embedded: { path: '/embedded/', label: 'Embedded', title: 'I write and debug firmware on boards I designed and reworked myself.', bench: ['flight-controller', 'koganeee', 'dum-e', 'gift-of-time', 'fpga-fluid'] },
  software: { path: '/software/', label: 'Software', title: 'I write simulators, vision pipelines and tools for hardware.', bench: ['ar-debugger', 'maglev', 'fpga-fluid', 'koganeee'] },
};
export { site };
