import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
import { createStage, loadParts, plastic, controls, reduced, damp, lerp, smooth } from '../stage.js';

const CAMS = 20;
/** An illustration of the pipeline on the Koganeee shell: views, then points, then a closed surface. */
export default async function voxcam(host) {
  const parts = await loadParts('kogshell', { default: plastic(0xe9eaec, 0.6) });
  const wide = innerWidth > 900;
  const stage = createStage(host, {
    size: 330, fov: 26, env: 0.7, key: 1.9, exposure: 0.95, settle: false,
    view: { yaw: 0.5, pitch: 0.3, dist: 1500 },
    frame: (w, h) => (w > 900 ? { shift: [0.15, -0.12], zoom: 0.9 } : { zoom: w / h < 1 ? 1.25 : 1 }),
  });
  const { THREE, scene } = stage;
  const at = { top: [0, 0, 0], bottom: [0, 0, 0], nose: [0, -2, 131], wingr: [72, 92, 0], wingl: [-72, 92, 0], bodyu: [0, -34, 0], bodyl: [0, -34, 0] };
  const body = new THREE.Group();
  const cutTop = new THREE.Plane(new THREE.Vector3(0, -1, 0), 0);
  const cutLow = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  stage.renderer.localClippingEnabled = true;
  const skin = plastic(0xeceef1, 0.55);
  skin.clippingPlanes = [cutTop];
  skin.side = THREE.DoubleSide;
  const pos = [];
  const col = [];
  const v = new THREE.Vector3();
  const n = new THREE.Vector3();
  const total = wide ? 34000 : 18000;
  const meshes = [];
  for (const [k, p] of Object.entries(at)) {
    if (!parts[k]) continue;
    parts[k].position.set(...p);
    body.add(parts[k]);
  }
  body.updateMatrixWorld(true);
  body.traverse((o) => { if (o.isMesh) { o.material = skin; o.geometry.computeBoundingBox(); const s = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld).getSize(new THREE.Vector3()); meshes.push([o, s.x * s.y + s.y * s.z + s.x * s.z]); } });
  const sum = meshes.reduce((a, [, s]) => a + s, 0);
  for (const [o, s] of meshes) {
    const pick = new MeshSurfaceSampler(o).build();
    const nm = new THREE.Matrix3().getNormalMatrix(o.matrixWorld);
    for (let i = 0; i < (total * s) / sum; i++) {
      pick.sample(v, n);
      n.applyMatrix3(nm).normalize();
      v.applyMatrix4(o.matrixWorld).addScaledVector(n, (Math.random() - 0.3) * 3);
      pos.push(v.x, v.y, v.z);
      const l = 0.16 + 0.42 * Math.max(0, n.x * -0.4 + n.y * 0.6 + n.z * 0.5);
      col.push(l * 0.55, l * 0.8, l * 1.35);
    }
  }
  scene.add(body);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const cloud = new THREE.Points(geo, new THREE.PointsMaterial({ size: 3.1, vertexColors: true, clippingPlanes: [cutLow] }));
  scene.add(cloud);
  // Twenty phones in a loose circle, one per frame.
  const lens = new THREE.BufferGeometry().setFromPoints([[0, 0, 0], [-26, 18, 44], [0, 0, 0], [26, 18, 44], [0, 0, 0], [26, -18, 44], [0, 0, 0], [-26, -18, 44], [-26, 18, 44], [26, 18, 44], [26, 18, 44], [26, -18, 44], [26, -18, 44], [-26, -18, 44], [-26, -18, 44], [-26, 18, 44]].map((q) => new THREE.Vector3(...q)));
  const cams = Array.from({ length: CAMS }, (_, i) => {
    const a = (i / CAMS) * Math.PI * 2;
    const c = new THREE.LineSegments(lens, new THREE.LineBasicMaterial({ color: 0x1d3f94 }));
    c.position.set(Math.cos(a) * 385, 20 + Math.sin(a * 3) * 60, Math.sin(a) * 385);
    c.lookAt(0, -30, 0);
    scene.add(c);
    return c;
  });
  stage.view.target = new THREE.Vector3(0, -30, 0);
  const slider = controls(host).get('close');
  let want = +slider.value;
  let k = want;
  let auto = !reduced.matches;
  slider.addEventListener('input', () => { auto = false; want = +slider.value; });
  stage.onUpdate((dt, t) => {
    if (auto) { want = smooth(0.5 - 0.75 * Math.cos(t * 0.42)); slider.value = want; }
    k = dt ? damp(k, want, 8, dt) : want;
    const y = lerp(-330, 235, k);
    cutTop.constant = y;
    cutLow.constant = -y;
    if (!stage.pointer.dragging && !reduced.matches) stage.view.yaw += dt * 0.16;
    const live = Math.floor(t * 5) % CAMS;
    cams.forEach((c, i) => c.material.color.set(i === live ? 0xff6a13 : 0x1d3f94));
  });
  stage.debug = { set: (x) => { auto = false; want = k = x; slider.value = x; } };
  return stage;
}
