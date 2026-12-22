# The 1.0.00 look: materials, detail and budgets (Phase 11)

Everyone working on Phase 11 builds on this. The aim is Dain's: insanely better models of everything, nothing that flickers or overlaps, and a game that still runs.

## Surfaces: `src/matlib.js`

32 photo-scanned surfaces (CC0, ambientCG) in two texture arrays. Names: `brick brickOld concrete concreteWorn plaster siding woodFloor parquet planks wood carpet carpetDeep fabric leather marble marbleDark tile tileSmall tileStone checker terrazzo ceiling steel powder corrugated plate rust shingle asphalt gravel dirt rubber`.

- Anything static is collected in a `Batch` and becomes ONE draw: `b.box(x, y, z, w, h, d, 'wood', 0x8a5a30, { bevel, ry })`, `b.cyl`, `b.ball`, `b.add(anyGeometry, ...)`, then `group.add(b.mesh())`. No UVs needed: surfaces are laid on in metres. Colour `null` = the surface as scanned; a colour tints it.
- Edges: give everything you can touch a bevel (0.008 is the default; 0.03-0.07 for cushions and padded things, which come out smooth and round). A perfectly sharp box is what makes a thing look like a block.
- `surf(name, opt)` is a material for one mesh. Moving things (held, driven, opened) use `{ object: true }` / `b.mesh({ object: true })`, or the surface swims as they move.
- Signs, screens, labels, glass and light panels keep their own materials. Share them: one canvas atlas per place, not a texture per sign.
- A new surface goes at the END of the list in `tools/matlib-build.py`.
- `tools/look.html` (`?v=all`, `?v=room`, `&q=low|medium|high|ultra`) shows them.
- Free assets only (CC0 first), credited in the menu's Credits. No real brands: names go through `src/city/names.js`.

## Detail levels

`new Detail([[near, 0], [mid, 18], [far, 60], [null, 160]])` (metres at Medium; Low x0.6, High x1.35, Ultra x2). Cars, people, trees and props have their own systems; use those.

## Budgets (Medium)

| | triangles | draws |
|---|---|---|
| A room (shop, home, garage) | 150,000 | 60 |
| Car: near / mid / far | 45,000 / 9,000 / 1,500 | as today |
| Gun or held thing | 15,000 | 3 |
| Person: near / far | 12,000 / 1,200 | as today |
| Landmark: near / far | 120,000 / 8,000 | 12 |
| Street prop (instanced) | 3,000 | 1 a kind |
| Whole frame, busy street | 2.5 million | 600 |

New downloads for all of Phase 11: 25 MB at most, 6 MB of it before play. Lazy-load what a player may never see.
Never add a real light, toggle `castShadow`, or make a material mid-game: each recompiles shaders. A new material kind goes in the warm-up (`src/hub/graphics.js` `prewarmShaders`).

## Quality levels

Low: no shadows. Medium: shadows, bloom. High: contact shadows (`src/ao.js`), full resolution. Ultra (picked by hand, never by Auto): smoothed edges, up to 2x pixels, 4096 shadows, longest view and detail. Contact shadows darken where things meet by themselves, so don't paint fake ones on High.

## The checker: `tools/look-check.cjs`

`NODE_PATH=$(npm root -g) node tools/look-check.cjs --only "store guns" --all --shot <folder>` builds that room, lists what's wrong and takes two pictures. Without `--only`: every room and every changed model file (about a minute). It's part of `tools/health.mjs`.

It finds: `flicker` (two surfaces in one plane), `double`, `floating` (touches nothing within 3 cm), `outside` (through the walls), `inside` (two solid things in each other).

- `tools/look-known.json` is today's list. A room may only get better; a rebuilt room should reach zero, then `--save` with `--only` lowers its entry. Never `--save` a rise to get a pass.
- Something meant to be that way (a hovering light beam) gets `userData.look = 'ok'`.
- A new kind of room gets a line in look-check.cjs, so it's checked too.
- Lay thin things (rugs, labels, paint) at least 5 mm off what's under them.

## City surfaces (11.f)
All ambientCG, CC0: Bricks053, 054, 059, 085, 093, 101, 102; PaintedBricks003; PaintedPlaster017; Concrete036, 047A; Gravel040, 041; Grass004; Ground037, 103; ScatteredLeaves009; Rocks007; Asphalt026C, 031.

## Light guns

`assets/models/weapons_lo.glb` (tools/lod-glb.mjs, ~27k triangles for all of them against 210k) is what loads before play, hangs on shop walls and is in hands past `NEAR_GUN` (character.js; Low 2.2 m, High 12 m); `weapons.glb` comes the first time a gun is near. After a weapon export, also: `node tools/lod-glb.mjs assets/models/weapons.glb assets/models/weapons_lo.glb`, `fix-zfight.mjs --lift 0.0012`, `pack-glb.mjs`. `Fit.model` keeps the colours and surfaces of a partmat model (guns, street props, held things). `look-check` skips rooms built exactly as when they last passed.
