// The room's light was worked out ahead of time by a path tracer (tools/room), in three parts: the desk lamp,
// everything that is always on, and the coloured strips. This mixes the three, so lamp and strips can still change.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { bytes, json } from '../files.js';
import { blank, inTurn, picture, slowly } from '../pictures.js';
import { quality } from '../quality.js';
import { GROUPS, LIGHT, REFLECTIONS, SURFACE, SURFACES } from './first.js';
import { photo } from './props.js';
import { covered } from './cover.js';
import './shine.js';

/** The average of each roughness picture, for cards that go without the picture itself. */
const EVEN = { oak: 0.451, walnut: 0.585, plaster: 0.909, carpet: 0.629 };

/** The still part of the room. `ready` brings it with small light maps and plain surfaces; `refine` then swaps in the rest. */
export function bakedRoom(renderer, covers) {
  const load = (o, g, size, patient) => {
    const t = picture(LIGHT(o, g, size), { srgb: false, sharp: 4, patient });
    // `both` joins the lamp and strips into one picture at full size and drops them, so they need no smaller sizes of their own.
    if (g !== 'room') Object.assign(t, { generateMipmaps: false, minFilter: THREE.LinearFilter });
    return t;
  };
  const cubes = picture(REFLECTIONS, { srgb: false, sharp: 1 });
  cubes.generateMipmaps = false;
  cubes.minFilter = THREE.LinearFilter;
  const all = ['flat', 'solid'].flatMap((o) => GROUPS.map((g) => [`${o}-${g}`, load(o, g, 'small')]));
  const light = Object.fromEntries(all.map(([k, t]) => [k, { value: t }]));
  const base = Object.fromEntries(SURFACES.map((n) => [n, picture(SURFACE(n), { repeat: true, later: quality.fine && n !== 'carpet' ? `room/surface/${n}.webp` : undefined })]));
  const scale = {};
  const mix = { lamp: { value: 1 }, room: { value: 1 }, strip: { value: new THREE.Color(1, 1, 1) } };
  const [level, even] = [blank(128, 128, 255), blank(255, 255, 255)];
  const relief = [];
  const cuts = [];

  const bumps = (n) => ['n', 'r'].map((k) => `room/surface/${n}-${k}.webp`);
  /** Swaps in the sharper light, and the bumps in the wood, plaster and carpet. */
  const refine = (size, lean) => Promise.all([...['solid', 'flat'].map(async (set) => {
    const [lamp, room, strip] = await Promise.all(GROUPS.map((g) => load(set, g, size, true).ready));
    await Promise.all([lamp, room, strip].map((t) => slowly(renderer, t)));
    await inTurn(() => both(set, lamp, strip));
    light[`${set}-room`].value.dispose();
    light[`${set}-room`].value = room;
  }), lean ? null : roughen()]);
  /** The files that takes, for downloading them ahead. */
  const finer = (size, lean) => [...['solid', 'flat'].flatMap((set) => GROUPS.map((g) => LIGHT(set, g, size))), ...(lean ? [] : SURFACES.flatMap(bumps))];
  // The strips' light has no colour of its own, so it travels in the alpha of the lamp's: one picture fewer to read for every pixel.
  const join = new FullScreenQuad(new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    uniforms: { a: { value: null }, b: { value: null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform sampler2D a, b; void main() { gl_FragColor = vec4(texture2D(a, vUv).rgb, texture2D(b, vUv).r); }',
  }));
  const both = (set, lamp, strip) => {
    const slot = light[`${set}-lamp`];
    const { width, height } = lamp.image;
    const to = new THREE.WebGLRenderTarget(width, height, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: lamp.anisotropy });
    Object.assign(join.material.uniforms, { a: { value: lamp }, b: { value: strip } });
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(to);
    join.render(renderer);
    renderer.setRenderTarget(was);
    slot.value.dispose();
    slot.target?.dispose();
    Object.assign(slot, { value: to.texture, target: to });
    lamp.dispose();
    strip.dispose();
  };
  let rough = false;
  /** The bumps. Weak cards go without. */
  const roughen = async () => {
    if (rough) return;
    rough = true;
    await Promise.all(SURFACES.map(async (n) => {
      const pair = await Promise.all(bumps(n).map((p) => picture(p, { srgb: false, repeat: true, patient: true }).ready));
      await Promise.all(pair.map((t) => slowly(renderer, t)));
      for (const [m, name] of relief) if (name === n) [m.normalMap, m.roughnessMap] = pair;
    }));
  };

  const dress = (m, set) => {
    if (m.userData.dressed) return m;
    m.userData.dressed = true;
    const [kind, name] = m.name.replace(/\.\d+$/, '').split(':');
    if (kind === 'tex') {
      Object.assign(m, { map: base[name], normalMap: level, roughnessMap: even, roughness: { oak: 0.78, walnut: 0.8 }[name] ?? 1, metalness: 0 });
      m.normalScale.setScalar({ plaster: 0.45, carpet: 1.2, oak: 0.8, walnut: 0.7 }[name] ?? 1);
      relief.push([m, name]);
    } else if (kind === 'cut' && name) { m.map = photo(name); m.color.set(0xffffff); }
    m.side = THREE.DoubleSide;
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uEven: { value: EVEN[name] ?? 1 }, uLamp: mix.lamp, uRoom: mix.room, uStrip: mix.strip, tLamp: light[`${set}-lamp`], tRoom: light[`${set}-room`], tCover0: covers[0].texture, tCover1: covers[1].texture, uScale: { value: new THREE.Vector3(...GROUPS.map((g) => scale[`${set}-${g}`])) } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nvarying vec2 vLight;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = vec2(uv1.x, 1.0 - uv1.y);');
      // The two lamps only add their glint here, and tell where something moving is in the way.
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform sampler2D tLamp, tRoom; uniform float uLamp, uRoom, uEven; uniform vec3 uStrip, uScale; varying vec2 vLight;\n// The light was stored to the power 1 / 2.4. This undoes it to within 0.4 %, in half the time of pow().\nvec4 stored(sampler2D t) { vec4 c = texture2D(t, vLight); return c * c * (0.0629 + 1.1106 * sqrt(c) - 0.1773 * c); }\n#ifdef LEAN\nuniform sampler2D tCover0, tCover1;\n${covered}\n#endif`)
        .replace('#include <roughnessmap_fragment>', m.vertexColors ? 'float roughnessFactor = vColor.a;' : '#ifdef LEAN\nfloat roughnessFactor = roughness * uEven;\n#else\n#include <roughnessmap_fragment>\n#endif')
        .replace('#include <normal_fragment_maps>', '#ifndef LEAN\n#include <normal_fragment_maps>\n#endif')
        .replace('#include <lights_physical_fragment>', '#define BAKED\n#include <lights_physical_fragment>')
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          vec4 warm = stored(tLamp); // the strips are in its alpha: see both()
          vec3 baked = warm.rgb * (uScale.x * uLamp * mix(0.12, 1.0, way[1])) + stored(tRoom).rgb * (uScale.y * uRoom * mix(0.45, 1.0, way[0])) + warm.a * uScale.z * uStrip;
          reflectedLight.indirectDiffuse = baked * matte;
          float seen = clamp(dot(baked, vec3(0.3, 0.6, 0.1)) * 3.2, 0.0, 1.0);
          reflectedLight.indirectSpecular *= seen;`);
    };
    m.customProgramCacheKey = () => 'baked';
    return m;
  };

  const ready = (async () => {
    const [{ scene: model }, levels] = await Promise.all([
      bytes('models/room.glb').then((b) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b, '')),
      json('room/light/light.json'),
      cubes.ready, ...all.map(([, t]) => t.ready), ...Object.values(base).map((t) => t.ready),
    ]);
    Object.assign(scale, levels);
    for (const set of ['flat', 'solid']) both(set, light[`${set}-lamp`].value, light[`${set}-strip`].value);
    model.scale.setScalar(1000);
    const own = new Map();
    model.traverse((o) => {
      if (!o.isMesh) return;
      let p = o;
      while (p && p.name !== 'flat' && p.name !== 'solid') p = p.parent;
      const set = p?.name ?? 'solid';
      const key = `${set} ${o.material.uuid}`;
      if (!own.has(key)) own.set(key, dress(o.material.clone(), set));
      o.material = own.get(key);
      // A cut-out photo stays hidden until it has arrived.
      if (o.material.name.startsWith('cut:')) { o.visible = false; cuts.push(o.material.map.ready.then(() => { o.visible = true; })); }
      o.castShadow = false;
      o.receiveShadow = true;
      // The walls and the floor are behind everything else, so they are drawn last and mostly not at all.
      if (/^tex:(plaster|carpet)/.test(o.material.name)) o.renderOrder = 1;
    });
    return model;
  })();
  /** One of each kind of surface, so the graphics card can prepare them while the room itself is still on its way. */
  const kinds = () => [['flat', 'plain'], ['solid', 'plain'], ['flat', 'tex:plaster'], ['solid', 'tex:oak'], ['solid', 'cut']].map(([set, name]) => {
    const m = new THREE.MeshStandardMaterial({ name, vertexColors: name === 'plain', map: name === 'cut' ? base.oak : null });
    return dress(m, set);
  });

  // Reflections and soft light for everything that moves: the same three parts, seen from above the table, already blurred
  // for every roughness (tools/room/cubes.mjs). Mixing them takes next to nothing, so a changing colour is no trouble.
  const SIDE = 256;
  const SIZES = 6;
  const cube = new THREE.WebGLCubeRenderTarget(SIDE, { minFilter: THREE.LinearMipmapLinearFilter, generateMipmaps: false, type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, depthBuffer: false });
  for (let k = 0; k < SIZES; k++) cube.texture.mipmaps.push({ width: SIDE >> k, height: SIDE >> k });
  cube.texture.isPMREMTexture = true;
  const blend = new FullScreenQuad(new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false, blending: THREE.NoBlending,
    uniforms: { t: { value: cubes }, at: { value: new THREE.Vector2() }, k: { value: new THREE.Vector3() }, uLamp: mix.lamp, uRoom: mix.room, uStrip: mix.strip },
    vertexShader: 'void main() { gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: `uniform sampler2D t; uniform vec2 at; uniform vec3 k, uStrip; uniform float uLamp, uRoom;
      vec3 part(int i) { return pow(texelFetch(t, ivec2(gl_FragCoord.xy + at) + ivec2(0, i * ${SIDE * 2 - (SIDE >> (SIZES - 1))}), 0).rgb, vec3(2.4)); }
      void main() { gl_FragColor = vec4(part(0) * k.x * uLamp + part(1) * k.y * uRoom + part(2).r * k.z * uStrip, 1.0); }`,
  }));
  const reflect = () => {
    const u = blend.material.uniforms;
    u.k.value.set(...GROUPS.map((g) => scale[`probe-${g}`]));
    const was = renderer.getRenderTarget();
    let row = 0;
    for (let k = 0; k < SIZES; k++) {
      const n = SIDE >> k;
      cube.viewport.set(0, 0, n, n);
      for (let side = 0; side < 6; side++) {
        u.at.value.set(side * n, row);
        renderer.setRenderTarget(cube, side, k);
        blend.render(renderer);
      }
      row += n;
    }
    renderer.setRenderTarget(was);
  };
  return { ready, mix, reflect, finer, environment: cube.texture, passes: [join.material, blend.material], refine, roughen, kinds };
}
