import { getCollection } from 'astro:content';
import site from './site.json';

const base = import.meta.env.BASE_URL.replace(/\/$/, '');
/** Adds the deploy folder (for example /portfolio) to an internal path. */
export const url = (p) => (/^\/(?!\/)/.test(p) ? base + p : p);

export const projects = async () => (await getCollection('projects', (p) => !p.data.draft)).sort((a, b) => a.data.order - b.data.order);
export const devlog = async () => (await getCollection('devlog', (p) => !p.data.draft)).sort((a, b) => b.data.date - a.data.date);
export const day = (d) => d.toLocaleDateString('en-CA', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' });

/** Turns captioned images into figures, .mp4 images into videos, and prefixes internal links. */
export function prose(html = '') {
  const media = (tag) => {
    const get = (n) => tag.match(new RegExp(`\\b${n}="([^"]*)"`))?.[1] ?? '';
    const [src, alt, title] = [get('src'), get('alt'), get('title')];
    const el = /\.mp4$/.test(src)
      ? `<video src="${src}" poster="${src.replace('.mp4', '-poster.webp')}" aria-label="${alt}" controls muted loop playsinline preload="none"></video>`
      : `<img src="${src}" alt="${alt}" loading="lazy" decoding="async">`;
    return `<figure>${el}${title ? `<figcaption>${title}</figcaption>` : ''}</figure>`;
  };
  return html
    .replace(/<p>((?:\s*<img[^>]*>\s*)+)<\/p>/g, (_, imgs) => {
      const all = imgs.match(/<img[^>]*>/g).map(media);
      return all.length > 1 ? `<div class="row">${all.join('')}</div>` : all[0];
    })
    .replace(/\b(src|href|poster)="(\/(?!\/)[^"]*)"/g, (_, a, p) => `${a}="${url(p)}"`);
}

/** Splits a project's Markdown at its ## headings so a layout can place each part.
 *  s('Heading') gives { title, html, figs } and rest() gives whatever was not placed. */
export function sections(p) {
  const all = prose(p.rendered?.html).split(/(?=<h2[ >])/).map((chunk) => {
    const title = chunk.match(/^<h2[^>]*>([\s\S]*?)<\/h2>/)?.[1] ?? '';
    const figs = [];
    const html = chunk.replace(/^<h2[^>]*>[\s\S]*?<\/h2>/, '').replace(/<figure>[\s\S]*?<\/figure>/g, (f) => { figs.push(f); return ''; }).replace(/<div class="row"><\/div>/g, '').trim();
    return { title, html, figs };
  });
  const placed = new Set();
  const s = (title = '') => {
    const hit = all.find((x) => x.title === title);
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
