# Geneseo north side: non-house buildings

District box: map x 33350-37750, z 4650-7500 (from the Hennepin Canal / farms on the north edge down to Wells St and
North / Park St). Every notable building here that isn't a house is modelled: basic, recognisable exteriors on the real
footprint, not enterable. Houses, garages and sheds are left to the house generator.

- **Source:** `assets/src/regions/geneseo/north.py` (Blender, uses the landmark kit in `assets/src/landmarks.py`).
  Footprints and ground heights come from the map tiles (OSM ids or Microsoft outlines), saved in
  `assets/src/regions/geneseo/north_footprints.json`. Build: `TAT_ROOT=$PWD/ blender -b --factory-startup -P
  assets/src/regions/geneseo/north.py -- all` (or names), then `cd tools && node pack-glb.mjs
  ../assets/models/regions/geneseo/north-*.glb` (meshopt). The `.blend` copies go to `TAT_BLEND` (not kept).
- **Placement:** `src/regions/geneseo.js` `models`, the block between `// --- district: North side ---` and
  `// --- end district ---`. Each entry: anchor = the main footprint's centre, `y` = the footprint's ground
  (60 % of the way from its lowest to highest point; walls carried down below the lowest), small `clear` boxes inside
  each replaced footprint (they knock out just that OSM / Microsoft building), no hand `solid` boxes (collision is
  generated from the walls by `src/modelcollide.js`). Every model has a `_lod1` (massing, window bands, roofs).
- **Style:** flat window panes on the walls (2 triangles each), the real number of storeys, roof shape (flat with
  parapet, hip, gable, gambrel, pyramid), wall colours typical for each building, lettered signs (glow at night) with
  the real names; the one national chain, Casey's, uses the game's parody name **Cassie's** (`src/city/names.js`).
- **Size:** 28 files, 46-2,300 triangles each near (hospital the largest), 3-80 KB each.

## Buildings done

| File (`north-…`) | Building | Address | Map x, z | Sources / notes |
|---|---|---|---|---|
| highschool | Geneseo High School (Maple Leafs) + Ted McAvoy Career and Technical Education Center + Bob Reade Field stand | 700 N State St | 35226, 6621 | OSM r20810336, 1500639863, kiosk 1511784914; address from OSM. Tan brick, kelly-green band, main sign on the State St side. The taller gym block's position is a guess (middle of the building). |
| hospital | Hammond-Henry Hospital | 600 N College Ave | 35008, 7093 | OSM r21752070 (unnamed in OSM); address: hammondhenry.com, webmd, AHD. 3 storeys (OSM height 12.8 m), entrance canopy and sign on College Ave, EMERGENCY sign north. Some wings are really lower. |
| middle | Geneseo Middle School | 333 E Ogden Ave | 35595, 6632 | OSM r6456431. Brick, taller gym block, signs north and south (Ogden Ave side). |
| northside | Northside Elementary | 415 N Russell Ave | 35337, 7304 | OSM 707233511 (school, no name); address: schooldigger / greatschools / allk12. Entrance on Russell Ave. |
| malachy | St. Malachy Catholic Church and School (+ pavilion) | 595 E Ogden Ave | 35914, 6723 | OSM 435653817, pavilion 707248319; gcatholic.org (parish 1866), Catholic Post (school connected to the church, parish centre 2010). The fan-shaped south part is drawn as an octagonal sanctuary with a pyramid roof and cross: the real roof form is not verified. |
| kingswood | Kingswood Church | 300-302 N State St | 35207, 7480 | OSM 707265911 (OSM height 16 m); church directories list 300 and 302 N State St. Red-brick gabled sanctuary facing State St with a corner tower: the tower's position and the brick are not verified. |
| grace | Grace United Methodist Church | 318 N Center St | 35080, 7392 | OSM 707266380; address: churcheslist, christianity.com, learnofchrist. Gable sanctuary, small white steeple, front on Center St. |
| efree | Geneseo Evangelical Free Church | 914 N Chicago St | 36209, 6381 | OSM 1507583051 (brick, colour #a38153 in OSM, height 16.2 m); address: church directories. |
| maplecity | Maple City Apartments | 624 E Wells St | 36043, 7328 | OSM 1499749139 (7 levels); apartments.com / seniorliving.org: 7 storeys, 63 units, senior apartments. |
| library | Geneseo Public Library | 805 N Chicago St | 36078, 6686 | OSM 506107986 (name + address). One storey, hipped roof, entrance on Chicago St. |
| woodridge | WoodRidge Supportive Living | 620 Olivia Dr | 36077, 6544 | OSM r7382664 (name + address). Two storeys, sided, hipped roof. |
| gfac | Geneseo Foundation Activity Center (GFAC) | N State St (by the high school) | 35236, 6473 | OSM 435459483 (name, height 11.9 m). Brick base + metal fieldhouse. No address found online. |
| d228 | Geneseo CUSD 228 district office | N Chicago St | 36201, 6847 | OSM 1500640197 (educational_institution, name). |
| vandemore | Vandemore Funeral Home | 580 E Ogden Ave | 35885, 6872 | OSM 1544379573; address: funeralfinder / vandemore.funeralhome.us.com. Brick, hipped roof, white portico facing Ogden Ave (style not verified). |
| humane | Henry County Humane Society | 14606 Roos Hill Rd | 35596, 5050 | OSM 1505113396 (name + address). |
| armory | Springfield Armory plant and headquarters | 650 N 2250th Ave (on Weber Rd per the press) | 34382, 5353 | OSM 1495379392 (name, address, industrial); springfield-armory.com press release (2021 groundbreaking), Geneseo Republic via Yahoo (about 200,000 sq ft, north-west Geneseo). Light-panel box, glass office front and the name on the road (north) side, loading docks south. Real local company HQ, kept under its real name. |
| caseys | Casey's General Store (parody: Cassie's) + fuel canopy | 837 N College Ave (IL 82) | 34886, 6539 | OSM 1515076801 (convenience), canopy 1515076800; Illinois UST register (Casey's #2313, 837 N College Ave), GasBuddy. Three pump islands. |
| college-bin | round cone-roofed steel building | N College Ave at Smith St | 34964, 6557 | OSM 1532942215 (roof:shape cone, 23 m across). What it is isn't known; drawn as a corrugated steel round building / bin. |
| wells-bin | round steel bin | west of W Wells St | 34252, 7314 | OSM 1547005047 (round, 21 m across). Drawn as a steel bin; use not verified. |
| wells-yard | 4 steel buildings by the bin | west of W Wells St | 34234, 7364 | OSM industrial 1547005044, 1547005045, 1547057336 and 1547005046. |
| cofc | Church of Christ | 13681 N 2150th Ave | 34048, 6847 | OSM 707248973; address: churcheslist / churchfinder. Gable + small white steeple (OSM height 18.6 m). |
| newlife | New Life Fellowship - Geneseo Campus | W Elk St | 34009, 6957 | OSM 707248972 (name). No street address found. |
| dentist | dental office | E Ogden Ave | 35999, 6851 | OSM 1539364775 (amenity=dentist, no name): no sign. |
| social | brick social hall | W Elk St | 34884, 6972 | OSM 1503220019 (amenity=social_centre, brick, 2 levels, no name): no sign. |
| gorman-s | steel shops, warehouses, the commercial building on the IL 82 corner, 4 storage-unit rows | Gorman Dr / JP Edwards Rd / N 2250th Ave | 34767, 5372 | OSM 743623554-57, garages 743623559-60, 1527611561-62 + Microsoft outline. No business names in OSM: no signs. |
| gorman-n | 7 steel buildings | Gorman Dr / IL 82 | 34692, 5482 | Microsoft outlines. |
| farm | farmstead: red gambrel barn, machine shed, 5 grain bins | west of IL 82 on the north edge | 34687, 4724 | OSM 1547005032-38 (farm_auxiliary, barn, round bins). The farmhouse (OSM 1547005030) is left to the houses. |
| roos-hill | steel building | Roos Hill Rd | 35923, 5052 | OSM 1505113392 (no name). |

## Checks

- `node tools/scan-models.mjs --quick` (north models): no walk / drive / air holes. Minor: a few bullet rays through
  steep roof slopes (Grace steeple top, the barn's gambrel), small `ghost` counts (posts at the Casey's canopy), and
  `road` hits on **service** lanes only: the hospital's north end and the Wells St yard sit on OSM service drives as
  the real footprints do.
- `node tools/scan-placement.mjs --region geneseo`: 0 violations.
- Headless game shots (port 8851, Firebase blocked): every model stands on its footprint with the map's box gone.

## Not done / left

- No interiors (by design). Real facade photos were not available, so colours and details are typical for each
  building type, not matched to photos; the sign texts are the real names.
- Skipped: the Hennepin Canal structures (the canal's bridges come from the map; no lock or aqueduct inside the box),
  Ikes Park (Izaak Walton League, 22870 IL 82) shelter and toilets by the canal (OSM 942870176, 865792668: tiny),
  the small government building on N College Ave (OSM 1515074631, 164 m², no name), Cole Cabin (14798 Roos Hill Rd,
  a cabin), the L-shaped building on IL 82 at the north edge (OSM 1525013824, no name), the static caravans at
  Green Acres, and the Microsoft outlines near Grange Rd (36225-36366, 5680-5704: probably houses / outbuildings).
- Richmond Hill Park (z ~9480) is outside this district.
