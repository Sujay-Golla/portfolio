"""python3 -I tools/room/encode.py: removes the grain from the baked light and saves it for the site.
A stored value v means (v / 255) ** 2.4 * scale; the scales go to light.json."""
import cv2, numpy as np, json, os, sys
from PIL import Image
import oidn
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/room/light')
for d in ('fine', 'small'): os.makedirs(f'{OUT}/{d}', exist_ok=True)
dev = oidn.NewDevice(); oidn.CommitDevice(dev)

def fill(a, ok):
    """Spreads colour into the empty parts, so nothing dark bleeds in at the seams."""
    levels = [(a * ok[..., None], ok.astype('f4'))]
    while levels[-1][0].shape[0] % 2 == 0:
        c, w = levels[-1]; n = c.shape[0] // 2
        c2 = c.reshape(n, 2, n, 2, 3).sum((1, 3)); w2 = w.reshape(n, 2, n, 2).sum((1, 3))
        k = np.maximum(w2, 1e-6)[..., None]; levels.append((c2 / k * (w2 > 0)[..., None], (w2 > 0).astype('f4')))
    up = levels[-1][0]
    for c, w in levels[-2::-1]:
        up = up.repeat(2, 0).repeat(2, 1); up = np.where(w[..., None] > 0, c / np.maximum(w, 1e-6)[..., None], up)
    return up.astype('f4')

def clean(a):
    a = np.ascontiguousarray(a, 'f4'); out = np.zeros_like(a); h, w = a.shape[:2]
    f = oidn.NewFilter(dev, 'RTLightmap')
    oidn.SetSharedFilterImage(f, 'color', a, oidn.FORMAT_FLOAT3, w, h); oidn.SetSharedFilterImage(f, 'output', out, oidn.FORMAT_FLOAT3, w, h)
    oidn.CommitFilter(f); oidn.ExecuteFilter(f); print(oidn.GetDeviceError(dev)); oidn.ReleaseFilter(f)
    return np.maximum(out, 0)

scale = {}
rng = np.random.default_rng(1)
def save(name, a, top, q):
    grey = name.endswith('strip')
    a = a.mean(-1, keepdims=True) if grey else a
    v = np.clip(a / top, 0, 1) ** (1 / 2.4) * 255
    v = np.clip(v + rng.random(v.shape[:2] + (1,)) - 0.5, 0, 255).round().astype('u1')
    Image.fromarray(v[..., 0] if grey else v).convert('RGB').save(f'{OUT}/{name}.webp', quality=q, method=6)
    if '/' not in name: scale[name] = round(float(top), 3)
    print(name, top, os.path.getsize(f'{OUT}/{name}.webp') // 1024, 'KB')
for o in ('flat', 'solid'):
    for g in ('lamp', 'room', 'strip'):
        a = np.load(f'/tmp/room/{o}-{g}.npy'); ok = a[..., 3] > 0.5 if a[..., 3].min() < 0.5 else a[..., :3].sum(-1) > 0
        a = clean(fill(np.minimum(a[..., :3], 60), ok)); top = max(np.percentile(a[ok], 99.8), 1)
        save(f'fine/{o}-{g}', a, top, 95)  # for computers
        save(f'small/{o}-{g}', cv2.resize(a, (1024, 1024), interpolation=cv2.INTER_AREA), top, 82)  # for the first moment
        save(f'{o}-{g}', a if a.shape[0] <= 2048 else cv2.resize(a, (2048, 2048), interpolation=cv2.INTER_AREA), top, 95)
for g in ('lamp', 'room', 'strip'):
    a = np.load(f'/tmp/room/probe-{g}.npy')[..., :3]; save(f'../../../tools/room/probe-{g}', a, min(a.max(), 40), 92); scale[f'probe-{g}'] = round(float(min(a.max(), 40)), 3)  # for cubes.mjs
json.dump(scale, open(f'{OUT}/light.json', 'w'))
# Matching strengths for the two real-time lights
a = np.load('/tmp/room/flat-room.npy'); n = a.shape[0]
def desk(x, z): u = (4 + (x + 1317.5) * 0.55) / 2048; v = (4 + (-z + 409.5) * 0.55) / 2048; return int(u * n), int((1 - v) * n)
for g, src, p in (('room', (-150, 1660, 760), (-190, 0, 60)), ('lamp', (-1086, 449, -176), (-1090, 0, 60))):
    a = np.load(f'/tmp/room/flat-{g}.npy'); x, y = desk(p[0], p[2]); L = a[y - 3:y + 4, x - 3:x + 4, :3].mean((0, 1)); d = np.subtract(p, src).astype(float); r = np.linalg.norm(d)
    print(g, 'desk', L, 'candela', L.mean() * np.pi * r ** 2 / (src[1] / r))
