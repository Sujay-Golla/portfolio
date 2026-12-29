// Connects the page to the room: scroll moves the camera, clicks move the page.
import { clamp, smooth } from '../math.js';
import { ahead } from '../files.js';
import { simple } from '../quality.js';
import { FIRST, SOON } from './first.js';
import { standIn } from './stand-in.js';

const root = document.querySelector('[data-room]');
const host = root?.querySelector('[data-gl]');

// A phone that couldn't keep up with the room gets the pictures for a day, instead of finding out again on every visit.
const checking = new URLSearchParams(location.search).has('numbers');
const DAY = 864e5;
let slow = false;
try { slow = !checking && Date.now() - (localStorage.getItem('room-late') ?? 0) < DAY; } catch { /* private window */ }

if (root && host && !simple) {
  const code = slow ? null : import('./index.js'); // before the bulk of the files, or it would wait in line behind them
  if (!slow) { ahead(FIRST); ahead(SOON, 'low'); }
  let els;
  let names;
  const read = () => {
    els = [...root.querySelectorAll('[data-stop]')];
    names = Object.fromEntries(els.map((el) => [el.dataset.stop, el.dataset.name]));
    names.lamp = 'Lamp';
    return els.map((el) => ({ id: el.dataset.stop }));
  };
  const tip = root.querySelector('[data-tip]');
  const inspect = root.querySelector('[data-inspect]');
  const still = matchMedia('(prefers-reduced-motion: reduce)');

  const position = () => {
    const mid = innerHeight / 2;
    const c = els.map((el) => { const r = el.getBoundingClientRect(); return (r.top + r.bottom) / 2; });
    if (mid <= c[0]) return 0;
    for (let i = 0; i < c.length - 1; i++) if (mid < c[i + 1]) return i + smooth(clamp(((mid - c[i]) / (c[i + 1] - c[i]) - 0.24) / 0.52, 0, 1));
    return c.length - 1;
  };
  const list = read();
  const pictures = standIn(root.querySelector('.still'));
  let stage;
  const sync = () => {
    const p = position();
    stage?.go(p);
    if (!root.classList.contains('ready')) pictures.show(els[Math.round(p)].dataset.stop);
    root.style.setProperty('--in', clamp(p * 2, 0, 1).toFixed(3));
  };
  addEventListener('scroll', sync, { passive: true });
  addEventListener('resize', sync);
  sync();

  // A phone that is short of memory takes the graphics card's part of the room away. The page then starts afresh, with less
  // detail. If that keeps happening while it is being looked at, the plain page takes over.
  let hidden = -1e9;
  document.addEventListener('visibilitychange', () => { hidden = performance.now(); });
  host.addEventListener('webglcontextlost', () => {
    if (slow) return;
    root.classList.remove('ready');
    stage?.stop();
    sync();
    try {
      if (!document.hidden && performance.now() - hidden > 3000) {
        const times = +(sessionStorage.getItem('dropped') ?? 0) + 1;
        sessionStorage.setItem('dropped', times);
        localStorage.setItem('room-level', 0);
        if (times > 2) sessionStorage.setItem('3d', 'no');
      }
    } catch { return; } // private window: the pictures stay, because nothing could stop it from starting afresh for ever
    const again = () => { if (!document.hidden) location.reload(); };
    document.addEventListener('visibilitychange', again);
    setTimeout(again, 1500);
  }, true);

  /** Pictures from here on. They zoom in as the page is scrolled, and there is nothing to play with. */
  const onlyPictures = () => {
    slow = true;
    root.classList.add('pictures');
    root.classList.remove('ready');
    sync();
  };
  if (slow) onlyPictures();

  const goTo = (id) => {
    const el = els.find((e) => e.dataset.stop === id);
    if (!el) return;
    const r = el.getBoundingClientRect();
    scrollTo({ top: scrollY + (r.top + r.bottom) / 2 - innerHeight / 2, behavior: still.matches ? 'auto' : 'smooth' });
  };

  const flipLabel = (back) => {
    inspect.querySelectorAll('[data-face]').forEach((e) => { e.hidden = (e.dataset.face === 'back') !== back; });
    inspect.querySelector('[data-flip]').textContent = back ? 'Show the front' : 'Flip it over';
  };

  code?.then(({ default: room }) => room(host, {
    stops: list,
    onReady: connect,
    onSlow() {
      if (slow || checking) return;
      try { localStorage.setItem('room-late', Date.now()); } catch { /* private window */ }
      stage.stop();
      stage.letGo();
      onlyPictures();
      setTimeout(() => stage.renderer.forceContextLoss(), 1500); // gives the memory back, once the picture is up
    },
    onApart(v) { const b = root.querySelector('[data-apart]'); if (b) b.textContent = v ? 'Put it back together' : 'Take it apart'; },
    onPick: goTo,
    onHover(id, x, y) {
      const show = id && names[id] && id !== stage?.near;
      tip.hidden = !show;
      if (!show) return;
      tip.textContent = names[id];
      tip.style.transform = `translate(${x + 16}px, ${y + 18}px)`;
    },
    onFlip: flipLabel,
    onInspect(id) {
      inspect.hidden = !id;
      root.classList.toggle('holding', !!id);
      flipLabel(false);
      if (id) inspect.querySelectorAll('[data-for]').forEach((e) => { e.hidden = e.dataset.for !== id; });
    },
  })).catch((err) => {
    console.error('The room stopped loading', err);
    // Nothing to show at all: use the plain page for the rest of this visit.
    if (!stage) try { sessionStorage.setItem('3d', 'no'); location.reload(); } catch { /* the still picture stays */ }
  });

  // Called as soon as there is a room to look at. The still picture stays underneath until then.
  function connect(s) {
    stage = s;
    window.__room = s;
    sync();
    s.render(0);
    root.classList.add('ready');
    setTimeout(() => { if (root.classList.contains('ready')) pictures.clear(); }, 1200);
    // Run whenever the room is on screen. Browsers are not reliable about announcing that: observers and frames can stay
    // silent when a tab or frame that was hidden comes back. So this also looks for itself, twice a second.
    const wake = () => { if (!root.classList.contains('ready')) return; const r = host.getBoundingClientRect(); if (!document.hidden && r.bottom > 0 && r.top < innerHeight) s.start(); else s.stop(); };
    for (const e of ['pageshow', 'focus', 'resize', 'scroll', 'pointerdown']) addEventListener(e, wake, { passive: true });
    document.addEventListener('visibilitychange', wake);
    setInterval(wake, 500);
    wake();

    // Shift+P, or ?numbers in the address on a phone: how fast this machine draws the room, and where the time goes
    let hide = null;
    const numbers = async () => { if (hide) { hide(); hide = null; } else { const { stats } = await import('./stats.js'); hide ??= stats(s); } };
    addEventListener('keydown', (e) => { if (e.key === 'P' && e.shiftKey && !e.ctrlKey && !e.metaKey) numbers(); });
    if (checking) numbers().then(() => hide.test());

    root.addEventListener('click', (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      const d = b.dataset;
      if (d.mood) {
        const on = b.getAttribute('aria-pressed') !== 'true';
        root.querySelectorAll('[data-mood]').forEach((x) => x.setAttribute('aria-pressed', x === b && on));
        s.setMood(on ? d.mood : null);
        if (still.matches) s.render(0);
      } else if ('lamp' in d) s.setLamp(!s.lamp);
      else if ('apart' in d) s.takeApart();
      else if (d.hold) { if (s.held === d.hold) s.letGo(); else s.hold(d.hold); } else if ('drop' in d) s.letGo();
      else if ('flip' in d) s.flip();
      else if (d.turn) s.wearing?.steer(s.wearing.keys[d.turn]);
    });

    // Another role: the same room in a different order, so only the text is replaced and the room keeps running.
    const absolute = (doc, base) => { for (const a of ['href', 'src', 'data-shot']) doc.querySelectorAll(`[${a}]`).forEach((el) => { const v = el.getAttribute(a); if (!v.startsWith('#')) el.setAttribute(a, new URL(v, base).href); }); };
    let turn = 0;
    const swap = async (href, push) => {
      const mine = ++turn;
      try {
        const r = await fetch(href);
        if (!r.ok) throw new Error(r.status);
        const doc = new DOMParser().parseFromString(await r.text(), 'text/html');
        const next = doc.querySelector('[data-room] .stops');
        if (!next) throw new Error('not a role page');
        if (mine !== turn) return;
        s.letGo();
        absolute(document, location.href);
        absolute(doc, r.url || href);
        if (push) history.pushState(null, '', href);
        document.title = doc.title;
        const mood = root.querySelector('[data-mood][aria-pressed=true]')?.dataset.mood;
        root.querySelector('.stops').replaceWith(next);
        next.querySelector(`[data-mood="${mood}"]`)?.setAttribute('aria-pressed', 'true');
        next.querySelectorAll('[data-quality]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.quality === 'high'));
        document.querySelectorAll('#main > .sect').forEach((el) => el.remove());
        root.after(...doc.querySelectorAll('#main > .sect'));
        s.setStops(read());
        scrollTo({ top: 0, behavior: 'instant' });
        sync();
        next.querySelector('.switch [aria-current]')?.focus({ preventScroll: true });
        if (still.matches) s.render(0);
      } catch { location.href = href; }
    };
    root.addEventListener('click', (e) => {
      const a = e.target.closest('.switch a');
      if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      if (!a.hasAttribute('aria-current')) swap(a.href, true);
    });
    addEventListener('popstate', () => { if (!location.hash) swap(location.href, false); });
  }
}
