// The size of every picture on the site, read once per build, and whether it is a drawing on white paper.
import { readdirSync, existsSync } from 'node:fs';
import sharp from 'sharp';

const N = 24;
const known = {};
const pictures = (dir) => readdirSync(`public${dir}`).filter((f) => /\.(webp|png|jpe?g|svg|avif)$/.test(f)).map((f) => dir + f);
await Promise.all([...pictures('/media/'), ...pictures('/posters/')].map(async (f) => {
  const pic = sharp(`public${f}`, f.endsWith('.svg') ? { density: 300 } : {});
  const { width: w, height: h } = await pic.metadata();
  const px = await pic.flatten({ background: '#fff' }).toColourspace('srgb').resize(N, N, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  let light = 0;
  let edge = 0;
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) if (!x || !y || x === N - 1 || y === N - 1) {
    const i = (y * N + x) * px.info.channels;
    edge++;
    if (Math.min(...px.data.subarray(i, i + 3)) > 222) light++;
  }
  const k = f.endsWith('.svg') ? 4 : 1; // drawings stay sharp at any size
  known[f] = { w: w * k, h: h * k, paper: light / edge > 0.8 && !f.startsWith('/posters/') };
}));
export const info = (src) => known[src.replace(/\.mp4$/, '-poster.webp')] ?? { w: 4, h: 3, paper: false };
export const exists = (src) => existsSync(`public${src}`);
