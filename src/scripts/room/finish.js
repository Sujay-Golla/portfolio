// Everything between the 3D scene and the screen: contact shadows, the lens, the glow around lights, tone, grain.
// Whatever ends up soft anyway is worked out at half the size or less, and one full-size pass puts it all together.
import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

const vertexShader = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const V2 = () => new THREE.Vector2();
const plate = (uniforms, fragmentShader, defines = {}) => new FullScreenQuad(new THREE.ShaderMaterial({ defines, uniforms, vertexShader, fragmentShader, toneMapped: false, depthTest: false, depthWrite: false, blending: THREE.NoBlending }));

const lens = `
  uniform sampler2D tDepth;
  uniform float near, far, focus, open;
  float depth(vec2 uv) { float z = textureLod(tDepth, uv, 0.0).r; return near * far / (far - z * (far - near)); }
  // How far a point is out of focus, as a part of the picture's height. Nearer than the focus is negative.
  float blur(float d) { float k = (d - focus) / d; return sign(k) * min(max(abs(k) - 0.06, 0.0) * open, 1.0) * 0.0125; }`;
// Contact shadow and depth share one small picture: 8 bits of shade, 16 bits of depth.
const packed = `
  vec2 pack(float d) { float v = clamp(d / far, 0.0, 1.0) * 255.0; return vec2(floor(v) / 255.0, fract(v)); }
  float unpack(vec2 v) { return (v.x * 255.0 + v.y) / 255.0 * far; }`;
const spin = 'float spin() { return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))) * 6.2832; }';

export class Finish {
  constructor(renderer, scene, camera) {
    Object.assign(this, { renderer, scene, camera, occlude: true, glow: true, smooth: true });
    const half = { type: THREE.HalfFloatType, depthBuffer: false };
    const depthTexture = new THREE.DepthTexture(4, 4, THREE.UnsignedIntType);
    this.color = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: 4, depthTexture });
    this.shade = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.calm = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    [this.half, this.soft] = [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, half));
    this.halo = [0, 1, 2, 3].map(() => [0, 1].map(() => new THREE.WebGLRenderTarget(4, 4, half)));
    this.picture = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: false });
    /** Shared by every pass that needs to know the lens. */
    this.lens = { tDepth: { value: depthTexture }, near: { value: 1 }, far: { value: 2 }, focus: { value: 1000 }, open: { value: 0 } };
    this.look = { exposure: { value: 1 }, time: { value: 0 }, shape: { value: 1 } };

    this.find = plate({ ...this.lens, samples: { value: 14 }, inv: { value: new THREE.Matrix4() }, proj: { value: new THREE.Matrix4() }, size: { value: V2() }, radius: { value: 40 } }, `
      varying vec2 vUv;
      uniform mat4 inv, proj;
      uniform vec2 size;
      uniform float radius;
      uniform int samples;
      ${lens} ${packed} ${spin}
      // Land on the middle of a depth pixel, or flat walls seen at an angle get stripes.
      vec3 at(vec2 uv) { vec2 full = vec2(textureSize(tDepth, 0)); uv = (floor(uv * full + 0.25) + 0.5) / full; vec4 p = inv * vec4(vec3(uv, textureLod(tDepth, uv, 0.0).r) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }
      void main() {
        vec3 p = at(vUv);
        vec2 e = 1.0 / vec2(textureSize(tDepth, 0));
        // Use the nearer neighbour on each side, so edges don't bend the normal.
        vec3 r = at(vUv + vec2(e.x, 0.0)) - p, l = p - at(vUv - vec2(e.x, 0.0));
        vec3 u = at(vUv + vec2(0.0, e.y)) - p, d = p - at(vUv - vec2(0.0, e.y));
        vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d));
        float reach = min(radius * proj[1][1] / -p.z * 0.5, 0.16), turn = spin(), sum = 0.0;
        for (int i = 0; i < samples; i++) {
          float k = (float(i) + 0.5) / float(samples), a = float(i) * 2.39996 + turn;
          vec3 v = at(vUv + vec2(cos(a) * size.y / size.x, sin(a)) * k * reach) - p;
          float len = length(v);
          sum += max(0.0, dot(n, v) / (len + 0.001) - 0.12) * smoothstep(radius * 1.6, radius * 0.4, len);
        }
        gl_FragColor = vec4(clamp(1.0 - sum / float(samples) * 2.6, 0.0, 1.0), pack(-p.z), 1.0);
      }`);

    // Evens out the grain of the pass above, without crossing edges, and notes where there are none.
    this.even = plate({ tShade: { value: this.shade.texture }, far: this.lens.far }, `
      uniform sampler2D tShade;
      uniform float far;
      ${packed}
      void main() {
        ivec2 p = ivec2(gl_FragCoord.xy), most = textureSize(tShade, 0) - 1;
        vec4 mine = texelFetch(tShade, p, 0);
        float d = unpack(mine.gb), s = 0.0, w = 0.0;
        for (int y = -2; y < 2; y++) for (int x = -2; x < 2; x++) {
          vec4 q = texelFetch(tShade, clamp(p + ivec2(x, y), ivec2(0), most), 0);
          float k = exp(-abs(unpack(q.gb) - d) / d * 90.0) + 0.0001;
          s += q.r * k;
          w += k;
        }
        gl_FragColor = vec4(s / w, mine.gb, smoothstep(13.0, 14.5, w));
      }`);

    // Half-size picture, with how far each spot is out of focus.
    this.shrink = plate({ ...this.lens, tColor: { value: this.color.texture }, tShade: { value: this.calm.texture }, amount: { value: 0.75 } }, `
      varying vec2 vUv;
      uniform sampler2D tColor, tShade;
      uniform float amount;
      ${lens}
      void main() {
        vec3 c = texture2D(tColor, vUv).rgb;
        float s = amount > 0.0 ? mix(1.0, texture2D(tShade, vUv).r, amount) : 1.0;
        c *= mix(s, 1.0, smoothstep(2.0, 4.0, max(c.r, max(c.g, c.b))));
        gl_FragColor = vec4(c, amount > 0.0 ? blur(depth(vUv)) : 0.0);
      }`);

    // Blurs what is in front of or behind the thing being looked at, like a real lens close up.
    this.defocus = plate({ tHalf: { value: this.half.texture }, samples: { value: 22 }, size: { value: V2() } }, `
      varying vec2 vUv;
      uniform sampler2D tHalf;
      uniform vec2 size;
      uniform int samples;
      ${spin}
      void main() {
        vec4 mine = textureLod(tHalf, vUv, 0.0);
        vec3 sum = mine.rgb;
        float w = 1.0, over = 0.0, turn = spin();
        for (int i = 0; i < samples; i++) {
          float r = sqrt((float(i) + 0.5) / float(samples)) * 0.0125, a = float(i) * 2.39996 + turn;
          vec4 q = textureLod(tHalf, vUv + vec2(cos(a) * size.y / size.x, sin(a)) * r, 0.0);
          float b = abs(q.a);
          if (q.a > mine.a) b = min(b, abs(mine.a) * 1.5); // the background must not spill over a sharp edge
          float k = smoothstep(r - 0.0012, r + 0.0012, b);
          sum += min(q.rgb, vec3(6.0)) * k;
          w += k;
          if (q.a < mine.a - 0.001) over += k;
        }
        gl_FragColor = vec4(sum / w, min(over * 0.5, 1.0));
      }`);

    // The glow: only what is brighter than paper, then blurred ever wider on ever smaller pictures.
    this.bright = plate({ tHalf: { value: this.half.texture } }, `
      varying vec2 vUv;
      uniform sampler2D tHalf;
      vec3 only(vec2 o) { vec3 c = textureLod(tHalf, vUv + o / vec2(textureSize(tHalf, 0)), 0.0).rgb; return c * smoothstep(2.4, 2.41, dot(c, vec3(0.2126, 0.7152, 0.0722))); }
      void main() { gl_FragColor = vec4((only(vec2(-0.5, -0.5)) + only(vec2(0.5, -0.5)) + only(vec2(-0.5, 0.5)) + only(vec2(0.5, 0.5))) * 0.25, 1.0); }`);
    this.spread = plate({ tFrom: { value: null }, way: { value: V2() }, reach: { value: 10 } }, `
      varying vec2 vUv;
      uniform sampler2D tFrom;
      uniform vec2 way;
      uniform float reach;
      float bell(float x) { float s = reach / 3.0; return exp(-0.5 * x * x / (s * s)); }
      void main() {
        vec3 sum = textureLod(tFrom, vUv, 0.0).rgb;
        float w = 1.0;
        // Two neighbours for the price of one, by reading between them.
        for (float i = 1.0; i < reach; i += 2.0) {
          float a = bell(i), b = bell(i + 1.0), k = a + b;
          vec2 o = way * (i + b / k);
          sum += (textureLod(tFrom, vUv + o, 0.0).rgb + textureLod(tFrom, vUv - o, 0.0).rgb) * k;
          w += k * 2.0;
        }
        gl_FragColor = vec4(sum / w, 1.0);
      }`);

    this.gather = plate({ halo: { value: this.halo.map((x) => x[1].texture) } }, `
      varying vec2 vUv;
      uniform sampler2D halo[4];
      void main() { gl_FragColor = vec4((texture2D(halo[0], vUv).rgb * 0.9 + texture2D(halo[1], vUv).rgb * 0.6 + texture2D(halo[2], vUv).rgb * 0.7 + texture2D(halo[3], vUv).rgb * 0.8) * 0.6, 1.0); }`);

    // Film-like tone curve with a slightly cool shadow and warm highlight, vignette and grain.
    this.grade = plate({ ...this.lens, ...this.look, tColor: { value: this.color.texture }, tShade: { value: this.calm.texture }, tSoft: { value: this.soft.texture }, tGlow: { value: this.halo[0][0].texture }, full: { value: true }, glow: { value: true } }, `
      varying vec2 vUv;
      uniform sampler2D tColor, tShade, tSoft, tGlow;
      uniform float exposure, time, shape;
      uniform bool full, glow;
      ${lens} ${packed}
      #define toneMappingExposure exposure
      ${THREE.ShaderChunk.tonemapping_pars_fragment.replace('uniform float toneMappingExposure;', '')}
      float hash(vec2 p) { vec3 q = fract(vec3(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
      void main() {
        vec2 c = vUv - 0.5;
        vec3 col = texture2D(tColor, vUv).rgb;
        if (full) {
          vec4 here = texture2D(tShade, vUv), soft;
          float d = depth(vUv), s = here.r;
          if (here.a > 0.98) soft = texture2D(tSoft, vUv);
          else {
            // Close to an outline the small pictures are read by depth as well as by place, so nothing bleeds over it.
            ivec2 most = textureSize(tShade, 0) - 1;
            vec2 p = vUv * vec2(most + 1) - 0.5, f = fract(p);
            ivec2 from = ivec2(floor(p));
            float w = 0.0;
            s = 0.0;
            soft = vec4(0.0);
            for (int i = 0; i < 4; i++) {
              ivec2 o = ivec2(i & 1, i >> 1), t = clamp(from + o, ivec2(0), most);
              vec4 q = texelFetch(tShade, t, 0);
              float k = (o.x == 1 ? f.x : 1.0 - f.x) * (o.y == 1 ? f.y : 1.0 - f.y) * exp(-abs(unpack(q.gb) - d) / d * 90.0) + 0.0001;
              s += q.r * k;
              soft += texelFetch(tSoft, t, 0) * k;
              w += k;
            }
            s /= w;
            soft /= w;
          }
          // Lights and screens stay bright.
          col *= mix(mix(1.0, s, 0.75), 1.0, smoothstep(2.0, 4.0, max(col.r, max(col.g, col.b))));
          col = mix(col, soft.rgb, max(smoothstep(0.0005, 0.0022, abs(blur(d))), soft.a));
        }
        if (glow) col += texture2D(tGlow, vUv).rgb;
        col *= 1.0 - 0.55 * smoothstep(0.32, 0.95, length(c * vec2(mix(1.0, 1.15, step(1.0, shape)), 1.0)) * 1.18);
        col = clamp(AgXToneMapping(col), 0.0, 1.0);
        float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
        vec3 v = pow(col, vec3(1.0 / 2.2));
        float g = pow(l, 1.0 / 2.2);
        v = mix(vec3(g), v, 1.22);
        v = mix(v, v * v * (3.0 - 2.0 * v), 0.42);
        v += (1.0 - g) * vec3(-0.006, 0.0, 0.012) + g * vec3(0.012, 0.003, -0.012);
        v += (hash(gl_FragCoord.xy + fract(time) * 611.0) - 0.5) * 0.022 * (1.0 - g * 0.6);
        gl_FragColor = vec4(clamp(v, 0.0, 1.0), 1.0);
      }`);
    this.edges = plate({ tDiffuse: { value: this.picture.texture }, resolution: { value: V2() } }, FXAAShader.fragmentShader);
    this.edges.material.vertexShader = FXAAShader.vertexShader;
  }

  /** Each pass with the picture it draws into, for compiling them ahead of time. The `few` are all that the two lowest levels use. */
  passes(few) {
    const all = [[this.shrink, this.half], [this.bright, this.halo[0][0]], [this.spread, this.halo[0][0]], [this.gather, this.halo[0][0]], [this.grade, null]];
    if (!few) all.push([this.find, this.shade], [this.even, this.calm], [this.defocus, this.soft], [this.grade, this.picture], [this.edges, null]);
    return all.map(([q, to]) => [q.material, to]);
  }

  /** How much work to do. Everything here is a uniform or a size, so nothing has to be compiled again. */
  effort({ full, glow, smooth, shade, defocus, samples }) {
    Object.assign(this, { occlude: full, glow, smooth });
    this.find.material.uniforms.samples.value = shade;
    this.defocus.material.uniforms.samples.value = defocus;
    // Only the contact shadows and the lens need to know how far away things are, and copying that out takes a while.
    if (this.color.samples !== samples || this.color.resolveDepthBuffer !== full) { this.color.dispose(); Object.assign(this.color, { samples, resolveDepthBuffer: full }); }
  }

  setSize(w, h) {
    const part = (k) => [Math.max(1, Math.round(w / k)), Math.max(1, Math.round(h / k))];
    this.color.setSize(w, h);
    for (const t of [this.shade, this.calm, this.half, this.soft]) t.setSize(...part(2));
    this.halo.forEach((pair, i) => pair.forEach((t) => t.setSize(...part(4 << i))));
    this.picture.setSize(w, h);
    this.find.material.uniforms.size.value.set(w, h);
    this.defocus.material.uniforms.size.value.set(w, h);
    this.edges.material.uniforms.resolution.value.set(1 / w, 1 / h);
    this.look.shape.value = w / h;
  }

  render(dt) {
    const { renderer: r, camera } = this;
    const draw = (quad, to) => { r.setRenderTarget(to); quad.render(r); };
    const step = (name, work) => { if (this.meter) this.meter(name, work); else work(); };
    this.lens.near.value = camera.near;
    this.lens.far.value = camera.far;
    this.look.time.value += dt || 0;
    step('3D scene', () => {
      r.setRenderTarget(this.color);
      r.clear();
      r.render(this.scene, camera);
    });
    if (this.occlude) step('Contact shadows', () => {
      const u = this.find.material.uniforms;
      u.inv.value.copy(camera.projectionMatrixInverse);
      u.proj.value.copy(camera.projectionMatrix);
      draw(this.find, this.shade);
      draw(this.even, this.calm);
    });
    if (this.occlude || this.glow) step('Lens blur', () => {
      this.shrink.material.uniforms.amount.value = this.occlude ? 0.75 : 0;
      draw(this.shrink, this.half);
      if (this.occlude) draw(this.defocus, this.soft);
    });
    if (this.glow) step('Glow', () => {
      const u = this.spread.material.uniforms;
      this.halo.forEach(([a, b], i) => {
        if (i) u.tFrom.value = this.halo[i - 1][1].texture; else { draw(this.bright, b); u.tFrom.value = b.texture; }
        u.reach.value = 10 + 4 * i;
        u.way.value.set(1 / a.width, 0);
        draw(this.spread, a);
        u.tFrom.value = a.texture;
        u.way.value.set(0, 1 / a.height);
        draw(this.spread, b);
      });
      draw(this.gather, this.halo[0][0]);
    });
    step('Final picture', () => {
      const g = this.grade.material.uniforms;
      g.full.value = this.occlude;
      g.glow.value = this.glow;
      draw(this.grade, this.smooth ? this.picture : null);
      if (this.smooth) draw(this.edges, null);
    });
  }
}
