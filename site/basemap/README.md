# Basemap

Everything here comes from [Natural Earth](https://www.naturalearthdata.com/) 1:10m, which is in the public domain. The site loads it from this folder, so no visitor's browser calls a tile server.

| Path | What | Made by |
|---|---|---|
| `relief/{z}/{x}/{y}.webp` | Shaded relief as transparent shading tiles, zoom 3–6, for 25–145°E and 15°S–55°N, the land layer's own box (454 tiles, about 8.7 MB; the map stops at this box, which leaves room to centre India on very wide screens). Bold shading, so the mountains read through the states' colours. A visitor downloads only the tiles in view. The map stretches z6 when you zoom in further. | `scripts/basemap/relief_tiles.py` from `SR_HR` |
| `rivers.json` | Rivers and lake centrelines (GeoJSON), with `name` and `scalerank` (0 is the biggest): all of them within 50–105°E, 2°S–45°N, only the big ones (scalerank 4 or less, simplified more) out to the map's edge | `scripts/basemap/water.mjs` from `ne_10m_rivers_lake_centerlines` |
| `lakes.json` | Lakes, without reservoirs (GeoJSON), trimmed the same way | `scripts/basemap/water.mjs` from `ne_10m_lakes` |

The coastline and land are in `data/basemap/land.geojson`; the build trims borders to it and writes it for the site.

The tiles are not a picture. Each pixel is dark brown (shadow) or cream (sunlit slope) with some transparency, and flat ground is fully transparent, so one tile set lies over the land colour and every state's colour. They are lossless WebP with 32 steps of transparency, which came out at less than half the size of lossy pictures of the same tiles.

The rivers follow their present-day courses. Several have moved since (the Brahmaputra and the Kosi, for example), and the About dialog says so.

The water files end in `.json` rather than `.geojson` so they are served as plain JSON, which servers compress (rivers about 100 KB gzipped).

## Making them again

The raw Natural Earth files are not in git. Download `SR_HR` (shaded relief), `ne_10m_rivers_lake_centerlines` and `ne_10m_lakes` from the 10m raster and physical pages into `raw/ne/`, then:

```
python scripts/basemap/relief_tiles.py raw/ne/SR_HR/SR_HR.tif site/basemap/relief
node scripts/basemap/water.mjs raw/ne site/basemap
```
