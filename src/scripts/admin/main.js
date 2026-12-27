import site from '../../site.json';
import { github } from './github.js';
import { slugify, devlogFile, projectFile, getField, edit, split } from './content.js';

const $ = (s) => document.querySelector(s);
const KEY = 'site-token';
let api;
let entries = [];
let current;

const say = (text, bad = false) => {
  const el = $('#message');
  el.textContent = text;
  el.classList.toggle('bad', bad);
};
const b64 = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
};
/** Redraws a photo at web size. Drawing it again also drops its location and camera data. */
async function photo(file) {
  const img = await createImageBitmap(file, { imageOrientation: 'from-image' });
  const k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.82));
  return { base64: await b64(blob), ext: blob.type === 'image/webp' ? 'webp' : 'png' };
}

async function run(button, work) {
  button.disabled = true;
  try { await work(); } catch (e) { say(e.message, true); } finally { button.disabled = false; }
}

async function open(token) {
  const client = github(site.repo, token);
  const login = await client.signIn();
  api = client;
  sessionStorage.setItem(KEY, token);
  await load();
  $('#signin').hidden = true;
  $('#desk').hidden = false;
  say(`Signed in as ${login}.`);
}

async function load() {
  const files = await api.list();
  entries = await Promise.all(files.map(async (f) => {
    const text = await api.read(f);
    return { path: f.path, id: f.path.split('/').pop().slice(0, -3), type: f.path.includes('/projects/') ? 'project' : 'devlog', text, title: getField(text, 'title') };
  }));
  const projects = entries.filter((e) => e.type === 'project').sort((a, b) => Number(getField(a.text, 'order') || 100) - Number(getField(b.text, 'order') || 100));
  const logs = entries.filter((e) => e.type === 'devlog').sort((a, b) => b.id.localeCompare(a.id));
  $('#log-project').replaceChildren(new Option('None', ''), ...projects.map((p) => new Option(p.title, p.id)));
  const pick = $('#edit-pick');
  const group = (label, list) => {
    const g = document.createElement('optgroup');
    g.label = label;
    g.append(...list.map((e) => new Option(getField(e.text, 'draft') === 'true' ? `${e.title} (hidden)` : e.title, e.path)));
    return g;
  };
  pick.replaceChildren(group('Projects', projects), group('Devlog', logs));
  if (current && entries.some((e) => e.path === current)) pick.value = current;
  fillEdit();
}

function fillEdit() {
  const e = entries.find((x) => x.path === $('#edit-pick').value);
  if (!e) return;
  current = e.path;
  const f = $('#edit').elements;
  f.title.value = e.title;
  f.summary.value = getField(e.text, 'summary');
  f.status.value = getField(e.text, 'status');
  f.year.value = getField(e.text, 'year');
  f.body.value = split(e.text).body.trim();
  f.draft.checked = getField(e.text, 'draft') === 'true';
  document.querySelectorAll('.only-project').forEach((x) => { x.hidden = e.type !== 'project'; });
}

const DONE = 'Saved. The site rebuilds by itself, usually within two minutes.';
const free = (path) => { if (entries.some((e) => e.path === path)) throw new Error('There is already an entry with that title. Change the title and save again.'); return path; };

$('#log').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.currentTarget;
  run(form.querySelector('[type=submit]'), async () => {
    const f = form.elements;
    const id = `${f.date.value}-${slugify(f.title.value)}`;
    const path = free(`src/content/devlog/${id}.md`);
    say('Saving...');
    const files = [];
    const images = [];
    for (const [i, file] of [...f.photos.files].entries()) {
      const p = await photo(file);
      const src = `/media/${id}-${i + 1}.${p.ext}`;
      files.push({ path: `public${src}`, base64: p.base64 });
      images.push({ src, alt: f.alt.value.split('\n')[i]?.trim() || f.title.value });
    }
    files.push({ path, text: devlogFile({ title: f.title.value, date: f.date.value, project: f.project.value, kind: f.kind.value, hours: f.hours.value, images, body: f.body.value }) });
    await api.save(files, `${f.kind.value === 'ship' ? 'Ship' : 'Devlog'}: ${f.title.value}`);
    form.reset();
    today();
    await load();
    say(DONE);
  });
});

$('#project').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.currentTarget;
  run(form.querySelector('[type=submit]'), async () => {
    const f = form.elements;
    const id = slugify(f.title.value);
    const path = free(`src/content/projects/${id}.md`);
    say('Saving...');
    const files = [];
    const data = Object.fromEntries(['title', 'summary', 'status', 'year', 'team', 'link', 'body'].map((k) => [k, f[k].value]));
    data.angles = Object.fromEntries(['robotics', 'electrical', 'embedded', 'software'].map((k) => [k, f[k].value]));
    if (f.cover.files[0]) {
      const p = await photo(f.cover.files[0]);
      data.cover = `/media/${id}-cover.${p.ext}`;
      data.coverAlt = f.coverAlt.value;
      files.push({ path: `public${data.cover}`, base64: p.base64 });
    }
    files.push({ path, text: projectFile(data) });
    await api.save(files, `Add project: ${f.title.value}`);
    form.reset();
    await load();
    say(DONE);
  });
});

$('#edit').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.currentTarget;
  run(form.querySelector('[type=submit]'), async () => {
    const e = entries.find((x) => x.path === current);
    const f = form.elements;
    const fields = { title: f.title.value, draft: f.draft.checked };
    if (e.type === 'project') Object.assign(fields, { summary: f.summary.value, status: f.status.value, year: f.year.value });
    const text = edit(e.text, fields, f.body.value);
    say('Saving...');
    await api.save([{ path: e.path, text }], `Update ${f.title.value}`);
    await load();
    say(DONE);
  });
});

$('#edit-pick').addEventListener('change', fillEdit);
$('#signin').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.currentTarget;
  run(form.querySelector('[type=submit]'), async () => {
    say('Checking with GitHub...');
    await open(form.elements.token.value.trim());
    form.reset();
  });
});
$('#signout').addEventListener('click', () => { sessionStorage.removeItem(KEY); location.reload(); });
document.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => {
  document.querySelectorAll('[data-tab]').forEach((x) => x.setAttribute('aria-pressed', x === b));
  document.querySelectorAll('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== b.dataset.tab; });
  say('');
}));
function today() {
  const d = new Date();
  $('#log').elements.date.value = new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
today();
const saved = sessionStorage.getItem(KEY);
if (saved) open(saved).catch((e) => { sessionStorage.removeItem(KEY); say(e.message, true); });
