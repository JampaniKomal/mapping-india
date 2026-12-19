# Spike 4 (PLAN 1.3): border cleanup, done 17 Dec 2026

**8 of 8 checks pass on all 37 slices of e0** (`REPORT.md`, `results.json`). The summary for the
plan is in `docs/research/STACK_NOTES.md` §6, Spike 4. These notes keep the details and the
reasons.

Run it with `node spikes/cleanup/run.mjs` (about 80 s for all 37 slices), or try one slice with
`node spikes/cleanup/run.mjs --only 615` (about 4 s). `REPORT.md` and `results.json` only come
from a full run; a trial run overwrites them with one slice, so run the full one again after a
trial. Pictures go to `out/` (git-ignored): one SVG per slice, and the GeoJSON behind it.

## What the cleanup does, per slice

1. **Clip to land**, after adding a point every 5 km along each drawn border
   (`-densify interval=5km rhumb`; rhumb lines are straight on the web map, so no shape changes).
2. **List the overlaps** with mapshaper `-mosaic`.
3. **mapshaper `-sort` + `-clean overlap-rule=max-id gap-width=10km close-outer-gaps`.**
   - The last feature wins an overlap, so `-sort` by our priority rule decides the winner:
     reviewed beats draft, then higher confidence, then the smaller state.
   - Gaps narrower than 10 km between states are filled; the neighbour with the longest shared
     edge gets the whole gap.
4. **Our own crack fill**, for the thin cracks mapshaper leaves (below).
5. **The checks:** no overlaps left (turf), no cracks left, no state lost, and every change to every
   state's area explained by a line in the report.

## Why mapshaper alone leaves thin cracks

On 610–624, mapshaper left 15 thin pieces (561 km²). Two kinds:

- **Thin arms of wide unclaimed land.** The e0 drafts leave two big holes in the south (58,811 and
  32,934 km² in 610–624), land no drafted state covers. Where two states' borders spread apart
  slowly, the hole ends in a long thin wedge.
  - mapshaper's gap fill measures a whole gap: the hole is wide, so none of it is filled.
  - `close-outer-gaps` only looks at borders with no gap on the other side
    (`getOutsideFacingArcFlags`, about line 27397 of `node_modules/mapshaper/mapshaper.js`). An
    enclosed hole counts as a gap, so it never looks there.
  - So neither pass can close them. That is mapshaper's design, not a wrong setting.
- **Corners.** Where two borders meet at an angle, unclaimed land on the other side has a sharp
  tip. `close-outer-gaps` only starts a seam at two points that are each other's nearest
  (`findMouthSeeds`, about line 28009), which needs borders running nearly side by side, so it
  rightly leaves corners alone.

Densifying helps `close-outer-gaps` find points to pair, but only up to a point: 5 km spacing took
610–624 from 1,093 to 561 km² of thin pieces; 2.5 km gave 559 and 1 km gave 558.

## Finding thin gaps exactly

A thin gap is land no state covers that a **closing** fills: grow the covered land by 5 km, shrink
it back by 5 km, and keep what was added, on land.

- **`turf.buffer` is not exact enough for this.** The JSTS inside it simplifies the outline by 1%
  of the distance first (up to 50 m at 5 km), and every call picks its own projection centre. A
  grow-and-shrink came back up to ~100 m off, which made false slivers 20–200 m wide and up to
  200+ km long.
- **So `run.mjs` calls JSTS directly**, in one fixed plane for every slice: azimuthal equidistant
  centred on 80° E, 22° N, in km. Distances from the centre are true; at the far corners of the
  map they are up to about 2% off.
  - `@turf/jsts` exports only `BufferOp`, `GeoJSONReader` and `GeoJSONWriter`. The simplification
    is turned off through an internal, `new BufferOp(g)._bufParams.setSimplifyFactor(0)`, which
    works on 2.7.2. `run.mjs` stops with an error if that internal is ever missing.
  - Even then, JSTS merges offset points closer than about 5 m, so a long border comes back a few
    metres off, as hairs. They are thin but long, and they made two clean corners measure 21 and
    24 km long. Taking away the covered land grown by **5 m** removes them; gaps narrower than
    10 m are not seen.
- **Boolean operations go to mapshaper, not turf.** Clipping the candidates to land took 12–50 s
  per slice with turf (polyclip-ts); mapshaper's `-erase` and `-clip` did it in 0.1–0.3 s with the
  same result (12 pieces, 541.6 km² in one test).
- **mapshaper gotchas:** it writes a GeometryCollection when features have no attributes (pass
  `geojson-type=FeatureCollection`), and it guesses degrees from the size of the numbers (give it
  plane coordinates in metres, not km).

## Cracks and corners

Each thin piece of at least 1 km² is one of two kinds:

- **A crack is at least 20 km long** (twice the gap width), measured between its two farthest
  points (on its convex hull).
- **A corner is shorter.** Where two borders meet at an angle θ, the closing fills the tip of the
  unclaimed land up to 5 km × cot(θ/2) from the point. So 20 km means θ ≤ about 28°.
  - Corners are the shape of the unclaimed land, not drawing noise, so they are left as they are.
  - The report counts them per slice: summed over the slices, 308 pieces, 3,774 km².
  - The borderline case in 610–624 is a 29.5° corner between Chera and Pandya (61 km², 19 km
    long). It is left open.

## The crack fill

- Each crack is grown by 10 m (twice the margin), so that it reaches the true borders. It is then
  cut back to the closed outline, so it does not also grow into the unclaimed land at its mouth.
  The first version skipped that cut, and its fills left a sliver ~85 m wide round each new tip.
- **A crack is split between the states along it: each point goes to the nearest one,** so they
  meet halfway across. A crack along one state only goes to it whole.
  - How: points every 100 m along each state's strip (its land within 0.2 km of the crack),
    their Voronoi cells (`turf.voronoi`, with repeated points removed first), merged per state
    (mapshaper `-dissolve`) and cut to the crack.
  - Why not the longest shared edge, as mapshaper does: every crack in e0 is a wedge with the same
    edge length on both sides (Chola 57 km and Pallava 57 km; Western Ganga 61 and Kalabhra 61;
    and so on), so that rule would be a coin toss. The split also moves no border by more than
    half the crack's width (at most 5 km).
- The fill's area goes into each state's gain, so "the report explains every change" still holds.
- **The check after the fill is cut to the closing from before it.** With exact circles a second
  closing reaches no further than the first (the filled land lies inside the first, and closing
  twice changes nothing). JSTS draws the 5 km rounding as straight 11.25° steps, up to ~24 m inside
  the circle, and at the tip of a narrow wedge (half-angle α) the second closing reaches about
  24 m ÷ sin α further. Uncut, that showed as two false corners round the mouths of filled cracks:
  thin crescents up to 112 and 183 m wide (1.26 and 1.97 km²). They lie wholly outside the first
  closing and touch only our fill, 3.6–4.9 km from any drawn border.

e0 has **6 distinct cracks** (55 slice-pieces, 9,245 km² summed over slices). The biggest are
444 km² between Chola and Pallava (275–300) and 266 km² between Western Ganga and Kalabhra
(350–575).

## Left for later

- **For the data, not the cleanup:**
  - the wide unclaimed land (Duet's e0 audit lists 12 states to add);
  - overlaps over 1,500 km², which the report lists for a person to redraw.
- **For step 2.2 (the real build):**
  - declare `@turf/jsts` as a dependency (it comes with `@turf/turf` today);
  - move the remaining turf unions and intersections to mapshaper if the crack fill gets slow (it
    is ~0.5 s per slice now, most of it turf on big state outlines);
  - tests: the two-squares overlap rule, a wedge split down the middle, a corner left alone.
- mapshaper's own gap fill still gives a whole enclosed gap to one state. That is fine for the
  thin slivers it fills today. A wide one might deserve the same split.

Tools used for close-ups, kept outside the repo (quick to rewrite):
- a small Python (Pillow) renderer that draws one place at a set zoom: land, the drawn borders,
  the result with its points, our fills, corners and cracks, read from `out/<years>*.json`;
- a turf script that says whether a crack belongs to an enclosed hole.

## Correction (19 Dec 2026)

This spike clipped every border to land in one mapshaper call. mapshaper's `-clip` goes wrong when shapes in one call overlap: Anuradhapura, which Kalabhra overlaps by 39 km², kept 225 of its 66,566 km² (most of Sri Lanka was gone), and REPORT.md reflects that. The real build (`scripts/lib/cleanup.mjs`, PLAN 2.3) clips each border on its own and checks the result against a turf clip.
