# Mapping India

**Who held which land in the Indian subcontinent, for every year from 1 CE to 1947.** Drag the tape, type a year or press play, and the map redraws.

**[Open the map](https://jampanikomal.github.io/mapping-india/)**

![The map in 1760: the Maratha Confederacy across the middle, Durrani lands in the north-west, Bengal in the east, and about 240 other states](docs/images/map-1760.jpg)

602 states, 2,247 borders and 213 events, each border with its sources. All of it is plain text in [`data/`](data/), and anyone can suggest a fix, on the map itself and without code.

| 400 | 1030 | 1605 | 1856 |
|---|---|---|---|
| ![400 CE](docs/images/year-400.jpg) | ![1030 CE](docs/images/year-1030.jpg) | ![1605 CE](docs/images/year-1605.jpg) | ![1856 CE](docs/images/year-1856.jpg) |

## What you can do with it

- **Go to any year.** The whole timeline loads at once (about 265 KB), so moving through the centuries never waits for anything.
- **Search** for a state or a capital, and go straight to its best-known years.
- **Click a place** to see everyone who held it, from 1 CE on. Delhi has 19 entries.
- **Click a state** to read what it was, who its overlord was, how sure we are, and what the border is based on.
- **See who served whom.** A vassal keeps its own shape and wears a strip of its overlord's colour; for a state that only paid tribute the strip is dashed.
- **Suggest a change** with the editor on the map. Click the pieces of land a state held, name your source, and GitHub opens with the form filled in.
- **Share a year.** The address keeps the year, the view and the state, and every decade has its own preview picture.

It works on phones, and offline after the first visit. Nothing on the page comes from another company, and nobody is tracked.

## How sure is it?

This is a first version. **Every border is still a draft:** no person has yet checked it against its sources. 2,237 of the 2,247 borders cite a book: mostly the *Imperial Gazetteer of India* (1907-1909) and Vincent Smith's histories, and for the early centuries older regional histories. For 1,651 borders the note names the page; for the others it names a page about one town only, a book without a page, or no book. Many of these books are a century old, so most borders also use the state's article in the English Wikipedia for facts and dates. The other 10 rest on Wikipedia alone and are marked low confidence. The map shows doubt: the paler the colour, the less certain the land.

[Where the map is weakest](docs/WEAK_SPOTS.md) lists, century by century, what is guessed, what is missing and where the sources disagree. If you know one of those subjects, that is where help counts most.

## Fix something

- **Easiest:** open the map, select the state, and choose **Suggest a border change** or **Report a mistake**. A free GitHub account is all you need.
- **By hand:** a border is a line of words in a small file, so you can edit it right on GitHub. [CONTRIBUTING.md](CONTRIBUTING.md) shows how.

## Run it locally

Needs [Node](https://nodejs.org) 22.18 or newer.

```powershell
npm install
npm run build        # checks the data and writes what the site reads (about 5 seconds)
npm run build:web    # the site, from web/ into site/
npm run serve        # http://localhost:5173
```

To work on the site itself, run `npm run dev` after the data build: http://localhost:5175 reloads as you edit.

| Command | What it does |
|---|---|
| `npm run validate` | Checks every data file and says exactly what is wrong, and where |
| `npm run format` | Puts the data files in the one layout |
| `npm test` | Tests for the checks, the build and the map |
| `npm run check:web` | Type-checks the site |
| `npm run build:share` | After both builds: a page, a preview picture and a poster for every decade, photographed in Chrome (a few minutes) |
| `npm run budgets` | Checks the download sizes: the site before the map engine at most 250 KB, the whole timeline 300 KB, the notes 300 KB |
| `npm run smoke` | Opens the built site in Chrome and tries it: a desktop, a phone, a state's card, the border editor, a broken link, no network |
| `npm run numbers` | Compares the counts in these guides with the data; `-- --write` corrects them |
| `npm run screenshots` | Photographs the site at fixed years and compares with `tests/screenshots/`; `-- --update` saves new pictures once you have looked at them |
| `node scripts/export.mjs 1200 1200.geojson` | Saves one year of the map for QGIS and other map programs; every file and field is explained in [data/README.md](data/README.md) |

Keys: `←` `→` step a year (with Shift, ten), `Home` and `End` go to the first and last, `Space` plays or pauses, `Escape` closes what is open.

## How it fits together

The trick is that borders are not drawings. The land is cut once, like a jigsaw, into **951 pieces**. Each piece is grown from an old town over the terrain, so its edges follow rivers and ridges ([docs/REGIONS.md](docs/REGIONS.md)). A border is a list of pieces, and all 1,947 years use the same ones: when a king wins a town, its piece moves from one list to another. So neighbours always share the same edge, two states can never hold the same land unnoticed, a change is one readable line, and moving to another year only recolours the pieces.

```
data/polities/*.json   a file per state: names, colour, capitals, overlords, borders
data/events.json       the captions and the dots on the tape
data/sources.json      the works that borders cite
data/regions/          the pieces of land, and the names of today for the search
        │
        ▼  npm run build      checks everything, then writes the whole timeline
site/data/atlas/
        │
        ▼  npm run build:web  web/: Svelte and MapLibre
site/                         a plain static site, for GitHub Pages
```

A state's file, shortened:

```jsonc
{
  "id": "gupta",                       // the file's name
  "name": "Gupta Empire",
  "short_name": "Gupta",               // on the map
  "color": "#d4ac0d",
  "capitals": [{ "name": "Pataliputra", "coordinates": [85.14, 25.61], "from": 320, "to": 550 }],
  "territories": [
    {
      "from": 401, "to": 455,          // shown from 401 until the year before 455
      "confidence": "medium",          // high, medium or low (paler)
      "note": "Peak: the Western Satraps conquered; Gujarat, Malwa and Bengal held.",
      "sources": ["smith1914", "wikipedia"],
      "status": "draft",               // draft until a person has checked it
      "regions": "malwa kathiawar north-gujarat upper-doab -dehra-dun …"
    }
  ]
}
```

On GitHub, [`check.yml`](.github/workflows/check.yml) tests every pull request and says in words and pictures what it changes on the map, [`issue-to-pr.yml`](.github/workflows/issue-to-pr.yml) turns an approved suggestion into a pull request, and [`publish.yml`](.github/workflows/publish.yml) builds the site. [docs/SITE.md](docs/SITE.md) explains what the site is made of, and why.

## How this is built

Mapping India is created and led by **Jampani Komal**, who decides what the map covers, which sources count, how doubt is shown, what the site looks like and when it goes public.

It is built together with **[Claude](https://www.anthropic.com/claude)**, an AI model by Anthropic. Under Komal's direction Claude wrote most of the code, read the sources and drew the borders from them; a second Claude collected facts from old books. Google's **Gemini**, through Antigravity, prepared part of the early data, mended five things in the code, and checked sources, capitals, sizes and colours. The facts they collected are in [docs/research](docs/research/README.md). [docs/DECISIONS.md](docs/DECISIONS.md) records every choice, who made it, and what was not chosen. Many choices of detail were delegated to Claude; the log marks each one.

AI is never a source. The works behind each border are listed with it, so anyone can check them.

## Disclaimer

"India" here means the historical subcontinent, not the present-day Republic of India. Borders are approximate reconstructions from cited sources. The map shows no present-day borders, is not an official map of any country, and makes no claim about any territory today. It ends on the eve of independence and partition in August 1947. The project is independent and takes no political side.

For wording that seems offensive, or anything else that is not a border or a date, use the **Report a concern** form under Issues. Issues are public; the project has no email address. See [what the map shows, and what it does not](docs/POLICY.md), [CONTENT_POLICY.md](CONTENT_POLICY.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md) and [GOVERNANCE.md](GOVERNANCE.md). For a weakness in the code, see [SECURITY.md](SECURITY.md).

## Licences

- Code: [MIT](LICENSE).
- Data (`data/`), the texts and fact tables in `docs/`, and pictures and posters of the map: [CC BY 4.0](data/LICENSE). Quotes belong to the books they come from. Credit "Mapping India contributors" and say if you changed anything.
- Relief, rivers, lakes and coastline: Natural Earth (public domain), served from `site/basemap/`.
- Fonts: Fraunces and Inter, SIL Open Font License 1.1, served from `site/fonts/` with their licence texts.
- Map library: MapLibre GL JS (BSD-3-Clause). [CREDITS.md](CREDITS.md) lists everything else the project uses.
- By opening a pull request you agree that your contribution is licensed under these terms. Don't copy text from Wikipedia or trace copyrighted maps; cite them instead.
