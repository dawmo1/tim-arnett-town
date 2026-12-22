# Geneseo district: Downtown

The non-house buildings of downtown Geneseo, IL (map box x 34600-35700, z 7500-8500): State St from Park St to Main St,
Exchange St, 1st and 2nd St, Center St, Oakwood Ave, City Park and the W Main St plant. They are exterior shells only,
kept basic (Dain: "dont make them super heavy detailed just basic"), and are not enterable, except the walk-in shops and bars
(the three N State St bars: docs/geneseo-plan.md, *Walk-in bars*). There are 72 buildings in 20 files.

## How it's built

- `assets/src/regions/geneseo/downtown-spec.mjs` holds the list of buildings: style, colours, storeys, signs, roof and real name.
  It picks each one by its OSM way id, or by the Microsoft footprint nearest a point, from `data/tiles`. It works out which
  walls face a street (a named road within 32 m straight out) and which are party walls (another footprint 0.9 m out),
  then writes `downtown.json`. `--entries` prints the region entries.
- `assets/src/regions/geneseo/downtown.py` runs Blender in the background with the landmark kit (`assets/src/landmarks.py`).
  It writes one GLB per block (`assets/models/regions/geneseo/dt-*.glb`). Each building's real footprint is walled up to its
  height and stands at its own ground height (the tile's base `y`); the walls carry on 3 m below ground.
- Styles:
  - `shop`: storefronts with transoms, a sign board with the real name, upper windows, a cornice.
  - `office` / `civic`: window bands and a door. Civic buildings also get a lit entrance canopy with raised letters and a
    flagpole.
  - `house`: Italianate / Romanesque blocks with hip roofs, a porch and arched windows.
  - `church`: tall arched windows, a pitched nave roof over the main volume, a square belfry tower and a spire.
  - `fire`: apparatus doors under a gabled green metal roof.
  - `industrial`: metal walls with standing seams and overhead doors.
  - `gas`: a pump canopy with islands and pumps.
  - `shelter` and `stage`.
- Sizes:
  - `_lod0` is 400-6,000 triangles per file. The largest is `dt-w-1st`, 5,952 triangles for 8 buildings.
  - `_lod1` (from 260 m) is 26-380 triangles.
  - Packed with meshopt (`tools/pack-glb.mjs`), each file is 10-60 KB.
- The region entries are in `src/regions/geneseo.js`, between `// --- district: Downtown ---` and `// --- end district ---`.
  - Each entry has a `y`: the lowest building base in the block.
  - Each building gets a 1 m `clear` box at a point inside its footprint, so exactly that map building is dropped, plus any
    duplicate outline overlapping that point.
  - Collision is generated from the models' own walls (`src/modelcollide.js`).
- Rebuild:

```bash
node assets/src/regions/geneseo/downtown-spec.mjs
TAT_ROOT=$PWD/ blender -b --factory-startup -P assets/src/regions/geneseo/downtown.py -- [dt-name ...] [--shots DIR]
cd tools && node pack-glb.mjs ../assets/models/regions/geneseo/dt-*.glb
node ../assets/src/regions/geneseo/downtown-spec.mjs --entries   # paste over the district block if anything moved
```

## Already modelled before (left alone)

- **State Street rebuilt (2026-12-22):** `geneseo-state-st`, `storefronts` and every `shop` building in the `dt-` files come from
  `node assets/src/regions/geneseo/state-street.mjs [file]` (kit.mjs, parts.mjs; no Blender), then fix-zfight, pack-glb, fix-zfight again until --dry says clean, gz-glb.
  It reads `downtown.json` and the walk-in rooms' doors, and carries the other buildings over from the file as it stands, so
  after rebuilding a cluster with downtown.py run it again. Materials `lm_row` / `lm_shop` (src/city/skins.js). The 100
  blocks follow the city's photos of the street (cityofgeneseo.com); the 200 block's fronts are invented.
- `storefronts`: 101-119 N State, west side (Central Bank, the Central Theatre, Katsch, Brown & Ray, Mel Foster).
- `geneseo-state-st`: (Dain's model until 2026-12-22) the 100 block of S State, both rows, including the Geneseo Brewery and Geneneso House.
- `congregational`: First Congregational, 319 S State.
- `bandstand`: City Park.
- Dain's 121 S Vail St and 313 E Pearl St houses.

## Buildings

| File | Building | Address | x, z | Footprint |
|---|---|---|---|---|
| `dt-n-state-w` | Storefront, 1xx N State (by the tracks) |  | 35134.3, 7672.1 | OSM way 1349870540 |
| `dt-n-state-w` | Storefront, 205 N State |  | 35135.2, 7633.7 | OSM way 707268260 |
| `dt-n-state-w` | JW's Shooting Parlor | 207 N State St | 35138, 7619.4 | OSM way 707268537 |
| `dt-n-state-w` | Leamen's Bar & Grill | 209 N State St | 35135.6, 7609.6 | OSM way 707268538 |
| `dt-n-state-w` | Geneseo Donut Shop | 215 N State St | 35132.4, 7597.3 | OSM way 707268049 |
| `dt-n-state-w` | Raelyn's Pub & Eatery | 217 N State St | 35130.7, 7588.6 | OSM way 707267569 |
| `dt-n-state-w` | Tim's Barber Shop | 221 N State St | 35139.1, 7577.8 | OSM way 707266704 |
| `dt-n-state-e` | Barney's Korner Bar & Grill | 206 N State St | 35178.2, 7640.5 | OSM way 707269009 |
| `dt-n-state-e` | Sam's La Roma Pizza House | 103 E Exchange St | 35196, 7644.2 | OSM way 707270736 |
| `dt-n-state-e` | Storefront, 1xx E Exchange St |  | 35208.7, 7647.8 | OSM way 1511787166 |
| `dt-n-state-e` | Commercial building, 1xx E Exchange St |  | 35239.1, 7656.4 | OSM way 707272170 |
| `dt-n-state-e` | Industrial building by the tracks (E Exchange) |  | 35201.1, 7696.3 | OSM way 1502551311 |
| `dt-n-state-e` | Industrial building by the tracks (E Exchange) |  | 35239.1, 7704.9 | OSM way 1502551310 |
| `dt-n-state-e` | Storefront, 218 N State (mansard, by the bank's drive-up) | 218 N State St | 35179.6, 7605 | OSM way 1524582535 |
| `dt-n-state-e` | Central Bank Pavilion (concert stage) | 218 N State St | 35188.6, 7587.5 | OSM way 1499741693 (a stage, not a map building) |
| `dt-kingswood` | Kingswood (United Methodist) Church | 300 N State St | 35181.9, 7563.7 | OSM way 1539355763 |
| `dt-n-state-100e` | Three-storey block, 1st St corner (100 N State) |  | 35178.1, 7774.5 | OSM way 1510720418 |
| `dt-n-state-100e` | Storefront, 1xx N State (east) |  | 35178.1, 7767.8 | OSM way 1349870535 |
| `dt-n-state-100e` | Storefront, 1xx N State (east) |  | 35178, 7761.1 | OSM way 1581450786 |
| `dt-n-state-100e` | Storefront, 1xx N State (east) |  | 35178.2, 7751.5 | OSM way 1581450787 |
| `dt-n-state-100e` | Hair salon, 1xx N State (east) |  | 35178.2, 7742.4 | OSM way 1581450788 |
| `dt-n-state-100e` | Music school, 1xx N State (east) |  | 35178.2, 7736 | OSM way 1581450789 |
| `dt-n-state-100e` | Geneseo Communications | 111 E 1st St | 35215.6, 7752.9 | OSM way 1349870539 |
| `dt-e-1st` | Sweet Marie's (ice cream) | 118 E 1st St | 35240.5, 7809.4 | OSM way 1510725171 |
| `dt-e-1st` | Carl's Barber Shop and The Local Motive | 122 and 126 E 1st St | 35252.9, 7803.9 | OSM way 1500957125 |
| `dt-e-1st` | Apartments behind E 1st St |  | 35254.4, 7904.7 | OSM way 1539345759 |
| `dt-civic` | Geneseo City Hall (and the Chamber of Commerce) | 115 S Oakwood Ave | 35272.4, 7842.4 | OSM way 707561542 |
| `dt-civic` | Geneseo Police Department | 119 S Oakwood Ave | 35281.8, 7874 | OSM way 707561541 |
| `dt-civic` | Geneseo Fire Department | 209 S Oakwood Ave | 35268.4, 7961.6 | OSM way 707246250 |
| `dt-w-1st` | Wells Fargo (parody sign "WELLS CARGO") | W 1st St at Center St | 35073.1, 7756.1 | OSM way 1349870541 |
| `dt-w-1st` | Geneseo Post Office | 120 W 1st St | 35067.7, 7808 | OSM way 1349870542 |
| `dt-w-1st` | Office building, 1xx S Center St |  | 35103.8, 7816.2 | OSM way 1349870543 |
| `dt-w-1st` | Geneseo Vision Center | 112 S Center St | 35082.2, 7847.1 | OSM way 1516080513 |
| `dt-w-1st` | Sunrise Cafe | S Center St | 35023.5, 7830.8 | OSM way 1533075292 |
| `dt-w-1st` | Commercial building, 1xx S Center St |  | 35022.7, 7864.8 | Microsoft |
| `dt-w-1st` | Commercial garage building, 1xx S Center St |  | 35015.7, 7883.6 | Microsoft |
| `dt-w-1st` | Trackside Liquor | W Exchange St | 35082.3, 7659 | OSM way 707561941 |
| `dt-s-state-w` | Geneseo Historical Museum (Italianate white-brick house) | 205 S State St | 35121.7, 7955.1 | OSM way 707246248 |
| `dt-s-state-w` | Stees Brothers Carriage House (museum) | 205 S Center St | 35068.8, 7980.9 | OSM way 707482781 |
| `dt-s-state-w` | Stone & Palmgren (law office) | 211 S State St | 35121, 7981 | OSM way 1524663321 |
| `dt-s-state-w` | VFW Post | 223 S State St | 35134.5, 8032.3 | OSM way 707246249 |
| `dt-s-state-w` | Daniels Family Dentistry | 215 S Center St | 35069.4, 8004.5 | OSM way 1533421758 |
| `dt-s-state-w` | Fehlman Dental Practice | 116 W 2nd St | 35070.5, 7947 | OSM way 707482782 |
| `dt-s-state-w` | Hair salon, W 2nd St |  | 35057.6, 7947 | OSM way 1526852867 |
| `dt-s-state-e` | Storefront, 2nd St corner (200 S State east) |  | 35186.2, 7942.3 | OSM way 1349870538 |
| `dt-s-state-e` | Storefront, 2xx S State (east) |  | 35189.1, 7962.9 | OSM way 1349870537 |
| `dt-s-state-e` | Office, 2xx S State (east) |  | 35186.4, 7988.1 | OSM way 707246247 |
| `dt-s-state-e` | Commercial building (cross-shaped hip roofs), 2xx S State (east) |  | 35193, 8017.9 | OSM way 707227779 |
| `dt-s-state-e` | Central Schoolhouse Inn (historic school) | 115 E North St | 35234.3, 8031.1 | OSM way 1562267643 |
| `dt-presbyterian` | First Presbyterian Church | 133 E North St | 35279.9, 8038 | OSM way 707227573 |
| `dt-concordia` | Concordia Lutheran Church | 316 S Oakwood Ave | 35357.1, 8108.1 | OSM way 707228000 |
| `dt-first-lutheran` | First Lutheran Church | 114 E Main St | 35218, 8411.8 | OSM way 707245106 |
| `dt-main-oakwood` | Shell gas station (parody sign "SHELLCO"): store | 425 S Oakwood Ave | 35279.4, 8341.1 | OSM way 1510425790 |
| `dt-main-oakwood` | Shell gas station (parody sign "SHELLCO"): pump canopy | 425 S Oakwood Ave | 35288.6, 8336.5 | OSM way 1510425789 |
| `dt-main-oakwood` | Commercial garage, E Main St |  | 35249, 8297.6 | OSM way 1562167621 |
| `dt-main-oakwood` | Two-storey commercial block, E Main St |  | 35224.8, 8338.6 | OSM way 1562167618 |
| `dt-main-oakwood` | Doctors' office, E Main St |  | 35196.3, 8333.1 | OSM way 1562167619 |
| `dt-main-oakwood` | Storefront, 1xx E Main St (south side) |  | 35184.4, 8387.2 | OSM way 1562263016 |
| `dt-w-main` | Atkinson Hall (1892, Romanesque Revival; American Legion Shearer Post 350) | 108 W Main St | 35110.3, 8397.1 | OSM way 1580332977 |
| `dt-w-main` | Office, W Main St (south side) |  | 35134.3, 8395.5 | OSM way 1508659177 |
| `dt-park` | City Park picnic shelter |  | 35033.8, 8264.6 | OSM way 706132437 |
| `dt-park` | City Park restroom pavilion |  | 35082.2, 8271 | OSM way 706132436 |
| `dt-park` | City Park amphitheatre roof |  | 35082.1, 8260.6 | OSM way 1530739533 |
| `dt-w-main-plant` | Manufacturing plant, W Main St (see Sources) | 420 W Main St area | 34664.3, 8450.3 | OSM way 295266133 |
| `dt-union-federal` | Union Federal Savings & Loan | W Main St | 34750.9, 8411.1 | OSM way 1507582164 |
| `dt-apartments-w` | Apartment building, W Pearl St |  | 34965.1, 8190.2 | OSM way 707078667 |
| `dt-w-exchange` | Commercial building, N Center St |  | 35023.4, 7559 | Microsoft |
| `dt-w-exchange` | Warehouse by the tracks, W Exchange St |  | 34970.5, 7628.2 | Microsoft |
| `dt-e-exchange` | Wirth Plumbing Heating Cooling | 133 E Exchange St | 35279.1, 7657.1 | OSM way 1524720864 |
| `dt-e-exchange` | Commercial building, N Oakwood Ave at the tracks |  | 35327, 7670.7 | Microsoft |
| `dt-e-exchange` | Commercial building, E Exchange St |  | 35362.7, 7639.1 | Microsoft |
| `dt-e-exchange` | Commercial building, N Sommers Ave |  | 35249.2, 7591.9 | Microsoft |

National chains keep the game's parody names (`src/city/names.js`): "WELLS CARGO" for Wells Fargo and "SHELLCO" for Shell.
Local businesses use their real names.

## Sources

- **Map data:** footprints, names, addresses and storey counts come from OpenStreetMap (api.openstreetmap.org map call,
  2026-12-07) and from the Microsoft footprints already in the map data.
- **Satellite:** roof colours and shapes come from Esri World Imagery: the green metal fire-station roof, the white flat
  roofs, Concordia's dark gable, the shadow of First Lutheran's steeple and the hip roofs on S State.
- **Geneseo Historical Museum, 205 S State:** "the large, white brick corner home", a 27-room 1800s Italianate house
  (geneseohistoricalmuseum.com/about-1; traillink.com).
- **Atkinson Hall, 108 W Main:** built in 1892 as the music hall of the Geneseo Collegiate Institute, Romanesque Revival with
  an arched entrance and arched windows. American Legion Shearer Post 350 since 1926; NRHP 2003 (Wikipedia, "Atkinson Hall
  (Geneseo, Illinois)").
- **Churches:**
  - Concordia Lutheran, 316 S Oakwood (LCMS locator, churcheslist).
  - First Presbyterian, 133 E North St (PC(USA) church trends).
  - First Lutheran, 114 E Main St (churcheslist; founded 1856).
  - Kingswood / First United Methodist, 300-302 N State (christianity.com directory, churcheslist).
- **Offices and civic buildings:** Geneseo Communications, 111 E 1st St (CB Insights, NAICS list). City Hall and the
  Chamber of Commerce at 115 S Oakwood, Police at 119 S Oakwood, Fire at 209 S Oakwood and the Post Office at 120 W 1st
  are OSM addresses (docs/regions/geneseo.md).
- **The W Main St plant:** 420 W Main St is Springfield Armory's address of record (FFL listing). The company has since
  built a new plant on Weber Rd, so the model has no sign.

## Not verified / guesses

- **Facades:** with no street-level photos, the brick colours, storefront bays and window counts are typical for each type.
  The roof colours and shapes do come from the satellite picture.
- **Church towers:** their positions on the street front are guesses. First Lutheran's matches its shadow.
- **Unnamed footprints:** the storefronts on N State and E 1st only say what they sell. Modelled by type with no sign: the white-roofed
  commercial buildings on E Exchange, N Oakwood, N Sommers and N Center, and the warehouse by the tracks on W Exchange.
- **Spires:** bullets can pass through the tops of the church spires (thin cones), as with the other church models.
- **Alleys:** some rows' generated collision boxes touch the alleys (service lanes) behind them, exactly where the real
  footprints are.
- **Screenshots:** in-game shots were taken headless only (software rendering, about 1 fps). Real frame rates are not
  checked.

## Skipped

- Houses, garages and sheds (the house agent's job), and house-like offices with no information to go on (1562263036 on
  S State; Step Ahead Foot Care, 1499742636).
- The dark L-shaped building at N Center & W Exchange (the Microsoft footprint at 35023, 7596). Its use is unknown; it
  could be a large house or apartments.
- Small park structures:
  - the City Park gazebo at 35082, 8318 (about 7 m across, too small to be in the map's building data);
  - the Anderson Park and E North St pavilions (35533, 8409 and 35618, 7966).
- Microsoft footprints that sit on empty lots in the satellite picture, so are demolished: 35013, 8039 and three on S Center St.
