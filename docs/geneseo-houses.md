# Geneseo's houses (procedural, basic, per-house roof colours)

Dain: "I basically just want the houses to resemble the ones in real life", basic detail, not heavy. Every house-sized
residential footprint in Geneseo (the region box in `src/city/houses.js` `HOUSE_REGIONS`) is drawn by the map's own
house builder (`src/city/tile.js`) with a few extras. Footprints that a hand-made region model replaces (its `clear`
boxes) are gone from the tile data before this runs, so Dain's houses and the district models are never doubled.

## What a Geneseo house gets

- Its real footprint and height (OSM / Microsoft footprints; OSM `building:levels`, `roof:shape`, `roof:colour`,
  `building:material` and `building:colour` win where tagged: only 15 levels, 26 roof shapes and 6 materials are tagged).
- A style from era and footprint (`src/city/areas.js`: Victorian / foursquare / bungalow / cottage near the old grid round
  State St, ranches on the post-war streets, as before). Brick is capped at 20% (Geneseo is mostly frame houses).
- Siding houses: 20 cm clapboard on a 0.45 m concrete foundation (the plain lap-board cell of the wall atlas, no
  painted windows), and real windows: a trim frame, the glass and a sill (6 triangles), spaced per wall by style, on each
  storey, never over the front door or the garage doors; ranches get one wide picture window on the front. The front
  ones light up at night. Brick houses keep the standard brick look.
- Front door facing the street, the style's porch or stoop, garage doors on ranches, a chimney on older houses (plain
  brick colour), no gutters or downpipes.
- Its real roof colour from the aerial imagery (below), on the near and the far LOD alike.
- Untagged footprints of 50-420 m2 that the map left flat-roofed (usually a house with its garage) are houses;
  untagged ones under 55 m2 are detached garages / sheds (one storey, a garage door on the alley or street side),
  not little houses.

## Real per-house data

| Source | What | Reached? | Used for |
|---|---|---|---|
| USDA NAIP aerial imagery, via USGS The National Map (`imagery.nationalmap.gov` USGSNAIPImagery ImageServer), public domain | 0.6 m colour photos | yes | each roof's colour: the median of the roof's pixels 0.7 m in from the outline, tree canopy left out; roofs mostly under trees get the style's colour |
| OpenStreetMap tags | levels, roof shape / colour, material | yes (in the tiles) | as tagged (few houses) |
| Henry County assessor (year built, storeys, style, siding, garage) | | no | the county publishes no open parcel data or REST service; the DevNetWedge tax site disallows crawling its parcel pages (robots.txt), so it wasn't used |

Coverage: 3,162 houses in the Geneseo box, 2,756 (87%) with their roof colour from the imagery; 316 garages / sheds,
253 with theirs. Storeys, style, wall material and colour are still the era / neighbourhood guess.

`tools/house-data.mjs geneseo` writes `data/houses/geneseo.json` (81 KB: centroid x, z and roof RGB per footprint). It
fetches the imagery in 1 km squares once (about 30 requests, one a second; cached in `tools/cache/naip/`). The matching
is by the footprint's vertex centroid (within 0.6 m), so re-run it after a map rebuild. `roofTone()` in houses.js turns
the hazy aerial colour into the roof's paint.

## Cost (headless, building tiles with the game's own builder)

| Tile | Area | Tile triangles before -> after | Building mesh | Draw calls |
|---|---|---|---|---|
| 178_38 | old grid (bungalows, foursquares) | 16,368 -> 18,370 (1.12x) | 9,080 -> 10,894 (1.20x) | 11 -> 10 |
| 173_36 | old grid | 16,341 -> 17,267 (1.06x) | 8,914 -> 9,744 (1.09x) | 10 -> 10 |
| 176_34 | 1950s-60s ranches | 12,081 -> 12,295 (1.02x) | 5,018 -> 5,184 (1.03x) | 10 -> 10 |
| 182_32 | newer ranches (were flat boxes) | 9,293 -> 10,957 (1.18x) | 2,862 -> 4,248 | 11 -> 10 |

No new materials or draw calls (the windows are in the building mesh). The far LOD (`buildTileLite`) is unchanged
apart from the roof colours and the flat boxes that are now pitched houses.
