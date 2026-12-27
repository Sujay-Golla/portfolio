// Every download goes through here, so the ones the room is certain to need can start before its code has arrived.
import { asset } from './math.js';

// The build also writes a zipped copy of every model (see astro.config.mjs), about half the size. Older browsers can't unzip.
const zipped = import.meta.env.PROD && 'DecompressionStream' in globalThis;
const file = (p) => (zipped && p.endsWith('.glb') ? `${p}z` : p);
const raw = (r) => r.arrayBuffer();
const unzip = (b) => new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();

const started = new Map();
const get = async (p, priority) => { const r = await fetch(asset(file(p)), { priority }); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r; };
/** Starts downloads now. Whoever asks for one of them later gets it from here. */
export const ahead = (paths, priority = 'auto') => paths.forEach((p) => { if (!started.has(p)) { const r = get(p, priority); r.catch(() => {}); started.set(p, r); } });
const take = (p) => { const r = started.get(p); started.delete(p); return r ?? get(p); };
export const bytes = async (p) => {
  const b = await raw(await take(p));
  const [x, y] = new Uint8Array(b, 0, 2);
  return x === 0x1f && y === 0x8b ? unzip(b) : b; // some servers unzip on the way
};
export const json = async (p) => (await take(p)).json();
export const blob = async (p) => (await take(p)).blob();
