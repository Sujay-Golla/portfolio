import * as THREE from 'three';
import { blob } from './files.js';
import { asset } from './math.js';
import { quality } from './quality.js';

const plain = new THREE.TextureLoader();
const decode = async (path) => createImageBitmap(await blob(path), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
const larger = [];
/** Phones are short of memory, and a browser that runs out drops the whole room. With `keep` off, a picture is let go here as soon as
 *  the graphics card has its copy. That is only safe where a single canvas uses it. */
export const memory = { keep: true };
const letGo = (t) => {
  const { image } = t;
  if (memory.keep || !t.source.dataReady || !globalThis.ImageBitmap || !(image instanceof ImageBitmap)) return;
  t.image = { width: image.width, height: image.height };
  image.close();
};
/** A texture that fills in when its picture arrives. The picture is decoded off the main thread, so nothing stalls.
 *  `later` names a larger version of the same picture, which takes its place when `sharpen` is called.
 *  A `patient` one waits until few others are being decoded. */
export function picture(path, { srgb = true, repeat = false, sharp = 8, later, patient = false } = {}) {
  const t = new THREE.Texture();
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = quality.lean ? sharp / 4 : sharp;
  t.onUpdate = letGo;
  const fill = async () => {
    try {
      t.image = await (patient ? gently(() => decode(path)) : decode(path));
      t.flipY = false; // already done, because it can't be done to a bitmap later
    } catch { t.image = (await plain.loadAsync(asset(path))).image; }
    t.needsUpdate = true;
    return t;
  };
  t.ready = fill();
  t.ready.catch(() => {});
  if (later) larger.push([t, later]);
  return t;
}
// Large pictures that improve a room that is already running. They download together, a few are decoded at a time to save
// memory, and they go to the graphics card one after another, a moment apart, so that no frame is late.
let free = navigator.hardwareConcurrency >= 8 ? 6 : 3;
const queue = [];
const gently = async (job) => {
  if (free) free--; else await new Promise((r) => { queue.push(r); });
  try { return await job(); } finally { if (queue.length) queue.shift()(); else free++; }
};
let last = Promise.resolve();
const STRIP = 1.5e6; // pixels that go over in one go, about 4 ms on a weak laptop
let strip = STRIP;
/** Pauses that take much longer than asked mean slow frames. Fewer, larger strips then get there sooner, and nobody can see the difference. */
const pause = async (ms) => {
  const from = performance.now();
  await new Promise((r) => { setTimeout(r, ms); });
  const took = performance.now() - from;
  if (took > 60) strip *= 2; else if (took < 20) strip = Math.max(STRIP, strip / 2);
};
export const inTurn = (job) => {
  const done = last.then(job);
  last = done.catch(() => {}).then(() => pause(8));
  return done;
};
/** Waits until the graphics card has done what it was asked for, so that the next thing can't hold up the page.
 *  A card that is always behind gets `most` milliseconds, or the pictures would take minutes. */
const idle = async (gl, most) => {
  const sign = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  gl.flush();
  const from = performance.now();
  do await pause(4); while (sign && !gl.isContextLost() && gl.getSyncParameter(sign, gl.SYNC_STATUS) !== gl.SIGNALED && performance.now() - from < most);
  gl.deleteSync(sign);
};
/** Hands a picture to the graphics card in strips. One of these pictures in one go would hold up the page for a tenth of a second. */
export const slowly = (renderer, t) => inTurn(async () => {
  const { image } = t;
  if (document.hidden || strip >= image.width * image.height) { renderer.initTexture(t); return; }
  const gl = renderer.getContext();
  await idle(gl, 250);
  t.source.dataReady = t.mipmapsAutoUpdate = false; // only makes room for it
  renderer.initTexture(t);
  t.source.dataReady = true;
  for (let y = 0, end; y < image.height; y = end) {
    await idle(gl, 24);
    end = Math.min(y + Math.ceil(strip / image.width), image.height);
    t.mipmapsAutoUpdate = end === image.height; // the smaller sizes are made from the whole picture
    const part = new THREE.Box2(new THREE.Vector2(0, y), new THREE.Vector2(image.width, end));
    renderer.copyTextureToTexture({ image }, t, part, part.min);
  }
  letGo(t);
});
/** The larger versions that `sharpen` will want. */
export const wanted = () => larger.map(([, path]) => path);
/** Puts the larger versions in the place of the small ones. */
export const sharpen = (renderer) => Promise.all(larger.splice(0).map(async ([t, path]) => {
  try {
    const [image] = await Promise.all([gently(() => decode(path)), t.ready]);
    const large = t.clone();
    large.source = new THREE.TextureSource(image);
    large.flipY = false;
    large.needsUpdate = true;
    await slowly(renderer, large);
    t.dispose(); // its place on the graphics card has the old size
    t.source = large.source;
    t.flipY = false;
    t.version++; // not needsUpdate, which would send the picture again
    renderer.initTexture(t);
    large.dispose();
  } catch { /* the small one stays */ }
}));
/** A single pixel standing in for a picture that comes later. The material is then compiled once, not twice. */
export function blank(...rgb) {
  const t = new THREE.DataTexture(new Uint8Array([...rgb, 255]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
