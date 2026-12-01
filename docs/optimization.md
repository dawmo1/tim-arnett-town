# Optimization notes (render and loading pass, 2026-11-30)

The first pass (traffic, NPCs, vehicles, carmodel, ragdolls, fx) cut `update()` from 2.52 to 1.78 ms a frame and
garbage from 570 to 201 KB a frame. This pass looked at the GPU side (draw calls, triangles, shadows, textures)
and at loading.

## How it was measured

Headless Chromium (SwiftShader, so frame times mean nothing) at 800x450, Medium quality, 1:12 PM, clear weather,
the same four spots each run: downtown Davenport (91, 259), Moline / Rock Island riverfront (4639, 1458), the
Bettendorf end of the I-74 bridge (5472, -22) and outside the Isle casino (5796, 128). Numbers come from
`renderer.info` over one full composer frame (shadow pass included), with every draw call tagged by what it
belongs to (car, tile, instanced prop, person, far terrain). Parked cars are random, so car counts vary a bit
between runs.

## What a frame cost before this pass

| Spot | Draw calls (shadow pass) | Triangles | Car draw calls (main / shadow) |
|---|---|---|---|
| Downtown | 1137 (645) | 1.28 M | 342 / 564 |
| Moline | 169 (63) | 1.01 M | 0 / 0 |
| I-74 | 266 (109) | 1.04 M | 38 / 23 |
| Casino | 521 (143) | 1.12 M | 137 / 94 |

Where it went:
- **620,000 triangles every frame, everywhere: the far terrain.** It was one mesh for the whole 50 x 25 km map, so
  it was always "in view" and the far plane (1.5 km on Medium) clipped it only after every vertex was processed.
- **245,000 triangles: the far-city boxes** (20,421 instanced boxes, `frustumCulled = false`).
- **Cars were most of the draw calls.** A low-detail sedan is 36 draw calls (13 parts x their materials, 4 wheels
  x 2), a detailed one about 65; each also drew ~22 / ~40 times into the shadow map. Downtown that was 906 of
  1139 calls.
- Instanced props, trees and street lights drew every instance into the shadow map, out to 320-420 m, although the
  sun's shadow box only covers about 70 m around you.
- Loading: `ragdoll.js` imported the 4.3 MB Rapier bundle (1.65 MB gzipped) statically, so nothing in the game ran
  until it had downloaded and parsed.

## Ranked ideas

Impact / risk / effort, highest value first. **Done** = in this branch.

| # | Idea | Impact | Risk | Effort | Status |
|---|---|---|---|---|---|
| 1 | Cut the far terrain into ~1.5 km chunks so the frustum and far plane cull them (`stream.js buildFar`) | High: -600k tris every frame | Low | S | **Done** |
| 2 | Group the far-city boxes into 1.6 km instanced chunks with bounding spheres | High: -150-250k tris | Low | S | **Done** |
| 3 | Merged far model for cars: past 30 m an untouched car is one mesh per material group (`carmodel.js` LodSwitch mode 2) | High: ~36 -> ~9 calls a car | Medium | M | **Done** |
| 4 | Up close, an untouched car's shadow comes from that merged model (one shadow-only mesh) instead of ~40 detailed parts (mode 3) | High: shadow calls downtown 648 -> ~150 | Low-medium | S | **Done** |
| 5 | Instanced props / trees / street lights: sorted nearest first, the shadow pass draws only those within 150 m (`onBeforeShadow`) | Medium | Low | S | **Done** |
| 6 | Rapier loads with a dynamic import in `initPhysics` (after the menu city is in), not before the first line of game code | Medium: 1.65 MB gz off the critical path | Low | XS | **Done** |
| 7 | Low quality: half-size building wall atlases | Medium on weak GPUs: texture memory 107 -> 40 MB on Low | Low | XS | **Done** |
| 8 | Bug: an instanced prop mesh lost `receiveShadow` when its buffer grew | Visual fix | Low | XS | **Done** |
| 9 | Tracer line material in the shader prewarm | Tiny (it likely shared a program already) | None | XS | **Done** |
| 10 | Build tiles in a Web Worker (geometry arrays built off the main thread, meshes made on it) | High for hitches when driving fast: one `buildTile` is 10-25 ms | Medium | L | **Done as time-slicing** (second pass) |
| 11 | Dynamic resolution: drop the pixel ratio in small steps (1.0 -> 0.8) when frames run long, before Auto drops a whole quality level | Medium on weak GPUs | Medium (blur, resize hitch) | S | **Done** |
| 12 | Merge the detailed (near) car parts by material too, keeping doors / hood / trunk / wheels separate | Medium: ~65 -> ~25 calls per near car | Medium | M | **Done** (67 -> 17 parked, 35 moving) |
| 13 | Shadow map refreshed every second frame on Medium (or a static cache for the city plus a small dynamic one) | Medium (VSM blur is two full passes over the map) | Medium: moving shadows lag | M | **Done as a static cache** (no lag) |
| 14 | Chunk instanced props and trees spatially so the main pass culls what's behind you (~100k tris) | Low-medium | Low | M | **Done** (sector culling, no extra calls) |
| 15 | Meshopt-compress `cars.glb` (1.9 MB gzipped -> ~0.8 MB): needs the vendored `meshopt_decoder.module.js` plus a gltfpack step after the Blender export | Medium for first load | Medium (pipeline) | M | **Done** (1.91 -> 1.06 MB, own packer) |
| 16 | `<link rel="modulepreload">` for the ~60 game modules and `preconnect` for the font and Firebase hosts | Low-medium on slow links | Low | XS | **Done** |
| 17 | Bloom: fewer mips or quarter resolution on Medium | Low | Low (look) | XS | **Done** (third-size chain) |
| 18 | Shader prewarm for the shadow pass | Very low: the depth programs it needs are compiled by the city behind the loading screen | None | S | Not needed |
| 19 | Impostors for landmarks at distance | Low: landmarks already have LOD levels and lazy-load | Medium | M | Not needed |
| 20 | Per-tile geometry merging | Low: a tile is already one mesh per material (about 15 calls, 5 for far tiles) | Medium | M | Not needed |
| 21 | Texture compression (KTX2) | n/a: the textures are drawn at run time on canvases | | | Not needed |

## Results (Medium, same spots)

| Spot | Draw calls (shadow) before -> after | Triangles before -> after |
|---|---|---|
| Downtown | 1137 (645) -> 528 (159) | 1.28 M -> 417 k |
| Moline | 169 (63) -> 173 (50) | 1.01 M -> 190 k |
| I-74 | 266 (109) -> 202 (81) | 1.04 M -> 185 k |
| Casino | 521 (143) -> 424 (84) | 1.12 M -> 268 k |

Car draw calls downtown: 342 main / 564 shadow -> 206 / 66. A telephoto shot of one street with ~20 parked cars:
917 -> 351 draw calls. On Low (no shadows) downtown is 388 calls and 223 k triangles.

- Shader programs: 80-87 before and after (it varies with what has been on screen). Texture memory: 107 MB on Medium (unchanged), 40 MB on Low.
- JS `update()`: unchanged within noise (median 0.7-1.5 ms headless; a 900-frame 40 m/s drive profiled 1676 ms before, 1704 ms after). Building all 23 car types with the merged
  models costs about 3 ms per type the first time, then ~1 ms a car as before.
- Download before the menu: Rapier (4.3 MB, 1.65 MB gzipped) now loads after the menu city instead of before any
  game code runs.

## How the car merge stays correct

`setupMerged` bakes every low-detail part (and the wheels) of a car type into three shared geometries (shadow
casters, non-casters, glass), each with one group per template material. Every frame, for cars in view,
`mergedOk` checks that nothing has changed since the car was built: the same geometry on every part (a dent clones
it), no hidden part (smashed glass, a lost bumper), every part where it was (doors, hood, bumpers; wheels may spin,
steer and ride the suspension), the same scale (rims). If anything differs the car simply goes back to its separate
parts. `syncMerged` copies the parts' current materials (paint and mods, lamps on / braking, glass tint, burnt) into
the merged mesh's material array, so those still show at a distance.

# Second pass (2026-12-01): the open items

Same method, same four spots, Medium, 800x450 headless. "Before" is the state after the first pass (commit 210fa2028).

## Results

| Spot | Draw calls (shadow) before -> after | Triangles before -> after |
|---|---|---|
| Downtown | 526 (153) -> 391 (105) | 412 k -> 319 k |
| Moline | 167 (45) -> 152 (30) | 185 k -> 156 k |
| I-74 | 196 (75) -> 163 (43) | 185 k -> 110 k |
| Casino | 416 (85) -> 341 (50) | 269 k -> 236 k |

Shadow calls vary with how many pedestrians stand in the shadow box. A frame that redraws the cached city shadows
costs about what every frame used to (downtown 454).

- **Driving 40 m/s through downtown, 900 frames (update() only):** longest frame 112 -> 15.5 ms, frames over 16 ms
  54 -> 0, p99 40 -> 11.7 ms, total 4.3 -> 2.3 s. Tile work in one frame: p99 17 -> 9 ms (a full tile used to be
  28 ms in one frame); most of the rest was the parked-car burst.
- **Download:** cars.glb 1.91 -> 1.06 MB gzipped (5.2 -> 2.8 MB). Module preload: on an emulated 100 ms / 20 Mbit
  HTTP/2 link the 86 game modules finish downloading at 0.68 s instead of 0.77 s (no gain over HTTP/1.1).
- JS update(): median 0.6-0.9 ms (was 0.7-1.6); heap 133 MB (141).

## What was done

| # | What | Where |
|---|---|---|
| 10 | Tiles are generators (`buildTileSteps`) that yield about every millisecond; one build job runs a slice a frame under a 4 ms budget and the finished tile swaps in on one frame. No Web Worker: the builder reads the shared road graph, neighbouring tiles and region modules and writes the shared sign-name canvas atlas, all of which would have to be copied into the worker. `buildTile()` still runs the steps to the end (preload, scan-placement). | tile.js, stream.js |
| 11 | `dynres.js`: 90 / 80 / 72% of the quality's pixel ratio when over 25% of frames miss 60 fps and the CPU isn't the cause; tries a step up after 8 s of on-time frames (doubling the wait after a failed try); if even 72% isn't faster (browser capped at 30 fps) it goes back and waits 1, 2, 4... minutes. Auto quality drops a level only after it. Settings checkbox, on by default. Fixed with it: the EffectComposer kept the startup pixel ratio (1.25 on a retina Mac) whatever the quality. | dynres.js, main.js |
| 12 | LodSwitch modes 4 / 5: merged high-detail body (and wheels while they sit as built) up close. Any dent, moved or hidden part, scaled rim, or a part wearing a different material than its group falls back to parts. Built the first time a car type is up close (all 23 would be 11 MB). | carmodel.js |
| 13 | `shadowcache.js` wraps `renderer.shadowMap.render`: the city (STATIC_LAYER) goes into its own raw depth map only when the shadow box moves (8 m snaps), the sun turns 0.23 degrees, tiles or props change, or 5 s pass; every frame that depth is copied in, moving things are drawn on top, then the VSM blur. The blurred map read back is identical texel for texel with and without the cache, standing and moving 0.7 m a frame. Car shadow stand-ins sit on SHADOW_ONLY_LAYER. `?noshadowcache` turns it off. | shadowcache.js, stream.js, carmodel.js |
| 14 | Instanced meshes keep the 150 m near part first and the rest sorted into 12 bearing sectors; `scene.onBeforeRender` copies in only the sectors in view. Pixel-identical with culling on and off in 26 test views. | stream.js |
| 15 | `tools/pack-glb.mjs` (`npm run pack`, after exporting cars.glb from Blender): EXT_meshopt_compression on vertex and index data only; nodes, names, materials and float attribute types (COLOR_0 / COLOR_1 included) unchanged. Exponential filter (positions 0.2 mm, normals 0.06 degrees, UVs 1/4096), vertices renumbered in use order. gltfpack was smaller (0.8-0.9 MB) but dropped the boat's detail nodes, added instance nodes and quantized into types the dent code writes into. | tools, assets.js, vendor/addons/libs |
| 16 | 88 `modulepreload` links written by `tools/preload.mjs` (`npm run preload` after adding or removing a module); preconnect to the font, Firebase SDK and sign-in hosts. | index.html |
| 17 | Medium blurs the bloom at a third of the screen instead of half (2.3x fewer pixels per pass) with a 4-tap bright pass so small lamps don't flicker. Night shots differ by 0.1-0.8 / 255. | main.js |
| new | Parked cars spawn at most 3 per 0.3 s (was up to 30 in one frame: 40-80 ms), and the curb road lookup only runs for spots used. | main.js |
| new | Far-LOD tree trunks no longer draw every instance into the VSM shadow map as receivers. | stream.js |

## Still open

- Minimap vector redraw (`ui.js drawVectors`, about 0.3 ms a frame).
- A finished tile's GPU upload still lands on one frame (not measurable headless).
- None of this was timed on a real GPU: the numbers are draw calls, triangles and CPU time.
