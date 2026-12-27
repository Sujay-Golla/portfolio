// node tools/room/cubes.mjs: turns the three probe pictures into one picture of ready-made reflections, for every roughness and
// every side of a cube. Working these out used to be the slowest thing a visit began with. Run it after encode.py, from
// the project's folder. Needs Playwright, and Python with Pillow and numpy.
import { createServer } from 'node:http';
import { readFile, writeFile, mkdtemp } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { extname, join, normalize } from 'node:path';

const { chromium } = createRequire('/')('playwright');
const types = { '.js': 'text/javascript', '.html': 'text/html', '.webp': 'image/webp' };
const page = `<script type="importmap">{"imports":{"three":"/node_modules/three/build/three.module.js"}}</script><script type="module">
import * as THREE from 'three';
const r = new THREE.WebGLRenderer();
const gl = r.getContext();
const pano = new THREE.WebGLRenderTarget(512, 256, { type: THREE.HalfFloatType, depthBuffer: false });
pano.texture.mapping = THREE.EquirectangularReflectionMapping;
const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ depthTest: false, uniforms: { t: { value: null } }, toneMapped: false,
  vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: 'varying vec2 vUv; uniform sampler2D t; void main() { gl_FragColor = vec4(pow(texture2D(t, vUv).rgb, vec3(2.4)), 1.0); }' }));
const scene = new THREE.Scene().add(quad);
const eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
const pm = new THREE.PMREMGenerator(r);
window.run = async (name) => {
  const t = await new THREE.TextureLoader().loadAsync('/tools/room/probe-' + name + '.webp');
  quad.material.uniforms.t.value = t;
  r.setRenderTarget(pano);
  r.render(scene, eye);
  const cube = pm.fromEquirectangular(pano.texture);
  r.setRenderTarget(null);
  const id = r.properties.get(cube.texture).__webglTexture;
  gl.bindFramebuffer(gl.FRAMEBUFFER, gl.createFramebuffer());
  const out = [];
  cube.texture.mipmaps.forEach(({ width: n }, lod) => {
    for (let f = 0; f < 6; f++) {
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, id, lod);
      const px = new Float32Array(n * n * 4);
      gl.readPixels(0, 0, n, n, gl.RGBA, gl.FLOAT, px);
      out.push({ n, f, px: Array.from(px, (v) => Math.round(v * 1e6) / 1e6) });
    }
  });
  return out;
};
window.ok = true;
</script>`;
const server = createServer(async (q, s) => {
  if (q.url === '/') { s.setHeader('content-type', 'text/html'); s.end(page); return; }
  try { const p = normalize(q.url.split('?')[0]).slice(1); s.setHeader('content-type', types[extname(p)] ?? 'application/octet-stream'); s.end(await readFile(p)); } catch { s.statusCode = 404; s.end(); }
}).listen(4622);
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const tab = await browser.newPage();
tab.on('pageerror', (e) => console.error(e.message));
await tab.goto('http://localhost:4622/');
await tab.waitForFunction(() => window.ok);
const dir = await mkdtemp(join(tmpdir(), 'cubes-'));
for (const name of ['lamp', 'room', 'strip']) await writeFile(join(dir, `${name}.json`), JSON.stringify(await tab.evaluate((n) => window.run(n), name)));
await browser.close();
server.close();
// Sides next to each other, smaller and rougher ones underneath, and the three parts below one another; the first row is the bottom one.
execFileSync('python3', ['-I', '-c', `
import json, sys
import numpy as np
from PIL import Image
out = np.zeros((1512, 1536, 3), np.float32)
for i, name in enumerate(['lamp', 'room', 'strip']):
    y = i * 504
    side = 256
    for s in json.load(open(sys.argv[1] + '/' + name + '.json')):
        if s['n'] != side: y += side; side = s['n']
        out[y:y + side, s['f'] * side:(s['f'] + 1) * side] = np.array(s['px'], np.float32).reshape(side, side, 4)[:, :, :3]
Image.fromarray((np.clip(out, 0, 1) ** (1 / 2.4) * 255 + 0.5).astype(np.uint8)[::-1]).save('public/room/light/cubes.webp', quality=92, method=6)
`, dir]);
console.log('public/room/light/cubes.webp');
