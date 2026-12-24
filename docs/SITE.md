# How the site is built, and why

The site is a folder of plain files on GitHub Pages. There is no server, no database, and no account anywhere but GitHub, because a map like this should still work when nobody has touched it for a year.

| Part | Choice | Why |
|---|---|---|
| The map | [MapLibre GL JS](https://maplibre.org) | Open source, and smooth on cheap phones, because the graphics card does the drawing |
| The states | Our own drawing layers inside MapLibre: [`mesh.ts`](../web/src/map/mesh.ts), [`paint.ts`](../web/src/map/paint.ts) | The 951 pieces of land go to the graphics card once. A year is only a small table of colours, so moving through time never redraws a shape |
| Names of states | Plain text over the map: [`labels.ts`](../web/src/map/labels.ts), [`collide.ts`](../web/src/map/collide.ts) | A browser writes every script correctly. MapLibre did not yet do that for Indian scripts in December 2026 |
| Hills, rivers, coast | Natural Earth, cut into our own tiles in [`site/basemap/`](../site/basemap/README.md) | Public domain, without borders or labels. Plain picture files, because GitHub Pages compresses partial downloads, and that breaks formats that keep all tiles in one file |
| Tape, panels, editor | Svelte 5 and TypeScript, in `web/src/` | Small, and easy to read for somebody new |
| The data | A text file per state, in `data/polities/` | A change is a line anyone can read, and git keeps its history |
| The build | Node scripts, in `scripts/` | They check everything before they write anything |
| Without a network | A small service worker, [`sw.js`](../web/sw.js) | After one visit the map opens offline |
| Fonts | Fraunces and Inter, served by the site itself | No other company learns who visits |

**Limits.** `npm run budgets` fails when a first visit gets too heavy: 250 KB before the map engine, 300 KB for the whole timeline, 300 KB for the notes.

**Not chosen**

- **A server or a database.** Somebody would have to keep it alive.
- **Leaflet,** the first version's engine: blurry while zooming, and it does not use the graphics card.
- **Borders that glide from one shape to the next.** They would show borders that never existed.
- **Borders drawn as lines,** as until 22 December 2026. Neighbours nearly met, and a change was a wall of coordinates. [REGIONS.md](REGIONS.md) explains what replaced them.
- **One big data file.** Nobody could read what changed.

Four small experiments in December 2026 (map engine, border editor, hills, closing gaps) tested these choices before anything was built on them. They are no longer in the repository; `git log -- spikes` finds them.
