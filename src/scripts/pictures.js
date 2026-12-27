import * as THREE from 'three';
import { blob } from './files.js';
import { asset } from './math.js';
import { quality } from './quality.js';

const plain = new THREE.TextureLoader();
const decode = async (path) => createImageBitmap(await blob(path), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
const larger = [];
/** A texture that fills in when its picture arrives. The picture is decoded off the main thread, so nothing stalls.
 *  `later` names a larger version of the same picture, which takes its place when `sharpen` is called. */
export function picture(path, { srgb = true, repeat = false, sharp = 8, later } = {}) {
  const t = new THREE.Texture();
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = quality.lean ? sharp / 4 : sharp;
  const fill = async () => {
    try {
      t.image = await decode(path);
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
/** Fetches the larger versions and hands them to the graphics card one at a time, a moment apart, so no frame is late. */
export async function sharpen(renderer) {
  for (const [t, path] of larger.splice(0)) {
    try {
      const [image] = await Promise.all([decode(path), t.ready]);
      t.dispose(); // its place on the graphics card has the old size
      t.image = image;
      t.flipY = false;
      t.needsUpdate = true;
      renderer.initTexture(t);
    } catch { /* the small one stays */ }
    await new Promise((r) => { setTimeout(r, 50); });
  }
}
/** A single pixel standing in for a picture that comes later. The material is then compiled once, not twice. */
export function blank(...rgb) {
  const t = new THREE.DataTexture(new Uint8Array([...rgb, 255]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
