// node pack.mjs in.glb out.glb [error in mm] (needs: npm i @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer)
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { weld, quantize, reorder, dedup, prune, compactPrimitive } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [from, to, mm = '0.12'] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(from);
const pieces = () => doc.getRoot().listMeshes().flatMap((m) => m.listPrimitives());
const count = () => Math.round(pieces().reduce((n, p) => n + p.getIndices().getCount() / 3, 0) / 1000);
// Only surfaces with a picture need the first UV set.
for (const p of pieces()) if (!/^(tex|cut):/.test(p.getMaterial()?.getName() ?? '')) p.setAttribute('TEXCOORD_0', null);
await doc.transform(weld());
const before = count();

// Drops triangles that don't change the shape by more than `mm`, the shading, or where a pixel of the light picture lands.
for (const p of pieces()) {
  const pos = new Float32Array(p.getAttribute('POSITION').getArray());
  const n = pos.length / 3;
  const extra = [['NORMAL', 3, mm / 1000 / 0.25], ['TEXCOORD_1', 2, (mm / 1000) * 1500], ['TEXCOORD_0', 2, (mm / 1000) * 1000]].filter(([k]) => p.getAttribute(k));
  const wide = extra.reduce((s, [, c]) => s + c, 0);
  const at = new Float32Array(n * wide);
  let o = 0;
  for (const [k, c] of extra) { const a = p.getAttribute(k); const v = []; for (let i = 0; i < n; i++) { a.getElement(i, v); for (let j = 0; j < c; j++) at[i * wide + o + j] = v[j]; } o += c; }
  const [ix] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(p.getIndices().getArray()), pos, 3, at, wide, extra.flatMap(([, c, w]) => Array(c).fill(w)), null, 0, mm / 1000, ['ErrorAbsolute']);
  if (!ix.length) continue;
  p.setIndices(p.getIndices().clone().setArray(ix));
  compactPrimitive(p);
}
// Materials that differ only by name each wear their own picture, so they are never merged.
await doc.transform(dedup({ propertyTypes: [PropertyType.ACCESSOR, PropertyType.MESH, PropertyType.TEXTURE] }), reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 16, quantizeNormal: 8, quantizeTexcoord: 16 }), prune({ keepAttributes: true }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(to, doc);
console.log(`triangles ${before}k -> ${count()}k in ${pieces().length} pieces`);
