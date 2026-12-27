"""Draws the flight controller's top face from its Gerbers: python3 tools/cad/board.py <folder>
The folder holds CuTop, SilkTop, MaskTop and drill as 2400 px wide black on white PNGs.
Writes public/pcb/top.webp (color) and top-m.webp (green: roughness, blue: metalness, as glTF packs them)."""
import sys
import numpy as np
from PIL import Image, ImageFilter


def layer(name):
    return 1 - np.asarray(Image.open(f'{sys.argv[1]}/{name}.png').convert('L'), 'f4') / 255


def over(under, colour, mask):
    return under * (1 - mask[..., None]) + colour * mask[..., None]


def save(a, name, quality):
    Image.fromarray(np.clip(a, 0, 255).astype('u1')).save(f'public/pcb/{name}.webp', quality=quality, method=6)


copper, silk, opening, drill = map(layer, ['CuTop', 'SilkTop', 'MaskTop', 'drill'])
h, w = copper.shape
noise = (np.random.default_rng(2).random((h // 4, w // 4)) * 255).astype('u1')
noise = np.asarray(Image.fromarray(noise).resize((w, h), Image.BICUBIC), 'f4') / 255 - 0.5

soft = np.asarray(Image.fromarray((copper * 255).astype('u1')).filter(ImageFilter.GaussianBlur(1)), 'f4') / 255
face = over(np.array([10, 68, 44.]), np.array([20, 104, 66.]), soft)
edge = np.zeros_like(soft)
edge[1:] = soft[1:] - soft[:-1]
face = face * (1 - 1.1 * edge[..., None])
face = over(face, over(np.array([120, 116, 70.]), np.array([206, 196, 172.]), copper), opening)
face = over(face, np.array([228, 230, 226.]), silk)
face = over(face, np.array([14, 16, 14.]), drill)
save(face * (1 + noise[..., None] * 0.05), 'top', 88)

metal = np.clip(opening * copper * (1 - silk) * (1 - drill), 0, 1)
save(np.dstack([np.ones_like(metal), 0.4 + 0.25 * silk - 0.1 * metal, metal * 0.9]) * 255, 'top-m', 85)
