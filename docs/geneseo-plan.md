# Geneseo 1:1 plan (2026-12-07)

Dain: "I want all of Geneseo to be modelled out and heavily detailed like those houses I sent you. Dont add in any
fictional buildings /stores like Arnett Arms and other stores just make it 1:1." Later notes from Dain: keep the modelling
**basic** (right shape, size, materials, colours and signature features, kept light); buildings are **exterior only**,
not enterable, unless Dain names one.

Region: `src/regions/geneseo.js`, bounds x 33350-37750, z 4650-10850 (game metres). The notable buildings are being
researched and modelled by four district agents; this file covers the foundation: what was fictional and where it went,
the building counts, and the house style guide for the procedural house generator.

## 1. Fictional places removed / re-homed

Geneseo is now a **1:1 town**: `src/regions/index.js` `REAL_ONLY` lists its bounds, and `realOnly(x, z)` switches off
everything the game makes up there. Other towns are unchanged.

| What the game did in Geneseo | Now |
|---|---|
| **Arnett Arms** (gun store) and **Tim's Threads** (clothes): a walk-in fictional building near the town centre, knocking down the real building(s) on its lot (`economy.js`, every town over 1,500 people) | Skipped in Geneseo. Re-homed (see the table below) at **JW's Shooting Parlor** and **Four Seasons** |
| **Robbable gas stations / corner stores**: up to 2 per 2 km chunk, made-up names (`ROB_NAMES`, e.g. "Geneseo Gas & Grub"), each a fictional walk-in building on a new lot | Skipped. Every real gas station / corner store / liquor store gets a counter ring at its real door under its real (or chain-parody) name: snacks, drinks, basic rounds. **No robbing in Geneseo** (robbing needs a walk-in room with a clerk, which would be a fictional building) |
| **Bars**: the 3 real OSM bars got parody names (`BAR_NAMES`) and a fictional walk-in bar building | Real names. Since 2026-12-07 (Dain: "just the stores") each is a walk-in bar inside its own building in the downtown model: see *Walk-in bars* below |
| Unnamed storefronts: a made-up lit sign from `SIGN_NAMES` ("Tim's Diner", "Arnett Hardware", ...) | No sign unless the building has a real (OSM / region) name |
| Strip pads with no name: a random parody fast-food sign (`STRIP_FOOD`) | No sign |
| Unnamed big boxes: a random parody big-box name (`BIGBOX`) | No sign (the vestibule and cart corrals stay) |
| Downtown neon blade signs with made-up names | Only on buildings with a real name |
| Painted "ghost" ads on old brick walls (`GHOST`: "TIM ARNETT & SONS", ...) | None |
| OSM billboards with made-up ads ("TIM ARNETT INJURY LAW", "ARNETT ARMS - GUNS", ...) | Real local advertisers: Central Bank Illinois, Hammond-Henry Hospital, Geneseo Communications, Historic Downtown Geneseo, Wyffels Hybrids (actual billboard content unknown) |

Not in Geneseo already (checked): Arnett Auto (Davenport only), e-bike docks (Quad Cities riverfront only), the casino,
landmark halls, safehouses (story mode only; Dain's houses and the 313 E Pearl St WaterTwerks safehouse are kept as they
are). Kept as is: the walk-up "Hospital pharmacy" ring at the real Hammond-Henry Hospital; street events (scripted people
and cars, no buildings); radio jokes. The OSM repair shops / police / fire / hospital are real.

**The real businesses used** (`stores` in `src/regions/geneseo.js`; counter ring at the front door, `kind` = what E opens):

| Feature | Real business | Address | Ring at (x, z) | Source |
|---|---|---|---|---|
| Gun shop (`guns`: ammo, loadouts, armor) | JW's Shooting Parlor | 207 N State St | 35150, 7619 (State St sidewalk; OSM bldg 707268537) | gunmade.com FFL listing; geneseo-il.yiftee.com |
| Clothes (`clothes`) | Four Seasons (women's apparel) | 110 S State St | 35161, 7840 (State St sidewalk, in the State St district model) | uschamber.com profile; yiftee |
| Bar | Raelyn's Pub & Eatery | 217 N State St | 35151, 7588 | OSM 707267569 |
| Bar | Leamen's Bar & Grill | 209 N State St | 35150, 7610 | OSM 707268538 |
| Bar | Barney's Korner Bar & Grill | 206 N State St | 35167, 7639 (west wall, on State) | OSM 707269009 |
| Corner store (`mart`) | Hometown Express (Amoco) | 106 S Chicago St | 36189, 7854 | GasBuddy; IL State Fire Marshal UST list |
| `mart` | Casey's ("Cassie's") | 100 Bestor Dr | 35036, 10044 (forecourt edge) | GasBuddy |
| `mart` | Casey's ("Cassie's") | 837 N College Ave | 34900, 6508 (forecourt edge) | GasBuddy |
| `mart` | Phillips 66 / Mini Mart ("Fillips 66") | 525 W Main St | 34420, 8340 | GasBuddy; OSM 1513285190 |
| `mart` | Shell ("Shellco") | 425 S Oakwood Ave | 35301, 8337 | GasBuddy (state record: Gem Mart) |
| `mart` | BP ("B&P Gas"; OSM shop "Homecity Express") | US 6 East | 35512, 9245 | OSM 1515134983 |
| `mart` | Beck's (BP fuel) | S Oakwood Ave at I-80 | 34924, 10060 | OSM 1510425786 |
| `mart` | Trackside Liquor | W Exchange St | 35085, 7646 | OSM |

New parody names (`src/city/names.js` PARODY, national chains): Phillips 66 -> Fillips 66, Amoco -> Amogo, DQ -> Dairy
Duchess, NAPA -> NAPPA Auto Parts, Carquest -> CarQuess Auto Parts, Scooter's Coffee -> Scootin' Coffee, Best Western -> Best
Eastern, Edward Jones -> Edwin Jones, State Farm -> Steak Farm Insurance, American Family Insurance -> American Familia
Insurance. Blain's Farm & Fleet -> Blane's Farm & Field, U.S. Cellular -> U.S. Cellphone. Local and regional names stay real (Beck's, Hometown Express, Central Bank Illinois,
Ed Morse Ford, Turpin Motors ...).

**Uncertain:** the BP's OSM shop name "Homecity Express" (likely a mistyped Hometown Express; the BP address is given as
365 US Hwy 6 E by GasBuddy/Oilmonster, not checked against the point); whether Four Seasons still trades (2026 listings
say yes); real billboard content. Katsch Boutique (113 N State, clothing) is a second option for the clothes counter.
Corner stores and bars could get walk-in rooms later if Dain names them (then their real building is modelled with a room).

**Walk-in shops (Dain, 2026-12-07: "make it so you can still rob these stores", "Just the stores").** The gun shop, the
clothes shop, every gas-station shop and Trackside Liquor are now walk-in rooms inside their real buildings (`src/walkin.js`;
a `stores` entry with `model` and `room`). When the district model streams in, `landmarks.js` cuts a doorway through its
facade (the near level's triangles in the facade slab are clipped round a 1.9 x 2.45 m opening) and adds the room as one
of the model's halls, so the model's own walls make no collision at floor level round it; `interiors.js` builds the room
(inner walls with the door gap, floor, ceiling, counter, clerk, aisles / coolers / gun racks / clothes racks). Hold-ups,
the silent alarm, the cops and hiding inside are the corner stores' (`main.js` `updateRobbery`; `robbable` lets the gun
and clothes shops be robbed too). The counter rings for these are gone. Doors: on the model's shop front, which faces the
pumps at every gas station (checked on aerial photos): Hometown Express S, Cassie's Bestor Dr W (the entrance bay), Cassie's
College Ave E, Fillips 66 S, B&P Gas S, Beck's E, Shellco N (its glass front), Trackside Liquor S (the model's front, to
the tracks), JW's and Four Seasons on State St. Every gas-station store building was already in the models (the
"forecourt edge" rings were only the old counter spots). The bars are a separate job.

### Walk-in bars (2026-12-07)

Raelyn's Pub & Eatery (217 N State), Leamen's Bar & Grill (209 N State) and Barney's Korner (206 N State) are walk-in
rooms inside their real buildings (`dt-n-state-w`, `dt-n-state-e`), with everything the bars elsewhere have: the counter
and drinks menu (plus a grill menu, `venues.js` MENUS.grill), stools, booths (a drink rail in narrow Leamen's), regulars,
pool, darts, passing out, and the hold-up (a real aim at the bartender). How it works:

- `src/regions/geneseo.js` `stores`: each bar has a `room` {x, z, w, d, rot, y, door, bay}: the rectangle inside the
  footprint (inset 0.2 m from the walls, 0.5 m behind the shop front), the model's base height, and where along the front
  the doorway is (the centre of one storefront bay of `downtown.py`'s `storefront`, bay = half its glass width).
- `economy.js` `insideStore`: a walk-in store with no lot of its own (no ring, nothing knocked down).
- `landmarks.js` `cutWalkIns`: that bay's glass and the panel under it are cut out of whatever model draws them, and the
  model makes no collision in the room (+1 m) to head height (a hall in `meshSolid`).
- `interiors.js`: the room's floor goes on top of the map's ground in there; the walls' inner faces, a ceiling at the
  transom (3.9 m), a glazed doorway with side lights in the cut bay, then `fitBar` lays the bar out for the room's size.
- Rooms: Leamen's 5.95 x 21.9 m (door in the north bay of its 2), Raelyn's 9.96 x 20.7 m (door in the setback front on
  the patio side; its narrow State St front part is not part of the room), Barney's 18.9 x 15.7 m (middle bay of 5 on
  State; the angled back wedge is not part of the room). Real interior layouts are not known; these are typical.

## 2. Building counts (built tile data, `data/tiles`, inside the region bounds)

Counted with the game's own building classifier (`src/city/areas.js` `applyArchetypes`); about 88 % of the outlines are
Microsoft footprints with no tags, so the split is by shape, roof and area. Canopies (gas pumps, drive-thrus) left out.

| Kind | Region bounds | Inside the town limits |
|---|---|---|
| House (pitched roof, under 420 m²) | 2,694 | 2,612 |
| Small flat/unknown outlines 40-420 m² (mostly detached garages and outbuildings, some houses) | 572 | 547 |
| Garage / shed (tagged or under 40 m²) | 36 | 35 |
| Apartment (tagged) | 19 | 19 |
| Commercial (downtown core, strip, retail/office tags) | 139 | 134 |
| Church | 17 | 16 |
| School (OSM-tagged buildings) | 6 | 6 |
| Civic (hospital, fire, public) | 5 | 5 |
| Industrial | 23 | 15 |
| Other large, untagged (over 420 m²: apartments, commercial, ag) | 111 | 98 |
| Farmhouse | 132 | 44 |
| Farm outbuilding (barn, machine shed, bin, silo) | 201 | 94 |
| **Total** | **3,949** | **3,619** |

The game's house archetypes for the 2,694 houses: bungalow 761, ranch 620, cottage 593, victorian 501, foursquare 219.

## 3. Notable buildings (short; the district agents own the full list)

OSM points (game x, z) for the anchors: City Hall / Police 115-119 S Oakwood (35272, 7842), Fire Dept 209 S Oakwood
(35264, 7965), Post Office 120 W 1st (35068, 7808), Library (36079, 6684), Historical Museum 205 S State (35122, 7956),
Hammond-Henry Hospital (35024, 7045), water tower (34819, 6871), Geneseo High 700 N State (r20810336, ~35300, 6600),
Middle School 333 E Ogden, Northside (35331, 7290), Southwest (34834, 8754), Millikin (35869, 9122), St Malachy church and
school (35918, 6715), Central Schoolhouse Inn (35234, 8031), Geneseo Communications (35221, 7752), Community Center and
pool (35931, 7994), Richmond Hill Players (34347, 9636), Walmart (35210, 10043), Hy-Vee (34872, 9952), Fareway (35952,
9244), Blain's Farm & Fleet (36242, 9460), Best Western (34850, 9874), Wyffels Hybrids (33519, 8337), Illinois Foundation
Seeds (36743, 8460), Maple Bluff Golf Club (37321, 10377). Churches: see `docs/regions/geneseo.md`.

## 4. House style guide (for the procedural generator)

Geneseo ("Victorian Geneseo", founded 1836) has one of the larger sets of 19th-century houses in western Illinois. Keep
houses light: right massing, roof, porch, colour; a few signature details per type.

- **Old town round downtown** (roughly North St to Main St / US 6 and Center St to Chicago St, plus N and S State,
  Oakwood, College, Pearl, Exchange): 1860s-1900s. **Italianate** (2 storeys, low hip roof, deep eaves on paired brackets,
  tall narrow windows with hood moulds, often a cupola or bay; brick or clapboard), **Queen Anne** (asymmetric, steep
  cross gables, a round or polygonal corner tower, wrap-around porch with turned posts and spindles, fishscale shingles in
  the gables, 2-3 colour paint), a few **Greek Revival / Gothic Revival** gable-front cottages. Painted clapboard in white,
  cream, grey-blue, sage, yellow, with dark green / maroon / black trim; some red-brick Italianates. Detached garages and
  carriage houses on the alleys behind.
- **Ring round it** (north to the railroad and Ogden, east past Chicago St, west to Vail St): 1900-1940. **American
  foursquares** (2-storey box, hip roof, hipped dormer, full-width front porch on square or tapered posts) and **Craftsman
  bungalows** (1.5 storeys, low gable or clipped roof, shed dormer, deep porch on battered piers, exposed rafter tails),
  clapboard or narrow siding in muted colours, some stucco. Small detached garages at the back off the alley.
- **Post-war** (1950s-70s: south of Main toward Southwest and Millikin schools and I-80, west along US 6, east of the
  middle school): **ranches** (1 storey, low gable or hip, picture window, brick or stone wainscot under siding, attached
  1-2 car garage), **split-levels and raised ranches**, a few Cape Cods. Siding in white, tan, pale green, pale blue;
  brown or black shingles.
- **Newer subdivisions** (1990s-2020s: Country Manor round Robin Ct in the north-east, Maple Leaf Heights on Darnall Dr
  north of the high school, the far south-west and east edges): 2-storey traditionals and large ranches, vinyl siding in
  grey, beige, white, with stone veneer on the front, gabled front porches or stoops, front-facing 2-3 car attached
  garages, wide concrete driveways.
- **Farmsteads** at the edges: white or red gabled farmhouses with a porch, red or grey barns, steel machine sheds, grain
  bins.
- Porches: wrap-around (Queen Anne), full-width (foursquare / bungalow), small gabled stoop (ranch / newer). Roofs are
  asphalt shingle (dark grey, brown, black); metal on some sheds and barns.

Neighbourhood bounds above are approximate (from the street grid and the game's era rules), not surveyed. Dain's own
houses (121 S Vail, 931 Robin Ct, 828 Darnall Dr, 313 E Pearl, 525 H K Robinson Dr, the State St block) are the detail
reference and stay as they are.

## Sources

gunmade.com/stores/illinois/geneseo/jw-s-shooting-parlor-44471; geneseo-il.yiftee.com (JW's Shooting Parlor, Katsch
Boutique, Four Seasons); uschamber.com (GWK Enterprises dba Four Seasons Women's Apparel); gasbuddy.com/gasprices/illinois/geneseo;
webapps.sfm.illinois.gov (UST facility records); oilmonster.com (BP, 365 US Hwy 6 E); naicslist.com (Pro/Tech Auto Body);
OpenStreetMap (ids above); docs/regions/geneseo.md for the rest.
