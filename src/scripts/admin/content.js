// Reads and writes the Markdown files behind the site. Used by the admin page and by `npm run new`.
export const slugify = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
const q = (v) => JSON.stringify(String(v).trim());
const imageLines = (images) => (images.length ? `images:\n${images.map((i) => `  - { src: ${q(i.src)}, alt: ${q(i.alt)} }`).join('\n')}\n` : '');

export function devlogFile({ title, date, project, kind, hours, images = [], body, draft }) {
  return `---\ntitle: ${q(title)}\ndate: ${date}\n${project ? `project: ${project}\n` : ''}kind: ${kind}\n${hours ? `hours: ${Number(hours)}\n` : ''}${imageLines(images)}${draft ? 'draft: true\n' : ''}---\n${body.trim()}\n`;
}

export function projectFile({ title, summary, status, year, team, angles = {}, cover, coverAlt, video, link, body, draft }) {
  const a = Object.entries(angles).filter(([, v]) => v?.trim());
  return [
    '---', `title: ${q(title)}`, `summary: ${q(summary)}`, `status: ${q(status)}`, `year: ${q(year)}`, 'order: 20',
    team?.trim() && `team: ${q(team)}`, cover && `cover: ${q(cover)}`, cover && `coverAlt: ${q(coverAlt || title)}`, video && `video: ${q(video)}`,
    a.length && `angles:\n${a.map(([k, v]) => `  ${k}: ${q(v)}`).join('\n')}`,
    link?.trim() && `links:\n  - { label: Repository, url: ${q(link)} }`, draft && 'draft: true', '---', body.trim(), '',
  ].filter((l) => l || l === '').join('\n');
}

export function split(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!m) throw new Error('This file has no header block between --- lines.');
  return { head: m[1], body: m[2] };
}
