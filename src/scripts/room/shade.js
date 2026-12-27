import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Draws the scene, then darkens creases and contact points using its own depth buffer. */
export class ShadedPass extends Pass {
  constructor(scene, camera) {
    super();
    Object.assign(this, { scene, camera, occlude: true, needsSwap: true });
    const depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.color = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture });
    this.half = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    this.find = new FullScreenQuad(new THREE.ShaderMaterial({
      defines: { MOST: 24 },
      uniforms: { samples: { value: 14 }, tDepth: { value: depthTexture }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, size: { value: new THREE.Vector2() }, radius: { value: 40 } },
      vertexShader,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tDepth;
        uniform mat4 inv, proj;
        uniform vec2 size;
        uniform float radius;
        uniform int samples;
        // Land on the middle of a depth pixel, or flat walls seen at an angle get stripes.
        vec3 at(vec2 uv) { vec2 full = vec2(textureSize(tDepth, 0)); uv = (floor(uv * full + 0.25) + 0.5) / full; vec4 p = inv * vec4(vec3(uv, textureLod(tDepth, uv, 0.0).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
        void main() {
          float z = texture2D(tDepth, vUv).r;
          if (z >= 0.99999) { gl_FragColor = vec4(1.0); return; }
          vec3 p = at(vUv);
          vec2 e = 1.0 / vec2(textureSize(tDepth, 0));
          // Use the nearer neighbour on each side, so edges don't bend the normal.
          vec3 r = at(vUv + vec2(e.x, 0.0)) - p, l = p - at(vUv - vec2(e.x, 0.0));
          vec3 u = at(vUv + vec2(0.0, e.y)) - p, d = p - at(vUv - vec2(0.0, e.y));
          vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
          float reach = radius * proj[1][1] / -p.z * 0.5;
          float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
          float sum = 0.0;
          for (int i = 0; i < MOST; i++) {
            if (i >= samples) break;
            float k = (float(i) + 0.5) / float(samples);
            float a = float(i) * 2.39996 + turn;
            vec2 o = vec2(cos(a) * size.y / size.x, sin(a)) * k * min(reach, 0.16);
            vec3 v = at(vUv + o) - p;
            float len = length(v);
            sum += max(0.0, dot(n, v) / (len + 0.001) - 0.12) * smoothstep(radius * 1.6, radius * 0.4, len);
          }
          gl_FragColor = vec4(vec3(clamp(1.0 - sum / float(samples) * 2.6, 0.0, 1.0)), 1.0);
        }`,
    }));
    this.mix = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tColor: { value: this.color.texture }, tShade: { value: this.half.texture }, tDepth: { value: depthTexture }, size: { value: new THREE.Vector2() }, near: { value: 1 }, far: { value: 2 }, amount: { value: 1 } },
      vertexShader,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tColor, tShade, tDepth;
        uniform vec2 size;
        uniform float near, far, amount;
        float depth(vec2 uv) { float z = textureLod(tDepth, uv, 0.0).r; return near * far / (far - z * (far - near)); }
        void main() {
          vec4 c = texture2D(tColor, vUv);
          float s = 1.0;
          if (amount > 0.0) {
            float d = depth(vUv), w = 0.0;
            s = 0.0;
            for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
              vec2 uv = vUv + (vec2(x, y) + 0.5) / size;
              float k = exp(-abs(depth(uv) - d) / d * 90.0) + 0.0001;
              s += texture2D(tShade, uv).r * k;
              w += k;
            }
            s = mix(1.0, s / w, amount);
          }
          // Lights and screens stay bright.
          float glow = smoothstep(2.0, 4.0, max(c.r, max(c.g, c.b)));
          gl_FragColor = vec4(c.rgb * mix(s, 1.0, glow), 1.0);
        }`,
    }));
  }

  samples(n) { this.find.material.uniforms.samples.value = n; } // a uniform, so changing it doesn't recompile anything

  setSize(w, h) {
    this.color.setSize(w, h);
    const [a, b] = [Math.max(1, Math.round(w / 2)), Math.max(1, Math.round(h / 2))];
    this.half.setSize(a, b);
    this.find.material.uniforms.size.value.set(a, b);
    this.mix.material.uniforms.size.value.set(a, b);
  }

  render(renderer, write) {
    renderer.setRenderTarget(this.color);
    renderer.clear();
    renderer.render(this.scene, this.camera);
    if (this.occlude) {
      const u = this.find.material.uniforms;
      u.inv.value.copy(this.camera.projectionMatrixInverse);
      u.proj.value.copy(this.camera.projectionMatrix);
      renderer.setRenderTarget(this.half);
      this.find.render(renderer);
    }
    const m = this.mix.material.uniforms;
    m.near.value = this.camera.near;
    m.far.value = this.camera.far;
    m.amount.value = this.occlude ? 0.75 : 0;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.mix.render(renderer);
  }
}
