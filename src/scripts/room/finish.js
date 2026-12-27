// The camera's part of the picture: focus, tone, a little grain and darker corners.
import * as THREE from 'three';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';

/** Blurs what is in front of or behind the thing being looked at, like a real lens close up. */
export class FocusPass extends Pass {
  constructor(depth) {
    super();
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      defines: { MOST: 56 },
      uniforms: { samples: { value: 26 }, tColor: { value: null }, tDepth: { value: depth }, size: { value: new THREE.Vector2() }, near: { value: 1 }, far: { value: 2 }, focus: { value: 1000 }, lens: { value: 0 } },
      vertexShader,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tColor, tDepth;
        uniform vec2 size;
        uniform float near, far, focus, lens;
        uniform int samples;
        float depth(vec2 uv) { float z = textureLod(tDepth, uv, 0.0).r; return near * far / (far - z * (far - near)); }
        float blur(float d) { float k = abs(d - focus) / d; return min(max(k - 0.06, 0.0) * lens, 1.0) * 0.0125; }
        void main() {
          float d = depth(vUv), mine = blur(d);
          vec3 sum = texture2D(tColor, vUv).rgb;
          float w = 1.0;
          float turn = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832;
          for (int i = 0; i < MOST; i++) {
            if (i >= samples) break;
            float r = sqrt((float(i) + 0.5) / float(samples)) * 0.0125, a = float(i) * 2.39996 + turn;
            vec2 uv = vUv + vec2(cos(a) * size.y / size.x, sin(a)) * r;
            float e = depth(uv), b = blur(e);
            if (e > d) b = min(b, mine * 1.5); // the background must not spill over a sharp edge
            float k = smoothstep(r - 0.0012, r + 0.0012, b);
            sum += min(textureLod(tColor, uv, 0.0).rgb, vec3(6.0)) * k; w += k;
          }
          gl_FragColor = vec4(sum / w, 1.0);
        }`,
    }));
  }
  samples(n) { this.quad.material.uniforms.samples.value = n; } // a uniform, so changing it doesn't recompile anything
  setSize(w, h) { this.quad.material.uniforms.size.value.set(w, h); }
  render(renderer, write, read) {
    this.quad.material.uniforms.tColor.value = read.texture;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }
}

/** Film-like tone curve with a slightly cool shadow and warm highlight, vignette and grain. */
export class GradePass extends Pass {
  constructor() {
    super();
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      uniforms: { tColor: { value: null }, exposure: { value: 1 }, time: { value: 0 }, shape: { value: 1 } },
      vertexShader,
      toneMapped: false,
      fragmentShader: `
        varying vec2 vUv;
        uniform sampler2D tColor;
        uniform float exposure, time, shape;
        #define toneMappingExposure exposure
        ${THREE.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;', '')}
        float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
        void main() {
          vec2 c = vUv - 0.5;
          vec3 col = texture2D(tColor, vUv).rgb;
          col *= 1.0 - 0.55 * smoothstep(0.32, 0.95, length(c * vec2(mix(1.0, 1.15, step(1.0, shape)), 1.0)) * 1.18);
          col = AgXToneMapping(col);
          col = clamp(col, 0.0, 1.0);
          float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
          vec3 v = pow(col, vec3(1.0 / 2.2));
          float g = pow(l, 1.0 / 2.2);
          v = mix(vec3(g), v, 1.22);
          v = mix(v, v * v * (3.0 - 2.0 * v), 0.42);
          v += (1.0 - g) * vec3(-0.006, 0.0, 0.012) + g * vec3(0.012, 0.003, -0.012);
          v += (hash(gl_FragCoord.xy + fract(time) * 611.0) - 0.5) * 0.022 * (1.0 - g * 0.6);
          gl_FragColor = vec4(clamp(v, 0.0, 1.0), 1.0);
        }`,
    }));
  }
  setSize(w, h) { this.quad.material.uniforms.shape.value = w / h; }
  render(renderer, write, read, dt) {
    const u = this.quad.material.uniforms;
    u.tColor.value = read.texture;
    u.time.value += dt || 0;
    renderer.setRenderTarget(this.renderToScreen ? null : write);
    this.quad.render(renderer);
  }
}
