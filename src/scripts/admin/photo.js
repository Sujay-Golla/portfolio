// Gets a picture or video ready for the site, in the browser.
const b64 = async (blob) => {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let s = '';
  for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return btoa(s);
};
const name = async (file, stem) => {
  const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', await file.arrayBuffer()));
  return `/media/${stem}-${[...sum.slice(0, 4)].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
};
/** Draws a picture at web size. Drawing it again also drops its location and camera data. */
async function draw(source, w, h) {
  const k = Math.min(1, 2000 / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * k);
  c.height = Math.round(h * k);
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(source, 0, 0, c.width, c.height);
  // A drawing on white is shown on paper. The same test as src/media.js: how much of the edge is light?
  let light = 0;
  let all = 0;
  const look = (x, y) => { const [r, gr, b, a] = g.getImageData(Math.min(c.width - 1, Math.round(x)), Math.min(c.height - 1, Math.round(y)), 1, 1).data; all++; if (a < 20 || Math.min(r, gr, b) > 222) light++; };
  for (let i = 0; i <= 24; i++) { const t = i / 24; look(t * c.width, 2); look(t * c.width, c.height - 3); look(2, t * c.height); look(c.width - 3, t * c.height); }
  const blob = await new Promise((r) => c.toBlob(r, 'image/webp', 0.84));
  return { blob, w: c.width, h: c.height, paper: light / all > 0.8, ext: blob.type === 'image/webp' ? 'webp' : 'png' };
}

/** Returns what the page needs to show the file, and the files to save: { img: { src, w, h, paper }, files: [{ src, blob }] }. */
export async function prepare(file, stem) {
  if (/^video\//.test(file.type) || /\.(mp4|mov|m4v|webm)$/i.test(file.name)) {
    if (file.type !== 'video/mp4') throw new Error('Videos have to be .mp4 files. Most phones and editors can export one.');
    if (file.size > 25e6) throw new Error('That video is over 25 MB. Trim or shrink it first so that the page stays quick, or use the YouTube section.');
    const v = Object.assign(document.createElement('video'), { muted: true, playsInline: true, preload: 'auto', src: URL.createObjectURL(file) });
    await new Promise((ok, no) => {
      v.onseeked = ok;
      v.onloadeddata = () => { v.currentTime = Math.min(0.5, v.duration / 2); };
      v.onerror = () => no(new Error('This browser can’t play that video, so visitors might not be able to either. Export it as H.264.'));
    });
    const still = await draw(v, v.videoWidth, v.videoHeight);
    if (still.ext !== 'webp') throw new Error('This browser can’t save the still picture a video needs. Use Chrome, Edge or Firefox.');
    const src = await name(file, stem);
    return { img: { src: `${src}.mp4`, w: still.w, h: still.h, paper: false }, files: [{ src: `${src}.mp4`, blob: file }, { src: `${src}-poster.webp`, blob: still.blob }] };
  }
  let bitmap;
  try { bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error(`This browser can’t open ${file.name}. Use a JPG, PNG or WebP picture.`); }
  const { blob, w, h, paper, ext } = await draw(bitmap, bitmap.width, bitmap.height);
  const src = `${await name(file, stem)}.${ext}`;
  return { img: { src, w, h, paper }, files: [{ src, blob }] };
}
export const upload = async ({ src, blob }) => ({ path: `public${src}`, base64: await b64(blob) });
