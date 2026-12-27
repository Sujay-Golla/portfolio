// Small-scale surface detail for things that move: print lines, and a finish that isn't perfectly even.
import { dimmer, offFloor } from './floor.js';

const PRINTED = 0.9; // mm between ridges; real ones are finer, but these survive a screen
function detail(m) {
  const { fused, floor } = m.userData;
  m.onBeforeCompile = (s) => {
    s.uniforms.ridges = { value: m.metalness > 0.4 || !m.userData.printed ? 0 : 0.13 };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vSpot, vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvSpot = position;\nvUp = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vSpot, vUp;
        uniform float ridges;
        float h3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float cloud(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <roughnessmap_fragment>', `${fused ? 'float roughnessFactor = vColor.a;' : '#include <roughnessmap_fragment>'}\n#ifndef LEAN\nroughnessFactor = clamp(roughnessFactor + (cloud(vSpot * 0.11) * 0.6 + cloud(vSpot * 0.6) * 0.4 - 0.5) * 0.3, 0.05, 1.0);\ndiffuseColor.rgb *= 0.93 + 0.14 * cloud(vSpot * 0.05);\n#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nfloat fine = 1.0 - smoothstep(0.3, 0.8, fwidth(vSpot.y) / ${PRINTED.toFixed(1)});\nnormal = normalize(normal + vUp * sin(vSpot.y * ${(Math.PI * 2 / PRINTED).toFixed(4)}) * ridges * fine);`);
    if (floor) s.fragmentShader = s.fragmentShader.replace('#include <lights_fragment_begin>', offFloor()).replace('#include <lights_fragment_end>', dimmer);
  };
  m.customProgramCacheKey = () => `detail${floor ? '-floor' : ''}${fused ? '-fused' : ''}`;
}

/** `printed` parts get ridges; everything else only the uneven finish. */
export function touch(root, printed, floor) {
  root.traverse((o) => {
    const m = o.material;
    if (o.isMesh && m.isMeshStandardMaterial && !m.map && !m.transparent && !Object.hasOwn(m, 'onBeforeCompile')) { Object.assign(m.userData, { printed, floor }); detail(m); }
  });
  return root;
}
