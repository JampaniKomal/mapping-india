# Mapping India

An open, year-by-year map of who ruled where in South Asia. Drag the slider and watch kingdoms rise and fall.

All the borders are plain JSON files in `data/`. Anyone can fix one by opening a pull request. When a PR is merged, GitHub Actions checks the data, and rebuilds the website.

> **Prototype status:** covers **1–649 CE** with 29 states and 59 border snapshots (all `"status": "draft"`). Borders are drawn from published descriptions (primarily V. A. Smith's public-domain *Early History of India*, 1914, cross-checked against Wikipedia as the modern view where noted) and remain coarse pending river-by-river refinement. Treat shapes as approximate — fixing them is exactly what contributions are for.

## Run it locally

Needs Node 20+.

```powershell
npm install
npm run build -- --staging   # the data, with the drafts in data/staging/ (all of e0 today)
npm run build:web            # the site, from web/ into site/
npm run serve                # http://localhost:5173
```

To work on the site itself (source in `web/`), run `npm run dev` after the data build: http://localhost:5175, reloading as you edit.

Other commands:

| Command | What it does |
|---|---|
| `npm run validate` | Checks every data file and prints exact errors |
| `npm test` | Unit tests for the validator, the formatter and the build |
| `npm run check:web` | Type-checks the site (`web/`) |
| `npm run build` | Clips borders to the coastline and cleans each era (no overlaps, thin gaps closed) into `site/data/eras/`, with a report in `out/build-report.md` |
| `npm run build:web` | Builds the site from `web/` into `site/index.html` and `site/assets/` |
| `npm run build:share` | After both builds: a page, a preview image for shared links and a poster per decade (`site/400/`, `site/share/`), photographed in Chrome; about a minute |
| `npm run budgets` | Checks download sizes after both builds: the app before the map engine ≤ 250 KB, each era file ≤ 150 KB |
| `npm run screenshots` | Photographs the built site at fixed years in Chrome and compares with `tests/screenshots/`; `-- --update` saves new baselines after you have looked at them (pictures and red difference images go to `out/screenshots/`) |

Add `-- --staging` to `validate` or `build` to include the drafts. Without it they see only reviewed files in `data/polities/`, which is still empty.

Open `http://localhost:5173/?year=405` to jump to a year.

Keys: `←` `→` step a year (hold Shift for 10), `Home` and `End`, `Space` play or pause, and `Escape` closes a state's details.

The address keeps what is on screen, so a link shares it: `/400/?year=405&view=66,8,92,30&state=gupta` (the decade's page, the year, the map's box as west,south,east,north, and the selected state). After `npm run build:share` each decade's page carries its own preview image, so a shared link shows the right map. The built site also keeps itself in the browser (a service worker), so a second visit is quick and works offline.

## How it fits together

```
data/polities/*.json   one file per state: name, colour, capitals, territory snapshots
data/events.json       dated events shown as captions and slider ticks
data/sources.json      citations that borders refer to
data/basemap/          simplified coastline used to clip borders
        │
        ▼  npm run build  (validate → clip to land → areas → per era: slices → overlaps and gaps cleaned → TopoJSON)
site/data/eras/        out/build-report.md lists what was fixed
        │
        ▼  npm run build:web  (web/: Svelte + MapLibre)
site/                  index.html, assets/, sw.js, beside data/, basemap/ and fonts/
        │
        ▼  npm run build:share  (Chrome photographs each decade)
site/<decade>/, site/share/, site/sitemap.xml                                  → GitHub Pages
```

Drafts live in `data/staging/<era>/`, in the same format, until a person has checked them against sources. Then they move into `data/polities/`. Today every state is still a draft, so `data/polities/` is empty.

- **`.github/workflows/check.yml`** runs on every PR: validate, test, build. A broken border gets a red X with the exact error.
- **`.github/workflows/publish.yml`** builds the site and deploys it to Pages. Until launch it runs only when started by hand, and it refuses to publish if the site ever loads Esri tiles, Google Fonts or unpkg again. Since step 3.4 every file a visitor's browser fetches comes from the site itself.

## Data model (short version)

```jsonc
{
  "id": "gupta",                       // must match the file name
  "name": "Gupta Empire",
  "color": "#d4ac0d",
  "capitals": [{ "name": "Pataliputra", "coordinates": [85.14, 25.61], "from": 320, "to": 550 }],
  "territories": [
    {
      "from": 405, "to": 467,          // shown when from <= year < to; negative years = BCE
      "confidence": "medium",          // high | medium | low  (lower is paler)
      "status": "draft",               // draft | reviewed
      "note": "Peak: Western Satraps conquered...",
      "sources": ["schwartzberg1978"], // keys in data/sources.json
      "geometry": { "type": "Polygon", "coordinates": [[[lon, lat], ...]] }
    }
  ]
}
```

A state's borders change by adding another snapshot with a new `from`/`to`. Borders can run out to sea; the build trims them to the coast. See [CONTRIBUTING.md](CONTRIBUTING.md) for how to draw one.

## How this is built

Mapping India is created and led by **Jampani Komal**. Komal sets the direction and makes the decisions: what to map, which sources count, how to show uncertainty, what the site looks like and when it goes public. Komal also reviews every change.

It is built together with **[Claude](https://www.anthropic.com/claude)**, an AI model by Anthropic, used through Claude Code. Under Komal's direction, Claude writes much of the code, runs the tests, and does much of the research into sources, tools and licences. [docs/PLAN.md](docs/PLAN.md) records each decision and who made it.

AI is never a source. Every border has to cite real historical sources, and a person checks them.

## Disclaimer

"India" here means the historical subcontinent, not the present-day Republic of India. Borders are approximate reconstructions from cited sources; paler areas are uncertain. The map shows no present-day borders, is not an official map of any country and makes no claim about any territory today. It ends on the eve of independence and partition in August 1947. The project is independent and takes no political side.

Found a mistake? Open an issue with the **Report a mistake** form, or a pull request, with a source (see [CONTENT_POLICY.md](CONTENT_POLICY.md)). For anything else, use the **Report a concern** form. Issues are public; the project has no email address. See [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).

## Licences

- Code: [MIT](LICENSE).
- Data (`data/`): [CC BY 4.0](data/LICENSE). Credit "Mapping India contributors" and say if you changed anything.
- Relief, rivers, lakes and coastline: Natural Earth (public domain), served from `site/basemap/`.
- Fonts: Fraunces and Inter, SIL Open Font License 1.1, served from `site/fonts/` with their licence texts.
- Map library: MapLibre GL JS (BSD-3-Clause).
- By opening a pull request you agree your contribution is licensed under these terms. Don't copy text from Wikipedia or trace copyrighted maps; cite them instead.
