// One small card of every kind of surface and shadow in the room. The graphics card needs a second or more to prepare its
// programs, and prepares several at once, so it gets all of them before the first model has arrived. A new surface with its
// own shader, map or see-through setting belongs here too: `node tools/late.mjs` names what is missing.
import * as THREE from 'three';
import { blank } from '../pictures.js';
import { clear, winding } from '../rigs/maglev.js';
import { grit, shell } from './floor.js';
import { freshPrint } from './machines.js';
import { touch } from './touch.js';

export function samples(kinds) {
  const g = new THREE.Group();
  // A program also depends on what the shape brings along: the plain parts of the room keep their roughness in a fourth colour channel.
  const card = new THREE.PlaneGeometry(2, 2);
  card.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(16), 4, true));
  const bare = new THREE.PlaneGeometry(2, 2).deleteAttribute('normal'); // like the models from CAD, whose faces are flat
  const one = (m, shape = card) => g.add(new THREE.Mesh(shape, m));
  const many = (m, coloured) => { const o = new THREE.InstancedMesh(card, m, 1); if (coloured) o.setColorAt(0, new THREE.Color()); g.add(o); };
  const { MeshBasicMaterial: Basic, MeshDepthMaterial: Shadow, MeshStandardMaterial: Standard } = THREE;
  const map = blank(255, 255, 255);
  const cut = new THREE.Plane();

  for (const m of kinds) one(m);
  one(new Standard());
  one(new Standard(), bare);
  many(new Standard());
  touch(g);
  one(new Shadow({ side: THREE.BackSide }));
  many(new Shadow({ side: THREE.BackSide }));
  one(new Shadow({ side: THREE.BackSide, clippingPlanes: [cut] }), bare);
  one(new Basic());
  one(new Basic({ map }));
  one(new Basic({ map, transparent: true, alphaTest: 0.02 }));
  many(new Basic(), true);
  one(new Standard({ map }));
  one(new Standard({ map, roughnessMap: map, metalnessMap: map }));
  one(new Standard({ map, transparent: true, alphaTest: 0.3 }));
  one(new Standard({ transparent: true }));
  many(new Standard({ transparent: true }));
  one(freshPrint(cut), bare);
  one(clear(0xffffff, 0.1, 0.5));
  one(shell());
  one(grit(map, 1, 1, 1, 1));
  many(winding(1), true);
  return g;
}
