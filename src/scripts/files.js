// Every download goes through here, so the ones the room is certain to need can start before its code has arrived.
import { asset } from './math.js';

const started = new Map();
const get = async (p, priority) => { const r = await fetch(asset(p), { priority }); if (!r.ok) throw new Error(`${p}: ${r.status}`); return r; };
/** Starts downloads now. Whoever asks for one of them later gets it from here. */
export const ahead = (paths, priority = 'auto') => paths.forEach((p) => { if (!started.has(p)) { const r = get(p, priority); r.catch(() => {}); started.set(p, r); } });
const take = (p) => { const r = started.get(p); started.delete(p); return r ?? get(p); };
export const bytes = async (p) => (await take(p)).arrayBuffer();
export const json = async (p) => (await take(p)).json();
export const blob = async (p) => (await take(p)).blob();
