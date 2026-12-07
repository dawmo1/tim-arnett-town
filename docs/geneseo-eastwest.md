# Geneseo: east and west sides (non-house buildings)

District: the middle band of Geneseo either side of downtown, game z 7500 to 8500; west box x 33350 to 34600, east box
x 35700 to 37750. Every notable building here that isn't a house, garage or shed is modelled basic but recognisable:
the real footprint (the map's own OSM / Microsoft outline, read straight from `data/tiles`), height, roof shape, colours
from satellite imagery, and the signature parts (shop fronts and signs, overhead doors, fuel canopies and pumps, grain
bins and the elevator leg, the church cross). Exterior only, nothing is enterable.

- Source: `assets/src/regions/geneseo/eastwest.py` (Blender, background). `-- all` rebuilds every cluster; one GLB per
  small cluster, `assets/models/regions/geneseo/ew-<name>.glb`, then `node tools/pack-glb.mjs` (meshopt).
- Region entries: `src/regions/geneseo.js` `models`, the block between `// --- district: East and west sides ---` and
  `// --- end district ---`. Each entry gives `y` (the cluster's first building's ground, from the tile data) instead of
  `ground: true`, and every building inside a cluster sits at its own footprint's ground height, so a cluster on a slope
  doesn't float or sink. Walls carry on 3 m below ground.
- `clear`: a 1 m box at a point inside each replaced footprint drops just that footprint from the tiles.
- Collision is generated from the triangles (`src/modelcollide.js`); doors are drawn shut, so nothing here can be walked into.
- National chains get parody names on the model signs: Amoco -> AMOGO, Phillips 66 -> FILLIPS 66, Carquest ->
  CARQUESS AUTO PARTS, Champs Chicken -> CHOMPS CHICKEN. Local businesses keep their real names.
- Colours and roof shapes are from Esri World Imagery (satellite) unless a source says otherwise. Wall colours of most
  buildings are not visible from above and are plausible guesses [U].
- Coordinates are game metres (x east, z south). Sources: OpenStreetMap (ids below; Overpass, Dec 2026), Esri World
  Imagery, and the listings named per building.

## East side

| Building | Address | Model (file) | Footprint centre x, z | Notes / sources |
|---|---|---|---|---|
| Geneseo Community Center | 541 E North St | ew-community-center | 35926.8, 8006.8 | OSM w707086398 (Geneseo Park District). Brick, dark flat roof, sign on the south front [U look] |
| Geneseo Indoor Community Pool | 541 E North St | ew-community-center | 35891.9, 7968.7 | OSM w707086397 |
| Growth Inc Child Care Center | 541 E North St | ew-community-center | 35983.3, 7993.8 | OSM w1503489421 |
| John & Carla Edwards Aquatic Center bathhouse and pool buildings | E North St | ew-aquatic | 35818.7, 8043.3; 35853.8, 8036.0; 35810.1, 8015.4 | OSM w331477831 (the centre), w707086395, w1501215744. The existing region sign stays. Slides / shade sails not modelled |
| Geneseo power plant (municipal, oil/gas, 29.4 MW, 1957) | E North St | ew-power-plant | 35763.8, 7979.2 | OSM w1088042250 (plant area), w707482166; roof stacks from satellite. Plus a small metal shed (35818.8, 7975.4) |
| Erdman Construction LLC | 101 S Chicago St | ew-chicago-strip | 36103.2, 7799.6 | OSM w707482029 |
| 105 S Chicago St (Chicago Street Sunshine tanning, Edward Jones) | 105 S Chicago St | ew-chicago-strip | 36101.9, 7857.0 | OSM w707482027, nodes 13832502047 / 13832502048. Sign shows the tanning shop only |
| Carquest Auto Parts | S Chicago St | ew-chicago-strip | 36111.1, 7881.0 | OSM w707481748. Sign: CARQUESS AUTO PARTS |
| Storage-unit rows | behind 101 S Chicago | ew-chicago-strip | 36053.9, 7833.7; 36064.7, 7826.4 | OSM w707482031 / w707482032 (garages) |
| Hometown Express (Amoco fuel, Champs Chicken) | 106 S Chicago St | ew-hometown-express | 36189.2, 7845.1 | OSM w707480708, w1547581103 (fuel), node 13832502042; canopies w1514142102 / w1514142103; propane tanks w1505143640 / 641 |
| Edwards Ready Mix Concrete | 210 S Chicago St | ew-edwards | 36185.7, 8047.4 | OSM w707192996 (operator Hahn Ready Mix); cement silo from the OSM silo point (14 m), conveyor from satellite |
| JF Edwards Construction | S Chicago St | ew-edwards | 36196.1, 8124.7; 36177.3, 8141.2 | OSM w922511005, w707192280. Plus warehouses w707192997 and w707192508 |
| Elite Engine (and the builder's shop beside it) | S Chicago St, west side | ew-edwards | 36118.3, 8049.1; 36111.5, 8040.2 | OSM w707480770, w1500970331 |
| Grain bins and elevator leg | off S Chicago St, by the railroad | ew-elevator | bins 36511.7, 7939.2 to 36547.9, 8073.2; headhouse 36560.6, 8037.1 | OSM silos w1505156879-884 (20 m, cone roofs, metal), w1514106252 (white concrete headhouse). Operator not found online [U]; Hillsdale Elevator Co. (116 Progress Ln) is the only Geneseo elevator listing found, location not matched |
| White dome-roof tank | same yard | ew-elevator | 36437.0, 8051.8 | OSM w1505156885 (storage tank) |
| Farm-supply yard: warehouses and two big round tanks | north of the tracks, east of Chicago St | ew-ag-yard | 36256.4, 7987.6 and 36298.8, 8002.1 (tanks); warehouses 36435.8, 7963.2 etc. | OSM w1547581106-111 (silos 'chemicals'); owner not found [U], so no signs |
| Industrial plant | between E Exchange St and the railroad, Division St to Olive St | ew-plant | 35909.2, 7842.8 (+4 more) | Microsoft footprints, white roofs, small mixing silos (satellite). Owner not found [U], so no signs |
| First Baptist Church | Ford Rd (15300 Ford Rd per learnofchrist.com, unverified) | ew-first-baptist | 36642.1, 8346.9 | OSM w707191672. Chevron plan, dark hipped roof, drive-through canopy on the south, white cross, monument sign [U look] |

## West side

| Building | Address | Model (file) | Footprint centre x, z | Notes / sources |
|---|---|---|---|---|
| Wyffels Hybrids headquarters | 13344 US Highway 6 | ew-wyffels | 33521.4, 8326.4 | OSM w1500886305; address from wyffels.com FAQ. Two-storey office, dark hipped roof, red WYFFELS HYBRIDS sign and a road sign |
| Wyffels Hybrids metal building | same site | ew-wyffels | 33514.7, 8294.1 | OSM w1500886306 (white metal walls, pale green-grey roof on satellite) |
| Kingdom Hall of Jehovah's Witnesses | 960 Hanford St | ew-kingdom-hall | 33808.4, 8458.4 | OSM w707562120 |
| Regency Inn (motel, also listed as Americas Best Value Inn) | 765 W Main St | ew-regency-inn | 34211.7, 8347.7 | OSM w1539657996 (hotel, 2 levels); name / address from trip.com, hotels.com, hotelplanner.com. Two-storey rooms with an outside walkway, pole sign on W Main |
| Mini Mart / Phillips 66 | 525 / 563 W Main St | ew-phillips | 34418.4, 8331.1 | OSM w1513285190, w1526189993 (fuel), canopy w1526189992. Signs: MINI MART, FILLIPS 66 |
| C & S Antique Mall | 705 W Main St | ew-w-main-north | 34291.8, 8364.8 | OSM w1513285192. Plus its neighbours: the long white warehouse w1530671805 and three small commercial buildings (w1579491048-050, names not found) |
| Geneseo-Atkinson Food Pantry | 620 W Main St | ew-w-main-south | 34343.8, 8448.2 | OSM w1499198553 |
| RTE 6 Laundry and Dog Wash | 730 W Main St | ew-w-main-south | 34253.8, 8476.7 | OSM w1494757988 (matched by position) |
| Danny Boy's Pizza | 830 W Main St | ew-w-main-west | 34118.1, 8451.8 | OSM w1515134981 |
| Army of the Kind (second-hand shop) | 1000 W Main St | ew-w-main-west | 34006.6, 8457.6 | OSM node 6649554005, matched to the commercial footprint w1500970338 by position |
| Hodgson Auto Body Shop | W Main St | ew-w-main-west | 33960.1, 8450.8 | OSM w1500970334 |
| 896 W Main St (industrial) | 896 W Main St | ew-w-main-west | 33925.4, 8449.8 | OSM w1515134980 (no name) |
| Pro/Tech Auto Body | W Main St | ew-w-main-west | 33890.3, 8458.0 | OSM w1500970333 |
| Steve's Nursery | N Stewart St / N 2100th Ave | ew-steves-nursery | 34469.9, 7565.9 | OSM w1540143219, and its greenhouse w1540143220 |

## Not done / left to the map

- **Water tower**: Geneseo's tower is at (34819, 6871), outside this district; the core builds it from OSM.
- **Schools**: no school stands inside the district. Southwest / Millikin / Northside elementaries are at (34847, 8748),
  (35871, 9101) and (35337, 7304) per the OSM school outlines, all outside the boxes.
- **Grain elevator by the depot** (Street View 41.45277, -90.15178, about x 35550) and the Rock Island depot are between
  this district and downtown, so not here.
- **Pinks Bus** (school buses, OSM w707189438, gabled, about 36230, 8333) and the small Geneseo Power office
  (w707482168, 35760, 8024): pitched-roof buildings the house generator treats as houses; left to it.
- The red-roof brick building at (35732.9, 7804.7) / (35715.3, 7799.1) on E Exchange St, Microsoft footprints with no
  name found; left as map boxes.
- Super Wash (810 W Main St, OSM w1526189994) has no footprint of its own in the tile data; Freedom Barricade Services
  (node 13741871502) likewise.
- The aquatic center's water slides and shade sails, and the many unmapped smaller grain bins in the elevator yard.
- OSM's diving tower at the aquatic center (node 13830088487, `man_made=tower`) turns into a 30 m mast in the map data
  (`p.ch` at 35803.6, 8031.1). That's a core map-builder issue, not changed here.
