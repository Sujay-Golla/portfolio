"""Draws the site icon: Sujay's initials in Archivo, the site's own typeface, as outlines. Needs fonttools and brotli.
Run from the project folder: python3 tools/icon.py > public/favicon.svg"""
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.svgPathPen import SVGPathPen
from fontTools.pens.transformPen import TransformPen
from fontTools.pens.boundsPen import BoundsPen

SIZE, HIGH, GAP = 32, 19.0, 45  # the icon, how high its letters are, and the space between them in font units
font = instantiateVariableFont(TTFont('node_modules/@fontsource-variable/archivo/files/archivo-latin-standard-normal.woff2'), {'wght': 800, 'wdth': 66})
glyphs, names = font.getGlyphSet(), font.getBestCmap()

x, letters = 0, []
for c in 'SG':
    pen = BoundsPen(glyphs)
    glyphs[names[ord(c)]].draw(pen)
    letters.append((names[ord(c)], x - pen.bounds[0], pen.bounds))
    x += pen.bounds[2] - pen.bounds[0] + GAP
wide = x - GAP
low, top = min(b[1] for *_, b in letters), max(b[3] for *_, b in letters)
k = HIGH / (top - low)
path = SVGPathPen(glyphs, ntos=lambda v: f'{v:.2f}'.rstrip('0').rstrip('.'))
for name, at, _ in letters:
    glyphs[name].draw(TransformPen(path, (k, 0, 0, -k, (SIZE - wide * k) / 2 + at * k, (SIZE + HIGH) / 2 + low * k)))
print(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {SIZE} {SIZE}"><rect width="{SIZE}" height="{SIZE}" rx="7" fill="#ffb877"/><path fill="#15171b" d="{path.getCommands()}"/></svg>')
