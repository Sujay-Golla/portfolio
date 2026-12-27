import * as THREE from 'three';

/** A canvas-backed texture. `draw(ctx, w, h)` runs once, or again through texture.redraw(). */
export function paint(w, h, draw, { repeat, srgb = true } = {}) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  t.redraw = () => { draw(ctx, w, h); t.needsUpdate = true; };
  return t;
}

// Small repeatable noise, so the room looks the same on every visit.
export function rng(seed) {
  let s = seed;
  return () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
}

