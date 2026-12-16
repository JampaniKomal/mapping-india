# Spike 4 (PLAN 1.3): where it stands, 16 Dec 2026 (evening)

In progress. `run.mjs` and these notes were committed half-done in `6a5dd5f`. Since then,
`run.mjs` also saves `out/<years>.before.json` and `out/<years>.cracks.json` and draws the
open cracks in magenta in the SVG (not committed yet).

`run.mjs` works end to end. Try it on one slice first:
`node spikes/cleanup/run.mjs --only 615` (about 15 s). The full run of 37 slices
takes several minutes, because the turf crack check is slow. `REPORT.md` and `results.json`
only come from a full run; trial runs overwrite them with one slice, so delete them after a trial.

## Found so far

- **The overlap rule works.** mapshaper's `overlap-rule=max-id` gives each overlap to the
  feature that comes last, so `-sort` controls the winner. This was tested with two squares,
  in both input orders.
  - Chalukya × Vishnukundina, 610–624, 14,198 km²: goes 100% to Chalukya (medium confidence
    beats low).
  - No overlap is left (turf check). Every change is explained. No state vanishes.
- **Gap width units:** `gap-width=10km` really is 10 km. mapshaper measures a gap's width as
  2 × area ÷ perimeter.
- **The e0 drafts mostly don't meet.** Uncovered land in cracks:
  - narrower than 10 km: 500–1,400 km² per slice;
  - narrower than 50 km: up to 25,000 km².

  Only the thin ones should be filled automatically. Wider ones are drawing work for a
  person (or Duet's e0 audit).
- **Densify helps a little, then stops helping.** `close-outer-gaps` needs points on both
  borders within the gap width, and the drafts have a point every 100+ km inland. With
  `-densify interval=5km rhumb` (the default now; it changes no shape), slice 610–624 goes
  from 1,093 to 561 km² of thin cracks. A closer spacing changes almost nothing: 2.5 km gives
  559, and 1 km gives 558. A 15 km gap width leaves the same 15 pieces, 1,210 km²; a wider
  gap just counts more land.

## Why the last 561 km² stay open (610–624, 15 pieces)

- **10 pieces (479 km²) are thin arms of two big enclosed holes.** The holes are 58,811 km²
  (between Chalukya, Western Ganga, Pallava and Vishnukundina) and 32,934 km² (between Chera,
  Western Ganga, Pallava and Pandya). They are land the e0 drafts give to no state. That is
  fine for now: small states like the Renadu Cholas are not drafted yet.
  - mapshaper's gap fill fills a whole gap or nothing. It measures the whole hole, which is
    wide, so the hole's thin arms stay.
  - `close-outer-gaps` only looks at borders with no gap tile on the other side
    (`getOutsideFacingArcFlags`, about line 27397 of `node_modules/mapshaper/mapshaper.js`).
    An enclosed hole is a tile, so it never looks there.
  - So neither pass handles a thin arm of a wide enclosed gap. That is mapshaper's design,
    not a setting we got wrong.
  - Example: 143 km² at 76.0, 12.0. The Chera and Western Ganga borders meet, then spread
    apart very slowly for about 25 km before the strip is 10 km wide. It looks like a
    drawing error.
- **5 pieces open to the outside.**
  - The two biggest are corners where two borders meet at 45–60°, not cracks: 37 km² at
    74.0, 21.5 (Chalukya, Maitraka) and 33 km² at 79.6, 18.4 (Chalukya, Vishnukundina).
    mapshaper only starts a seam at a pair of points that are each other's nearest
    (`findMouthSeeds`, about line 28009). That only happens where the two borders run nearly
    side by side, so it rightly leaves corners alone.
  - The rest are 1–6 km² bits. Two of them are notches in one state's outline (Pushyabhuti
    at 80.6, 29.0; Kamarupa at 92.5, 27.1). `close-outer-gaps` never closes those, because it
    needs two different states.
- **Our check over-counts in two ways.**
  - The "closing" (grow the covered land by 5 km, shrink it back) fills every sharp corner
    of unclaimed land. So it counts corners as if they were cracks.
  - `turf.buffer` is not exact. The JSTS it uses simplifies the outline by 1% of the radius
    first (`simplifyFactor` 0.01, so up to 50 m per buffer at 5 km), and each buffer picks
    its own projection centre. The grown-and-shrunk outline therefore wanders up to about
    100 m from the real one. That leaves false slivers 20–200 m wide and up to 200+ km long
    along open borders, and they get counted as cracks. Subtracting a 1 m margin removed only
    the hair-thin ones.
  - The JSTS bundle (`@turf/jsts`) exports only `BufferOp`, `GeoJSONReader` and
    `GeoJSONWriter`. `BufferParameters.setSimplifyFactor` exists inside it but is not
    exported. It may be reachable through a `BufferOp` instance; not tried yet.

## Next

1. **An exact crack check.** Project once with one fixed projection (d3-geo azimuthal
   equidistant centred near 80° E, 22° N; `d3-geo` is already installed). Grow and shrink with
   JSTS with simplification off, take the difference, and project back.
   - If simplification can't be turned off, subtract a 100 m margin instead. Then say in the
     report that cracks under 200 m wide are not seen.
2. **Tell cracks from corners.** A thin piece is a crack if it is at least 20 km long
   (2 × the gap width), measured as the distance between its two farthest points (on its
   convex hull). Shorter pieces are corners: list them as information, not as a failure.
   - For a corner, that length is 5 km × cot(angle ÷ 2). So 20 km means the borders meet at
     about 28° or less.
   - Rename the check: "no cracks left: unclaimed strips under 10 km wide and 20+ km long".
3. **Our own crack fill, after mapshaper.** For each crack:
   - Take the crack grown by 0.5 km, keep the part on land, and take away all land already
     covered. That reaches the true borders, past the 0.003° simplify used for speed.
   - Give it to the bank state with the longest shared edge, like mapshaper's own gap fill.
     Measure the edge as the area of a 0.2 km ring ∩ the state, ÷ 0.2.
   - Join it to that state, and add it to the covered land, so two fills never overlap.
   - Add it to that state's gained area, so "the report explains every change" still holds.
     List the fills in REPORT.md and draw them in the SVG.
   - Time the fill and include it in the speed check.
4. Then the full run, `REPORT.md`, `results.json`, step 1.4's notes in STACK_NOTES §6, and
   PLAN (1.3 and 1.4 boxes, queue, log). Show Komal before committing.

Tools used for the close-ups, kept outside the repo:
- a small Python (Pillow) renderer that draws one place at a set zoom: land, the drawn
  borders, the cleaned borders with their points, and the cracks;
- a turf script that says whether each crack belongs to an enclosed hole.

Both read `out/<years>.json`, `.before.json` and `.cracks.json`. They are quick to rewrite.
