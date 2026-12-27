// node join.mjs room.glb [out.glb] [error in mm]: joins the plain surfaces of the packed room, so it is drawn in a few big pieces instead of
// two hundred small ones. Colour and roughness move into the vertices. The room is cut into blocks, so that a close-up only
// draws the blocks it can see. Surfaces with a picture of their own (tex:, cut:) are left alone.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS, EXTMeshoptCompression } from '@gltf-transform/extensions';
import { prune, reorder } from '@gltf-transform/functions';
import { MeshoptDecoder, MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';

const [from, to = from, mm = '0.3'] = process.argv.slice(2);
await Promise.all([MeshoptDecoder.ready, MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
const doc = await io.read(from);
const buffer = doc.getRoot().listBuffers()[0];
const BLOCK = [0.75, 0.6, 9]; // metres

for (const node of doc.getRoot().listNodes()) {
  const mesh = node.getMesh();
  const [scale, shift] = [node.getScale(), node.getTranslation()];
  const bins = new Map();
  let [before, after] = [0, 0];
  for (const p of mesh.listPrimitives()) {
    const m = p.getMaterial();
    if (/^(tex|cut):/.test(m.getName())) continue;
    const [pos, nor, uv] = ['POSITION', 'NORMAL', 'TEXCOORD_1'].map((k) => p.getAttribute(k));
    // Leaves out triangles that change the shape by less than `mm`, unless they carry the shading or the light picture.
    const e = +mm / 1000;
    const count = pos.getCount();
    const spot = Float32Array.from(pos.getArray(), (x, i) => (x / 32767) * scale[i % 3]);
    const at = new Float32Array(count * 5);
    for (let i = 0; i < count; i++) { for (let k = 0; k < 3; k++) at[i * 5 + k] = nor.getArray()[i * 3 + k] / 127; for (let k = 0; k < 2; k++) at[i * 5 + 3 + k] = uv.getArray()[i * 2 + k] / 65535; }
    const all = new Uint32Array(p.getIndices().getArray());
    const [less] = MeshoptSimplifier.simplifyWithAttributes(all, spot, 3, at, 5, [e * 3, e * 3, e * 3, e * 1000, e * 1000], null, 0, e, ['ErrorAbsolute']);
    const ix = less.length ? less : all;
    before += all.length / 3;
    after += ix.length / 3;
    const look = [...m.getBaseColorFactor().slice(0, 3), m.getRoughnessFactor()].map((x) => Math.round(Math.min(1, x) * 65535));
    const tri = [[], [], []];
    for (let i = 0; i < ix.length; i += 3) {
      for (let k = 0; k < 3; k++) pos.getElement(ix[i + k], tri[k]);
      const cell = BLOCK.map((b, a) => Math.floor((((tri[0][a] + tri[1][a] + tri[2][a]) / 3) * scale[a] + shift[a]) / b));
      const key = `${m.getMetallicFactor().toFixed(1)} ${m.getDoubleSided()} ${cell}`;
      if (!bins.has(key)) bins.set(key, { m, pos: [], nor: [], uv: [], col: [], ix: [], known: new Map() });
      const b = bins.get(key);
      for (let k = 0; k < 3; k++) {
        const id = `${m.getName()} ${ix[i + k]}`;
        if (!b.known.has(id)) {
          const v = ix[i + k];
          b.known.set(id, b.known.size);
          b.pos.push(...pos.getArray().subarray(v * 3, v * 3 + 3));
          b.nor.push(...nor.getArray().subarray(v * 3, v * 3 + 3));
          b.uv.push(...uv.getArray().subarray(v * 2, v * 2 + 2));
          b.col.push(...look);
        }
        b.ix.push(b.known.get(id));
      }
    }
    mesh.removePrimitive(p);
    p.dispose();
  }
  let n = 0;
  for (const b of bins.values()) {
    const attr = (type, array, normalized) => doc.createAccessor().setType(type).setArray(array).setNormalized(normalized).setBuffer(buffer);
    const material = doc.createMaterial(`plain ${n++}`).setMetallicFactor(b.m.getMetallicFactor()).setDoubleSided(b.m.getDoubleSided());
    mesh.addPrimitive(doc.createPrimitive().setMaterial(material)
      .setIndices(attr('SCALAR', new (b.known.size > 65535 ? Uint32Array : Uint16Array)(b.ix), false))
      .setAttribute('POSITION', attr('VEC3', new Int16Array(b.pos), true)).setAttribute('NORMAL', attr('VEC3', new Int8Array(b.nor), true))
      .setAttribute('TEXCOORD_1', attr('VEC2', new Uint16Array(b.uv), true)).setAttribute('COLOR_0', attr('VEC4', new Uint16Array(b.col), true)));
  }
  console.log(`${node.getName()}: ${n} joined pieces, ${mesh.listPrimitives().length} in all, ${Math.round(before / 1000)}k -> ${Math.round(after / 1000)}k triangles`);
}
await doc.transform(reorder({ encoder: MeshoptEncoder }), prune({ keepAttributes: true }));
doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
await io.write(to, doc);
