import * as THREE from 'three';
import { blob } from './files.js';
import { asset } from './math.js';

const plain = new THREE.TextureLoader();
/** A texture that fills in when its picture arrives. The picture is decoded off the main thread, so nothing stalls. */
export function picture(path, { srgb = true, repeat = false, sharp = 16 } = {}) {
  const t = new THREE.Texture();
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = sharp;
  const fill = async () => {
    try {
      t.image = await createImageBitmap(await blob(path), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' });
      t.flipY = false; // already done, because it can't be done to a bitmap later
    } catch { t.image = (await plain.loadAsync(asset(path))).image; }
    t.needsUpdate = true;
    return t;
  };
  t.ready = fill();
  t.ready.catch(() => {});
  return t;
}
/** A single pixel standing in for a picture that comes later. The material is then compiled once, not twice. */
export function blank(...rgb) {
  const t = new THREE.DataTexture(new Uint8Array([...rgb, 255]), 1, 1);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.needsUpdate = true;
  return t;
}
