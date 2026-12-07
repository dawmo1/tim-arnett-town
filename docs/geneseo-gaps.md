# Geneseo gap fill

The district agents (north, downtown, east/west, south) modelled their own blocks. This pass covers the notable non-house buildings that fell between them, plus three fixes. Everything sits in the `// --- district: Gaps ---` block of `src/regions/geneseo.js` (25 entries, files `assets/models/regions/geneseo/gap-*.glb`, about 285 KB packed; each one is under 3.2k triangles).

## Rebuild

```bash
node assets/src/regions/geneseo/gaps-spec.mjs            # footprints -> assets/src/regions/geneseo/gaps.json
TAT_ROOT=$PWD/ blender -b --factory-startup -P assets/src/regions/geneseo/gaps.py -- [gap-name ...] [--shots DIR]
cd tools && node pack-glb.mjs                            # meshopt pack
node assets/src/regions/geneseo/gaps-spec.mjs --entries  # prints the Gaps block for geneseo.js
```

- `gaps-spec.mjs` is the downtown spec script widened to the whole Geneseo bounds. It adds a few spec fields: `pitch` (ridge height), `oparts` (rotated gable/hip roof parts), `also` (extra clear boxes) and `poly` (a hand outline, used to trim a footprint off a street).
- `gaps.py` runs `downtown.py` with its own spec file. It adds four styles: `watertower`, `gazebo`, `cabin` and `dugout`. `downtown.py` now accepts `SPEC_JSON` / `EXTRA_STYLES` from a wrapper, and it handles `oparts` roofs.

## Buildings modelled

Ids are OSM way ids or Microsoft footprints (by x, z). Sources are OSM tags, Esri World Imagery and USDA NAIP aerials. Esri is offset by up to about 20 m here; NAIP lines up.

| Model | What | Where (x, z) | Notes / source |
|---|---|---|---|
| gap-n-college | North water tower (OSM node 13943702383) | 34819, 6871 | White steel tank on a single pedestal, 36 m, with "GENESEO" lettering. The map's plain `wt` tank is suppressed under the model. |
| gap-n-college | Utility building next to the tower | 34870, 6880 | Use not confirmed; plain block |
| gap-n-college | Commercial building on N College Ave, south of North Cemetery | ~34925, 6990 | Aerial |
| gap-n-college | Hammond-Henry Hospital entrance canopy (1579507726), drive-up canopy (1527422767), gazebo (1502536138) | ~34960, 7020 | OSM |
| gap-e-tracks | Old Rock Island depot, now Sellman Cox Agency (insurance) | 35350, 7774 | The building is the old depot, as identified from a towns-and-nature blog / Google Maps |
| gap-e-tracks | Red-roof steel building and yard on E Exchange St (one model over both MS footprints) | 35724, 7802 | Business not identified, no sign |
| gap-e-tracks | White building by the tracks | 35665, 7833 | Aerial |
| gap-e-tracks | Fourplex on E Park St (1549792482) | | OSM |
| gap-n-center | L-shaped building at N Center St and W Exchange St | 35023, 7596 | Two hip-roof parts, no sign |
| gap-city-park | City Park gazebo (706132435) | 35082, 8318 | Real (OSM and aerial) |
| gap-north-st | E North St pavilion (707068600) and gazebo (1503502753) | 35618, 7975 | Open sides, so scan-models rays pass through as expected |
| gap-east-ind | Pinks' Bus Service garages (707189438, 3 gables), steel buildings 707189440, 707481747 | ~36164, 7958 | OSM |
| gap-se-steel | Steel building 1547581093 | 36707, 8515 | |
| gap-s-oakwood | Gary's Hometown Deli and NOSH Good Mood Food (1500958043) | 35344, 8822 | The footprint overlapped E Chestnut St, so it is trimmed to z >= 8811 |
| gap-ed-morse | Ed Morse Ford, 1041 S State St (706918123) | 35101, 9387 | Ed Morse is a real dealer group, so the name is kept |
| gap-millikin | Canopy by Millikin Elementary (1555349562) | 35841, 9107 | |
| gap-richmond | Richmond Hill Park: shelters 342875339, 342875343, 707235973; round shelter 1498617437; stage 1498617438; restrooms 707235975; pavilion 707235981 | 34436, 9568 | OSM |
| gap-richmond-ball | Richmond Hill ball fields: restrooms 342875346, stand 342875342, dugouts 1551640273-76 | 34183, 9465 | |
| gap-stone-field | Stone Field dugouts 1521088749/50, pavilion 1521088753 | 34067, 9249 | |
| gap-west-shelter | Park shelter 707235979 | 33788, 9261 | Open shelter |
| gap-ikes | Ikes Park lodge, Izaak Walton League, 22870 IL 82 (1548228345) | 35120, 4677 | Log-cabin style |
| gap-cole | Cole Cabin, 14798 Roos Hill Rd (1525013825) | 35698, 5050 | Cabin style |
| gap-w-steel, -w-steel2, -w-steel3, -w-main-yard, -w-exchange, -ne-steel, -n-steel, -far-ne, -far-se | Steel farm and shop buildings on the edges: 33488.8,6950.8; 33957.3,7030.4; 33773.3,7716.7; 33553.6,8464.1; 34583.1,8320.8 (W Main yard); 34567.4,7560.9; 36365.7,5684.5; 36225.1,5704.4; 36204.1,5600.3; 35041.4,5738.4; 36478.2,4842.1; 37363.9,9894.4 | | Aerial; plain steel sheds with gable roofs |

### Demolished footprints cleared

These footprints are bare in both aerials and are cleared by `also` boxes:

- 35344.4, 7732.5; 35420.8, 7755.9; 35458.8, 7768.4: the old grain elevator and freight house site north of the depot. It is now an empty gravel lot, so no grain elevator was modelled.
- 35012.7, 8039.6
- 35132.3, 6646.4 (in the high school parking lot)
- 36419.1, 8373.8 (graded dirt)

## Fixes

- **Kingswood Church was modelled twice.** `north-kingswood` (OSM 707265911, named, 300 N State St) is the church. The `dt-kingswood` footprint south of the parking lot (OSM 1539355763, tagged church but unnamed) is a separate campus building. Its steeple and sign are removed from `downtown-spec.mjs`, and it was renamed and rebuilt.
- **The diving tower was drawn as a 30 m mast.** The aquatic center's diving tower (OSM node 13830088487) is at 35803.6, 8031.1. The tile data keeps no tags, so `src/city/detail.js` keeps a `DIVING` list of positions and draws a 5 m diving platform there (legs, blue deck, rails, ladder and a collision box). Without a data rebuild nothing else changes. `tools/build-map.mjs` now gives `tower:type=diving` a 5 m default, for the next map rebuild.
- **The aquatic center pool deck was modelled as a building.** In `ew-aquatic` (east/west pass), the footprint at 35818.7, 8043.3 was a 4.4 m block. NAIP shows that this outline is the fenced pool deck with the lap pool and the leisure pool, and the diving tower stands on it, so the tower ended up inside the block. `eastwest.py` now has a `deck` option: a flat concrete slab with the two pools on top. The model was rebuilt and packed. The region entry (anchor, y and clears) is unchanged.
- **Modelled point features.** `detail.js` skips a silo, water tower or chimney/mast point that falls inside a region model's `clear` box, so a modelled tower isn't drawn twice. No existing clear box held such a point before this change (checked), so the only one affected is the water tower.
- **Parody names in sync.** `src/city/names.js` now matches the model signs: Fillips 66 (was Phillips 66 -> "Phillup 66"), CarQuess Auto Parts, Blane's Farm & Field and U.S. Cellphone. AMOGO, NAPPA and Scootin' already matched. The `stores` name in `geneseo.js` and `docs/geneseo-plan.md` were updated to match.

## Skipped

- Duplexes, townhouse rows and houses with flat footprints (the house agent's work).
- 35330.1, 7552.4: half demolished (rubble in the aerial).
- American Family Insurance (35131, 8046): a house-like office, left as a house.
- 35407.5, 9482.4: couldn't tell what it is.
- The ~1,300 m² building near Allure of Geneseo (35646, 8613, 700 S Illinois St): a brown, gabled, long building, still not identified, so not modelled.
- Anderson Park pavilion: no footprint in the data.
- Geneseo Country Club: not checked.

## Checks

- `scan-placement` (all and `--region geneseo`): 0 violations.
- `scan-models --quick`: clean. The `ray` hits on gap-north-st and gap-west-shelter come from open-sided shelters.
- Headless in-game shots: water tower, depot, E Exchange steel building, L-shaped building, City Park gazebo, diving platform, Kingswood campus building, deli, Ed Morse, Richmond Hill, Cole Cabin, Ikes lodge.

## Not verified

- Real frame rates. Headless shots only.
- Whether the pools look right in daylight. The only in-game shot of the deck came out at dusk.
- Walk holes on diagonal probes in the full scan-models run for the steel sheds (`dt-w-exchange` shows the same thing). `--quick` is clean.
