// node tools/room/clutter.mjs : draws the lettering for the small things in the room (keys, meter, book spines) into one picture.
// Rectangles here must match ART in src/scripts/room/clutter.js.
import { createRequire } from 'module';
import { readFileSync, writeFileSync } from 'fs';
import { KEYS, ART } from '../../src/scripts/room/keys.js';
const { chromium } = createRequire('/')('playwright');
const root = new URL('../../', import.meta.url).pathname;
const plot = `data:image/webp;base64,${readFileSync(`${root}public/pcb/CuTop.webp`).toString('base64')}`;
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 2048, height: 2048 } });
await p.goto('http://localhost:4700/');
const out = await p.evaluate(async ({ KEYS, ART, plot }) => {
  await document.fonts.load('600 40px "Archivo Variable"');
  const cv = document.createElement('canvas');
  cv.width = cv.height = 2048;
  const c = cv.getContext('2d');
  c.fillStyle = '#1b1c1f'; c.fillRect(0, 0, 2048, 2048);
  const say = (s, x, y, size, color, align = 'center', w = 560) => { c.fillStyle = color; c.textAlign = align; c.font = `${w} ${size}px "Archivo Variable", sans-serif`; c.fillText(s, x, y); };
  const at = (name, f) => { const [x, y, w, h] = ART[name]; c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip(); c.translate(x, y); f(w, h); c.restore(); };
  at('keys', () => {
    const u = 96;
    for (const [x, y, w, l, tone] of KEYS) {
      c.fillStyle = ['#c9c7c0', '#565a61', '#d8742f'][tone]; c.fillRect(x * u, y * u, w * u, u);
      const g = c.createRadialGradient((x + w / 2) * u, (y + 0.5) * u, 8, (x + w / 2) * u, (y + 0.5) * u, 70 * Math.max(1, w * 0.7)); g.addColorStop(0, 'rgba(0,0,0,.09)'); g.addColorStop(1, 'rgba(255,255,255,.05)'); c.fillStyle = g; c.fillRect(x * u, y * u, w * u, u);
      if (l) say(l, x * u + 30, y * u + 46, l.length > 2 ? 19 : 32, tone === 1 ? '#e9e7e0' : '#26282c', 'left');
    }
  });
  at('meter', (w, h) => {
    c.fillStyle = '#26282c'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#9fae96'; c.beginPath(); c.roundRect(46, 44, w - 92, 170, 12); c.fill();
    say('3.302', w - 74, 178, 92, '#1c241c', 'right', 600); say('V DC', 70, 92, 30, '#1c241c', 'left');
    say('HOLD', 90, 268, 22, '#d9dbd6'); say('RANGE', w / 2, 268, 22, '#d9dbd6'); say('LIGHT', w - 90, 268, 22, '#d9dbd6');
    const m = ['OFF', 'V~', 'V=', 'mV', 'Ω', '▸|', '+', 'Hz', '°C', 'µA', 'mA', '10A'];
    m.forEach((s, i) => { const a = (i / m.length) * 6.283 - 1.571; say(s, w / 2 + Math.cos(a) * 146, 480 + Math.sin(a) * 146 + 9, 26, i > 8 ? '#e8b23a' : '#e9ebe6'); });
    say('10A', 70, 760, 22, '#e9ebe6'); say('mA', 157, 760, 22, '#e9ebe6'); say('COM', 243, 760, 22, '#e9ebe6'); say('VΩ', 330, 760, 22, '#e9ebe6');
  });
  [['book0', 'Electromagnetics', '#25445f', '#e9dfc4'], ['book1', 'Control systems', '#8d2f2a', '#f0e6cf'], ['book2', 'Embedded C', '#e6e0d0', '#26282c'], ['book3', 'Robot kinematics', '#20493a', '#e9dfc4'], ['book4', 'Power electronics', '#2a2c31', '#e0903c']].forEach(([k, t, bg, ink]) => at(k, (w, h) => {
    c.fillStyle = bg; c.fillRect(0, 0, w, h);
    c.fillStyle = ink; c.fillRect(0, 60, w, 5); c.fillRect(0, h - 90, w, 5);
    c.translate(w / 2, h / 2 - 20); c.rotate(Math.PI / 2); say(t, 0, w * 0.17, Math.min(w * 0.5, 54), ink, 'center', 620);
  }));
  at('iron', (w, h) => {
    c.fillStyle = '#1d1e21'; c.fillRect(0, 0, w, h);
    c.fillStyle = '#0a0b0d'; c.beginPath(); c.roundRect(34, 34, 210, 104, 8); c.fill();
    say('350', 190, 114, 80, '#ff7a3c', 'right', 600); say('°C', 232, 70, 26, '#ff7a3c', 'right');
    for (let i = 0; i <= 10; i++) { const a = 2.36 + (i / 10) * 4.71; c.strokeStyle = '#d9dbd6'; c.lineWidth = 4; c.beginPath(); c.moveTo(w - 96 + Math.cos(a) * 62, 96 + Math.sin(a) * 62); c.lineTo(w - 96 + Math.cos(a) * 74, 96 + Math.sin(a) * 74); c.stroke(); }
    say('200', w - 158, 172, 22, '#d9dbd6'); say('480', w - 36, 172, 22, '#d9dbd6'); say('Soldering station', 34, 214, 25, '#d9dbd6', 'left');
  });
  const im = await new Promise((r) => { const i = new Image(); i.onload = () => r(i); i.src = plot; });
  at('plot', (w, h) => {
    c.fillStyle = '#e8e5dc'; c.fillRect(0, 0, w, h);
    const t = document.createElement('canvas'); t.width = 420; t.height = 452; const d = t.getContext('2d'); d.drawImage(im, 0, 0, 420, 452); d.globalCompositeOperation = 'source-in'; d.fillStyle = '#20242b'; d.fillRect(0, 0, 420, 452);
    c.strokeStyle = '#20242b'; c.lineWidth = 2; c.strokeRect(24, 24, w - 48, h - 48); c.drawImage(t, 40, 52);
    c.strokeRect(24, h - 128, w - 48, 104); say('Koganeee flight controller', 42, h - 88, 25, '#20242b', 'left', 620); say('Top copper, revision A', 42, h - 52, 21, '#20242b', 'left');
  });
  for (const [k, t] of [['tag0', 'Motors'], ['tag1', 'Connectors']]) at(k, (w, h) => { c.fillStyle = '#eceae2'; c.fillRect(0, 0, w, h); say(t, w / 2, h * 0.66, 48, '#23262b', 'center', 620); });
  return cv.toDataURL('image/webp', 0.9).split(',')[1];
}, { KEYS, ART, plot });
writeFileSync(`${root}public/room/clutter.webp`, Buffer.from(out, 'base64'));
console.log('clutter.webp', (out.length * 0.75) >> 10, 'KB');
await b.close();
