// Runs in a browser: builds the still parts of the room and hands them back as two .glb files.
import * as THREE from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { buildSet } from '../../src/scripts/room/set.js';
import * as make from '../../src/scripts/room/machines.js';
import * as L from '../../src/scripts/room/layout.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const pack = async (o) => {
  o.updateMatrixWorld(true);
  o.traverse((m) => { if (m.isMesh) { const k = m.material; if (k.map) { m.material = k.clone(); m.material.map = null; m.material.name = k.name; } if (!m.material.name) m.material.name = ''; for (const a of Object.keys(m.geometry.attributes)) if (!['position', 'normal', 'uv'].includes(a)) m.geometry.deleteAttribute(a); } });
  const buf = await new GLTFExporter().parseAsync(o, { binary: true, onlyVisible: true });
  let s = '';
  const u = new Uint8Array(buf);
  for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768));
  return btoa(s);
};

window.exportRoom = async () => {
  const wall = new THREE.Group();
  const c = await make.clock({ whole: true });
  wall.add(c.body);
  c.place(wall);
  const { flat, solid } = buildSet({ clock: wall });
  const root = new THREE.Group();
  flat.name = 'flat';
  solid.name = 'solid';
  root.add(flat, solid);
  // Things that move, standing at rest: they only cast shade.
  const occ = new THREE.Group();
  const still = [make.controller(V(-240, 0, 300)), make.maglev(V(40, 0, 190)), make.fluid(V(300, 0, 335)), make.debuggerBench(V(505, 0, 330), V(340, 0, 60)), make.boxing(V(830, 104, 250))];
  for (const m of await Promise.all(still)) { m.update(0, 0, { pointer: {}, hero: false, focus: false }); occ.add(m.g); }
  occ.traverse((m) => { if (m.isMesh && (m.material.transparent || m.isInstancedMesh)) m.visible = false; });
  // The boxing arms swing, so only their mount and stand cast fixed shade. The robot arm's shade is drawn live.
  const m = occ.children[4];
  m.children.filter((x) => x.name === 'arm').forEach((x) => { x.visible = false; });
  const foot = new THREE.Mesh(new THREE.CylinderGeometry(78, 78, 60, 40), new THREE.MeshStandardMaterial());
  foot.position.set(-660, 34, -160);
  occ.add(foot);
  const b = new THREE.Box3().setFromObject(wall);
  return { room: await pack(root), occ: await pack(occ), clock: [b.min.toArray(), b.max.toArray()] };
};
