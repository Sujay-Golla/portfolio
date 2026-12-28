// The admin page: sign in, pick a page to edit, or start a devlog entry or a project. Editing itself happens on the
// pages, in src/scripts/edit.
import site from '../../site.json';
import { github } from './github.js';
import { slugify, devlogFile, projectFile } from './content.js';
import { prepare, upload } from './photo.js';
import { token } from './token.js';

const $ = (s) => document.querySelector(s);
const base = import.meta.env.BASE_URL.replace(/\/$/, '');
let api;

const say = (text, bad = false) => {
  const el = $('#message');
  el.textContent = text;
  el.classList.toggle('bad', bad);
  if (text) el.scrollIntoView({ block: 'nearest' });
};
async function run(button, work) {
  button.disabled = true;
  try { await work(); } catch (e) { say(e.message, true); } finally { button.disabled = false; }
}
async function open(key, stay) {
  const client = github(site.repo, key);
  const login = await client.signIn();
  api = client;
  if (stay !== undefined) token.set(key, stay);
  $('#signin').hidden = true;
  $('#desk').hidden = false;
  $('#signout').hidden = false;
  say(`Signed in as ${login}.`);
}
const free = async (path) => { if ((await api.files()).has(path)) throw new Error('There is already an entry with that title. Change the title and try again.'); return path; };

/** Waits for GitHub to build the new page, then opens it for editing. */
async function openWhenReady(path) {
  say('Saved. Your page is being made, which usually takes a minute or two. It opens by itself when it’s ready.');
  for (let i = 0; i < 60; i++) {
    await new Promise((r) => setTimeout(r, 6000));
    const res = await fetch(`${base}${path}?t=${Date.now()}`, { cache: 'no-store' }).catch(() => null);
    if (res?.ok) { sessionStorage.setItem('editing', 'yes'); location.href = `${base}${path}`; return; }
  }
  throw new Error('Your page is saved, but the site hasn’t updated yet. Check the Actions tab of the repository on GitHub.');
}

$('#log').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.currentTarget;
  run(form.querySelector('[type=submit]'), async () => {
    const f = form.elements;
    const id = `${f.date.value}-${slugify(f.title.value)}`;
    const path = await free(`src/content/devlog/${id}.md`);
    say('Saving...');
    const files = [];
    const images = [];
    for (const [i, file] of [...f.photos.files].entries()) {
      const p = await prepare(file, `${id}-${i + 1}`);
      files.push(...await Promise.all(p.files.map(upload)));
      images.push({ src: p.img.src, alt: form.querySelectorAll('.photos input')[i]?.value.trim() || f.title.value });
    }
    files.push({ path, text: devlogFile({ title: f.title.value, date: f.date.value, project: f.project.value, kind: f.kind.value, hours: f.hours.value, images, body: f.body.value }) });
    await api.save(files, `${f.kind.value === 'ship' ? 'Ship' : 'Devlog'}: ${f.title.value}`);
    form.reset();
    photos();
    today();
    await openWhenReady(`/devlog/${id}/`);
  });
});
/** A description box beside each chosen photo. */
function photos() {
  $('#log .photos').replaceChildren(...[...$('#log').elements.photos.files].map((file) => {
    const row = document.createElement('div');
    const img = Object.assign(new Image(), { src: URL.createObjectURL(file), alt: '' });
    const label = Object.assign(document.createElement('label'), { textContent: 'What does this photo show?' });
    label.append(document.createElement('input'));
    row.append(img, label);
    return row;
  }));
}
$('#log').elements.photos.addEventListener('change', photos);

$('#project').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.currentTarget;
  run(form.querySelector('[type=submit]'), async () => {
    const f = form.elements;
    const id = slugify(f.title.value);
    const path = await free(`src/content/projects/${id}.md`);
    say('Saving...');
    const files = [];
    const data = Object.fromEntries(['title', 'summary', 'status', 'year', 'body'].map((k) => [k, f[k].value]));
    data.draft = f.draft.checked;
    if (f.cover.files[0]) {
      const p = await prepare(f.cover.files[0], `${id}-cover`);
      data.cover = p.img.src;
      data.coverAlt = f.coverAlt.value;
      files.push(...await Promise.all(p.files.map(upload)));
    }
    files.push({ path, text: projectFile(data) });
    await api.save(files, `Add project: ${f.title.value}`);
    form.reset();
    await openWhenReady(`/projects/${id}/`);
  });
});

$('#signin').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const form = ev.currentTarget;
  run(form.querySelector('[type=submit]'), async () => {
    say('Checking with GitHub...');
    await open(form.elements.token.value.trim(), form.elements.stay.checked);
    form.reset();
  });
});
$('#signout').addEventListener('click', () => { token.clear(); location.reload(); });
document.querySelectorAll('[data-open]').forEach((a) => a.addEventListener('click', () => sessionStorage.setItem('editing', 'yes')));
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
const saved = token.get();
if (saved) open(saved).catch((e) => { if (/token/.test(e.message)) token.clear(); $('#signin').hidden = false; say(e.message, true); });
else $('#signin').hidden = false;
