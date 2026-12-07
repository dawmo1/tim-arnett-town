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

# Third pass (2026-12-05): Chromebooks

Players on Chromebooks reported lag. Target: weak integrated GPUs, 2-4 slow cores, 4 GB RAM, ChromeOS throttling.

## How it was measured

Headless Chromium as before, 800x450, 1:12 PM, clear weather, `Math.random` seeded so the crowd and traffic are the same
each run. Six spots: the four above plus downtown Geneseo (35060, 8420; a sidewalk spot near it, which can differ
between runs) and the Rock Island Arsenal (3110, 625). At each spot the crowd is let fill (400 frames), then the CPU is
throttled 4x with the DevTools protocol (`Emulation.setCPUThrottlingRate`) and 300 frames of `update()` run with a
render every 4th. "Render" includes SwiftShader's software GPU time, so treat it as relative only. Scripts:
`bench.js` (spots), `heapprof.js` (allocation sampling), `leak.js` / `geoleak.js` (memory), `features.js` (lazy-loaded
features), `detect.js` / `guess.js` / `adapt.js` (Auto) in the session scratchpad `perf4/`. Before = 4a4dc912b.

## Results, CPU throttled 4x (ms a frame: update mean / p95 / max, render mean)

| Spot | Medium before | Medium after | Low before | Low after |
|---|---|---|---|---|
| Downtown | 9.3 / 18.8 / 101 / 48.7 | 7.2 / 13.2 / 28 / 29.7 | 5.1 / 12.0 / 29 / 23.9 | 3.8 / 7.2 / 17 / 13.5 |
| Moline | 7.2 / 17.9 / 52 / 24.3 | 4.5 / 8.6 / 28 / 15.4 | 4.7 / 10.9 / 74 / 12.5 | 3.2 / 6.0 / 40 / 8.3 |
| I-74 | 9.3 / 22.5 / 65 / 39.9 | 6.2 / 12.4 / 25 / 21.8 | 11.9 / 23.3 / 388 / 24.1 | 5.6 / 9.4 / 358* / 9.6 |
| Casino | 7.7 / 17.9 / 57 / 52.3 | 5.5 / 9.3 / 32 / 32.6 | 5.1 / 12.2 / 37 / 27.7 | 3.1 / 5.4 / 17 / 15.2 |
| Geneseo | 7.6 / 18.0 / 35 / 38.0 | 4.8 / 9.2 / 20 / 17.6 | 5.7 / 14.0 / 31 / 19.2 | 3.2 / 6.0 / 16 / 8.7 |
| Arsenal | 6.9 / 19.7 / 67 / 32.5 | 4.1 / 8.2 / 17 / 18.9 | 4.1 / 10.8 / 23 / 17.4 | 2.5 / 4.8 / 7 / 7.7 |

High: update mean 7.5-12.6 -> 4.9-10.2 ms, render 30-64 -> 23-45 ms. *The 358 ms I-74 frame was the first ragdoll
step of the session (a townsperson knocked down); the physics warm-up (last commit, after this run) takes it to ~30 ms.
Draw calls and triangles are unchanged (same scenes). Textures in use after the six-spot run: Medium 243 -> 70 (leaks).
Allocation (heap sampling, unthrottled, Medium): Moline 648 -> ~400 KB a frame, I-74 621 -> 450, downtown 790 -> ~600.
No console errors on Low, Medium or High (besides the blocked Firebase requests).

## What was done

| What | Measured | Where |
|---|---|---|
| World matrices once a frame in `sceneMatrices`, skipping hidden subtrees (5,300 hidden car parts); tiles static | 1.12 -> 0.42 ms a frame unthrottled | main.js, stream.js |
| Bridge lookups (`bridgeDeck`) from a 128 m grid with no objects; `closestOnEdge` builds one result | 6.8x faster, same answers on 6,120 points; ~200 KB/frame less near the river | city/data.js |
| Traffic look-ahead as its own small function; car timers start at 0 (not undefined, which boxes every number written) | ~120 + ~30 KB/frame less garbage | traffic.js |
| Landmark far levels get their own materials (no shader re-derivation on every shadowed/unshadowed switch) | | landmarks.js |
| Minimap ground drawn into a cached north-up layer, rebuilt in 3 ms slices in a second canvas | 5.9 ms -> 0.1 ms a draw (was 10 a second) | ui.js |
| A person's skeleton clone and material skip the seeded `Math.random` stack check (`netsync.unseeded`) | 10.4 -> 4.0 ms to build a person | netsync.js, people/rig.js |
| Environment light (PMREM) only re-rendered when the sky visibly changed | was up to 16 ms every 2.5 s | daynight.js |
| Physics warm-up when Rapier loads | first ragdoll 311-379 ms -> 30 ms | ragdoll.js |
| Low: straight to the screen (no composer, clamp or output pass; three custom shaders include the tone mapping chunks, no-ops on Medium / High), compass at ~15 Hz, 24 townspeople (was 30), 12 traffic cars (was 14) | see the table | main.js, carlights.js, compass.js, npc.js |
| Auto graphics (below) | | autoquality.js |

## Auto graphics (`src/autoquality.js`)

Auto stays the default; saves on Auto stay on Auto and Low / Medium / High picks are kept. Before, Auto started on Medium
everywhere and dropped only once dynamic resolution was at its lowest step, which never happens when the CPU is the
bottleneck (dynres ignores CPU-bound frames), so a slow Chromebook stayed on Medium.
- **First pick, before anything is built** (the wall atlases and people atlas sizes depend on it): the WebGL renderer
  string (Intel UHD / HD, Mali, Adreno, PowerVR, SwiftShader -> Low; Iris, AMD laptop graphics, unknown -> Medium; NVIDIA /
  AMD cards, Intel Arc, Apple M-series -> High), cores (<= 2 Low, <= 4 at most Medium), `deviceMemory` (<= 2 Low, <= 4 at most
  Medium), max texture size under 8192 (Low), ChromeOS (at most Medium; Low with <= 4 cores or <= 4 GB), phones (Low), a
  6 MP+ screen (High -> Medium unless a gaming card).
- **Quick test behind the loading screen** (first visit only): a CPU test (12,000 matrix composes: 2.0 ms here, 9.4 ms
  throttled 4x; > 7 ms caps Medium, > 14 ms Low) and a GPU test (six lit, overlapping full-screen layers at the Medium
  resolution, timed to a pixel read-back: 63-90 ms on SwiftShader; > 5 ms caps Medium, 14+ ms Low). An unknown chip that's
  fast on both may go to High.
- **In play** (`autoFrame`, every 3 s window, median frame time): down a level after two slow windows (< 27 fps) or one
  very slow one (< 18 fps), once dynamic resolution is at its lowest or the frame is CPU-bound (game code > 60 % of the
  frame); up a level only after 150 s of 55+ fps with the game code under 45 % and full resolution. A step up that fails
  within a minute makes the level below this device's ceiling for 3 days, and the next probe waits twice as long.
- **Remembered** per device in `localStorage` `tat-auto` (renderer string, level, reason, ceiling), so the next visit starts
  there and skips the test. Settings shows one line, e.g. "Auto: Low (a Chromebook-class Intel graphics chip)" or "Auto:
  Low (lowered from Medium, the processor was struggling)". No pop-up (the old "Graphics lowered" flash is gone).
- Detection here: headless SwiftShader -> Low ("software graphics, no graphics chip in use"), CPU 2.0 ms, GPU 70.8 ms;
  the same with the CPU throttled 4x from the start: Low, CPU 9.4 ms, GPU 90.1 ms. Renderer strings: Celeron N4020 / UHD
  600 Chromebook, MediaTek / Mali Chromebook, i3 / UHD 620 Chromebook -> Low; Iris Xe and Ryzen Vega laptops -> Medium;
  RTX 3060, Apple M2 -> High; iPhone -> Low; unknown string with 8 cores -> Medium.
- Simulated frames: CPU-bound 25 fps on High -> Medium after 6 s -> Low after 12 s; 60 fps with headroom -> one level up
  after 151 s; slow again inside a minute -> back down and capped (no further step up in 20 simulated minutes).

## Memory leaks (10 respawns, 10 teleports, 10 casino visits, 20 spawned cars)

| | Textures start -> after respawns -> after rooms | Geometries start -> end | JS heap start -> end |
|---|---|---|---|
| Before | 51 -> 95 -> 370 | 696 -> 1470 | 132 -> 180 MB |
| After | 54 -> 46 -> 57 | 758 -> 1324 (later fixes: 887 in the short run vs 1079) | 133 -> 180 MB |

- **Bone textures**: three.js gives every drawn skeleton a float texture; `disposeCharacter` never disposed the skeleton,
  so every townsperson, casino guest, officer or crew member who went left one on the GPU (the casino ~23 a visit).
- Street-scene props and carried things (bikes, bags, dogs, carts, cones) made new geometry every time: shared by size now.
- Dented cars' own geometry copies, police helicopters' and spike strips' geometry, a removed officer's ragdoll and
  skeleton, a leaving player's character and name tag, and a textured region model's ~30 textures on unload are freed.
- What still grows is bounded caches (hair / hat meshes per combination, merged car models per type, landmark collision
  per file, tile data near where you've been). The JS heap's ~45 MB rise over the run is those plus GC timing.

## Dead code and download

- Removed: `src/nav.js` (a navmesh shell whose `ready` was a constant false, and the police branch using it),
  `vendor/recast.js` (789 KB, never imported) with its build entry and npm packages, and 25 exported helpers nothing
  called. CSS: no unused selectors found; every asset file is referenced (sfx names checked against the sound tables).
- Lazy: the five table games (64 KB) and the character creator (15 KB) load on first use; the modulepreload list drops them.
- Startup JS (preloaded modules + main.js): 2,718 -> 2,658 KB raw, 864 -> 843 KB gzipped (three.js is 655 KB of it); the
  new autoquality.js adds 7 KB. Load time with the CPU throttled 4x from the start (headless, local server): menu at
  56.5 / 58.9 s before and 57.4 / 58.2 s after, Play to playing 25.3 / 25.1 s before and 25.6 / 25.6 s after: dominated by
  SwiftShader building the city, no measurable change either way. Auto's first-visit test adds well under a second.

## Still open

- Spawning a street scene (3-5 people at once) or a street event still costs 20-38 ms in one frame at 4x.
- Admin console commands (~30 KB) and the military module and its 212 KB model could load on demand.
- Two getProgram re-derivations a frame remain (a person's body and hair share a material but differ in morph targets).
- Simpler (Lambert) materials on Low weren't tried: the city materials carry weather and glow shader patches.
- Not timed on a real Chromebook.

# Third pass (2026-12-07): the fighter jet ("renders too slow for the jet at some points")

Measured two ways: `tools/fly-sim.mjs` (node, the streaming alone in real time at 60 frames a second with ~90 ms of
simulated latency per fetch, flying Davenport -> Moline -> the Arsenal -> Bettendorf at 300 m) and a scripted flight in
headless Chromium (update() only, no drawing, fixed 1/60 s steps; the jet placed on the same route every frame).

- **Cause 1, the view:** the city was built out to R (400 m on Medium) whatever you were in. From a jet 300 m up you see
  1.5 km, so everything past 400 m ahead was the far boxes, and real streets and buildings appeared only 250-400 m in
  front: 17 of the ~21 land tiles within 800 m ahead were missing on every frame.
- **Cause 2, hitches:** a landmark's collision job (modelcollide.js) did one model's whole column merge in one step (up to
  60 ms in a frame); rebuildSignals walked every loaded junction on every tile built or dropped; parked cars, traffic and
  people kept being made under the jet.

Fixes: `setStreamMotion` (main.js, every frame): the wanted set reaches `ahead` m in front (2.5 s of travel, up to 60% of
the radius) and is sorted from a point half that far ahead; above 100 m in an aircraft (down again under 70 m) the build
radius doubles and nothing is full detail (far-LOD tiles cost ~3 ms against ~17), up to 10 fetches at once, and with
nobody else in your group no parked cars, traffic or people are spawned. columnsToBoxes is a generator; signals rebuild at
most twice a second.

| Jet, 180 m/s, 300 m up | Before | After |
|---|---|---|
| Land tiles missing within 800 m ahead (mean, node) | 17.3 | 0.1 |
| Built city straight ahead (median, node) | 400 m | 1250 m |
| update() p99 / max (browser) | 24-29 / 88-95 ms | 11 / 35-40 ms |
| Frames over 16 / 33 ms (2967 frames) | 52-76 / 11-21 | 9-18 / 1-2 |
| Draw calls / triangles hovering 300 m over Moline (headless Low) | n/a | 107 / 84 k (106 / 73 k at 30 m) |

A car at 60 m/s: built city ahead 400 -> 550 m median, 15 -> 18 tiles built.
