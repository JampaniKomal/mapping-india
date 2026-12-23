"""Make the shared map of historical districts: data/regions/regions.txt -> data/regions/regions.topo.json

Each district is grown from its places over the terrain: every spot on the map belongs to the place
that is easiest to reach on foot. Steep ground is slow and a big river costs a crossing, so the edges
settle on ridges and rivers, the way old frontiers often did. No modern boundary is used anywhere.

  python scripts/regions/make.py              write the file (about a minute)
  python scripts/regions/make.py --preview    half the detail, and only out/regions-preview.png

It grows the districts a little out to sea; at the end it runs clip.mjs (Node), which cuts them to the
coastline. Needs numpy, scipy and Pillow, and a Natural Earth file (public domain) in the git-ignored
raw/ne/: SR_HR/SR_HR.tif (shaded relief). The coast and the rivers come from this repo.
"""
import json
import math
import subprocess
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage, sparse
from scipy.sparse.csgraph import dijkstra

ROOT = Path(__file__).resolve().parents[2]
PREVIEW = "--preview" in sys.argv
STEP = 30 if PREVIEW else 60  # cells per degree
WEST, EAST, SOUTH, NORTH = 56, 102, -2, 43
W, H = (EAST - WEST) * STEP, (NORTH - SOUTH) * STEP
KM = 111.32 / STEP  # north-south size of a cell

FLAT = None            # the relief's value on flat ground, measured below
HILL = 7.0             # how much slower the steepest ground is than a plain
SEA = 7.0              # crossing water, so islands join the nearest shore and gulfs stay apart
SEA_REACH_KM = 45      # districts run this far out to sea; clip.mjs cuts them to the coast
# what it costs to cross a river, in km of walking on a plain, by Natural Earth's scale rank
RIVER_KM = {1: 60, 2: 60, 3: 60, 4: 50, 5: 45, 6: 42, 7: 32, 8: 22, 9: 14}
BASE = 400.0           # head start shared by all places; "a=" districts get more or less than this


def slug(s):
    out = "".join(c if c.isalnum() else "-" for c in s.lower())
    while "--" in out:
        out = out.replace("--", "-")
    return out.strip("-")


def read_regions():
    groups, regions, group = [], [], None
    for n, line in enumerate((ROOT / "data/regions/regions.txt").read_text(encoding="utf8").splitlines(), 1):
        line = line.split("#")[0].strip()
        if not line:
            continue
        if line.startswith("=="):
            gid, name = [s.strip() for s in line[2:].split("|")]
            groups.append({"id": gid, "name": name})
            group = gid
            continue
        words = line.split()
        opts = {}
        while "=" in words[-1] and len(words[-1]) > 1:
            k, v = words.pop().split("=")
            if k.startswith("not-"):               # the frontier rule (docs/research/POLICY.md)
                opts.setdefault("not", {})[k[4:]] = int(v)
            else:
                opts[k] = int(v) if k == "empty" else float(v)
        nums = []
        while words:
            try:
                nums.insert(0, float(words[-1]))
            except ValueError:
                break
            words.pop()
        if len(nums) < 2 or len(nums) % 2:
            sys.exit(f"regions.txt line {n}: needs latitude and longitude pairs: {line}")
        rid = None
        if "=" in words:
            i = words.index("=")
            rid, words = words[i + 1], words[:i]
        name = " ".join(words)
        regions.append({"id": rid or slug(name), "name": name, "group": group, **opts,
                        "places": [(nums[i + 1], nums[i]) for i in range(0, len(nums), 2)]})
    ids = [r["id"] for r in regions] + [g["id"] for g in groups]
    twice = sorted({i for i in ids if ids.count(i) > 1})
    if twice:
        sys.exit(f"regions.txt: these ids are used twice: {', '.join(twice)}")
    return groups, regions


def cell(lon, lat):
    return int((NORTH - lat) * STEP), int((lon - WEST) * STEP)


def px(lon, lat):
    return (lon - WEST) * STEP, (NORTH - lat) * STEP


def rings_of(geom):
    polys = [geom["coordinates"]] if geom["type"] == "Polygon" else geom["coordinates"]
    return polys


def land_mask():
    img = Image.new("L", (W, H), 0)
    d = ImageDraw.Draw(img)
    for f in json.loads((ROOT / "data/basemap/land.geojson").read_text(encoding="utf8"))["features"]:
        for poly in rings_of(f["geometry"]):
            for k, ring in enumerate(poly):
                pts = [px(*p[:2]) for p in ring]
                if max(p[0] for p in pts) < 0 or min(p[0] for p in pts) > W:
                    continue
                d.polygon(pts, fill=0 if k else 1, outline=1 if not k else 0)
    return np.array(img, bool)


def river_cost():
    """km of extra walking for a step inside a river cell; two cells wide, so no path slips through"""
    out = np.zeros((H, W), np.float32)
    rivers = json.loads((ROOT / "site/basemap/rivers.json").read_text(encoding="utf8"))
    for rank in sorted(RIVER_KM, reverse=True):
        img = Image.new("L", (W, H), 0)
        d = ImageDraw.Draw(img)
        for f in rivers["features"]:
            if round(f["properties"]["scalerank"]) != rank:
                continue
            g = f["geometry"]
            for line in [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"]:
                d.line([px(*p[:2]) for p in line], fill=1, width=2)
        on = np.array(img, bool)
        out[on] = RIVER_KM[rank] / 2
    return out


def slowness(land):
    Image.MAX_IMAGE_PIXELS = None
    im = Image.open(ROOT / "raw/ne/SR_HR/SR_HR.tif")
    per = im.width / 360
    im = im.crop((round((WEST + 180) * per), round((90 - NORTH) * per), round((EAST + 180) * per), round((90 - SOUTH) * per)))
    shade = np.asarray(im.convert("L"), np.float32)
    flat = float(np.median(shade[(shade > 150)]))
    steep = np.abs(shade - flat) / flat
    steep = ndimage.gaussian_filter(ndimage.maximum_filter(steep, 3), 1.2)
    steep = np.asarray(Image.fromarray(steep).resize((W, H), Image.BILINEAR))
    slow = 1 + HILL * np.clip(steep / 0.42, 0, 1)
    slow[~land] = SEA
    return slow.astype(np.float32)


class Grid:
    """The walking network: one node per cell near land, joined to its eight neighbours."""

    def __init__(self, land, slow, river):
        near = ndimage.distance_transform_edt(~land) * KM <= SEA_REACH_KM
        self.near = near
        self.node = np.full((H, W), -1, np.int64)
        self.node[near] = np.arange(near.sum())
        self.n = int(near.sum())
        lat = NORTH - (np.arange(H) + 0.5) / STEP
        dx = KM * np.cos(np.radians(lat))[:, None]
        rows, cols, vals = [], [], []
        for dr, dc in ((0, 1), (1, 0), (1, 1), (1, -1)):
            a = (slice(0, H - dr), slice(max(0, -dc), W - max(0, dc)))
            b = (slice(dr, H), slice(max(0, dc), W + min(0, dc)))
            ok = near[a] & near[b]
            length = np.sqrt((dr * KM) ** 2 + (dc * np.broadcast_to(dx, (H, W))[a]) ** 2)
            cost = length * (slow[a] + slow[b]) / 2 + (river[a] + river[b]) / 2
            rows.append(self.node[a][ok])
            cols.append(self.node[b][ok])
            vals.append(cost[ok])
        self.rows, self.cols, self.vals = (np.concatenate(v) for v in (rows, cols, vals))
        self.area = np.broadcast_to(KM * dx, (H, W))

    def grow(self, regions):
        """Which region each cell belongs to: the one whose place is easiest to reach."""
        rows, cols, vals, owner = [self.rows], [self.cols], [self.vals], []
        for i, r in enumerate(regions):
            if "r" in r:
                continue
            for lon, lat in r["places"]:
                y, x = cell(lon, lat)
                if self.node[y, x] < 0:
                    sys.exit(f"{r['id']}: {lat} {lon} is far out at sea on this map's coastline")
                rows.append([self.n + len(owner)])
                cols.append([self.node[y, x]])
                vals.append([BASE - r.get("lead", 0.0)])
                owner.append(i)
        total = self.n + len(owner)
        g = sparse.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), (total, total))
        _, _, src = dijkstra(g, directed=False, indices=np.arange(self.n, total), min_only=True, return_predecessors=True)
        src = src[: self.n]
        lab = np.full((H, W), -1, np.int32)
        own = np.array(owner, np.int32)
        lab[self.near] = np.where(src >= 0, own[np.maximum(src - self.n, 0)], -1)
        return lab


def enclaves(regions):
    """The cells of the districts with "r=", and -1 everywhere else."""
    inside = np.full((H, W), -1, np.int32)
    yy, xx = np.mgrid[0:H, 0:W]
    for i, r in enumerate(regions):
        if "r" in r:
            for lon, lat in r["places"]:
                x, y = px(lon, lat)
                inside[np.hypot((yy + 0.5 - y) * KM, (xx + 0.5 - x) * KM * math.cos(math.radians(lat))) <= r["r"]] = i
    return inside


def fit_areas(grid, regions, land, rounds):
    """Move the edges of districts with a known area (a=) until they have about that area. A small one
    never shrinks so far that a neighbour takes its own town: `floor` holds the least head start it needs.
    Each district finds its own step: in the hills an edge moves little for the same push, so `push` grows
    while the edge is slow to follow and halves when it goes too far. The last steps are half as big for those
    that are nearly right, so that neighbours moving at the same time come to rest. The round that fits best is kept.
    The land of an enclave does not count for the district around it."""
    land = land & (enclaves(regions) < 0)
    want = [i for i, r in enumerate(regions) if "a" in r]
    floor = {i: -BASE * 0.9 for i in want}
    push, last = dict.fromkeys(want, 1.3), {}
    best = (math.inf, None)
    for k in range(rounds):
        lab = grid.grow(regions)
        area = np.bincount(lab[land & (lab >= 0)], grid.area[land & (lab >= 0)], len(regions))
        off = [abs(area[i] / regions[i]["a"] - 1) for i in want]
        lost = [i for i in want if any(lab[cell(*p)] != i for p in regions[i]["places"])]
        print(f"  areas, round {k + 1}: typical miss {100 * np.median(off):.0f}%, worst {100 * max(off):.0f}%")
        score = sum(math.log(max(area[i], 1) / regions[i]["a"]) ** 2 for i in want)
        if not lost and score < best[0]:
            best = (score, lab)
        if k == rounds - 1 and not lost or k > rounds + 5:
            break
        for i in want:
            r = regions[i]
            lead = r.get("lead", 0.0)
            if i in lost:
                floor[i] = lead + 2
                r["lead"] = floor[i]
            elif k < rounds - 1:
                miss = math.sqrt(r["a"] / math.pi) - math.sqrt(max(area[i], 1) / math.pi)
                if i in last and miss * last[i] < 0:
                    push[i] = max(0.5, push[i] / 2)
                elif i in last and abs(miss) > 0.6 * abs(last[i]):
                    push[i] = min(4.0, push[i] * 1.6)
                last[i] = miss
                near = abs(area[i] / r["a"] - 1) < 0.2
                step = push[i] * miss * (0.5 if near and k >= rounds - 5 else 1)
                r["lead"] = float(np.clip(lead + step, floor[i], BASE * 0.9))
    return lab if best[1] is None else best[1]


def tidy(lab, regions):
    """Smooth single-cell noise away, stamp the towns and the enclaves, then drop stray specks."""
    n, raw = len(regions), lab
    for _ in range(2):
        best, votes = lab.copy(), np.zeros(lab.shape, np.int8)
        nb = [np.roll(np.roll(lab, dy, 0), dx, 1) for dy in (-1, 0, 1) for dx in (-1, 0, 1)]
        for a in nb:
            c = sum((a == b).astype(np.int8) for b in nb)
            up = c > votes
            best[up], votes[up] = a[up], c[up]
        lab = np.where((lab >= 0) & (best >= 0), best, lab)
    # a town never lies outside its own land: it keeps the cells right around it
    for i, r in enumerate(regions):
        for lon, lat in r["places"]:
            y, x = cell(lon, lat)
            spot = lab[y - 1 : y + 2, x - 1 : x + 2]
            if raw[y, x] == i:
                spot[spot >= 0] = i
    inside = enclaves(regions)
    lab = np.where((inside >= 0) & (lab >= 0), inside, lab)
    # specks: any piece of a district that is small and not its largest goes to its neighbours. An enclave can
    # cut such a scrap off the district around it. The enclaves themselves stay as they are.
    lost = np.zeros(lab.shape, bool)
    for i, box in enumerate(ndimage.find_objects(lab + 1, n)):
        if box is None or "r" in regions[i]:
            continue
        part, k = ndimage.label(lab[box] == i)
        if k > 1:
            size = np.bincount(part.ravel())[1:]
            for j, s in enumerate(size, 1):
                if s < size.max() and s * KM * KM < 260:
                    lost[box] |= part == j
    if lost.any():
        idx = ndimage.distance_transform_edt(lost | (lab < 0) | (inside >= 0), return_distances=False, return_indices=True)
        lab = np.where(lost, lab[idx[0], idx[1]], lab)
    return lab


# --- from cells to shared edges ------------------------------------------------------------------

def trace(lab):
    """Follow the lines between cells. Returns arcs [(left, right, [(x, y), ...])] between junctions."""
    L = np.full((H + 2, W + 2), -1, np.int32)
    L[1:-1, 1:-1] = lab
    out = {}  # corner -> {direction: (left, right)}; corners are (y, x) in padded cells

    def add(p, q, left, right):
        out.setdefault(p, {})[q] = (left, right)
        out.setdefault(q, {})[p] = (right, left)

    ys, xs = np.nonzero(L[:, :-1] != L[:, 1:])      # an upright edge between columns x and x+1
    for y, x in zip(ys.tolist(), xs.tolist()):
        add((y, x + 1), (y + 1, x + 1), int(L[y, x + 1]), int(L[y, x]))   # going down: right cell is on the left hand
    ys, xs = np.nonzero(L[:-1, :] != L[1:, :])
    for y, x in zip(ys.tolist(), xs.tolist()):
        add((y + 1, x), (y + 1, x + 1), int(L[y, x]), int(L[y + 1, x]))   # going right: upper cell is on the left hand
    nodes = {p for p, nb in out.items() if len(nb) != 2}
    arcs, seen = [], set()

    def walk(p, q):
        left, right = out[p][q]
        line = [p, q]
        seen.add((p, q))
        seen.add((q, p))
        while line[-1] not in nodes and line[-1] != line[0]:
            a, b = line[-2], line[-1]
            c = next(k for k in out[b] if k != a)
            seen.add((b, c))
            seen.add((c, b))
            line.append(c)
        arcs.append((left, right, [(x - 1.0, y - 1.0) for y, x in line]))

    for p in nodes:
        for q in out[p]:
            if (p, q) not in seen:
                walk(p, q)
    for p in out:                                    # closed loops without a junction (islands, enclaves)
        for q in out[p]:
            if (p, q) not in seen:
                walk(p, q)
    return arcs


def smooth(line, closed):
    """Turn the staircase into a flowing line; the ends stay put, because other edges meet there."""
    p = np.array(line, float)
    if len(p) < 4:
        return p
    mid = (p[1:] + p[:-1]) / 2
    p = np.vstack([mid, mid[:1]]) if closed else np.vstack([p[:1], mid, p[-1:]])
    s = 1.7 * STEP / 60
    reach = max(2, int(3 * s))
    k = np.exp(-0.5 * (np.arange(-reach, reach + 1) / s) ** 2)
    k /= k.sum()
    if closed:
        q = p[:-1]
        if len(q) <= 2 * reach:
            return p
        pad = np.vstack([q[-reach:], q, q[:reach]])
        q = np.stack([np.convolve(pad[:, i], k, "valid") for i in (0, 1)], 1)
        return np.vstack([q, q[:1]])
    # mirror through the ends, which keeps them where they are
    n = min(reach, len(p) - 1)
    head, tail = 2 * p[0] - p[n:0:-1], 2 * p[-1] - p[-2:-n - 2:-1]
    pad = np.vstack([head, p, tail])
    if n < reach:
        return p
    q = np.stack([np.convolve(pad[:, i], k, "valid") for i in (0, 1)], 1)
    q[0], q[-1] = p[0], p[-1]
    return q


def simplify(p, tol):
    """Douglas-Peucker, tolerance in cells."""
    keep = np.zeros(len(p), bool)
    keep[0] = keep[-1] = True
    stack = [(0, len(p) - 1)]
    if np.allclose(p[0], p[-1]) and len(p) > 3:       # a loop: split it at its farthest point
        far = int(np.argmax(np.hypot(*(p - p[0]).T)))
        keep[far] = True
        stack = [(0, far), (far, len(p) - 1)]
    while stack:
        a, b = stack.pop()
        if b - a < 2:
            continue
        ab, ap = p[b] - p[a], p[a + 1:b] - p[a]
        L2 = float(ab @ ab)
        t = np.clip(ap @ ab / L2, 0, 1) if L2 else np.zeros(len(ap))
        d = np.hypot(*(ap - t[:, None] * ab).T)
        i = int(np.argmax(d))
        if d[i] > tol:
            m = a + 1 + i
            keep[m] = True
            stack += [(a, m), (m, b)]
    return p[keep]


def assemble(arcs, n):
    """Rings of each district as lists of arc numbers (TopoJSON: ~i is arc i backwards)."""
    parts = [[] for _ in range(n)]
    for k, (left, right, _) in enumerate(arcs):
        if left >= 0:
            parts[left].append(k)
        if right >= 0:
            parts[right].append(~k)
    ends = lambda k: (arcs[k][2][0], arcs[k][2][-1]) if k >= 0 else (arcs[~k][2][-1], arcs[~k][2][0])
    step = lambda k: arcs[k][2][:2] if k >= 0 else arcs[~k][2][:-3:-1]           # its first two corners
    last = lambda k: arcs[k][2][-2:] if k >= 0 else arcs[~k][2][1::-1]           # its last two corners
    out = []
    for ks in parts:
        start = {}
        for k in ks:
            start.setdefault(ends(k)[0], []).append(k)
        rings, left = [], set(ks)
        while left:
            k = min(left)
            ring = [k]
            left.discard(k)
            first = ends(k)[0]
            while ends(ring[-1])[1] != first:
                here = ends(ring[-1])[1]
                nxt = [c for c in start[here] if c in left]
                if len(nxt) > 1:                       # two corners touch: turn left, to stay in this piece
                    (ax, ay), (bx, by) = last(ring[-1])
                    def turn(c):
                        (cx, cy), (ex, ey) = step(c)
                        return (bx - ax) * (ey - cy) - (by - ay) * (ex - cx)
                    nxt.sort(key=turn)
                ring.append(nxt[0])
                left.discard(nxt[0])
            rings.append(ring)
        out.append(rings)
    return out


def ring_points(ring, lines):
    pts = []
    for k in ring:
        p = lines[k] if k >= 0 else lines[~k][::-1]
        pts += p if not pts else p[1:]
    return pts


def signed_area(pts):
    a = np.array(pts, float)
    return 0.5 * float(np.sum(a[:-1, 0] * a[1:, 1] - a[1:, 0] * a[:-1, 1]))


def inside(pt, pts):
    x, y = pt
    hit = False
    for (x1, y1), (x2, y2) in zip(pts, pts[1:]):
        if (y1 > y) != (y2 > y) and x < (x2 - x1) * (y - y1) / (y2 - y1) + x1:
            hit = not hit
    return hit


def polygons(rings, lines):
    """Sort a district's rings into pieces: outer rings, each with the holes that lie in it."""
    info = [(r, ring_points(r, lines)) for r in rings]
    info = [(r, p, signed_area(p)) for r, p in info if len(p) > 3]
    outer = [[r, p, abs(a), []] for r, p, a in info if a > 0]
    for r, p, a in info:
        if a <= 0:
            home = [o for o in outer if o[2] > abs(a) and inside(p[0], o[1]) or o[2] > abs(a) and inside(p[len(p) // 2], o[1])]
            if home:
                min(home, key=lambda o: o[2])[3].append(r)
    return [[o[0], *o[3]] for o in sorted(outer, key=lambda o: -o[2])]


def preview(lab, regions, groups, land, river, path, box=(60, 98, 5, 38), scale=1.0):
    rng = np.random.default_rng(4)
    gi = {g["id"]: i for i, g in enumerate(groups)}
    gcol = rng.integers(120, 235, (len(groups), 3))
    col = np.array([np.clip(gcol[gi[r["group"]]] + rng.integers(-16, 17, 3), 0, 255) for r in regions])
    img = np.where((land & (lab >= 0))[..., None], col[np.maximum(lab, 0)], np.array([205, 222, 228])).astype(np.uint8)
    edge = np.zeros(lab.shape, bool)
    edge[:-1] |= lab[:-1] != lab[1:]
    edge[:, :-1] |= lab[:, :-1] != lab[:, 1:]
    img[edge & land] = (70, 60, 55)
    img[(river >= 14) & land & ~edge] = (120, 165, 205)
    im = Image.fromarray(img)
    x0, y0 = px(box[0], box[3])
    x1, y1 = px(box[1], box[2])
    im = im.crop((int(x0), int(y0), int(x1), int(y1)))
    im = im.resize((int(im.width * scale), int(im.height * scale)), Image.NEAREST if scale > 1 else Image.LANCZOS)
    d = ImageDraw.Draw(im)
    for r in regions:
        for k, (lon, lat) in enumerate(r["places"]):
            x, y = px(lon, lat)
            x, y = (x - int(x0)) * scale, (y - int(y0)) * scale
            d.ellipse((x - 2, y - 2, x + 2, y + 2), fill=(150, 20, 20))
            if scale >= 1.5 and not k:
                d.text((x + 3, y - 5), r["name"], fill=(0, 0, 0))
    im.save(path)


def main():
    t0 = time.time()
    groups, regions = read_regions()
    print(f"{len(regions)} districts in {len(groups)} regions")
    land = land_mask()
    river = river_cost()
    slow = slowness(land)
    grid = Grid(land, slow, river)
    print(f"  terrain ready, {grid.n:,} cells, {time.time() - t0:.0f} s")
    lab = fit_areas(grid, regions, land, 4 if PREVIEW else 20)
    lab = tidy(lab, regions)
    print(f"  districts grown, {time.time() - t0:.0f} s")
    (ROOT / "out").mkdir(exist_ok=True)
    np.savez_compressed(ROOT / "out/regions-cells.npz", lab=lab, land=land, river=river, ids=np.array([r["id"] for r in regions]))
    preview(lab, regions, groups, land, river, ROOT / "out/regions-preview.png", scale=1.0 if PREVIEW else 0.6)
    empty = [r["id"] for i, r in enumerate(regions) if not (lab == i).any()]
    if empty:
        sys.exit(f"no land left for: {', '.join(empty)}")
    if PREVIEW:
        return
    arcs = trace(lab)
    lines = []
    for left, right, line in arcs:
        p = simplify(smooth(line, line[0] == line[-1]), 0.45)
        lines.append([[round(WEST + x / STEP, 4), round(NORTH - y / STEP, 4)] for x, y in p.tolist()])
    rings = assemble(arcs, len(regions))
    # rounding can fold a tiny edge onto itself: drop repeated points
    lines = [[p for i, p in enumerate(l) if i in (0, len(l) - 1) or p != l[i - 1]] for l in lines]
    geoms = []
    for i, r in enumerate(regions):
        rules = {k: r[k] for k in ("empty", "not") if k in r}
        geoms.append({"type": "MultiPolygon", "arcs": polygons(rings[i], lines), "id": r["id"],
                      "properties": {"name": r["name"], "group": r["group"], **rules}})
    uncut = ROOT / "out/regions-uncut.topo.json"
    uncut.write_text(json.dumps({"type": "Topology", "groups": {g["id"]: g["name"] for g in groups}, "arcs": lines,
                                 "objects": {"regions": {"type": "GeometryCollection", "geometries": geoms}}}), encoding="utf8")
    subprocess.run(["node", str(ROOT / "scripts/regions/clip.mjs"), str(uncut)], check=True)
    print(f"  done, {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
