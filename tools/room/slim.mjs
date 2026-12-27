// node slim.mjs file.glb [error in mm]: drops triangles nobody can see the use of, in place. Runs between export.mjs and bake.py,
// because once the light has its own map of the surface, the seams of that map can't be simplified away.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { weld, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';

const [file, mm = '0.12'] = process.argv.slice(2);
await MeshoptSimplifier.ready;
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const doc = await io.read(file);
const pieces = () => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
const count = () => Math.round(pieces().reduce((n, p) => n + (p.getIndices()?.getCount() ?? p.getAttribute('POSITION').getCount()) / 3, 0) / 1000);
const before = count();
for (const p of pieces()) if (!/^(tex|cut):/.test(p.getMaterial()?.getName() ?? '')) p.setAttribute('TEXCOORD_0', null);
await doc.transform(weld());
for (const p of pieces()) {
  const read = (k) => (p.getAttribute(k) ? new Float32Array(p.getAttribute(k).getArray()) : null);
  const pos = read('POSITION');
  const n = pos.length / 3;
  const nor = read('NORMAL');
  const uv = read('TEXCOORD_0');
  const wide = uv ? 5 : 3;
  const at = new Float32Array(n * wide);
  for (let i = 0; i < n; i++) { at.set(nor.subarray(i * 3, i * 3 + 3), i * wide); if (uv) at.set(uv.subarray(i * 2, i * 2 + 2), i * wide + 3); }
  // The export is in millimetres. A normal may turn about 15 degrees for the same price as `mm` of movement.
  const [ix] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(p.getIndices().getArray()), pos, 3, at, wide, [...Array(3).fill(mm * 4), ...(uv ? [mm * 1000, mm * 1000] : [])], null, 0, +mm, ['ErrorAbsolute']);
  if (!ix.length) continue;
  p.setIndices(p.getIndices().clone().setArray(ix));
  compactPrimitive(p);
}
await io.write(file, doc);
console.log(`${file}: ${before}k -> ${count()}k triangles`);
