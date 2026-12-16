# Spike 4 (PLAN 1.3): where it stands, 16 Dec 2026

In progress. Paused at the end of a session; nothing here is committed yet.

`run.mjs` is written and works end to end. Try it on one slice first:
`node spikes/cleanup/run.mjs --only 615` (about 15 s). The full run of 37 slices
takes several minutes, because the turf crack check is slow.

## Found so far

- **The overlap rule works.** mapshaper's `overlap-rule=max-id` gives each overlap to the
  feature that comes last, so `-sort` controls the winner. This was tested with two squares,
  in both input orders.
  - Chalukya × Vishnukundina, 610–624, 14,202 km²: goes 100% to Chalukya (medium confidence
    beats low).
  - No overlap is left (turf check). Every change is explained. No state vanishes.
- **Gap width units:** `gap-width=10km` really is 10 km. mapshaper measures a gap's width as
  2 × area ÷ perimeter.
- **The e0 drafts mostly don't meet.** Uncovered land in cracks:
  - narrower than 10 km: 500–1,400 km² per slice;
  - narrower than 50 km: up to 25,000 km².

  Only the thin ones should be filled automatically. Wider ones are drawing work for a
  person (or Duet's e0 audit).
- **Enclosed holes are all wide** (51 km and 103 km in 610–624), so mapshaper correctly
  leaves them alone.
- **The problem: thin cracks open onto unclaimed land.**
  - `close-outer-gaps` only starts where two borders have points within the gap width of
    each other. The drafts have a point every 100+ km inland, so it closed nothing
    (slice 610–624: 1,093 km² of thin cracks before and after).
  - Adding `-densify interval=5km rhumb` (on by default now; it changes no shape) closes
    about half: 1,093 → 561 km². 15 crack pieces are still left.

## Next

1. See why the remaining 561 km² stay open. Look at `out/610-624.svg`, and add the cracks to
   the picture. Try: a smaller densify interval; `gap-width` 15 km with densify at 3 km;
   whether `minSeamLength` (3 × the median segment) blocks short cracks.
2. If mapshaper can't close them, decide between:
   - our own crack fill (closing with turf, then give each crack to the neighbour with the
     longest shared edge; slow, so it would run only in the report);
   - or accept open cracks and list them for a person.
3. Then do the full run, write `REPORT.md` and `results.json`, and step 1.4's notes.
