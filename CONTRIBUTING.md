# Contributing borders

The map is only as good as its sources. Every change needs one.

## Ground rules

1. **Cite it.** Every territory lists at least one key from `data/sources.json`. Add a new source there if needed. In the PR, say which page or plate you used.
2. **Be honest about certainty.** Use `"confidence": "low"` when historians disagree or the evidence is thin. Low-confidence borders draw dashed and pale, which is a feature, not a failure.
3. **Show control, not claims.** Draw what a state actually held, not every king who once paid tribute. A tributary or vassal keeps its own shape; record the overlord in its `overlords` list (see [the authoring brief](docs/AUTHORING_BRIEF.md#file-format)).
4. **Neutral wording.** Notes describe; they don't celebrate or condemn.
5. **Mark it reviewed only after checking the source.** Flip `"status"` from `"draft"` to `"reviewed"` once a border has been checked against its source.

## Fixing or adding a border

1. Open [geojson.io](https://geojson.io), find the region and draw a polygon. Going over the coastline is fine; the build clips to land.
2. Copy the `coordinates` from the right-hand panel into the territory's `geometry` in `data/polities/<id>.json`.
3. To show a change over time, split one snapshot into two with different `from`/`to` years. A polity's snapshots must not overlap in time.
4. Run `npm run format` (it puts the file in the one layout CI expects), then `npm run validate`, then `npm run build -- --staging`, `npm run build:web` and `npm run serve`, and look at the years you changed.
5. Open a PR. The **Check data** job must pass.

Coordinates are `[longitude, latitude]`: longitude first. India is roughly longitude 68–97 and latitude 8–37. If the validator warns "outside South Asia", you probably swapped them.

## Adding a new state

Copy an existing file in `data/polities/`, rename it to the new `id` (lowercase with dashes), and change every field. `short_name` is the map label ("Gupta", not "Gupta Empire"). `wikidata` is the id (Q…) of the state's Wikipedia article; Wikipedia's Tools menu links to it. Pick a colour that differs from its neighbours. Every field is explained in [the authoring brief](docs/AUTHORING_BRIEF.md#file-format).

## Adding an event

Add `{ "year": 528, "text": "...", "polities": ["alchon"] }` to `data/events.json`. Events show as slider ticks and captions, so keep them short (under ~70 characters).
