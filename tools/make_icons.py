"""Genera los iconos de la app: bola de madera centrada sobre fondo morado. Uso: python3 tools/make_icons.py"""
from PIL import Image, ImageDraw, ImageFilter
import math, os
OUT = os.path.join(os.path.dirname(__file__), '..', 'public', 'icons')
def make(size, ballfrac, rounded):
    S = size * 4
    c1, c2 = (143, 92, 245), (90, 46, 224)
    grad = Image.linear_gradient('L').resize((S, S))
    bg = Image.composite(Image.new('RGB', (S, S), c2), Image.new('RGB', (S, S), c1), grad)
    img = bg.convert('RGBA')
    R = int(S * ballfrac / 2); cx = cy = S // 2
    sh = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    ImageDraw.Draw(sh).ellipse([cx - R, cy - R + R // 7, cx + R, cy + R + R // 7], fill=(30, 10, 90, 120))
    img = Image.alpha_composite(img, sh.filter(ImageFilter.GaussianBlur(R // 8)))
    ball = Image.new('RGBA', (2 * R, 2 * R), (0, 0, 0, 0)); bp = ball.load()
    hx, hy = .34 * 2 * R, .28 * 2 * R
    stops = [(0, (244, 214, 160)), (.45, (207, 154, 90)), (1, (122, 74, 34))]
    for y in range(2 * R):
        for x in range(2 * R):
            if (x - R) ** 2 + (y - R) ** 2 <= R * R:
                t = min(1, math.hypot(x - hx, y - hy) / (1.25 * R))
                for i in range(len(stops) - 1):
                    if t <= stops[i + 1][0]:
                        a, b = stops[i], stops[i + 1]; u = (t - a[0]) / (b[0] - a[0]); break
                bp[x, y] = tuple(int(a[1][k] + (b[1][k] - a[1][k]) * u) for k in range(3)) + (255,)
    veins = Image.new('RGBA', (2 * R, 2 * R), (0, 0, 0, 0)); g = ImageDraw.Draw(veins)
    for off in (-.5, -.2, .1, .4, .65):
        yy = int(R + off * R); w = int(math.sqrt(max(0, R * R - (yy - R) ** 2)))
        g.arc([R - w, yy - R // 5, R + w, yy + R // 5], 200, 340, fill=(110, 66, 28, 55), width=max(2, R // 55))
    ball = Image.alpha_composite(ball, veins.filter(ImageFilter.GaussianBlur(max(1, R // 90))))
    m = Image.new('L', (2 * R, 2 * R), 0); ImageDraw.Draw(m).ellipse([0, 0, 2 * R - 1, 2 * R - 1], fill=255)
    hl = Image.new('RGBA', (2 * R, 2 * R), (0, 0, 0, 0)); ImageDraw.Draw(hl).ellipse([R * .38, R * .2, R * .78, R * .5], fill=(255, 255, 255, 110))
    ball = Image.alpha_composite(ball, hl.filter(ImageFilter.GaussianBlur(R // 14))); ball.putalpha(m)
    img.alpha_composite(ball, (cx - R, cy - R))
    if rounded:
        mk = Image.new('L', (S, S), 0); ImageDraw.Draw(mk).rounded_rectangle([0, 0, S - 1, S - 1], radius=int(S * .22), fill=255); img.putalpha(mk)
    return img.resize((size, size), Image.LANCZOS)
for name, size, frac, rnd in [('icon-192.png', 192, .56, True), ('icon-512.png', 512, .56, True), ('icon-maskable-512.png', 512, .42, False), ('favicon-32.png', 32, .62, True), ('apple-touch-icon.png', 180, .52, False)]:
    make(size, frac, rnd).save(os.path.join(OUT, name))
