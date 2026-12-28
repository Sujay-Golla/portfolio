// A second, coarser version of every busy shape, for weak graphics cards and phones. From across the room nobody can tell them
// apart, but a phone has to work out where every corner is, twice for things that cast shadows. Both versions use the same
// corners, so the second one costs next to no memory.
import { BufferAttribute } from 'three';

const WORTH = 1200; // triangles; anything smaller stays as it is
const EDGE = 1; // how many millimetres a surface facing the wrong way counts for, so that sharp edges stay sharp
const breath = () => new Promise((r) => { setTimeout(r, 12); });

/** Makes the coarse versions while the room is already running, one at a time. No surface moves by more than `off` millimetres.
 *  Returns a function that shows `root` in full or not. */
export async function lighter(root, off = 1.2) {
  const { MeshoptSimplifier: tool } = await import('three/addons/libs/meshopt_simplifier.module.js');
  if (!tool.supported) return null;
  await tool.ready;
  const made = new Map();
  const list = [];
  root.traverse((o) => { if (o.isMesh && o.geometry.index && (o.geometry.index.count / 3) * (o.count ?? 1) > WORTH) list.push(o); });
  root.updateMatrixWorld(true);
  for (const { geometry: g, matrixWorld } of list) {
    if (made.has(g)) continue;
    const { index, attributes: { position, normal } } = g;
    const flat = (a) => { const out = new Float32Array(a.count * 3); for (let i = 0; i < a.count; i++) { out[i * 3] = a.getX(i); out[i * 3 + 1] = a.getY(i); out[i * 3 + 2] = a.getZ(i); } return out; };
    const size = matrixWorld.getMaxScaleOnAxis();
    const how = [Math.floor(index.count / 24) * 3, off / size, ['ErrorAbsolute', 'Prune']];
    const all = new Uint32Array(index.array);
    const [few] = normal
      ? tool.simplifyWithAttributes(all, flat(position), 3, flat(normal), 3, Array(3).fill(EDGE / size), null, ...how)
      : tool.simplify(all, flat(position), 3, ...how);
    if (few.length && few.length < index.count * 0.8) made.set(g, [index, new BufferAttribute(new index.array.constructor(few), 1)]);
    await breath();
  }
  return (full) => { for (const [g, [fine, few]] of made) g.setIndex(full ? fine : few); };
}
