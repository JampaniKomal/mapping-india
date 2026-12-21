"""Bake Natural Earth shaded relief (public domain) into transparent WebP map tiles.

    python scripts/basemap/relief_tiles.py raw/ne/SR_HR/SR_HR.tif site/basemap/relief [--zooms 3-6]

SR_HR is a 21600 x 10800 grey image (1 arc-minute, plate carree). Flat ground and the sea
are both value 206; darker is shadow, lighter is a sunlit slope. Each tile pixel becomes
  shadow    -> dark brown with alpha growing as the value drops below 206,
  highlight -> cream with alpha growing as the value rises above 206,
  flat/sea  -> fully transparent,
so one tile set lies on top of any land colour and any state colour.

Tiles are standard XYZ web-mercator, OUT_DIR/{z}/{x}/{y}.webp. The deepest zoom is
sampled from the source (bilinear); each lower zoom is the 2x2 average of its children.
Every tile in the region is written, even fully transparent ones (a few dozen bytes each),
so the site never asks for a missing tile and gets a 404.
"""
import argparse
import math
import os
import sys

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None

FLAT = 206.0
# Region covered: the land layer's box (scripts/prepare-land.mjs), so the shading reaches as far as
# the land does on wide screens and in the share previews (widened from 50-105 E, 2 S-45 N on 21 Dec 2026).
WEST, EAST, SOUTH, NORTH = 25.0, 145.0, -15.0, 55.0
SHADOW_RGB = (58, 45, 32)
LIGHT_RGB = (255, 250, 236)
SHADOW_MAX_ALPHA = 0.92  # alpha at the darkest value (0)
LIGHT_MAX_ALPHA = 0.62   # alpha at the brightest value (255)
GAMMA = 0.55             # < 1 lifts gentle slopes (bold mountains, chosen 21 Dec 2026)


def lonlat_to_tile(lon, lat, z):
    n = 2 ** z
    x = (lon + 180.0) / 360.0 * n
    lat_r = math.radians(lat)
    y = (1.0 - math.asinh(math.tan(lat_r)) / math.pi) / 2.0 * n
    return x, y


def tile_range(z):
    x0, y0 = lonlat_to_tile(WEST, NORTH, z)
    x1, y1 = lonlat_to_tile(EAST, SOUTH, z)
    return range(int(x0), int(math.ceil(x1))), range(int(y0), int(math.ceil(y1)))


def load_source(path):
    a = np.asarray(Image.open(path), dtype=np.float32)
    h, w = a.shape
    # georeference from SR_HR.tfw: pixel centres start at (-179.99167, 89.99167), step 1/60 deg
    step = 360.0 / w
    lon0 = -180.0 + step / 2
    lat0 = 90.0 - step / 2
    return a, lon0, lat0, step


def sample_tile(src, z, x, y, size=256):
    a, lon0, lat0, step = src
    n = 2 ** z
    px = (np.arange(size) + 0.5) / size
    lon = (x + px) / n * 360.0 - 180.0
    merc = math.pi * (1 - 2 * (y + px) / n)
    lat = np.degrees(np.arctan(np.sinh(merc)))
    fc = (lon - lon0) / step            # fractional column for each output column
    fr = (lat0 - lat) / step            # fractional row for each output row
    c0 = np.clip(np.floor(fc).astype(int), 0, a.shape[1] - 2)
    r0 = np.clip(np.floor(fr).astype(int), 0, a.shape[0] - 2)
    tc = (fc - c0)[None, :]
    tr = (fr - r0)[:, None]
    R, C = np.meshgrid(r0, c0, indexing="ij")
    v00, v01 = a[R, C], a[R, C + 1]
    v10, v11 = a[R + 1, C], a[R + 1, C + 1]
    return (v00 * (1 - tc) + v01 * tc) * (1 - tr) + (v10 * (1 - tc) + v11 * tc) * tr


def to_rgba(g):
    d = g - FLAT
    shadow = np.clip(-d / FLAT, 0, 1) ** GAMMA * SHADOW_MAX_ALPHA
    light = np.clip(d / (255 - FLAT), 0, 1) ** GAMMA * LIGHT_MAX_ALPHA
    out = np.zeros(g.shape + (4,), dtype=np.float32)
    is_shadow = d < 0
    for i in range(3):
        out[..., i] = np.where(is_shadow, SHADOW_RGB[i], LIGHT_RGB[i])
    out[..., 3] = np.where(is_shadow, shadow, light) * 255
    return np.round(out).astype(np.uint8)


def save(g, out_dir, z, x, y, levels):
    rgba = to_rgba(g)
    # The colour is constant on each side of "flat", so the alpha channel carries all the
    # detail. Rounding alpha to a few levels and saving lossless is ~60% smaller than lossy
    # WebP at quality 75, with no compression smudges (measured 16 Dec 2026).
    step = 256 / levels
    rgba[..., 3] = np.clip(np.round(rgba[..., 3] / step) * step, 0, 255).astype(np.uint8)
    path = os.path.join(out_dir, str(z), str(x), f"{y}.webp")
    os.makedirs(os.path.dirname(path), exist_ok=True)
    Image.fromarray(rgba, "RGBA").save(path, "WEBP", lossless=True, method=6)
    return os.path.getsize(path)


def main():
    global SHADOW_MAX_ALPHA, LIGHT_MAX_ALPHA, GAMMA
    ap = argparse.ArgumentParser()
    ap.add_argument("source")
    ap.add_argument("out_dir")
    ap.add_argument("--zooms", default="3-6")
    ap.add_argument("--alpha-levels", type=int, default=32)
    # how strong the shading is: the darkest shadow's and the brightest light's alpha, and the curve
    ap.add_argument("--shadow", type=float, default=SHADOW_MAX_ALPHA)
    ap.add_argument("--light", type=float, default=LIGHT_MAX_ALPHA)
    ap.add_argument("--gamma", type=float, default=GAMMA)
    args = ap.parse_args()
    SHADOW_MAX_ALPHA, LIGHT_MAX_ALPHA, GAMMA = args.shadow, args.light, args.gamma
    zmin, zmax = (int(v) for v in args.zooms.split("-"))

    src = load_source(args.source)
    stats = {}
    level = {}
    xs, ys = tile_range(zmax)
    for x in xs:
        for y in ys:
            level[(x, y)] = sample_tile(src, zmax, x, y)
    for z in range(zmax, zmin - 1, -1):
        if z < zmax:  # build from children: 2x2 mosaic, then average each 2x2 block of pixels
            child, level = level, {}
            xs, ys = tile_range(z)
            for x in xs:
                for y in ys:
                    m = np.full((512, 512), FLAT, dtype=np.float32)
                    for dx in (0, 1):
                        for dy in (0, 1):
                            c = child.get((2 * x + dx, 2 * y + dy))
                            if c is not None:
                                m[dy * 256:(dy + 1) * 256, dx * 256:(dx + 1) * 256] = c
                    level[(x, y)] = m.reshape(256, 2, 256, 2).mean(axis=(1, 3))
        written = [save(g, args.out_dir, z, x, y, args.alpha_levels) for (x, y), g in level.items()]
        stats[z] = (len(written), sum(written))
        print(f"z{z}: {len(written)} tiles, {sum(written) / 1024:.0f} KB", file=sys.stderr)
    total = sum(b for _, b in stats.values())
    print(f"total: {sum(n for n, _ in stats.values())} tiles, {total / 1024 / 1024:.2f} MB", file=sys.stderr)


if __name__ == "__main__":
    main()
