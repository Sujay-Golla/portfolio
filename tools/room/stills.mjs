// node tools/room/stills.mjs [url]: takes the pictures in public/room/still, which phones show until the room can move. Run it again
// after changing the look of the room or where the camera stands. Needs Playwright and a running `npx astro preview --port 4700`.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';

const { chromium } = createRequire('/')('playwright');
const url = process.argv[2] ?? 'http://localhost:4700/';
const to = new URL('../../public/room/still/', import.meta.url);
mkdirSync(to, { recursive: true });
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });

const take = async (part) => {
  const page = await browser.newPage({ viewport: { width: 412, height: 880 }, deviceScaleFactor: 1.75 });
  await page.addInitScript(() => {
    Object.assign(localStorage, { graphics: 'high', 'room-level': 2 });
    const next = window.requestAnimationFrame.bind(window);
    window.requestAnimationFrame = (f) => (window.held ? 0 : next(f)); // the pictures are drawn one by one below
  });
  await page.goto(url);
  await page.evaluate(() => { window.held = true; });
  while (!await page.evaluate(() => window.__room?.complete)) await new Promise((r) => { setTimeout(r, 300); });
  const stops = await page.evaluate(() => [...document.querySelectorAll('[data-stop]')].map((el) => el.dataset.stop));
  for (const [i, id] of stops.entries()) {
    if (i % 3 !== part) continue;
    const data = await page.evaluate((n) => {
      const room = window.__room;
      room.go(n);
      // Let everything settle without drawing it.
      const { render } = room.finish;
      room.finish.render = () => {};
      for (let k = 0; k < 90; k++) { room.takeApart(false); room.render(0.05); }
      room.finish.render = render;
      room.render(0);
      return room.canvas.toDataURL('image/webp', 0.74);
    }, i);
    writeFileSync(new URL(`${id}.webp`, to), Buffer.from(data.split(',')[1], 'base64'));
  }
  await page.close();
};
await Promise.all([0, 1, 2].map(take));
await browser.close();
