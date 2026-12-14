# Geneseo story-mode models

Dain is sending GLB models of real Geneseo houses. They are the backbone of story mode (`docs/story.md`). Each one
goes into the Geneseo region (`src/regions/geneseo.js`, `models`) with `tools/add-region-model.mjs`. The tool
places it on its real lot, swaps out the map's generated building there, gives it collision and walk-in floors,
and packs it for the web.

## Models added (story-mode locations)

| Address | File | Placed at (x, z, heading) | Story role | Notes |
|---|---|---|---|---|
| 121 S Vail St | `assets/models/regions/geneseo/121-s-vail-st.glb` (3.5 MB, was 6.2 MB) | 34763.35, 7839.34, 92° (front faces east onto Vail St) | trap house (grow room, count table, money room) | Dain's interior version (`house_1.glb`; replaced the first upload, never committed). Two storeys, walk-in: front and side doors, stairs, upstairs. Detached garage behind, to the north-west. Matched to the Microsoft footprint at 34765.9, 7839.2; the US Census point lands between this house and the corner house to the north, so the match is by satellite (house facing Vail, driveway and parked cars on its north side, a garage behind it). The map's merged outline of the corner house plus this garage was cut back to the corner house (`data/tiles/173_39.json`, see below). The side door opens straight onto the lounge couch in the model, so it's blocked; use the front door. |
| 931 Robin Ct (Country Manor) | `931-robin-ct.glb` (0.16 MB; rebuilt 2026-12-14 from `assets/src/regions/geneseo/robin-ct.py`, replacing Dain's 2.8 MB upload) | 36319.12, 6345.55, 90° (front faces east onto Robin Ct) | family home (2-storey, pool) | Rebuilt for walking and cut-scenes (Dain, 2026-12-14): open doorways (no door leaves), halls 1.5 m+, ceilings 2.7 m, a straight 1.4 m stair. Ground (0.5 m up): foyer, open living room (wall TV on the south wall), kitchen with island, breakfast nook (patio door), half bath, mudroom (door down into the garage). Upstairs (3.5 m up): Flynn's room at the front (blue bed, desk, gaming chair, wall TV on the north wall), Tim's bedroom (south), bath, hall. Garage: both doors open, Christmas boxes in the back corner of the north bay (Mission 3). The script also writes the region entry (solids, house floors) and the story spots m2.js / m3.js use. Same footprint, door and driveway as before. The Census point lands on the next house south; matched by satellite instead: the real 931 has the in-ground pool behind it (Microsoft footprint 36314.2, 6344.1, `--pick 2`). |
| 828 Darnall Dr (Maple Leaf Heights) | `828-darnall-dr.glb` (3.1 MB, was 5.4 MB) | 35103.78, 6271.99, 90° (front faces east onto Darnall Dr) | stash house (grow room, count table, money room) | Walk-in: front door off the porch, lounge, count table, kitchen, stairs to the grow room and the back rooms; attached garage on the south side. A new street: the satellite pictures still show a field and the map has no outline there, so it sits where the model puts it, its street line on the real Darnall Dr across from the US Census point (19.4 m street centre to front wall, as modelled). Check it against the real house when Dain can (`--shift` to move it). |
| 313 E Pearl St | `313-e-pearl-st.glb` (0.83 MB, was 1.0 MB), ruin `313-e-pearl-st-ruin.glb` (0.56 MB) | 35471.9, 8192.95, 0° (front faces south onto Pearl St) | villain WaterTwerks safehouse (later act); destroyed in a mission (story mode only, see below) | An outside shell with no rooms (solid; the doors are painted on). On the corner of Pearl and the street to its west; matched to the long north-south house there by satellite (10 x 17 m, as modelled; the Microsoft outline is rougher). Front wall 21.5 m from the street centre (model 20.6 m). |
| 525 H K Robinson Dr | `525-hk-robinson-dr.glb` (1.15 MB, was 1.6 MB) | 34541.4, 9597.5, 0° (front faces south onto H K Robinson Dr) | story-mode location (Dain: "525 Robinson St"; the file is `525HKrobinson.glb`, and Geneseo's street is H K Robinson Dr) | An outside shell with no rooms (solid; doors painted on); the wrap-around porch (front and east side) is a walk-up floor. Corner lot: the model has a side street on its west and the garage (behind the house, joined by a breezeway) opening onto it, which only fits the corner house at H K Robinson Dr and S Stewart St (Microsoft outlines 34541.4, 9594.2 for the house and 34539.5, 9579.7 for the garage, both cleared). The US Census point for 525 lands three houses east (it interpolates 409-599 along the block), so the match is by the model's corner and garage layout and the satellite (house with a separate garage north of it and a drive out west to Stewart St). Placed with `--xz 34541.4,9597.5 --exact --h 0`. Front wall 22.5 m from the street centre (model 15.4 m; the real setback is deeper). If Dain meant a different house, move it with `--xz`. |

## State Street downtown (a whole block: `tools/add-region-district.mjs`)

Dain: "This is state street commercial area of geneseo if you can add that in." File `downtown_nocars.glb` (7.1 MB,
three.js `GLTFExporter`, metres, y up, origin on State St's centre line, State St along the model's z, north = -z).

**What's in it:** the 100 block of South State St between 1st St (north) and 2nd St (south): 24 two- and three-storey
storefronts (12 a side, `State_St_West_Row` W01-W12 and `State_St_East_Row` E01-E12; textured boxes with a painted
facade picture, awnings and signs: a financial adviser on the NE corner, Brewing Co. second on the east side as the real
Geneseo Brewery is, Town Cafe, State Street Cafe, The Cellar, a Victorian corner turret, a bank on the SE corner), 33
pieces of street furniture (`Street_Props`: 14 lamp posts with flower baskets, 10 planters, 4 benches, 4 bins, a
hydrant, plus 4 traffic signals), and the surroundings: its own ground, State / 1st / 2nd / Center St with angled parking
and crosswalks, alleys, six parking lots, 20 trees and 25 plain massing blocks for the neighbouring blocks (City Hall,
Sunrise Cafe, Vision Center, Chamber of Commerce, ...). No interiors (the shops are solid boxes). 15,752 triangles in
1,090 mesh parts, 131 materials, 75 textures.

**Placed** at 35155, 7860.18, heading 0 (the model's axes are the game's), as `geneseo-state-st` in
`src/regions/geneseo.js`. Matched to the real block: State St's centre line here is x 35154.5-35156 in `data/roads`, the
OSM footprints of the two rows run z 7796-7918 with their facades at x 35144.5 (west) and 35165.5 (east), 21 m apart.
The model has its facades 22 m apart and the rows 107.8 m long, so it's stretched 0.955 across and 1.1327 along (122 m;
the real 1st-2nd St spacing is 141 m centre to centre against the model's 120 m, so the model drew the block a little
short). The rows were also drawn shallower than the real lots, so they're deepened from the facade back (x 1.08 west,
1.22 east: backs at x 35116 and 35202, as the footprints). The street furniture moves with the stretch but keeps its
size. Checked on the satellite picture (`--sat`): rows, facade lines and both corners land on the real buildings.

**Ground:** the real street climbs 2.6 m from 1st St to 2nd St and the model is flat, so every building is set on the
ground at its own shop front and its walls carried on down below the ground behind it; every lamp, planter and bench
stands on the ground where it is.

**Road surface (decision):** the model's own street, crosswalks, cross streets, parking lots, alleys, ground and
sidewalks are left out; the game keeps its own road (State St is 11.2 m wide in the map data, the model's 15.6 m with
angled parking) and its own 2.8 m sidewalk. Kept, the model's road would z-fight the map's road and wouldn't match the
lanes the traffic drives in; its sidewalk and kerb would sit 20 cm proud in the middle of the map's sidewalk. Between the
map's sidewalk and the shop fronts (about 2 m, where the map shows lawn) the tool lays a paving strip in the model's
sidewalk colour that follows the ground, tucked 0.4 m under the edge of the map's sidewalk. Cars drive the length of the
block cleanly (tested at up to 33 m/s, no bumps); nothing of the model is on the road or at the junctions.

**Left out on purpose:** the 4 traffic signals (static: the game's traffic wouldn't stop for them; whether the real
junctions have lights is worth a check), the 20 trees, and the 25 massing blocks for the neighbouring blocks: those are plain boxes in made-up spots
that overlap real named buildings the map already has at their real footprints (the Geneseo Historical Museum, the Post
Office, the Central Theatre row landmark north of 1st St, City Hall and the Police Department). Add `--units` for more
groups if Dain wants them.

**Removed from the map:** the 8 OSM buildings of the block (Geneneso House, the Geneseo Brewery and six unnamed
storefront outlines), and the map's trees on the sidewalks in front of them (two clear boxes, one per row, from the kerb
side to the back of the buildings). The mural "WELCOME TO HISTORIC DOWNTOWN GENESEO" (134 S State) moved 4 m south onto
the new corner building's south wall. Nothing outside the block changed. The existing Geneseo landmarks (bandstand,
Central Theatre row, Congregational church) are all outside it: no double-ups.

**Performance:** 7.1 MB -> 2.7 MB. The 30 facade pictures are packed into 4 atlas pages (1024 px, at 74 %), plain
colours became vertex colours, every piece merged per material: 1,090 parts -> 39 draws, 10,370 triangles near;
from 160 m (`lod: 160`, a new optional field read by `landmarks.js`) the buildings only, with the repeating textures as
flat colours: 9 draws, 1,874 triangles. Standing in the block (renderer.info, headless, the frame's total): 150-260 draw
calls and 115-150 k triangles before and after alike (the 39 new draws replace the 8 buildings' share of the tile
meshes; the run-to-run spread from people and traffic is bigger than the change).

**Collision:** one box per building (from below the ground to its roof) and per piece of furniture (lamp posts as
0.3 m posts). The awnings are above head height.

Re-run (after a new export from Dain):

```bash
cd tools
node add-region-district.mjs ~/Downloads/downtown_nocars.glb --name geneseo-state-st --at 35155,7860.18 \
  --scale 0.955,1.1327 --depth 1.08,1.22 --facade 11 --units State_St_West_Row,State_St_East_Row \
  --props Street_Props --skip Traffic_Signal --street "State Street" --paving 4 --sat /tmp/geneseo --write
```

(`--paving 4` is the source material of the model's sidewalk, for the strip's colour; `--sat` draws the check picture.)

### For Dain: the next district models

- Same as the houses: metres, y up. Say which way north is (here -z) and where the origin is (here State St's centre).
- One group per row (`State_St_West_Row`), one child group per building (`W01_...`): each becomes one collision box,
  so a building is its own child. Street furniture in one group, one child per piece (`Lamp`, `Bench`).
- Measure the block on the real map: here the model's block was 12 % short and the rows 10-20 % shallow, so it had to
  be stretched to the real footprints, which also stretches the facade pictures a little.
- The street, sidewalks and parking are dropped (the game draws its own road and sidewalk, and the traffic needs the
  game's), so there's no need to model them except as a guide; keep the buildings' fronts on the real facade line.
- Facade pictures: one picture per face, clamped (not repeating), 256-512 px tall is plenty. They go into an atlas.
  Repeating brick / siding textures cost one draw each: reuse one texture for every building that has the same brick.
- Leave out traffic lights unless the real junction has them, and the neighbouring blocks unless they're modelled (plain
  boxes in made-up places get dropped in favour of the map's real footprints).
- Interiors: none here. For shops you can walk into, model the room (floor, walls with a doorway, counter) inside the
  box the way the houses do, and say which ones.

## Adding the next one

```bash
cd tools
npm ci                     # once, for meshoptimizer and pngjs
# 1. look first: inspect, geocode, match, and draw a satellite check picture (no files written)
node add-region-model.mjs ~/Downloads/house.glb --name 412-n-state-st --address "412 N State St, Geneseo, IL" --sat /tmp/geneseo --dry
# 2. open /tmp/geneseo/sat-412-n-state-st.svg in a browser: yellow = the footprint it matched, magenta = the model's
#    house and its front, red = collision, green = the geocoded address. If it picked the wrong house, run again with
#    --pick 1 (the next footprint in the printed list), --shift right,forward (metres) or --h <degrees>.
# 3. write it: the packed GLB into assets/models/regions/geneseo/, the entry into src/regions/geneseo.js
node add-region-model.mjs ~/Downloads/house.glb --name 412-n-state-st --address "412 N State St, Geneseo, IL" --pick 0 --write
#    add --ruin for a house that gets blown up in a mission (writes <name>-ruin.glb and the entry's ruin)
```

Door leaves: the tool writes the leaves the model draws shut in its outside walls (and any drawn standing open at an
angle in an inside doorway) as the entry's `doors`. In the game those leaves are left out of the drawn model, the
doorways are cleared, and the house's drawn walls from each floor to over head height become solid (a second, 0.125 m
column pass in `modelcollide.js`), so you can't walk through walls between rooms. To redo only the doors of a house
already placed (no geocoding, placement kept): `node add-region-model.mjs <model.glb> --name <name> --doors-only --write`.
Check with `node scan-floors.mjs` (wall crossings, rooms you can't reach, camera clips).

Then add a row to the table above, a line to `src/updates.js`, and check it in the game (the tool prints the anchor:
`tp <x> <z>` in the admin console).

What the tool does, step by step:

1. **Inspects** the GLB: groups, triangles, materials, textures, lights, bounds. It expects metres, y up, the front of
   the house facing +z, and the yard / street the way Dain's exports have them (`Site` or `Yard` group with `Ground`,
   `Street`, `Curb`, `Sidewalk`). On a corner lot the street in front is the one running along x in front of the house
   (a side street running along z is ignored for that).
2. **Geocodes** the address with the US Census geocoder (falls back to Nominatim). Both interpolate house numbers along
   the street, so the point is only roughly right: the tool takes the nearest map footprint on that side of the street,
   and the satellite picture is the real check (twice so far it needed `--pick`).
3. **Places** it: the model's front faces the street, square to the footprint; the house body (its `Foundation`) or the
   house with its attached garage, whichever fits the footprint better, is centred on it. When the map has no outline
   there (a new street the footprint data doesn't have yet), the model's own street line is put on the real street,
   across from the address point.
4. **Optimises**: drops the model's own ground, street, curb, sidewalk and lights (the map has its own), cuts the yard's
   driveway and paths off where the map's sidewalk starts, merges every mesh into one draw per material (identical
   materials shared), keeps textures up to 1024 px, meshopt-packs it (`pack-glb.mjs`). The outside is `<name>_lod0`,
   the rooms `<name>_int` (only drawn within 45 m).
5. **Collision**: wall pieces become wall boxes per storey, with doorways left open (a door leaf standing in its frame
   counts as open); furniture (touching pieces grouped), fences, sheds, parked cars and AC units get boxes too. A plain
   shell house with no rooms (one box for the walls) is solid.
6. **Floors** (`house` in the entry): each storey's floor (`*_Floor` objects), porch decks and stoops, and the stairs as
   a ramp from one floor to the next (with a landing at the top). `interiors.js` `storeyAt` puts you on the right one:
   the stairs while you're on them, else the highest floor under your feet. Inside you're in a lit room (warm light).
7. **Clears** the map's building under the house (and under a separate garage) with `clear` boxes.

**Collision in the game (2026-12-04):** on top of the tool's boxes, the game makes collision from the model's own
triangles when it streams in (`src/modelcollide.js`, rules in `src/regions/README.md` under "Collision"), so fences,
sheds, porch posts, the garage and anything the tool missed are solid too. Inside the house's storeys (and 1 m round
them) from each floor to head height it leaves the tool's walls alone, so the doors the tool left open stay open; a door
drawn shut outside the house's storeys is a wall. Check a new house with `cd tools && node scan-models.mjs --only <name>`
(walk, drive, helicopter and bullet probes from 16 sides; nothing should come back but the porch railings).

The game side (`src/landmarks.js`): `own: true` keeps the model's own textured materials, `house` becomes walk-in
floors, `id` names it for story mode, `ruin` is the destroyed version.

## Things to know

- **Merged Microsoft outlines**: the building footprints are partly Microsoft's, and sometimes one outline covers two
  buildings (a house and the neighbour's garage). A `clear` box removes the whole outline, so the neighbour would go
  too. The tool warns when a map outline still overlaps the model. Fix it by trimming that outline in the tile file
  (`data/tiles/<tx>_<tz>.json`, record `b`, the first array is the outline relative to the tile corner). Done once so
  far: 121 S Vail St's garage was in the corner house's outline. A map rebuild (`npm run map`) brings the merged outline
  back; the corner house then overlaps the Vail St garage again (it doesn't disappear), so redo the trim.
- **Draw calls**: Dain's exports have one mesh per board and trim (1,900 meshes for Vail St). Merged, it's about 130
  draws (one per material). Fewer, shared materials in the export would make it cheaper still.
- The textured materials compile the first time a house streams in (a short hitch the first time only).

## For Dain: exporting the next models

The exports so far (three.js `GLTFExporter`) already work. To make them go in with no fixing:

- **Units and axes**: metres, y up, the front door side facing +z (towards the street), the origin roughly in the middle
  of the house at ground level (y = 0 is the lawn). Keep the street, curb and sidewalk in the yard if you like (the tool
  drops them and uses their position as a check), named `Street` (or the street's name), `Curb`, `Sidewalk`, `Ground`,
  inside a `Site` or `Yard` group.
- **Groups**: outside walls in `House_Exterior_*`, the rooms in a group with `Interior` in its name
  (`House_Interior_Floor1`), upstairs in `House_Floor2`, roofs in `Roofs_and_Ceilings`, a garage in `Garage`. The
  main house's base as one box called `Foundation`.
- **Walls**: build each wall from pieces around its openings (as now), not one box with a hole cut in it, and put
  `Wall` in the wall's group name. A wall made as one solid box is treated as solid all the way through.
- **Doors**: leave doorways open, or put the door leaf in as a thin panel 0.7-1.3 m wide and 1.8-2.6 m tall standing on
  the floor; the tool leaves those open so you can walk through. Name them `Front_Door`, `Back_Door`, `Side_Door`, ...
- **Floors and stairs**: each storey's floor as a flat box named `F1_Floor`, `F2_Floor`, `Kitchen_Floor`, ... (ending in
  `Floor`), with a hole where the stairs come up. Stairs in a group named `Stairs`, as a run of step blocks going up in
  a straight line; the top step should end at the upper floor's edge. Porch decks named `Porch`, stoops `Stoop` (an unnamed slab inside a group ending in `Porch`, like `Wrap_Porch`, works too).
- **Furniture**: anything in the interior groups that isn't a wall or floor gets a collision box; keep big pieces as
  their own objects (a couch, a table) rather than one merged blob for the whole room.
- **Textures**: 256-512 px is plenty (1024 at most); PNG or JPEG. Reuse one material for all the boards of the same
  colour: every distinct material is an extra draw call.
- **Lights**: point lights in the file are dropped (the game lights rooms itself). Emissive materials (lamps, screens,
  neon) are kept and glow.
- **Size**: under ~50,000 triangles per house is fine.

## 313 E Pearl St: the WaterTwerks safehouse (destroyed state)

Dain: "This is going to be a villain WaterTwerks safe house, it is later in the story but it is going to blow up in the
mission." The house has an intact model and a ruin (`313-e-pearl-st-ruin.glb`, made by the tool with `--ruin`: the same
house charred black, everything above about 1-2.5 m collapsed into a low heap, the yard left as it is).

- Story mode switches it with `setModelState('313-e-pearl-st', 'destroyed')` (and back with `'intact'`), from
  `src/landmarks.js`; `modelState(id)` reads it. The ruin swaps in at once if the house is loaded, and its collision
  drops to rubble height you can climb over.
- A future mission would: put the player's objective at the house, then on the trigger call the explosion effects there
  (the same `fx` explosion the cars use, a few in a row across the house, plus fire and smoke), shake the camera, and
  call `setModelState` while the screen is full of the blast.
- **Decision (Dain, 2026-12-02): "only for the player in story mode, no mechanics for blowing up in online."** The
  destroyed state is local to the story-mode player: nothing is sent over the network, nothing is saved to the database
  and there is no rules change. In the online world the house always stands. Nothing in online play calls
  `setModelState` (no admin command, no network event, no street event); only story-mode code may. If story progress is
  saved later, the story save should remember it and call `setModelState` again when the player loads in.
