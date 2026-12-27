"""python3 tools/room/grain.py folder: makes the surface pictures from the Poly Haven originals in `folder` (see README).
The originals are 512 px, too soft for a close look, so they are enlarged and given fibres, pores or roller marks of their own."""
import sys, os, numpy as np
from PIL import Image
SRC, OUT = sys.argv[1], os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/room/surface')
rng = np.random.default_rng(7)
def load(n, size):
    im = Image.open(f'{SRC}/{n}.webp').convert('RGB'); w, h = im.size
    big = Image.new('RGB', (w * 3, h * 3)); [big.paste(im, (i * w, j * h)) for i in range(3) for j in range(3)]
    return np.asarray(big.resize((size, size), Image.LANCZOS, box=(w, h, 2 * w, 2 * h)), 'f4') / 255
def soft(a, sx, sy):
    """Blur that wraps around, so tiles still join."""
    fy, fx = np.fft.fftfreq(a.shape[0])[:, None], np.fft.rfftfreq(a.shape[1])[None]
    b = np.fft.irfft2(np.fft.rfft2(a) * np.exp(-2 * np.pi ** 2 * ((fx * sx) ** 2 + (fy * sy) ** 2)), a.shape)
    return b
unit = lambda a: (a - a.mean()) / a.std()
def save(name, col, height, rough, depth):
    dx, dy = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * depth, (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * depth
    n = np.stack([-dx, dy, np.ones_like(dx)], -1); n /= np.linalg.norm(n, axis=-1, keepdims=True)
    for a, end, q in ((col, '', 90), (n * 0.5 + 0.5, '-n', 90), (np.repeat(rough[..., None], 3, -1), '-r', 82)):
        Image.fromarray((np.clip(a, 0, 1) * 255).round().astype('u1')).save(f'{OUT}/{name}{end}.webp', quality=q, method=6)
def wood(name, src, along, size=2048):
    c = load(src + '-0', size); r = load(src + '-2', size)[..., 1]
    if along == 'y': c, r = c.transpose(1, 0, 2), r.T
    l = c.mean(-1)
    c = np.clip(c + (l - soft(l, 5, 5))[..., None] * 0.9, 0, 1)  # crisper growth rings
    fibre = unit(soft(rng.standard_normal((size, size)), 60, 0.8)) * 0.6 + unit(soft(rng.standard_normal((size, size)), 220, 2.2)) * 0.4
    pores = soft((rng.random((size, size)) > 0.9975).astype('f4'), 9, 0.75); pores = np.clip(pores / np.percentile(pores, 99.6), 0, 1)
    dark = np.clip((soft(l, 14, 4) - l) * 14 + 0.45, 0.1, 1)  # pores gather in the dark rings
    pores *= dark
    c = c * (1 + 0.035 * fibre - 0.34 * pores)[..., None]
    h = fibre * 0.05 - pores * 0.7 + unit(l) * 0.03
    rough = np.clip(r + 0.05 * fibre + 0.2 * pores, 0, 1)
    if along == 'y': c, h, rough = c.transpose(1, 0, 2), h.T, rough.T
    save(name, c, h, rough, 0.9)
wood('oak', 'floor.oak', 'x')
wood('walnut', 'wall.walnut', 'y')
c = load('wall.plaster-white-0', 1024); r = load('wall.plaster-white-2', 1024)[..., 1]
g = c.mean(-1); c = np.clip(0.88 + (g - soft(g, 90, 90)) * 0.9, 0, 1)[..., None].repeat(3, -1)
roll = unit(soft(rng.standard_normal((1024, 1024)), 2.2, 2.2)) * 0.6 + unit(soft(rng.standard_normal((1024, 1024)), 5, 5)) * 0.5
save('plaster', c * (1 + 0.012 * roll)[..., None], roll * 0.32 + unit(g) * 0.12, r, 1.0)
