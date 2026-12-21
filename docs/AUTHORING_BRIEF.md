# Authoring brief: drawing an era

This is the working standard for anyone (human or agent) drawing borders for Mapping India. It sits alongside [CONTRIBUTING.md](../CONTRIBUTING.md), which is the short version.

## What the map is

**Mapping India** is a year-by-year map of which states held which land in the Indian subcontinent, from 1 CE to 1947. "India" here means the historical region of the subcontinent: modern India, Pakistan, Bangladesh, Nepal, Bhutan and Sri Lanka, plus eastern Afghanistan and Burma when an Indian state reached them. The site shows no present-day borders.

The audience is the general public: students, curious viewers and YouTube watchers. They should be able to scrub a slider and see a believable picture, with uncertainty shown honestly.

## Eras and folders

Eras are drafted in parallel, each in its own folder. Its year window is set in `data/staging/eras.json`:

| Era | Window (from inclusive, to exclusive) | Folder |
|---|---|---|
| e0 | 1 → 650 | `data/staging/e0/` |
| e1 | 650 → 1000 | `data/staging/e1/` |
| e2 | 1000 → 1300 | `data/staging/e2/` |
| e3 | 1300 → 1526 | `data/staging/e3/` |
| e4 | 1526 → 1707 | `data/staging/e4/` |
| e5 | 1707 → 1858 | `data/staging/e5/` |
| e6 | 1858 → 1948 (1947 is the last year shown) | `data/staging/e6/` |

Rules:
- Write **only** inside your own era folder. Other eras' folders are read-only context for you.
- Every territory and capital in your folder must sit inside your window: `from >= start` and `to <= end`. A state that lives on past your era is cut at the edge (`"to": 1300`). The next era continues it with **the same `id`**. The validator enforces this.
- A capital must lie inside its own state's border for all of its years. Give a capital only the years the state has a border; if the state disappears for a while, split the capital into two entries. `npm run build` lists any capital that breaks this in `out/build-report.md`.
- A state that crosses an era edge uses the **same id** in both folders. The canonical ids are listed below. The merge step joins the files.

## File format

One file per state: `data/staging/<era>/<id>.json`. The file name must equal the `id`.

This is format v2 (17 Dec 2026). Fields marked OPTIONAL may be left out.

```jsonc
{
  "id": "rashtrakuta",                         // lowercase-with-dashes, stable forever
  "name": "Rashtrakuta dynasty",               // the state's common English name (see Naming)
  "short_name": "Rashtrakuta",                 // the map label: short, without "Empire" or "dynasty" (20 characters at most)
  "color": "#7b4fa0",
  "wikipedia": "https://en.wikipedia.org/wiki/Rashtrakuta_Empire",   // the article itself, not a redirect
  "wikidata": "Q856691",                       // the Wikidata item of that article
  "summary": "One neutral sentence, under 160 characters.",
  "overlords": [],                             // OPTIONAL: years this state was a vassal or tributary (below)
  "capitals": [ { "name": "Manyakheta", "coordinates": [77.16, 17.18], "from": 818, "to": 982 } ],
  "territories": [
    {
      "from": 753, "to": 780,                   // shown when from <= year < to
      "date_precision": "circa",                // OPTIONAL: how sure the years are (below)
      "begin_change": "conquest",               // OPTIONAL: why this snapshot begins (below)
      "end_change": "conquest",                 // OPTIONAL: why it ends
      "name": "Rashtrakuta dynasty",            // OPTIONAL: display name for this snapshot (e.g. a new dynasty in the same state)
      "confidence": "medium",                   // high | medium | low
      "note": "Dantidurga overthrows the Badami Chalukyas; core in Maharashtra and north Karnataka.",
      "method": "drawn from located places",    // OPTIONAL: how the shape was made (below)
      "sources": ["smith1914", "wikipedia"],
      "status": "draft",                        // always "draft"; only a human sets "reviewed"
      "geometry": { "type": "Polygon", "coordinates": [[[lon, lat], ..., [first point again]]] }
    }
  ]
}
```

- **Layout:** the formatter puts every file in one layout: 2-space JSON, each `coordinates` on one line, keys in the order above. Run `npm run format -- --era <your era>` before validating. CI rejects files that aren't formatted, so an edit only changes the lines it touches.
- **`short_name`** is required; it's what the map shows. Use the short common form: "Gupta", "Western Ganga", "Pallava". The full `name` goes in the side panel.
- **`wikidata`**: open the state's Wikipedia article and click "Wikidata item" in the Tools menu; the id starts with Q. Leaving it out gives a warning, not an error. It lets us compare our list of states with other datasets (Cliopatria).
- **`overlords`**: one entry per period in which the state was under another (rule D7). The state is still drawn as its own shape, with a thin strip of the overlord's colour. A state has one overlord at a time, and each period needs a source:
  ```json
  "overlords": [
    { "overlord": "pushyabhuti", "relation": "vassal", "from": 633, "to": 647, "note": "Feudatory of Harsha.", "sources": ["<key>"] }
  ]
  ```
  `relation` is `vassal` (the overlord's subordinate ruler, owing troops and loyalty) or `tributary` (paid tribute but ran its own affairs). Like territories, periods are cut at your era's edge.
- **`date_precision`**: `exact` (the year is known), `circa` (within a few years), `decade` or `century`. When the two ends differ, give both: `{ "from": "exact", "to": "circa" }`.
- **`begin_change` / `end_change`**:

  | Value | Meaning |
  |---|---|
  | `founding` | the state begins |
  | `conquest` | land won or lost in war |
  | `treaty` | a treaty or agreement moved the border |
  | `succession` | a new ruler or dynasty; the border is redrawn without one known event |
  | `annexation` | taken over or absorbed without a war |
  | `independence` | broke away from an overlord |
  | `collapse` | the state ends or breaks up |
  | `era-edge` | cut only because the era folder ends here; not a real change |
  | `unknown` | not known |

- **`method`**: say how the shape was made, so a reader who sees "source: Schwartzberg" knows whether anything was traced. Examples: "drawn from located places", "drawn from the sources' descriptions", "traced from PD map: igi1909 plate 20" (public-domain maps only; see Sources).
- `MultiPolygon` is fine for exclaves and islands.
- Territory spans of one state must not overlap in time. Gaps in time are fine (the state is not shown then).
- Era-specific events go in `data/staging/<era>/events.json`: `[{ "year": 1336, "text": "...", "polities": ["vijayanagara"] }]`.
- New citations go in `data/staging/<era>/sources.json`: `{ "key": { "citation": "...", "url": "..." } }`. Already in `data/sources.json`: `smith1914` (Vincent Smith, *The Early History of India*, 1914, public domain; put page numbers in the note) and `wikipedia` (the state's own English article, for facts and dates). **Cite only what was actually read for this border.** A famous atlas or textbook that nobody opened is not a source, even if it is the standard one; `schwartzberg1978` and `singh2008` stay in the file for the day someone reads them.

## Drawing geometry well

- Coordinates are `[longitude, latitude]`. India spans roughly longitude 68–97 and latitude 6–37.
- **Coasts:** let shapes run 0.3–1° out to sea. The build clips every shape to the Natural Earth coastline, so never trace the coast yourself.
- **Land borders:** anchor them on real, located features. Use fort and capital towns, river courses (Narmada, Tapti, Krishna, Tungabhadra, Godavari, Kaveri, Mahanadi, Ganga, Yamuna, Sutlej, Indus), mountain crests (Vindhya, Satpura, Western Ghats, Aravalli, Himalayan foothills) and known frontier towns. Look up exact coordinates (e.g. on Wikipedia) instead of guessing.
- **Detail:** big states need 20–80 vertices so they don't look like blobs; small ones 8–25. Never let a border cross itself.
- **Shared borders:** in the same year, neighbouring states should meet along a shared line. Reuse the same vertices on both sides so they neither overlap nor leave slivers. The build report lists every overlap; aim for **no overlap above 1,500 km²** (the report flags each one bigger than that). Keep an overlap only if it is genuinely contested, and say so in both notes.
- **Gaps:** leave land empty only where no state is known to have held it, or the area was outside state control (some forest, hill and tribal tracts). Don't invent states to fill space.
- **Change over time:** add a new snapshot whenever a state gains or loses a significant region (about 5% of its area, or a named province or doab). Large states typically need a snapshot every 10–40 years in eventful periods. Don't make a state jump in 200-year steps if it really grew over decades.
- **Big empires:** show directly administered territory. Tributaries and vassals that kept their own rulers get their own shape (or stay out of the empire's shape), and the vassal status goes in their `overlords` list. The exception is a vassal that was in practice a province.

## Confidence

| Value | When |
|---|---|
| `high` | Boundaries are documented: Mughal subahs from administrative records, British provinces, princely state limits, well-surveyed later borders. |
| `medium` | Core and approximate frontiers are known from inscriptions, chronicles and coins. Most classical and medieval states. |
| `low` | Sparse evidence, competing scholarly reconstructions, or a frontier that moved a lot within the span. |

Low confidence draws dashed and pale. That's honest, not a failure.

## Sources

- Each territory cites at least one source key that **actually supports it**.
- Prefer scholarly atlases and histories:
  - Schwartzberg's *Historical Atlas of South Asia* (name the plate in `note` when you can, e.g. "cf. Schwartzberg pl. IV.3")
  - Irfan Habib, *An Atlas of the Mughal Empire*
  - The *Cambridge History of India* and *New Cambridge History*
  - Upinder Singh, Satish Chandra, Burton Stein, Richard Eaton, Hermann Kulke & Dietmar Rothermund
  - *Imperial Gazetteer of India* (1909) for the British period
- Wikipedia is acceptable as a supporting source (key format `wp-<article-slug-lowercase>`). Check its claims against a second source where you can.
- Don't trace or copy shapes from copyrighted map images. Draw from written descriptions and the located places above; facts aren't copyrightable, a drawing is.
- Source keys are global. Use `authorYEAR` (`habib1982`) or `wp-<slug>`. Reuse a key only for the same work.

## Naming (provisional; final policy in docs/research)

- `name`: the state's standard English name as used in scholarship and Wikipedia article titles: "Rashtrakuta dynasty", "Delhi Sultanate", "Vijayanagara Empire", "Mughal Empire", "Maratha Confederacy", "Kingdom of Mysore". No diacritics in `name`.
- Use a state-level id when one state ran through several dynasties (`kashmir`, `nepal`, `mysore`). The current dynasty goes in the territory `name`, e.g. `"name": "Kashmir (Karkota dynasty)"`.
- Summaries and notes are neutral and factual: who, where, when. No glorifying or condemning words ("glorious", "barbaric", "invaders", "foreign yoke"). No religious labels unless they're part of the standard name.
- Write years as plain numbers in data. The site shows "CE".

## Colours

- Pick colours that clearly differ from neighbours in the same years.
- Keep a state's colour across eras. If the id already exists in an earlier era, copy its colour.
- Conventions used across eras:
  - Mughal Empire: deep green `#2e7d4f`.
  - British-ruled territory (East India Company and the Raj): `#e07b84`.
  - Princely states in the British period: the ochre/sand family (`#d9b26f`, `#c99a5b`, `#e3c27a`, ...).
  - Portuguese: `#3d7cc9`. French: `#6a5acd`. Dutch: `#e08a3c`.

## Canonical ids for states that cross era edges

Use exactly these where they apply. Add new ids freely for anything else, after checking the neighbouring era folder for an existing one.

- **e0 → e1:** `pallava`, `chalukya` (Badami), `eastern-chalukya`, `western-ganga`, `pandya`, `chera`, `kamarupa`, `nepal` (Licchavi onward), `anuradhapura`, `maitraka`, `later-gupta`, `kashmir` (Karkota from 625), `sindh-brahmin` (Brahmin dynasty of Sindh, 632–712)
- **e1 → e2:** `pala`, `gurjara-pratihara`, `chola` (whole Chola line, early and imperial), `western-chalukya` (Kalyani), `eastern-chalukya`, `western-ganga`, `pandya`, `chera`, `kamarupa`, `kashmir`, `nepal`, `anuradhapura`, `hindu-shahi`, `eastern-ganga`, `somavamshi`, `chandela`, `kalachuri-tripuri`, `paramara`, `chaulukya`, `chahamana`, `mewar` (Guhila → Sisodia → Udaipur state, to 1947), `habbari`, `multan` (Emirate of Multan), `chandra-bengal`, `ghaznavid`, `seuna`, `kakatiya`, `hoysala`
- **e2 → e3:** `delhi-sultanate` (Mamluk, Khalji, Tughlaq, Sayyid, Lodi; dynasty in the territory name), `pandya`, `hoysala`, `kakatiya`, `seuna`, `eastern-ganga`, `mewar`, `marwar` (Rathore, Jodhpur), `jaisalmer`, `kashmir`, `nepal`, `ahom`, `chutia`, `kamata`, `jaffna`, `dambadeniya`, `venad` (later `travancore`, so use `travancore` throughout), `calicut` (Zamorin), `cochin`, `kolathunadu`, `bengal` (Lakhnauti and the Bengal Sultanate), `manipur`, `tripura`
- **e3 → e4:** `vijayanagara`, `bahmani`, `bijapur`, `ahmadnagar`, `golconda`, `berar`, `bidar`, `gujarat-sultanate`, `malwa-sultanate`, `bengal`, `kashmir`, `khandesh`, `gajapati`, `ahom`, `mewar`, `marwar`, `jaipur` (Amber), `bikaner`, `jaisalmer`, `koch` (Koch dynasty, later `cooch-behar`), `tripura`, `manipur`, `jaffna`, `kotte`, `kandy`, `nepal`, `calicut`, `cochin`, `travancore`, `portuguese-india`, `mysore` (Wodeyar), `garha-mandla` (Gond kingdom)
- **e4 → e5:** `mughal`, `maratha`, `ahom`, `mewar`, `marwar`, `jaipur`, `bikaner`, `jaisalmer`, `mysore`, `travancore`, `cochin`, `calicut`, `kandy`, `nepal`, `bhutan`, `sikkim`, `portuguese-india`, `french-india`, `dutch-ceylon`, `east-india-company`, `madurai-nayak`, `thanjavur`, `keladi`, `manipur`, `tripura`, `cooch-behar`, `kalat`, `golconda`/`bijapur` only if still alive
- **e5 → e6:** `hyderabad`, `mysore`, `travancore`, `cochin`, `jammu-and-kashmir` (from 1846), `baroda`, `gwalior`, `indore`, `bhopal`, `nepal`, `bhutan`, `sikkim`, `kalat`, `bahawalpur`, `rampur`, `mewar`, `marwar`, `jaipur`, `bikaner`, `jaisalmer`, `cooch-behar`, `tripura`, `manipur`, `portuguese-india`, `french-india`, `british-ceylon`, `afghanistan`. `east-india-company` ends in 1858; e6 starts `british-raj` in 1858.

## Checking your work (required, repeat until clean)

```
node scripts/format.mjs --era e3
node scripts/validate.mjs --era e3
node scripts/build.mjs --era e3 --out e3-draft
node scripts/snapshot.mjs --data e3-draft --tag e3 --years 1300,1320,1340,1360
node scripts/snapshot.mjs --data e3-draft --tag e3z --years 1350 --view 72,8,82,20
```

- Snapshots land in `out/snapshots/`. Open the PNGs and look at them. Check that borders follow sense on the ground, that there are no slivers or jagged mistakes, that labels read correctly, and that nothing appears where it shouldn't.
- The snapshots need the site built once (`npm run build:web`). Add `--map-only` to hide the title, panel and timeline.
- Each build also writes `out/build-report-<your --out name>.md`: every overlap and gap the cleanup fixed, and any border a person should redraw (each overlap above 1,500 km² is listed as a warning). Read it.
- To see the neighbouring era next to yours, build with `--era e2,e3` (still writing to your own `--out` folder).
- Always use **your own** `--out` folder name. Other agents are building at the same time.
- Never edit files under `scripts/`, `site/` or other eras' folders. If a tool is broken, say so in your report.
- To fix a mistake, edit the JSON and rebuild.

## Hand-off notes

When done, write `data/staging/<era>/NOTES.md` with:
- the states covered, with spans and snapshot counts;
- the main sources used per state;
- known weak spots, disputed points and anything you weren't sure of;
- remaining overlaps and why they were kept.
