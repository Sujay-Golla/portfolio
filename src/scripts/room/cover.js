// Soft shadows on the room for one reading each instead of four to fourteen. Only things that move cast them, and nothing in
// the room itself does, so a lamp's view of what moves can be blurred once and then simply looked up: how much of the light is
// taken away, and how far from the lamp that happens.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const SIZE = 256;
const FAR = 4096; // mm, the unit distances are kept in
const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const plate = (uniforms, fragmentShader) => new FullScreenQuad(new THREE.ShaderMaterial({ uniforms, vertexShader, fragmentShader, toneMapped: false, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));

const gather = plate({ tDepth: { value: null }, near: { value: 1 }, far: { value: 2 } }, `
  uniform highp sampler2D tDepth;
  uniform float near, far;
  vec2 one(ivec2 p) { float d = texelFetch(tDepth, p, 0).r; return d < 1.0 ? vec2(1.0, near * far / (far - d * (far - near)) / ${FAR.toFixed(1)}) : vec2(0.0); }
  void main() {
    int k = textureSize(tDepth, 0).x / ${SIZE};
    ivec2 p = ivec2(gl_FragCoord.xy) * k;
    int h = k / 2;
    gl_FragColor = vec4((one(p) + one(p + ivec2(h, 0)) + one(p + ivec2(0, h)) + one(p + ivec2(h, h))) * 0.25, 0.0, 1.0);
  }`);
// Seven neighbours, read between the pixels so that four readings do.
const blur = plate({ tFrom: { value: null }, way: { value: new THREE.Vector2() } }, `
  varying vec2 vUv;
  uniform sampler2D tFrom;
  uniform vec2 way;
  void main() {
    vec2 s = texture2D(tFrom, vUv + way * 0.4).rg * 0.33 + texture2D(tFrom, vUv - way * 0.4).rg * 0.33;
    gl_FragColor = vec4(s + (texture2D(tFrom, vUv + way * 1.7).rg + texture2D(tFrom, vUv - way * 1.7).rg) * 0.17, 0.0, 1.0);
  }`);

/** The blurred view from one lamp. `reach` is how soft it is, as a part of the view. */
export function cover(renderer, light, reach) {
  const [a, b] = [0, 1].map(() => new THREE.WebGLRenderTarget(SIZE, SIZE, { type: THREE.HalfFloatType, format: THREE.RGFormat, depthBuffer: false }));
  const gl = renderer.getContext();
  /** Reads plain distances out of a texture that is otherwise only good for comparing with. */
  const plain = (texture, on) => {
    renderer.state.activeTexture(gl.TEXTURE0);
    renderer.state.bindTexture(gl.TEXTURE_2D, renderer.properties.get(texture).__webglTexture);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, on ? gl.NONE : gl.COMPARE_REF_TO_TEXTURE);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, on ? gl.NEAREST : gl.LINEAR);
  };
  const draw = (quad, to) => { renderer.setRenderTarget(to); quad.render(renderer); };
  return {
    texture: { value: a.texture },
    /** Call after the lamp's shadows were drawn. */
    update() {
      const depth = light.shadow.map?.depthTexture;
      if (!depth || !renderer.properties.get(depth).__webglTexture) return;
      const was = renderer.getRenderTarget();
      const u = gather.material.uniforms;
      u.tDepth.value = depth;
      u.near.value = light.shadow.camera.near;
      u.far.value = light.shadow.camera.far;
      plain(depth, true);
      draw(gather, a);
      plain(depth, false);
      for (const [from, to, x] of [[a, b, 1], [b, a, 0]]) {
        blur.material.uniforms.tFrom.value = from.texture;
        blur.material.uniforms.way.value.set(x, 1 - x).multiplyScalar(reach / 2);
        draw(blur, to);
      }
      renderer.setRenderTarget(was);
    },
  };
}

/** What it draws with, for compiling that ahead of time. */
cover.passes = [gather.material, blur.material];

/** `at` is the place in the lamp's view, its w the distance from the lamp. Things right under what is in the way start to shade at 12 mm. */
export const covered = `float covered( const in sampler2D cover, const in vec4 at ) {
	vec2 c = texture2D( cover, at.xy / at.w ).rg;
	return 1.0 - saturate( ( at.w * ${(1 / FAR).toFixed(10)} * c.r - c.g ) * ${(FAR / 12).toFixed(1)} ) * step( 0.0, at.w ) * c.r;
}`;
