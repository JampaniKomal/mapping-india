# The data

Everything on the map is in this folder, as plain text. The licence is in LICENSE beside this file.

| File | What it holds |
| --- | --- |
| `polities/*.json` | One file per state, 602 in all |
| `events.json` | The 213 captions: year, text, ids of the states; `date_precision: "circa"` where the year is rough |
| `sources.json` | The 63 books and other works that borders cite, and Wikipedia: citation, address, and for some an address for each volume (`volumes`) |
| `regions/regions.txt` | The 951 pieces of land: name, and the place each is grown from |
| `regions/regions.topo.json` | Their shapes: TopoJSON in degrees, one object `regions`, with `id`, `name`, `group`, `km2` |
| `regions/names.json` | Today's names, for the search: `"bombay": ["Mumbai"]` |
| `basemap/land.geojson` | The land in the background |

**A state**: `id` (the file's name), `name`, `short_name`, `color`, `summary`, `capitals`, `territories`, and for some `overlords`, `wikipedia` and `wikidata`. Some states share one Wikidata id, so join on `id`.

**A capital**: `name`, `coordinates` (longitude, latitude), `from`, `to`.

**A border** (`territories`):

- `from`, `to`: shown from the year `from` until the year before `to`. The last year is 1947, so the last `to` is 1948.
- `regions`: the land. A group's id stands for all its pieces, a piece's id for one, and `-id` takes away.
- `confidence`: high, medium or low. `status`: draft until a person has checked it.
- `note`, `sources` (ids in `sources.json`), and `name` or `short_name` where it differs from the state's.
- `date_precision` is one word, or `from` and `to` with a word each; one of the two can be missing.
- `date_precision`, `begin_change`, `end_change`, `method`: see docs/AUTHORING_BRIEF.md.

**An overlord**: `overlord` (a state's id), `relation` (vassal or tributary), `from`, `to`, `sources`, and for most a `note`.

One year as a map for QGIS and the like: `node scripts/export.mjs 1200 1200.geojson`
