# Credits

This file lists the base data, historical sources, fonts, and software that Mapping India ships or uses to build. Code is under the [MIT License](LICENSE); historical border data under `data/` is under [CC BY 4.0](data/LICENSE).

## Base map
- **Natural Earth** (1:10m land, rivers, lakes, and shaded relief): public domain. Made with Natural Earth.

## Historical data and references
- Every state and border cites its sources in `data/sources.json` (and in the details panel on the map).
- Coordinates and identifiers: **Wikidata** (CC0).
- Copyrighted atlases (such as Joseph E. Schwartzberg's *A Historical Atlas of South Asia*, 1978/1992) are consulted for facts only; no lines or images are traced from copyrighted maps.
- See [CONTENT_POLICY.md](CONTENT_POLICY.md) and `docs/research/duet/SOURCES_LICENCES.md` for full source licensing notes.

## Bundled site libraries and fonts
No external tile server, font CDN, or script CDN is called when a visitor loads the map. Everything below is bundled locally from npm:
- **MapLibre GL JS** (`maplibre-gl`, BSD-3-Clause)
- **TopoJSON Client** (`topojson-client`, ISC)
- **Fraunces Variable** (`@fontsource-variable/fraunces`, SIL Open Font License 1.1)
- **Inter Variable** (`@fontsource-variable/inter`, SIL Open Font License 1.1)

## Build and test tools (not shipped to visitors)
- **Svelte** (`svelte`, MIT) and `@sveltejs/vite-plugin-svelte` (MIT)
- **Vite** (`vite`, MIT)
- **Turf.js** (`@turf/turf`, MIT)
- **mapshaper** (`mapshaper`, MPL-2.0)
- **TopoJSON Server** (`topojson-server`, ISC)
- **TypeScript** (`typescript`, Apache-2.0) and `svelte-check` (MIT)
- **Playwright** (`playwright`, Apache-2.0)
