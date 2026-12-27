// node tools/late.mjs [url]: names every program that the graphics card got to prepare only after the start, or, worse, in the
// middle of a picture. All of them should be in src/scripts/room/samples.js. Needs Playwright and a running `npx astro preview --port 4700`.
import { createRequire } from 'node:module';

const { chromium } = createRequire('/')('playwright');
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const url = process.argv[2] ?? 'http://localhost:4700/';
const run = async (level) => {
  const page = await browser.newPage({ viewport: { width: 640, height: 400 } });
  await page.addInitScript((v) => {
    Object.assign(localStorage, { graphics: 'high', 'room-quality': v });
    window.requestAnimationFrame = () => 0;
    Error.stackTraceLimit = 40;
    window.made = [];
    const link = WebGL2RenderingContext.prototype.linkProgram;
    WebGL2RenderingContext.prototype.linkProgram = function (p) { window.made.push([performance.now(), /compile/.test(new Error().stack)]); return link.call(this, p); };
  }, level);
  await page.goto(url);
  while (!await page.evaluate(() => window.__room?.complete)) await new Promise((r) => { setTimeout(r, 500); });
  const { late, all } = await page.evaluate(() => {
    const room = window.__room;
    room.render(0.02);
    const list = room.renderer.info.programs.map((p) => `${p.name} ${p.type} ${p.cacheKey.slice(-90).replace(/\s+/g, ' ')}`);
    return { all: list.length, late: window.made.flatMap(([t, ahead], i) => (ahead && t < room.marks.started + 2 ? [] : [`${ahead ? 'after the start' : 'IN A PICTURE'} (${Math.round(t)} ms): ${list[i]}`])) };
  });
  console.log(`level ${level}: ${all} programs, ${late.length} late\n${late.join('\n')}`);
  await page.close();
  return late.length;
};
const late = await Promise.all(['0', '2'].map(run));
await browser.close();
process.exitCode = late.some(Boolean) ? 1 : 0;
