# Credits

This file lists the base data, historical sources, fonts, and software that Mapping India ships or uses to build. Code is under the [MIT License](LICENSE); historical border data under `data/` is under [CC BY 4.0](data/LICENSE).

## Base map
- **Natural Earth** (1:10m land, rivers, lakes, and shaded relief): public domain. Made with Natural Earth.

## Historical data and references
- Every state and border cites its sources in `data/sources.json` (and in the details panel on the map).
- Coordinates and identifiers: **Wikidata** (CC0).
- Copyrighted atlases (such as Joseph E. Schwartzberg's *A Historical Atlas of South Asia*, 1978/1992) are consulted for facts only; no lines or images are traced from copyrighted maps.
- The old books were read online, thanks to the [Internet Archive](https://archive.org), the [Digital South Asia Library](https://dsal.uchicago.edu) of the University of Chicago, [LacusCurtius](https://penelope.uchicago.edu/Thayer/E/) (Bill Thayer), [Wikisource](https://en.wikisource.org), [Project Gutenberg](https://www.gutenberg.org), [ibiblio](https://www.ibiblio.org) and [legislation.gov.uk](https://www.legislation.gov.uk).
- What may be read, and what may be traced: [docs/POLICY.md](docs/POLICY.md#reading-and-tracing).

## Bundled site libraries and fonts
No external tile server, font CDN, or script CDN is called when a visitor loads the map. Everything below comes from npm and is served by the site itself:
- **MapLibre GL JS** (`maplibre-gl`, BSD-3-Clause). It comes with smaller libraries inside, under the MIT, ISC and BSD licences: point-geometry, tiny-sdf, unitbezier and vector-tile (Mapbox), geojson-vt, maplibre-gl-style-spec, mlt and vt-pbf (MapLibre), bidi-js, earcut, gl-matrix, kdbush, murmurhash-js, pbf, potpack, quickselect, tinyqueue and zustand
- **Svelte** (`svelte`, MIT)
- **TopoJSON Client** (`topojson-client`, ISC)
- **Earcut** (`earcut`, ISC), which cuts the shapes into triangles for the graphics card
- **Fraunces Variable** (`@fontsource-variable/fraunces`, SIL Open Font License 1.1)
- **Inter Variable** (`@fontsource-variable/inter`, SIL Open Font License 1.1)

The build puts the licence texts of all these libraries beside the code, in `site/assets/licences.txt`, and the About dialog links to them. The two font packages are only where the font files came from: the files in `site/fonts/` are committed, with their licence texts.

## Build and test tools (not shipped to visitors)
- **Vite** (`vite`, MIT) and `@sveltejs/vite-plugin-svelte` (MIT)
- **Turf.js** (`@turf/turf`, MIT)
- **mapshaper** (`mapshaper`, MPL-2.0)
- **TopoJSON Server** (`topojson-server`, ISC)
- **TypeScript** (`typescript`, Apache-2.0) and `svelte-check` (MIT)
- **Playwright** (`playwright`, Apache-2.0)
