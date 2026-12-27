// Small-scale surface detail for things that move: print lines, and a finish that isn't perfectly even.
const PRINTED = 0.9; // mm between ridges; real ones are finer, but these survive a screen
function detail(m) {
  m.onBeforeCompile = (s) => {
    const { printed, floor, fused } = m.userData;
    // Numbers instead of variants, so that nearly everything that moves shares one program.
    Object.assign(s.uniforms, { ridges: { value: m.metalness > 0.4 || !printed ? 0 : 0.13 }, uDesk: { value: floor ? 0 : 1 }, uPainted: { value: fused ? 1 : 0 } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 paint; varying vec4 vPaint; varying vec3 vSpot, vUp;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvPaint = paint;\nvSpot = position;\nvUp = normalize(normalMatrix * vec3(0.0, 1.0, 0.0));');
    s.fragmentShader = s.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec4 vPaint; varying vec3 vSpot, vUp;
        uniform float ridges, uDesk, uPainted;
        #define DESK uDesk
        float h3(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
        float cloud(vec3 p) { vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(mix(h3(i), h3(i + vec3(1, 0, 0)), f.x), mix(h3(i + vec3(0, 1, 0)), h3(i + vec3(1, 1, 0)), f.x), f.y), mix(mix(h3(i + vec3(0, 0, 1)), h3(i + vec3(1, 0, 1)), f.x), mix(h3(i + vec3(0, 1, 1)), h3(i + vec3(1, 1, 1)), f.x), f.y), f.z); }`)
      .replace('#include <roughnessmap_fragment>', `float roughnessFactor = mix(roughness, vPaint.a, uPainted);\ndiffuseColor.rgb *= mix(vec3(1.0), vPaint.rgb, uPainted);\n#ifndef LEAN\nroughnessFactor = clamp(roughnessFactor + (cloud(vSpot * 0.11) * 0.6 + cloud(vSpot * 0.6) * 0.4 - 0.5) * 0.3, 0.05, 1.0);\ndiffuseColor.rgb *= 0.93 + 0.14 * cloud(vSpot * 0.05);\n#endif`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\nfloat fine = 1.0 - smoothstep(0.3, 0.8, fwidth(vSpot.y) / ${PRINTED.toFixed(1)});\nnormal = normalize(normal + vUp * sin(vSpot.y * ${(Math.PI * 2 / PRINTED).toFixed(4)}) * ridges * fine);`)
      .replace('#include <lights_fragment_end>', '#include <lights_fragment_end>\nfloat bounce = 0.62 + 0.38 * uDesk;\nreflectedLight.indirectDiffuse *= bounce;\nreflectedLight.indirectSpecular *= bounce;');
  };
  m.customProgramCacheKey = () => 'detail';
}

/** `printed` parts get ridges; everything else only the uneven finish. */
export function touch(root, printed, floor) {
  root.traverse((o) => {
    const m = o.material;
    if (o.isMesh && m.isMeshStandardMaterial && !m.map && !m.transparent && !Object.hasOwn(m, 'onBeforeCompile')) { Object.assign(m.userData, { printed, floor }); detail(m); }
  });
  return root;
}
