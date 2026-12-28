import { simple, quality } from './quality.js';
import { token } from './admin/token.js';

// Scenes load just before they scroll into view and stop drawing when they leave it.
const scenes = import.meta.glob('./scenes/*.js');
const widgets = import.meta.glob('./widgets/*.js');
const stages = (window.__stages = {});

// Observers stay silent when a tab or frame that was hidden comes back, so while something is on screen this checks too.
const onScreen = (el) => { const r = el.getBoundingClientRect(); return !document.hidden && r.bottom > -250 && r.top < innerHeight + 250; };

for (const host of document.querySelectorAll('[data-scene]')) {
  const { scene, view, key = scene } = host.dataset;
  const load = scenes[`./scenes/${scene}.js`] ?? widgets[`./widgets/${scene}.js`];
  if (!load || (simple && scenes[`./scenes/${scene}.js`])) { (host.closest('[data-scene-root]') ?? host).classList.add('nogl'); continue; }
  const overlay = host.parentElement.querySelector(`[data-overlay="${scene}"]`);
  let stage;
  let visible = false;
  let started = false;
  // On the plain page a drawing holds still, and only moves for a moment when somebody uses its controls.
  let rest;
  const wake = () => { if (simple) stage.render(0); else stage.start(); };
  if (simple) for (const e of ['input', 'click', 'pointermove']) (host.closest('[data-scene-root]') ?? host).addEventListener(e, () => { stage?.start(); clearTimeout(rest); rest = setTimeout(() => stage?.stop(), 900); });
  const watch = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    if (visible && !started) {
      started = true;
      if (overlay) host.append(overlay.content.cloneNode(true));
      load()
        .then((m) => m.default(host, { view }))
        .then((s) => {
          stage = s;
          stages[key] = s;
          s.render(0);
          host.classList.add('ready');
          if (visible) wake();
        })
        .catch((err) => console.error(`Could not start the ${scene} scene`, err));
    } else if (stage) visible ? wake() : stage.stop();
  }, { rootMargin: '250px' });
  watch.observe(host);
  if (!simple) setInterval(() => { if (stage && onScreen(host)) stage.start(); }, 500);
}

// The graphics switch. The two versions share nothing while running, so the page starts again.
const show = simple ? 'low' : 'high';
document.querySelectorAll('[data-quality]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.quality === show));
document.addEventListener('click', (e) => { const q = e.target.closest?.('[data-quality]')?.dataset.quality; if (q && q !== show) { quality.set(q); location.reload(); } });

const still = simple || matchMedia('(prefers-reduced-motion: reduce)').matches;
for (const v of document.querySelectorAll('video[data-loop]')) {
  if (still) { v.controls = true; continue; }
  new IntersectionObserver(([e]) => { e.isIntersecting ? v.play().catch(() => {}) : v.pause(); }, { threshold: 0.25 }).observe(v);
}

// Signed in on the admin page: offer to edit this page. Visitors never download any of it.
if (token.get() && document.getElementById('page-source')) import('./edit/live.js').then((m) => m.offer());
