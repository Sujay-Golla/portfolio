// Joins the many small still pieces of a machine into a few big ones, so the graphics card gets tens of orders per frame
// instead of a thousand. Colour and roughness move into the vertices, where touch.js reads them. Anything marked `userData.live` moves by itself:
// it stays its own piece, and what hangs on it is joined to it.
import * as THREE from 'three';

const SMALL = 9000; // vertices; bigger pieces are worth an order of their own
const corners = (g) => (g.index ? g.index.count : g.attributes.position.count);

function fits(o) {
  const m = o.material;
  if (!o.isMesh || o.userData.live || o.children.length || Array.isArray(m) || m.transparent || m.clippingPlanes || m.polygonOffset || m.map || m.normalMap || m.flatShading || Object.hasOwn(m, 'onBeforeCompile')) return false;
  if (o.isInstancedMesh && (o.instanceColor || o.count * corners(o.geometry) > SMALL * 2)) return false;
  if (!o.geometry.attributes.normal || o.geometry.attributes.position.count > SMALL) return false;
  return m.isMeshBasicMaterial || (m.type === 'MeshStandardMaterial' && !m.vertexColors && !m.emissive.getHex());
}

const [M, N, inv, p, n, one] = [new THREE.Matrix4(), new THREE.Matrix3(), new THREE.Matrix4(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];
function join(list, home, paint) {
  let [verts, idx] = [0, 0];
  for (const o of list) { const k = o.isInstancedMesh ? o.count : 1; verts += o.geometry.attributes.position.count * k; idx += corners(o.geometry) * k; }
  const pos = new Float32Array(verts * 3);
  const nor = new Float32Array(verts * 3);
  const col = paint && new Uint16Array(verts * 4);
  const index = new (verts > 65535 ? Uint32Array : Uint16Array)(idx);
  let [v, i] = [0, 0];
  inv.copy(home.matrixWorld).invert();
  for (const o of list) {
    const { position, normal } = o.geometry.attributes;
    const from = o.geometry.index;
    const c = o.material.color;
    const look = [c.r, c.g, c.b, o.material.roughness].map((x) => Math.round(Math.min(1, x) * 65535));
    for (let k = 0; k < (o.isInstancedMesh ? o.count : 1); k++) {
      M.multiplyMatrices(inv, o.matrixWorld);
      if (o.isInstancedMesh) { o.getMatrixAt(k, one); M.multiply(one); }
      N.getNormalMatrix(M);
      const mirrored = M.determinant() < 0;
      for (let j = 0; j < position.count; j++) {
        p.fromBufferAttribute(position, j).applyMatrix4(M).toArray(pos, (v + j) * 3);
        n.fromBufferAttribute(normal, j).applyMatrix3(N).normalize().toArray(nor, (v + j) * 3);
        if (paint) col.set(look, (v + j) * 4);
      }
      const total = corners(o.geometry);
      for (let j = 0; j < total; j += 3) for (const q of mirrored ? [0, 2, 1] : [0, 1, 2]) index[i++] = v + (from ? from.getX(j + q) : j + q);
      v += position.count;
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  if (paint) g.setAttribute('paint', new THREE.BufferAttribute(col, 4, true));
  g.setIndex(new THREE.BufferAttribute(index, 1));
  return g;
}

export function fuse(root) {
  root.updateMatrixWorld(true);
  const bins = new Map();
  const walk = (o, home) => {
    if (!o.visible) return;
    if (o.userData.live) home = o;
    for (const c of o.children) walk(c, home);
    if (o === root || !fits(o)) return;
    const m = o.material;
    const key = [home.id, m.isMeshBasicMaterial ? m.uuid : m.metalness.toFixed(1), m.side, o.castShadow, o.receiveShadow, o.renderOrder, o.userData.badge].join();
    if (!bins.has(key)) bins.set(key, { home, list: [] });
    bins.get(key).list.push(o);
  };
  walk(root, root);
  for (const { home, list } of bins.values()) {
    if (list.length < 2) continue;
    const a = list[0];
    const basic = a.material.isMeshBasicMaterial;
    const mat = basic ? a.material : new THREE.MeshStandardMaterial({ metalness: a.material.metalness, side: a.material.side });
    mat.userData.fused = !basic;
    const o = new THREE.Mesh(join(list, home, !basic), mat);
    Object.assign(o, { castShadow: a.castShadow, receiveShadow: a.receiveShadow, renderOrder: a.renderOrder });
    if (a.userData.badge) o.userData.badge = a.userData.badge;
    for (const x of list) x.removeFromParent();
    home.add(o);
  }
  return root;
}
