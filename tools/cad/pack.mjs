// Shrinks a model for the web: node tools/cad/pack.mjs in.glb out.glb [error in mm] [names of the parts to keep, as a pattern]
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { compactPrimitive, dequantize, prune, quantize, reorder, weld } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [from, to, mm = '0.06', keep = '.'] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(from);
const root = doc.getRoot();
for (const n of root.listNodes()) if (n.getMesh() && !new RegExp(keep).test(n.getName())) { n.getMesh().dispose(); n.dispose(); }
// Exporters leave notes in the file that can outweigh the model.
for (const x of [root, ...root.listNodes(), ...root.listMeshes(), ...root.listScenes(), ...root.listMaterials(), ...root.listMeshes().flatMap((m) => m.listPrimitives())]) x.setExtras({});
for (const m of root.listMeshes()) for (const p of m.listPrimitives()) p.setAttribute('TEXCOORD_0', null);
await doc.transform(dequantize(), weld());

let [before, after] = [0, 0];
for (const node of root.listNodes()) {
  const size = node.getWorldScale()[0];
  for (const p of node.getMesh()?.listPrimitives() ?? []) {
    const pos = new Float32Array(p.getAttribute('POSITION').getArray());
    const nor = p.getAttribute('NORMAL') ? new Float32Array(p.getAttribute('NORMAL').getArray()) : new Float32Array(pos.length);
    const e = mm / size;
    before += p.getIndices().getCount() / 3;
    // A normal may turn about 15 degrees for the same price as `mm` of movement.
    const [ix] = MeshoptSimplifier.simplifyWithAttributes(new Uint32Array(p.getIndices().getArray()), pos, 3, nor, 3, [e * 4, e * 4, e * 4], null, 0, e, ['ErrorAbsolute']);
    if (ix.length) { p.setIndices(p.getIndices().clone().setArray(ix)); compactPrimitive(p); }
    after += p.getIndices().getCount() / 3;
  }
}
await doc.transform(reorder({ encoder: MeshoptEncoder }), quantize({ quantizePosition: 14, quantizeNormal: 8 }), prune({ keepAttributes: true }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(to, doc);
console.log(`${to}: ${Math.round(before)} -> ${Math.round(after)} triangles`);
