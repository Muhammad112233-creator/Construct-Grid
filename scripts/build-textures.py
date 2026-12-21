#!/usr/bin/env python3
"""CONSTRUCT GRID — material & texture library builder.

Generates a genuine procedural architectural material library:
  assets/textures/<material>/{albedo,bump,roughness}.png
  assets/materials/materials.json      (catalog wired into the 3D workspace)
  assets/icons/app-icon-192.png / app-icon-512.png   (PWA manifest icons)
  assets/illustrations/sample-plan-*.png              (plan previews from real sample data)

All textures are procedurally generated (noise, patterns, veining) — useful,
tileable material maps for the 3D workspace and exports. Run:
  python3 scripts/build-textures.py
"""
import json
import math
import os
import random
import struct
import sys
import zlib

from PIL import Image, ImageDraw, ImageFilter, ImageChops

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEX = os.path.join(ROOT, 'assets', 'textures')
MAT = os.path.join(ROOT, 'assets', 'materials')
ICO = os.path.join(ROOT, 'assets', 'icons')
ILL = os.path.join(ROOT, 'assets', 'illustrations')

ALBEDO = 2048
AUX = 1024


def value_noise(size, cells, seed):
    """Smooth value noise image via PIL resize of a coarse random grid."""
    rnd = random.Random(seed)
    small = Image.new('L', (cells, cells))
    small.putdata([rnd.randint(0, 255) for _ in range(cells * cells)])
    return small.resize((size, size), Image.BICUBIC)


def fbm(size, octaves, seed, persistence=0.55):
    """Multi-octave value noise accumulated in 8-bit space (max 248)."""
    out = Image.new('L', (size, size), 0)
    amp = 128
    for o in range(min(octaves, 5)):
        n = value_noise(size, 2 ** (o + 2), seed + o * 77)
        out = ImageChops.add(out, n.point(lambda v, a=amp: v * a // 255))
        amp //= 2
    return out


def mix(img1, img2, mask):
    return Image.composite(img2, img1, mask)


def to_px(img, size):
    return img.resize((size, size), Image.BILINEAR)


def grain(size, seed, low=110, high=145):
    r = random.Random(seed)
    im = Image.new('L', (size, size))
    im.putdata([r.randint(low, high) for _ in range(size * size)])
    return im


def make_pattern(name, size, seed):
    """Return (albedo_rgb, height_L, rough_L) at `size` px for the given style."""
    rnd = random.Random(seed)
    px = size

    def base(color):
        return Image.new('RGB', (px, px), color)

    woods = {
        'wood-oak': ((176, 140, 92), (146, 110, 66)),
        'wood-walnut': ((112, 78, 52), (86, 58, 38)),
        'wood-teak': ((158, 116, 72), (128, 90, 52)),
        'wood-pine': ((202, 168, 118), (172, 138, 90)),
        'wood-ash': ((198, 172, 136), (168, 142, 106)),
        'wood-bamboo': ((214, 188, 132), (184, 158, 104)),
        'wood-cherry': ((158, 96, 66), (128, 72, 48)),
        'wood-maple': ((212, 186, 148), (182, 156, 118)),
        'wood-ebony': ((72, 58, 52), (48, 38, 34)),
        'vinyl-wood-look': ((198, 162, 112), (168, 132, 84)),
    }
    tiles = {
        'tile-ceramic-white': ((238, 238, 234), (214, 214, 208), 'rect'),
        'tile-porcelain-grey': ((172, 176, 180), (142, 146, 150), 'rect'),
        'tile-glazed-blue': ((96, 132, 170), (72, 104, 138), 'rect'),
        'tile-terracotta': ((180, 104, 72), (150, 82, 56), 'rect'),
        'tile-mosaic': ((210, 208, 200), (120, 148, 168), 'rect'),
        'tile-hex-white': ((242, 242, 238), (200, 200, 194), 'hex'),
        'tile-subway-white': ((244, 244, 240), (206, 206, 200), 'subway'),
        'tile-penny-round': ((226, 228, 226), (188, 192, 190), 'penny'),
        'tile-terrazzo': ((226, 222, 214), (196, 190, 180), 'terrazzo'),
        'tile-quarry': ((158, 96, 72), (130, 76, 56), 'rect'),
        'tile-marble-look': ((236, 236, 232), (206, 206, 200), 'marblelook'),
    }
    marbles = {
        'marble-carrara': ((242, 242, 240), (148, 152, 158), 10),
        'marble-negra': ((38, 40, 44), (206, 208, 212), 9),
        'marble-beige': ((222, 208, 186), (168, 148, 118), 10),
        'marble-green': ((86, 118, 96), (200, 214, 198), 12),
        'marble-grey-vein': ((188, 188, 188), (110, 112, 116), 13),
        'marble-travertine': ((212, 196, 170), (160, 140, 110), 18),
    }
    granites = {
        'granite-black': (34, 34, 38), 'granite-grey': (128, 128, 130),
        'granite-red': (142, 78, 68), 'granite-white': (208, 206, 200),
        'granite-green': (72, 96, 82), 'granite-gold': (178, 152, 96),
        'cork': (178, 138, 92),
    }
    bricks = {
        'brick-red': ((168, 82, 62), (212, 202, 192), 1.0),
        'brick-exposed': ((148, 92, 68), (188, 178, 166), 1.0),
        'brick-painted': ((216, 210, 200), (200, 194, 184), 1.0),
        'brick-grey': ((128, 122, 116), (196, 192, 186), 1.0),
        'brick-sand': ((192, 162, 118), (216, 208, 194), 1.0),
        'brick-clay-thin': ((176, 102, 72), (208, 198, 186), 0.55),
        'roof-shingle': ((112, 112, 114), (92, 92, 94), 0.6),
        'roof-clay': ((172, 92, 62), (146, 76, 52), 1.4),
    }
    concretes = {
        'concrete-smooth': (188, 188, 184), 'concrete-board': (176, 176, 170),
        'concrete-polished': (168, 170, 168), 'concrete-dark': (118, 120, 120),
        'concrete-lightweight': (196, 192, 182), 'vinyl-concrete-look': (176, 176, 172),
    }
    plasters = {
        'plaster-white': (232, 230, 224), 'plaster-textured': (222, 218, 210),
        'stucco': (226, 216, 198),
    }
    paints = {
        'paint-white-matte': (238, 236, 230), 'paint-ivory': (232, 224, 204),
        'paint-grey': (188, 184, 178), 'paint-charcoal': (72, 74, 78),
        'paint-sage': (168, 184, 160), 'paint-navy': (52, 66, 92),
        'paint-terracotta': (176, 102, 78), 'paint-mustard': (198, 162, 78),
    }
    stones = {
        'stone-limestone': ((214, 206, 188), (188, 178, 158)),
        'stone-sandstone': ((206, 176, 132), (176, 146, 104)),
        'stone-slate': ((92, 98, 104), (70, 76, 82)),
        'stone-basalt': ((72, 74, 78), (54, 56, 60)),
        'stone-quartzite': ((192, 186, 176), (158, 152, 142)),
    }
    metals = {
        'metal-steel': (168, 172, 178), 'metal-aluminium': (198, 202, 206),
        'metal-copper': (168, 108, 78), 'metal-rust': (142, 88, 58),
        'metal-black': (58, 60, 64), 'metal-brass': (186, 158, 92),
        'metal-bronze': (138, 102, 68),
    }
    fabrics = {
        'fabric-linen': (216, 208, 190), 'fabric-leather': (112, 78, 58),
        'fabric-grey': (152, 152, 152), 'fabric-velvet': (92, 68, 96),
    }
    carpets = {
        'carpet-beige': (192, 180, 158), 'carpet-grey': (142, 142, 142),
        'carpet-charcoal': (82, 82, 84),
    }

    if name in woods:
        light, dark = woods[name]
        img = Image.new('RGB', (px, px), light)
        d = ImageDraw.Draw(img)
        y = 0
        while y < px:
            band = rnd.randint(max(6, px // 160), max(12, px // 60))
            shade = rnd.uniform(0.82, 1.12)
            col = tuple(min(255, int(c * shade)) for c in light)
            d.rectangle([0, y, px, y + band], fill=col)
            for _ in range(rnd.randint(2, 5)):
                yy = y + rnd.uniform(0, band)
                ampl = rnd.uniform(0.5, 3.5)
                pts = [(x, yy + ampl * math.sin(x / px * math.pi * rnd.uniform(2, 6) + rnd.uniform(0, 6))) for x in range(0, px, 8)]
                d.line(pts, fill=tuple(int(c * rnd.uniform(0.75, 0.92)) for c in light), width=1)
            y += band
        for _ in range(px // 320):
            cx, cy = rnd.randint(0, px), rnd.randint(0, px)
            r0 = rnd.randint(px // 180, px // 70)
            d.ellipse([cx - r0, cy - r0 // 2, cx + r0, cy + r0 // 2], outline=dark, width=2)
        img = img.filter(ImageFilter.GaussianBlur(0.6))
        height = fbm(px, 4, seed + 1).point(lambda v: 96 + v * 0.35)
        rough = grain(px, seed + 2, 120, 150)
        return img, height, rough

    if name in tiles:
        base_c, grout, shape = tiles[name]
        img = base(grout)
        d = ImageDraw.Draw(img)
        n = rnd.choice([5, 6, 8])
        cell = px // n
        if shape == 'hex':
            r0 = cell // 2
            for row in range(n + 1):
                for col in range(n + 1):
                    cx = col * cell + (cell // 2 if row % 2 else 0)
                    cy = row * int(cell * 0.87)
                    pts = []
                    for a in range(6):
                        ang = math.pi / 3 * a + math.pi / 6
                        pts.append((cx + r0 * 0.92 * math.cos(ang), cy + r0 * 0.92 * math.sin(ang)))
                    shade = rnd.uniform(0.93, 1.05)
                    d.polygon(pts, fill=tuple(min(255, int(c * shade)) for c in base_c))
        elif shape == 'penny':
            r0 = cell // 3
            for row in range(int(px / (r0 * 1.8)) + 1):
                for col in range(int(px / (r0 * 1.8)) + 1):
                    cx = col * r0 * 1.8 + (r0 * 0.9 if row % 2 else 0)
                    cy = row * r0 * 1.8
                    shade = rnd.uniform(0.9, 1.08)
                    d.ellipse([cx - r0, cy - r0, cx + r0, cy + r0], fill=tuple(min(255, int(c * shade)) for c in base_c))
        elif shape == 'terrazzo':
            for _ in range(px * px // 900):
                x, y = rnd.randint(0, px - 20), rnd.randint(0, px - 20)
                w0, h0 = rnd.randint(6, 26), rnd.randint(6, 26)
                col = rnd.choice([(168, 148, 120), (120, 120, 124), (188, 168, 140), (96, 108, 116), (208, 198, 184)])
                d.ellipse([x, y, x + w0, y + h0], fill=col)
        elif shape == 'marblelook':
            for i in range(n):
                for j in range(n):
                    shade = rnd.uniform(0.95, 1.03)
                    col = tuple(min(255, int(c * shade)) for c in base_c)
                    x0, y0 = i * cell + 3, j * cell + 3
                    d.rectangle([x0, y0, x0 + cell - 6, y0 + cell - 6], fill=col)
            veins = Image.new('L', (px, px), 0)
            dv = ImageDraw.Draw(veins)
            for _ in range(8):
                y = rnd.uniform(0, px)
                pts = [(x, y + rnd.uniform(px / 30, px / 12) * math.sin(x / px * math.pi * rnd.uniform(1, 3) + rnd.uniform(0, 6))) for x in range(0, px, 8)]
                dv.line(pts, fill=rnd.randint(60, 130), width=rnd.randint(1, 3))
            veins = veins.filter(ImageFilter.GaussianBlur(1.6))
            img = Image.composite(base((178, 180, 182)), img, veins)
        elif shape == 'subway':
            bh = px // 10
            bw = bh * 2
            y, row = 0, 0
            while y < px:
                xoff = (bw // 2) if row % 2 else 0
                x = -xoff
                while x < px:
                    shade = rnd.uniform(0.95, 1.03)
                    d.rectangle([x + 3, y + 3, x + bw - 4, y + bh - 4], fill=tuple(min(255, int(c * shade)) for c in base_c))
                    x += bw
                y += bh
                row += 1
        else:
            for i in range(n):
                for j in range(n):
                    shade = rnd.uniform(0.92, 1.06)
                    x0, y0 = i * cell + 3, j * cell + 3
                    d.rectangle([x0, y0, x0 + cell - 6, y0 + cell - 6], fill=tuple(min(255, int(c * shade)) for c in base_c))
        img = img.filter(ImageFilter.GaussianBlur(0.8))
        height = Image.new('L', (px, px), 70)
        dh = ImageDraw.Draw(height)
        if shape in ('rect', 'marblelook', 'subway'):
            cc = cell if shape != 'subway' else px // 10
            for i in range(px // cc + 1):
                dh.line([(i * cc, 0), (i * cc, px)], fill=180, width=4)
                dh.line([(0, i * cc), (px, i * cc)], fill=180, width=4)
        else:
            height = fbm(px, 3, seed + 3)
        height = height.filter(ImageFilter.GaussianBlur(2))
        rough = grain(px, seed + 3, 40, 90)
        return img, height, rough

    if name in marbles:
        bg, vein, nv = marbles[name]
        img = base(bg)
        veins = Image.new('L', (px, px), 0)
        dv = ImageDraw.Draw(veins)
        for _ in range(nv):
            y = rnd.uniform(0, px)
            ampl = rnd.uniform(px / 40, px / 12)
            freq = rnd.uniform(1.2, 3.2)
            phase = rnd.uniform(0, 6.28)
            pts = [(x, y + ampl * math.sin(x / px * math.pi * freq + phase) + rnd.uniform(-4, 4)) for x in range(0, px, 6)]
            dv.line(pts, fill=rnd.randint(120, 220), width=rnd.randint(2, 7))
        veins = veins.filter(ImageFilter.GaussianBlur(2.2))
        noise = fbm(px, 5, seed + 5)
        veins = ImageChops.screen(veins, noise.point(lambda v: v // 6))
        img = Image.composite(base(vein), img, veins.point(lambda v: min(255, v * 2)))
        img = img.filter(ImageFilter.GaussianBlur(1.0))
        height = noise.point(lambda v: 100 + v * 0.22)
        rough = grain(px, seed + 6, 18, 52)
        return img, height, rough

    if name in granites:
        pal = granites[name]
        img = base(pal)
        spec = grain(px, seed + 7, 0, 255).filter(ImageFilter.GaussianBlur(0.4))
        img = ImageChops.add(img, spec.point(lambda v: v // 7).convert('RGB'))
        speck = Image.new('L', (px, px), 0)
        ds = ImageDraw.Draw(speck)
        for _ in range(px * px // 900):
            x, y = rnd.randint(0, px - 1), rnd.randint(0, px - 1)
            ds.point((x, y), fill=rnd.randint(120, 255))
        img = ImageChops.add(img, Image.merge('RGB', (speck.point(lambda v: v // 5),) * 3))
        height = fbm(px, 3, seed + 8).point(lambda v: 110 + v * 0.12)
        rough = grain(px, seed + 9, 30, 70)
        return img, height, rough

    if name in bricks:
        brick_c, mortar, scale = bricks[name]
        img = base(mortar)
        d = ImageDraw.Draw(img)
        bh = max(10, int(px // 16 * scale))
        bw = bh * 2
        y, row = 0, 0
        while y < px:
            xoff = (bw // 2) if row % 2 else 0
            x = -xoff
            while x < px:
                shade = rnd.uniform(0.86, 1.1)
                col = tuple(min(255, int(c * shade)) for c in brick_c)
                d.rectangle([x + 2, y + 2, x + bw - 3, y + bh - 3], fill=col)
                x += bw
            y += bh
            row += 1
        img = img.filter(ImageFilter.GaussianBlur(0.7))
        height = Image.new('L', (px, px), 150)
        dh = ImageDraw.Draw(height)
        y, row = 0, 0
        while y < px:
            xoff = (bw // 2) if row % 2 else 0
            x = -xoff
            dh.rectangle([0, y, px, y + 2], fill=80)
            while x < px:
                dh.rectangle([x, y, x + 2, y + bh], fill=80)
                x += bw
            y += bh
            row += 1
        height = height.filter(ImageFilter.GaussianBlur(1.2))
        rough = grain(px, seed + 10, 130, 180)
        return img, height, rough

    if name in concretes:
        pal = concretes[name]
        img = base(pal)
        n1 = fbm(px, 6, seed + 11)
        img = ImageChops.add(img, n1.point(lambda v: (v - 128) // 7).convert('RGB'))
        if name == 'concrete-board':
            d = ImageDraw.Draw(img)
            bh = px // 6
            for y in range(0, px, bh):
                d.line([(0, y), (px, y)], fill=tuple(int(c * 0.92) for c in pal), width=3)
        if name == 'concrete-lightweight':
            d = ImageDraw.Draw(img)
            bh = px // 5
            bw = px // 3
            y, row = 0, 0
            while y < px:
                xoff = (bw // 2) if row % 2 else 0
                x = -xoff
                while x < px:
                    d.rectangle([x + 3, y + 3, x + bw - 4, y + bh - 4], outline=tuple(int(c * 0.88) for c in pal), width=3)
                    x += bw
                y += bh
                row += 1
        if name == 'concrete-aggregate':
            d = ImageDraw.Draw(img)
            for _ in range(px * px // 700):
                x, y = rnd.randint(0, px - 8), rnd.randint(0, px - 8)
                r0 = rnd.randint(3, 10)
                shade = rnd.uniform(0.7, 1.2)
                d.ellipse([x, y, x + r0, y + r0], fill=tuple(min(255, max(0, int(c * shade))) for c in (160, 158, 152)))
        height = n1.point(lambda v: 112 + v * 0.18)
        rough = grain(px, seed + 12, 120, 175)
        return img, height, rough

    if name in plasters:
        pal = plasters[name]
        img = base(pal)
        n1 = fbm(px, 6, seed + 11)
        img = ImageChops.add(img, n1.point(lambda v: (v - 128) // 7).convert('RGB'))
        height = n1.point(lambda v: 112 + v * 0.18)
        rough = grain(px, seed + 12, 120, 175)
        return img, height, rough

    if name in paints:
        pal = paints[name]
        img = base(pal)
        n1 = fbm(px, 6, seed + 41)
        img = ImageChops.add(img, n1.point(lambda v: (v - 128) // 14).convert('RGB'))
        height = Image.new('L', (px, px), 126)
        rough = grain(px, seed + 42, 150, 190)
        return img, height, rough

    if name in stones and name != 'stone-cobble':
        stone, gap = stones[name]
        img = base(gap)
        d = ImageDraw.Draw(img)
        bh = px // 5
        y, row = 0, 0
        while y < px:
            xoff = (px // 4) if row % 2 else 0
            x = -xoff
            while x < px:
                shade = rnd.uniform(0.88, 1.08)
                col = tuple(min(255, int(c * shade)) for c in stone)
                d.rectangle([x + 3, y + 3, x + px // 2 - 4, y + bh - 4], fill=col)
                x += px // 2
            y += bh
            row += 1
        img = img.filter(ImageFilter.GaussianBlur(1.0))
        height = fbm(px, 5, seed + 13).point(lambda v: 100 + v * 0.3)
        rough = grain(px, seed + 14, 130, 190)
        return img, height, rough

    if name == 'stone-cobble':
        stone, gap = ((150, 146, 138), (120, 116, 108))
        img = base(gap)
        d = ImageDraw.Draw(img)
        cell = px // 7
        for i in range(8):
            for j in range(8):
                cx = i * cell + rnd.randint(-6, 6)
                cy = j * cell + rnd.randint(-6, 6)
                rr = cell // 2 + rnd.randint(-6, 6)
                shade = rnd.uniform(0.85, 1.12)
                col = tuple(min(255, int(c * shade)) for c in stone)
                d.ellipse([cx - rr, cy - rr, cx + rr, cy + rr], fill=col)
        img = img.filter(ImageFilter.GaussianBlur(1.0))
        height = fbm(px, 5, seed + 13).point(lambda v: 100 + v * 0.3)
        rough = grain(px, seed + 14, 130, 190)
        return img, height, rough

    if name in metals:
        pal = metals[name]
        img = base(pal)
        if name in ('metal-steel', 'metal-aluminium'):
            stripes = grain(px, seed + 15, 118, 138).filter(ImageFilter.GaussianBlur(0.3))
            img = ImageChops.add(img, stripes.point(lambda v: (v - 128) // 4).convert('RGB'))
        if name == 'metal-rust':
            n1 = fbm(px, 6, seed + 16)
            rust = Image.new('RGB', (px, px), (150, 84, 48))
            img = Image.composite(rust, img, n1.point(lambda v: max(0, v - 96) * 3))
        if name == 'roof-metal-seam':
            d = ImageDraw.Draw(img)
            seam = px // 12
            for x in range(0, px, seam):
                d.line([(x, 0), (x, px)], fill=tuple(int(c * 0.82) for c in pal), width=max(3, px // 200))
        height = fbm(px, 3, seed + 17).point(lambda v: 122 + v * 0.08)
        rough = grain(px, seed + 18, 30, 110)
        return img, height, rough

    if name == 'roof-metal-seam':
        pal = (88, 96, 104)
        img = base(pal)
        d = ImageDraw.Draw(img)
        seam = px // 12
        for x in range(0, px, seam):
            d.line([(x, 0), (x, px)], fill=tuple(int(c * 0.82) for c in pal), width=max(3, px // 200))
        height = fbm(px, 3, seed + 17).point(lambda v: 122 + v * 0.08)
        rough = grain(px, seed + 18, 30, 110)
        return img, height, rough

    if name.startswith('glass-'):
        pal = {
            'glass-clear': (198, 216, 224), 'glass-frosted': (210, 222, 228),
            'glass-tinted': (140, 172, 180), 'glass-patterned': (188, 208, 214),
        }.get(name, (198, 216, 224))
        img = base(pal)
        img = ImageChops.add(img, grain(px, seed + 19, 124, 132).point(lambda v: (v - 128) // 8).convert('RGB'))
        if name == 'glass-patterned':
            d = ImageDraw.Draw(img)
            step = px // 16
            for y in range(0, px, step):
                for x in range(0, px, step):
                    d.ellipse([x + 4, y + 4, x + step - 4, y + step - 4], outline=(226, 236, 240), width=3)
        height = Image.new('L', (px, px), 128)
        rough = grain(px, seed + 20, 6, 30)
        return img, height, rough

    if name in fabrics:
        pal = fabrics[name]
        img = base(pal)
        weave = grain(px, seed + 21, 112, 144)
        img = ImageChops.add(img, weave.point(lambda v: (v - 128) // 5).convert('RGB'))
        if name == 'fabric-leather':
            n1 = fbm(px, 6, seed + 22)
            img = ImageChops.add(img, n1.point(lambda v: (v - 128) // 8).convert('RGB'))
        height = fbm(px, 4, seed + 23).point(lambda v: 118 + v * 0.12)
        rough = grain(px, seed + 24, 140, 200)
        return img, height, rough

    if name in carpets:
        pal = carpets[name]
        img = base(pal)
        pile = grain(px, seed + 51, 100, 156)
        img = ImageChops.add(img, pile.point(lambda v: (v - 128) // 4).convert('RGB'))
        n1 = fbm(px, 4, seed + 52)
        img = ImageChops.add(img, n1.point(lambda v: (v - 128) // 10).convert('RGB'))
        height = n1.point(lambda v: 116 + v * 0.16)
        rough = grain(px, seed + 53, 180, 230)
        return img, height, rough

    if name == 'grass':
        img = base((96, 132, 78))
        blades = Image.new('L', (px, px), 0)
        db = ImageDraw.Draw(blades)
        for _ in range(px * px // 140):
            x, y = rnd.randint(0, px - 1), rnd.randint(0, px - 1)
            db.line([(x, y), (x + rnd.randint(-3, 3), y - rnd.randint(3, 9))], fill=rnd.randint(130, 255), width=1)
        img = ImageChops.add(img, Image.merge('RGB', (blades.point(lambda v: v // 5),) * 3))
        n1 = fbm(px, 5, seed + 25)
        img = ImageChops.add(img, n1.point(lambda v: (v - 128) // 6).convert('RGB'))
        height = n1.point(lambda v: 108 + v * 0.25)
        rough = grain(px, seed + 26, 170, 220)
        return img, height, rough

    if name == 'asphalt':
        img = base((72, 74, 78))
        n1 = fbm(px, 6, seed + 27)
        img = ImageChops.add(img, n1.point(lambda v: (v - 128) // 5).convert('RGB'))
        agg = grain(px, seed + 28, 0, 255)
        img = ImageChops.add(img, agg.point(lambda v: v // 10 if v > 200 else 0).convert('RGB'))
        height = n1.point(lambda v: 116 + v * 0.14)
        rough = grain(px, seed + 29, 170, 230)
        return img, height, rough

    if name == 'gravel':
        img = base((148, 142, 132))
        d = ImageDraw.Draw(img)
        for _ in range(px * px // 500):
            x, y = rnd.randint(0, px - 4), rnd.randint(0, px - 4)
            r0 = rnd.randint(3, 9)
            shade = rnd.uniform(0.72, 1.18)
            col = tuple(min(255, max(0, int(c * shade))) for c in (168, 160, 148))
            d.ellipse([x, y, x + r0, y + r0], fill=col)
        img = img.filter(ImageFilter.GaussianBlur(0.5))
        height = fbm(px, 4, seed + 30).point(lambda v: 96 + v * 0.4)
        rough = grain(px, seed + 31, 160, 220)
        return img, height, rough

    if name == 'water':
        img = base((62, 108, 142))
        n1 = fbm(px, 5, seed + 32)
        img = ImageChops.add(img, n1.point(lambda v: (v - 128) // 4).convert('RGB'))
        height = n1.point(lambda v: 118 + v * 0.12)
        rough = grain(px, seed + 33, 8, 36)
        return img, height, rough

    if name == 'soil':
        img = base((128, 102, 78))
        n1 = fbm(px, 6, seed + 34)
        img = ImageChops.add(img, n1.point(lambda v: (v - 128) // 5).convert('RGB'))
        height = n1.point(lambda v: 102 + v * 0.3)
        rough = grain(px, seed + 35, 170, 225)
        return img, height, rough

    # fallback: neutral noise
    img = base((180, 180, 180))
    n1 = fbm(px, 5, seed + 99)
    img = ImageChops.add(img, n1.point(lambda v: (v - 128) // 6).convert('RGB'))
    return img, n1.point(lambda v: 118 + v * 0.12), grain(px, seed + 98, 110, 170)

MATERIALS = [
    ('wood-oak', 'Oak flooring', 'wood', 'floors, furniture'),
    ('wood-walnut', 'Walnut veneer', 'wood', 'furniture, joinery'),
    ('wood-teak', 'Teak decking', 'wood', 'outdoor decks'),
    ('wood-pine', 'Pine timber', 'wood', 'framing, furniture'),
    ('wood-ash', 'Ash light wood', 'wood', 'floors, furniture'),
    ('wood-bamboo', 'Bamboo flooring', 'wood', 'floors'),
    ('wood-cherry', 'Cherry wood', 'wood', 'joinery'),
    ('wood-maple', 'Maple wood', 'wood', 'floors, furniture'),
    ('wood-ebony', 'Ebony-stained wood', 'wood', 'feature joinery'),
    ('tile-ceramic-white', 'White ceramic tile', 'tile', 'bathrooms, kitchens'),
    ('tile-porcelain-grey', 'Grey porcelain tile', 'tile', 'floors'),
    ('tile-glazed-blue', 'Blue glazed tile', 'tile', 'bathrooms, pools'),
    ('tile-terracotta', 'Terracotta tile', 'tile', 'outdoor paving'),
    ('tile-mosaic', 'Mosaic tile', 'tile', 'bathrooms, feature walls'),
    ('tile-hex-white', 'Hex tile white', 'tile', 'bathrooms'),
    ('tile-subway-white', 'Subway tile white', 'tile', 'kitchens, bathrooms'),
    ('tile-penny-round', 'Penny round mosaic', 'tile', 'bathrooms'),
    ('tile-terrazzo', 'Terrazzo tile', 'tile', 'floors'),
    ('tile-quarry', 'Quarry tile', 'tile', 'utility floors'),
    ('tile-marble-look', 'Marble-look porcelain', 'tile', 'floors, walls'),
    ('marble-carrara', 'Carrara marble', 'stone', 'floors, counters'),
    ('marble-negra', 'Nero marquina marble', 'stone', 'floors, counters'),
    ('marble-beige', 'Beige marble', 'stone', 'floors, cladding'),
    ('marble-green', 'Verde marble', 'stone', 'feature floors'),
    ('marble-grey-vein', 'Grey veined marble', 'stone', 'floors, walls'),
    ('marble-travertine', 'Travertine', 'stone', 'floors, cladding'),
    ('granite-black', 'Black granite', 'stone', 'counters, stairs'),
    ('granite-grey', 'Grey granite', 'stone', 'floors, paving'),
    ('granite-red', 'Red granite', 'stone', 'cladding'),
    ('granite-white', 'White granite', 'stone', 'counters'),
    ('granite-green', 'Green granite', 'stone', 'cladding'),
    ('granite-gold', 'Gold granite', 'stone', 'counters, floors'),
    ('brick-red', 'Red brick', 'masonry', 'exterior walls'),
    ('brick-exposed', 'Exposed brick', 'masonry', 'feature walls'),
    ('brick-painted', 'Painted brick', 'masonry', 'walls'),
    ('brick-grey', 'Grey brick', 'masonry', 'exterior walls'),
    ('brick-sand', 'Sand-coloured brick', 'masonry', 'exterior walls'),
    ('brick-clay-thin', 'Thin clay brick slips', 'masonry', 'cladding'),
    ('concrete-smooth', 'Smooth concrete', 'concrete', 'slabs, walls'),
    ('concrete-board', 'Board-formed concrete', 'concrete', 'feature walls'),
    ('concrete-polished', 'Polished concrete', 'concrete', 'floors'),
    ('concrete-dark', 'Dark concrete', 'concrete', 'slabs'),
    ('concrete-aggregate', 'Exposed aggregate concrete', 'concrete', 'paving'),
    ('concrete-lightweight', 'Lightweight concrete block', 'concrete', 'blockwork'),
    ('plaster-white', 'White plaster', 'finish', 'interior walls'),
    ('plaster-textured', 'Textured plaster', 'finish', 'walls'),
    ('stucco', 'Stucco finish', 'finish', 'exterior walls'),
    ('paint-white-matte', 'White matte paint', 'paint', 'interior walls'),
    ('paint-ivory', 'Ivory matte paint', 'paint', 'interior walls'),
    ('paint-grey', 'Warm grey matte paint', 'paint', 'interior walls'),
    ('paint-charcoal', 'Charcoal matte paint', 'paint', 'feature walls'),
    ('paint-sage', 'Sage matte paint', 'paint', 'interior walls'),
    ('paint-navy', 'Navy matte paint', 'paint', 'feature walls'),
    ('paint-terracotta', 'Terracotta matte paint', 'paint', 'feature walls'),
    ('paint-mustard', 'Mustard matte paint', 'paint', 'feature walls'),
    ('stone-limestone', 'Limestone', 'stone', 'cladding, floors'),
    ('stone-sandstone', 'Sandstone', 'stone', 'walls, paving'),
    ('stone-slate', 'Slate', 'stone', 'roofing, floors'),
    ('stone-cobble', 'Cobblestone', 'stone', 'driveways, paths'),
    ('stone-basalt', 'Basalt', 'stone', 'paving'),
    ('stone-quartzite', 'Quartzite', 'stone', 'cladding'),
    ('metal-steel', 'Brushed steel', 'metal', 'railings, details'),
    ('metal-aluminium', 'Aluminium', 'metal', 'window frames'),
    ('metal-copper', 'Copper', 'metal', 'roofing, details'),
    ('metal-rust', 'Weathered iron', 'metal', 'outdoor features'),
    ('metal-black', 'Black metal', 'metal', 'frames, railings'),
    ('metal-brass', 'Brass', 'metal', 'fittings'),
    ('metal-bronze', 'Bronze', 'metal', 'fittings, details'),
    ('glass-clear', 'Clear glass', 'glass', 'windows'),
    ('glass-frosted', 'Frosted glass', 'glass', 'partitions'),
    ('glass-tinted', 'Tinted glass', 'glass', 'facades'),
    ('glass-patterned', 'Patterned glass', 'glass', 'partitions'),
    ('fabric-linen', 'Linen fabric', 'fabric', 'upholstery'),
    ('fabric-leather', 'Leather', 'fabric', 'upholstery'),
    ('fabric-grey', 'Grey fabric', 'fabric', 'upholstery'),
    ('fabric-velvet', 'Velvet', 'fabric', 'upholstery'),
    ('carpet-beige', 'Beige carpet', 'soft', 'bedrooms'),
    ('carpet-grey', 'Grey carpet', 'soft', 'offices, bedrooms'),
    ('carpet-charcoal', 'Charcoal carpet', 'soft', 'offices'),
    ('roof-clay', 'Clay roof tile', 'roof', 'pitched roofs'),
    ('roof-metal-seam', 'Standing seam metal roof', 'roof', 'roofs'),
    ('roof-shingle', 'Asphalt shingle', 'roof', 'pitched roofs'),
    ('roof-slate', 'Slate roof tile', 'roof', 'pitched roofs'),
    ('vinyl-wood-look', 'Wood-look vinyl', 'finish', 'floors'),
    ('vinyl-concrete-look', 'Concrete-look vinyl', 'finish', 'floors'),
    ('cork', 'Cork', 'finish', 'floors, walls'),
    ('grass', 'Lawn grass', 'landscape', 'gardens'),
    ('asphalt', 'Asphalt', 'site', 'roads, driveways'),
    ('gravel', 'Gravel', 'site', 'paths, drainage'),
    ('water', 'Water', 'landscape', 'pools, water features'),
    ('soil', 'Soil', 'landscape', 'planting beds'),
]


def write_png(img, path):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    img.save(path, 'PNG', optimize=True)


def build_icons():
    os.makedirs(ICO, exist_ok=True)
    for size in (192, 512):
        img = Image.new('RGB', (size, size), (44, 62, 80))
        d = ImageDraw.Draw(img)
        m = size // 8
        # grid mark
        d.rectangle([m, m, size - m, size - m], outline=(255, 255, 255), width=max(2, size // 64))
        step = (size - 2 * m) // 4
        for i in range(1, 4):
            d.line([(m + i * step, m), (m + i * step, size - m)], fill=(120, 150, 175), width=max(1, size // 128))
            d.line([(m, m + i * step), (size - m, m + i * step)], fill=(120, 150, 175), width=max(1, size // 128))
        # building silhouette
        d.rectangle([size // 2 - m, size // 2 - m // 2, size // 2 + m, size - m], fill=(255, 255, 255))
        d.rectangle([size // 2 - m // 2, size // 2 + m // 4, size // 2 + m // 2, size - m], fill=(44, 62, 80))
        write_png(img, os.path.join(ICO, f'app-icon-{size}.png'))
    print('icons: 192 + 512 written')


def normal_from_height(height_img):
    """Compute a tangent-space normal map from a height map (Sobel)."""
    h = height_img.resize((AUX, AUX), Image.BILINEAR)
    gx = h.filter(ImageFilter.Kernel((3, 3), [-1, 0, 1, -2, 0, 2, -1, 0, 1], scale=1, offset=128))
    gy = h.filter(ImageFilter.Kernel((3, 3), [-1, -2, -1, 0, 0, 0, 1, 2, 1], scale=1, offset=128))
    r = gx.point(lambda v: max(0, min(255, int(128 + (v - 128) * 1.5))))
    g = gy.point(lambda v: max(0, min(255, int(255 - (128 + (v - 128) * 1.5)))))
    b = Image.new('L', (AUX, AUX), 255)
    return Image.merge('RGB', (r, g, b))


def build_materials_json():
    os.makedirs(MAT, exist_ok=True)
    catalog = {
        'version': '1.0',
        'generated': 'procedural texture library for CONSTRUCT GRID',
        'usage': 'Referenced by the 3D workspace (lazy-loaded); albedo/bump/roughness/normal maps per material.',
        'materials': []
    }
    for i, (name, label, cat, usage) in enumerate(MATERIALS):
        catalog['materials'].append({
            'id': name, 'label': label, 'category': cat, 'usage': usage,
            'albedo': f'assets/textures/{name}/albedo.png',
            'bump': f'assets/textures/{name}/bump.png',
            'roughness': f'assets/textures/{name}/roughness.png',
            'normal': f'assets/textures/{name}/normal.png'
        })
    with open(os.path.join(MAT, 'materials.json'), 'w') as f:
        json.dump(catalog, f, indent=1)
    print(f'materials.json: {len(MATERIALS)} materials')


def build_sample_illustrations():
    """Render plan previews from the real sample project data (PIL line drawings)."""
    os.makedirs(ILL, exist_ok=True)
    sample_dir = os.path.join(ROOT, 'data', 'sample-projects')
    if not os.path.isdir(sample_dir):
        print('illustrations skipped: run scripts/build-samples.js first')
        return
    made = 0
    for fn in sorted(os.listdir(sample_dir)):
        if not fn.endswith('.json'):
            continue
        with open(os.path.join(sample_dir, fn)) as f:
            p = json.load(f)
        W, H = 1400, 1000
        img = Image.new('RGB', (W, H), (252, 252, 250))
        d = ImageDraw.Draw(img)
        pts = p['plot']['points']
        xs = [q['x'] for q in pts]
        ys = [q['y'] for q in pts]
        minx, maxx, miny, maxy = min(xs), max(xs), min(ys), max(ys)
        pad = 90
        k = min((W - 2 * pad) / max(0.01, maxx - minx), (H - 2 * pad) / max(0.01, maxy - miny))

        def T(x, y):
            return (pad + (x - minx) * k, pad + (y - miny) * k)

        d.polygon([T(q['x'], q['y']) for q in pts], outline=(138, 109, 59), width=4)
        floor = p['floors'][0]
        for o in floor['objects']:
            if o.get('hidden'):
                continue
            t = o['type']
            if t == 'wall':
                w = max(2, int((o.get('thickness', 0.15)) * k))
                d.line([T(o['x1'], o['y1']), T(o['x2'], o['y2'])], fill=(40, 40, 40), width=w)
            elif t == 'room':
                x0, y0 = T(o['x'], o['y'])
                x1, y1 = T(o['x'] + o['w'], o['y'] + o['h'])
                d.rectangle([x0, y0, x1, y1], outline=(120, 160, 150), width=2)
                label = o.get('label') or o.get('roomType', '')
                d.text(((x0 + x1) / 2 - 30, (y0 + y1) / 2 - 6), label, fill=(20, 110, 90))
            elif t == 'door':
                x0, y0 = T(o['x'], o['y'])
                d.rectangle([x0 - 2, y0 - 2, x0 + 2, y0 + 2], fill=(125, 90, 46))
            elif t == 'furniture':
                x0, y0 = T(o['x'], o['y'])
                x1, y1 = T(o['x'] + o.get('w', 1), o['y'] + o.get('h', 1))
                d.rectangle([x0, y0, x1, y1], outline=(80, 130, 180), width=2)
            elif t == 'dimension':
                d.line([T(o['x1'], o['y1']), T(o['x2'], o['y2'])], fill=(183, 149, 11), width=1)
        d.text((24, 24), p['name'], fill=(30, 30, 30))
        out = os.path.join(ILL, 'sample-plan-' + fn.replace('.json', '.png'))
        write_png(img, out)
        made += 1
    print(f'illustrations: {made} plan previews')


def main():
    random.seed(20261220)
    build_icons()
    build_materials_json()
    total = 0
    for i, (name, label, cat, usage) in enumerate(MATERIALS):
        outdir = os.path.join(TEX, name)
        os.makedirs(outdir, exist_ok=True)
        albedo, height, rough = make_pattern(name, ALBEDO, seed=1000 + i * 37)
        aux_h = height.resize((AUX, AUX), Image.BILINEAR)
        aux_r = rough.resize((AUX, AUX), Image.BILINEAR)
        normal = normal_from_height(height)
        write_png(albedo, os.path.join(outdir, 'albedo.png'))
        write_png(aux_h, os.path.join(outdir, 'bump.png'))
        write_png(aux_r, os.path.join(outdir, 'roughness.png'))
        write_png(normal, os.path.join(outdir, 'normal.png'))
        s = sum(os.path.getsize(os.path.join(outdir, f)) for f in ('albedo.png', 'bump.png', 'roughness.png', 'normal.png'))
        total += s
        print(f'{name:24s} {s / 1048576:6.2f} MB')
    build_sample_illustrations()
    print(f'texture library total: {total / 1048576:.1f} MB')


if __name__ == '__main__':
    main()
