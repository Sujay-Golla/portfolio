// node tools/room/export.mjs [out] : needs `npm run build && npm run preview -- --port 4700` running.
import { createRequire } from 'node:module';
import { writeFileSync, mkdirSync } from 'node:fs';
import { rolldown } from 'rolldown';

const { chromium } = createRequire('/')('playwright');
const out = process.argv[2] ?? '/tmp/room';
mkdirSync(out, { recursive: true });
const bundle = await rolldown({ input: 'tools/room/export.js', transform: { define: { 'import.meta.env.BASE_URL': '"/"' } } });
const { output } = await bundle.generate({ format: 'iife' });
const browser = await chromium.launch();
const page = await browser.newPage();
page.on('pageerror', (e) => console.log('ERR', e.stack));
await page.goto('http://localhost:4700/404.html');
await page.addScriptTag({ content: output[0].code });
const r = await page.evaluate(() => window.exportRoom());
for (const k of ['room', 'occ']) writeFileSync(`${out}/${k}.glb`, Buffer.from(r[k], 'base64'));
console.log('clock', JSON.stringify(r.clock));
await browser.close();
