// The room's light was worked out ahead of time by a path tracer (tools/room), in three parts: the desk lamp,
// everything that is always on, and the coloured strips. This mixes the three, so lamp and strips can still change.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { bytes, json } from '../files.js';
import { blank, picture } from '../pictures.js';
import { quality } from '../quality.js';
import { GROUPS, LIGHT, SURFACE, SURFACES } from './first.js';
import { photo } from './props.js';

// Wider, smoother shadows than the built-in five samples. Most of the picture is fully lit or fully shaded: the four
// outermost samples tell, and only the soft edge of a shadow gets all fourteen.
const pars = THREE.ShaderChunk.shadowmap_pars_fragment;
const from = pars.indexOf('shadow = (\n');
const to = pars.indexOf(') * 0.2;', from);
if (from > 0 && to > 0) THREE.ShaderChunk.shadowmap_pars_fragment = `${pars.slice(0, from)}if ( shadowIntensity <= 0.0 ) return 1.0;
				shadow = 0.0;
				for ( int k = 10; k < 14; k ++ ) shadow += textureLod( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( k, 14, phi ) * radius, shadowCoord.z ), 0.0 );
				if ( shadow < 0.01 || shadow > 3.99 ) return mix( 1.0, shadow * 0.25, shadowIntensity );
				for ( int k = 0; k < 10; k ++ ) shadow += textureLod( shadowMap, vec3( shadowCoord.xy + vogelDiskSample( k, 14, phi ) * radius, shadowCoord.z ), 0.0 );
				shadow /= 14.0;${pars.slice(to + 8)}`;

const nextFrame = () => new Promise((r) => { setTimeout(r, 30); });

/** The still part of the room. `ready` brings it with small light maps and plain surfaces; `refine` then swaps in the rest. */
export function bakedRoom(renderer) {
  const load = (o, g, size) => picture(LIGHT(o, g, size), { srgb: false, sharp: 4 });
  const all = ['flat', 'solid', 'probe'].flatMap((o) => GROUPS.map((g) => [`${o}-${g}`, load(o, g, 'small')]));
  const light = Object.fromEntries(all.map(([k, t]) => [k, { value: t }]));
  const base = Object.fromEntries(SURFACES.map((n) => [n, picture(SURFACE(n), { repeat: true, later: quality.fine && n !== 'carpet' ? `room/surface/${n}.webp` : undefined })]));
  const scale = Object.fromEntries(all.map(([k]) => [k, 1]));
  const mix = { lamp: { value: 1 }, room: { value: 1 }, strip: { value: new THREE.Color(1, 1, 1) } };
  const [level, even] = [blank(128, 128, 255), blank(255, 255, 255)];
  const relief = [];
  const cuts = [];

  /** Fetches the sharper light and the bumps in the wood, plaster and carpet, and hands them to the graphics card one at a time. */
  const refine = async (size) => {
    for (const set of ['solid', 'flat']) for (const g of GROUPS) {
      const slot = light[`${set}-${g}`];
      const t = await load(set, g, size).ready;
      renderer.initTexture(t);
      slot.value.dispose();
      slot.value = t;
      await nextFrame();
    }
    for (const n of SURFACES) {
      const pair = await Promise.all(['n', 'r'].map((k) => picture(`room/surface/${n}-${k}.webp`, { srgb: false, repeat: true }).ready));
      for (const t of pair) { renderer.initTexture(t); await nextFrame(); }
      for (const [m, name] of relief) if (name === n) [m.normalMap, m.roughnessMap] = pair;
    }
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
      Object.assign(s.uniforms, { uLamp: mix.lamp, uRoom: mix.room, uStrip: mix.strip, tLamp: light[`${set}-lamp`], tRoom: light[`${set}-room`], tStrip: light[`${set}-strip`], uScale: { value: new THREE.Vector3(...GROUPS.map((g) => scale[`${set}-${g}`])) } });
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 uv1;\nvarying vec2 vLight;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLight = vec2(uv1.x, 1.0 - uv1.y);');
      // Real-time lights only add their glint here, and tell where something moving is in the way.
      const lit = THREE.ShaderChunk.lights_fragment_begin.replace('( NUM_DIR_LIGHTS > 0 )', '( 0 )').replace('directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ]', 'way[ i ] = ( directLight.visible && receiveShadow ) ? getShadow( spotShadowMap[ i ]').replace('vSpotLightCoord[ i ] ) : 1.0;', 'vSpotLightCoord[ i ] ) : 1.0;\n\t\tdirectLight.color *= way[ i ];');
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform sampler2D tLamp, tRoom, tStrip; uniform float uLamp, uRoom; uniform vec3 uStrip, uScale; varying vec2 vLight;\nvec3 stored(sampler2D t, float k) { return pow(texture2D(t, vLight).rgb, vec3(2.4)) * k; }')
        .replace('#include <roughnessmap_fragment>', m.vertexColors ? 'float roughnessFactor = vColor.a;' : '#include <roughnessmap_fragment>')
        .replace('#include <lights_fragment_begin>', `float way[2]; way[0] = way[1] = 1.0;\n${lit}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>
          vec3 baked = stored(tLamp, uScale.x) * uLamp * mix(0.12, 1.0, way[1]) + stored(tRoom, uScale.y) * uRoom * mix(0.45, 1.0, way[0]) + stored(tStrip, uScale.z).r * uStrip;
          reflectedLight.directDiffuse = vec3(0.0);
          reflectedLight.indirectDiffuse = baked * material.diffuseContribution;
          float seen = clamp(dot(baked, vec3(0.3, 0.6, 0.1)) * 3.2, 0.0, 1.0);
          reflectedLight.indirectSpecular *= seen;`);
    };
    m.customProgramCacheKey = () => `baked-${set}`;
    return m;
  };

  const ready = (async () => {
    const [{ scene: model }, levels] = await Promise.all([
      bytes('models/room.glb').then((b) => new GLTFLoader().setMeshoptDecoder(MeshoptDecoder).parseAsync(b, '')),
      json('room/light/light.json'),
      ...all.map(([, t]) => t.ready), ...Object.values(base).map((t) => t.ready),
    ]);
    Object.assign(scale, levels);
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

  // Reflections and soft light for everything that moves: the same three parts, seen from above the table.
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({
    depthTest: false, depthWrite: false, toneMapped: false,
    uniforms: { a: light['probe-lamp'], b: light['probe-room'], c: light['probe-strip'], k: { value: new THREE.Vector3() }, uLamp: mix.lamp, uRoom: mix.room, uStrip: mix.strip },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
    fragmentShader: 'varying vec2 vUv; uniform sampler2D a, b, c; uniform vec3 k, uStrip; uniform float uLamp, uRoom; vec3 g(sampler2D t, float s) { return pow(texture2D(t, vUv).rgb, vec3(2.4)) * s; } void main() { gl_FragColor = vec4(g(a, k.x) * uLamp + g(b, k.y) * uRoom + g(c, k.z).r * uStrip, 1.0); }',
  }));
  const flat = new THREE.Scene().add(quad);
  const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  const pano = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false });
  pano.texture.mapping = THREE.EquirectangularReflectionMapping;
  const pm = new THREE.PMREMGenerator(renderer);
  let rt = null;
  const reflect = () => {
    quad.material.uniforms.k.value.set(...GROUPS.map((g) => scale[`probe-${g}`]));
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(pano);
    renderer.render(flat, eye);
    renderer.setRenderTarget(was);
    rt = pm.fromEquirectangular(pano.texture, rt);
    return rt.texture;
  };
  return { ready, mix, reflect, refine, kinds };
}
