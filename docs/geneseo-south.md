# Geneseo: South side and I-80 (district `south`)

Map box x 33350-37750, z 8500-10850 (map metres, x east, z south). Basic exterior-only models of the non-house buildings: real OSM / Microsoft footprints, heights from the map data, roofs and colours from satellite imagery, signs with real names (national chains under parody names). Not enterable.

- Generator: `assets/src/regions/geneseo/south.py` (shared code) + `assets/src/regions/geneseo/south_spec.py` (one entry per building).
- Output: `assets/models/regions/geneseo/south-<group>.glb` (12 files, meshopt-packed, lod0 + lod1) and `assets/src/regions/geneseo/south-<group>.blend`.
- Region entries: `src/regions/geneseo.js`, block `// --- district: South side and I-80 ---`. Each building has a small `clear` box at an interior point of its footprint, so only that footprint is removed (checked: every box hits exactly one footprint).

Rebuild:

```bash
TAT_ROOT=$PWD/ blender -b --factory-startup -P assets/src/regions/geneseo/south.py -- [group ...] [--shots <dir> --each]
cd tools && node pack-glb.mjs ../assets/models/regions/geneseo/south-*.glb
```

Sources used throughout: OpenStreetMap names / addresses (in `data/tiles`), Microsoft building footprints, ESRI World Imagery for roof colours and layouts. Extra sources are named per building.

## Buildings

x / z are the footprint centres. "OSM" is the way id (MS = Microsoft footprint).

### south-oakwood-n (S Oakwood Ave / US 6 corner, anchor 35260, 9280)

| Name (sign) | Real business | Address | x, z | OSM | Extra sources |
|---|---|---|---|---|---|
| ARCADIA FAMILY FUN CENTER | Arcadia Family Fun Center | 925 S Oakwood Ave | 35261, 9125 | 706917239 | |
| LOHMAN'S INSURANCE | Lohman's Insurance | S Oakwood Ave | 35247, 9144 | 706917237 | |
| Walgrove (pylon) | Walgreens | 1009 S Oakwood Ave | 35259, 9244 | 706914601 | |
| McDUFFY'S (pylon) | McDonald's | 1022 S Oakwood Ave | 35340, 9285 | 706912943 | |
| DAIRY DUCHESS | DQ Grill & Chill | 1023 S Oakwood Ave | 35258, 9301 | 1521201669 | dairyqueen.com store page |
| SCOOTIN' | Scooter's Coffee | 1000 S Oakwood Ave | 35337, 9200 | 1526304986 | |
| BLACKHAWK BANK & TRUST | Blackhawk Bank & Trust | 225 US 6 | 35399, 9202 | 1508748151 | |
| DOLLAR GENERIC | Dollar General | 1037 S State St | 35211, 9330 | 706909952 | |
| (no sign, vacant unit) | | 1039 S State St | 35210, 9345 | 706909951 | |
| MILLER FARM & BUSINESS | Miller Farm & Business | S Oakwood Ave | 35209, 9358 | 706909950 | |
| WISDOM FINANCIAL | Wisdom Financial Service | 1043 S Oakwood Ave | 35204, 9371 | 706909949 | |
| FITNESS PREMIER | Fitness Premier | 1045 S Oakwood Ave | 35205, 9388 | 706909948 | |
| PIZZA HUTCH (pylon, red mansard roof) | Pizza Hut | 1049 S Oakwood Ave | 35206, 9415 | 706902793 | |
| MOOSE LODGE | Moose Lodge | | 35088, 9206 | 706919309 | |

### south-us6 (US 6 east of Oakwood, anchor 35700, 9270)

| Name (sign) | Real business | Address | x, z | OSM | Extra sources |
|---|---|---|---|---|---|
| HOMECITY EXPRESS + B&P GAS canopy | Homecity Express (fuel) | 365 US 6 E | 35515, 9236 | 1515134983, 1515134982 | |
| (no sign) car wash | | | 35566, 9266 | 706924125 | |
| CENTRAL BANK ILLINOIS | Central Bank Illinois | 425 US 6 E | 35609, 9280 | 1549737217 | |
| NASH BEAN FORD & BROWN | Nash Bean Ford & Brown, LLP | 445 US 6 E | 35673, 9301 | 706934582 | |
| GOODWELL | Goodwill | | 35709, 9257 | 706935292 | |
| DOLLAR SHRUB | Dollar Tree | | 35738, 9258 | 1494761985 | |
| (no sign) unit | | | 35754, 9258 | 1494761986 | |
| NAPPA AUTO PARTS | NAPA Auto Parts | | 35767, 9255 | 706935293 | |
| O'REALLY AUTO | O'Reilly Auto Parts | | 35846, 9257 | 958769289 | |
| GENESEO FAMILY DENTAL | Geneseo Family Dental | 1090 S Congress St | 35843, 9368 | 706935844 | |
| FAIRAWAY | Fareway | 540 Pritchard Dr | 35953, 9249 | 706945692 | |

### south-oakwood-s (S Oakwood Ave south of US 6, anchor 34950, 9800)

| Name (sign) | Real business | Address | x, z | OSM | Extra sources |
|---|---|---|---|---|---|
| ROCK VALLEY | Rock Valley | 1225 S Oakwood strip | 35042, 9635 | 706900699 | |
| CJ NAILS | CJ Nails | 1225 strip | 35036, 9642 | 706900698 | |
| (no sign) unit | | 1225 strip | 35032, 9648 | 706900697 | |
| NEW CHINA | New China | 1225 strip | 35027, 9656 | 706900696 | |
| LOMMELL CHIROPRACTIC | Lommell Chiropractic | 1225 strip | 35021, 9664 | 706900695 | |
| (no sign) unit | | 1225 strip | 35014, 9670 | 1494754321 | |
| CAFFEINE & CARBS | Caffeine & Carbs | 1225 strip | 35007, 9678 | 1494754320 | geneseo.org member directory |
| U.S. CELLPHONE | U.S. Cellular | 1225 strip | 35001, 9685 | 1494754319 | |
| ORA ORTHOPEDICS | ORA Orthopedics | 1225 S Oakwood Ave | 34992, 9694 | 1494754318 | |
| HABANEROS | Habaneros Mexican Grill & Cantina | 1225 S Oakwood Ave | 34978, 9709 | 706900694 | |
| CULVERT'S (blue roof, pylon) | Culver's | 1275 S Oakwood Ave | 34926, 9802 | 706895244 | geneseo.org member directory |
| SWEET PEAS BAR & GRILL | Sweet Peas Bar & Grill | 1325 strip | 34890, 9830 | 706895240 | |
| UPTOWN VAPORS | Uptown Vapors | 1325 strip | 34900, 9841 | 706895239 | |
| EDWARD JONES | Edward Jones | 1325 strip | 34904, 9846 | 706895238 | |
| VERIZONE | Verizon | 1325 strip | 34908, 9851 | 706895237 | |
| SUBWAVE | Subway | 1325 S Oakwood Ave | 34920, 9862 | 706895236 | |
| BEST WESTWARD | Best Western | 1375 S Oakwood Ave | 34860, 9888 | 706885251 | |
| HI-VUE | Hy-Vee | 2181 S Oakwood Ave | 34862, 9949 | 706875960 | hy-vee.com store finder, WQAD |
| (no sign) truck / loading shed | | behind Hy-Vee | 34833, 9979 | MS | |

### south-bestor (I-80 interchange / E Bestor Dr, anchor 35060, 10060)

| Name (sign) | Real business | Address | x, z | OSM | Extra sources |
|---|---|---|---|---|---|
| BECK'S + B&P GAS canopy + DIESEL canopy | Beck's (BP) | 2433 S Oakwood Ave | 34911, 10060 | 1510425786, 1510425784, 1510425785 | iexitapp, gasbuddy |
| CASSIE'S + canopy | Casey's | 100 E Bestor Dr | 35056, 10079 | 1510424139, 1510424138 | iexitapp, oilmonster |
| ValuMart | Walmart | 125 E Bestor Dr | 35214, 10028 | 342875335 | |
| (no sign) store | | | 35019, 9932 | 342875351 | |
| (no sign) store | | | 35024, 9981 | 342875353 | |
| (no sign) old station + canopy, south of I-80 | | | 34959, 10540 | 342875341, 342875348 | |
| LOS RANCHITOS | Los Ranchitos of Geneseo | | 35053, 10599 | 342875338 | |

### south-chicago (S Chicago St, anchor 36230, 9200)

| Name (sign) | Real business | Address | x, z | OSM | Extra sources |
|---|---|---|---|---|---|
| LIBERTY VILLAGE (main, east wing, west wing) | Liberty Village | 920 S Chicago St | 36227, 9033 | r20600517, 1508655457, 1508655456 | |
| (no sign) apartments | | | 36278, 8984 | 1505316204 | |
| CHICAGO STREET DECORATING CENTER + warehouse | Chicago Street Decorating Center | | 36181, 9194 | 707180832, 707180835 | |
| LAUNDROMAT | (self-service laundry) | | 36169, 9099 | 707182211 | imagery |
| (no sign) car wash | | | 36182, 9127 | 707182212 | |
| (no sign) steel buildings | | | 36225-36320, 9120 | 707180839, 707180840, 707180841 | |
| (no sign) garage row | | | 36268, 9085 | MS | |
| JO-CARROLL ENERGY | Jo-Carroll Energy | | 36182, 9260 | 707175116 | |
| TURPIN MOTORS + TURPIN SERVICE | Turpin Motors | 1024 / 1048 S Chicago St | 36206, 9309 / 9377 | 707173038, 707173037 | |
| BLANE'S FARM & FIELD | Blain's Farm & Fleet | | 36237, 9453 | 706949226 | |
| (no sign) warehouse | | east of Farm & Fleet | 36353, 9444 | 706954469 | |
| FARMERS NATIONAL BANK | Farmers National Bank | | 36163, 9587 | 1549737223 | |

### south-chicago-n (N of Liberty Village, anchor 36230, 8830)

| Name (sign) | Real business | x, z | OSM |
|---|---|---|---|
| GENESEO TOWNSHIP | Geneseo Township | 36189, 8778 | 707188427 |
| CITY OF GENESEO PUBLIC SERVICES | Geneseo Public Services streets garage | 36186, 8711 | 707188429 |
| (no sign) 10 steel / storage buildings | | 36170-36325, 8839-8948 | 707186356, 707186358, 707186360, 707186362, 707186622-707186626, 1168297108 |

### south-us6-east (US 6 east, anchor 36700, 9600)

| Name (sign) | Real business | Address | x, z | OSM | Extra sources |
|---|---|---|---|---|---|
| HERITAGE TRACTOR (John Deere green / yellow) + shop | Heritage Tractor | 939 US 6 E | 36618, 9594 / 36627, 9466 | 1503533075, 1503533076 | heritagetractor.com |
| (no sign) building | | 963 US 6 | 36686, 9545 | 1503165183 | |
| (no sign) metal building | | | 36548, 9503 | MS | |
| GENESEO VETERINARY SERVICE | Geneseo Veterinary Service | 1005 US 6 | 36716, 9665 | 1503165181 | |
| COMPEER FINANCIAL | Compeer Financial | | 36954, 9761 | 1540895589 | |

### Single-building groups

| File | Name (sign) | Address | x, z | OSM | Extra sources |
|---|---|---|---|---|---|
| south-southwest | SOUTHWEST ELEMENTARY | 715 S Center St | 34847, 8748 | 707232535 | Wikipedia (Geneseo CUSD 228), schooldigger |
| south-millikin | MILLIKIN ELEMENTARY | 920 S Congress St | 35872, 9101 | 1168297106 | Wikipedia, schooldigger |
| south-allure | ALLURE OF GENESEO | 700 S Illinois St | 35670, 8700 | 1544601471 | |
| south-richmond | RICHMOND HILL PLAYERS | 600 H K Robinson Dr | 34344, 9628 | 342875334 | |

### south-hanford (Hanford St / Curcurn Dr, anchor 33870, 8680)

| Name (sign) | Real business | Address | x, z | OSM |
|---|---|---|---|---|
| TIER ONE GYMNASTICS | Tier One Gymnastics & Activity Center | 770 Hanford St | 33912, 8759 | 1498612857 |
| PINKS' PAINT & BODY | Pinks' Paint & Body | | 33805, 8612 | 1500970337 |
| (no sign) storage units | | | 33787-33898, 8551-8734 | 1551639535, 1526251847-1526251849 |
| (no sign) steel buildings | | | 33761-33956, 8511-8705 | 1551639534, 1547005072, 1547005073, 1579489939, 1579489940, 1579491042-1579491045 |
| (no sign) townhouse blocks | | Curcurn Dr | 33757-33816, 8808-8843 | 1579492083-1579492086 |

## Parody names used

Walgrove (Walgreens), McDuffy's (McDonald's), Dairy Duchess (DQ), Scootin' (Scooter's Coffee), Dollar Generic (Dollar General), Pizza Hutch (Pizza Hut), Goodwell (Goodwill), Dollar Shrub (Dollar Tree), Nappa Auto Parts (NAPA), O'Really Auto (O'Reilly), Fairaway (Fareway), U.S. Cellphone (U.S. Cellular), Culvert's (Culver's), Verizone (Verizon), Subwave (Subway), Best Westward (Best Western), Hi-Vue (Hy-Vee), B&P Gas (BP), Cassie's (Casey's), ValuMart (Walmart), Blane's Farm & Field (Blain's Farm & Fleet). Several are new and not in `names.js` (Blane's Farm & Field, U.S. Cellphone, Nappa, Scootin'); align them with the game's list if it has others.

## Skipped

- Fourplex / apartment rows near Levidi Ln and S Congress St (about x 35600-35780, z 9050-9210): homes, left to the housing work.
- Unidentified 1,299 m² building at about 35646, 8613 near Allure: no name or use found.
- Farm buildings on the south and east edges: none identified with confidence.
- Hammond-Henry Hospital and Geneseo Country Club: outside this box.
- Churches: none in the map data inside the box.
- Houses, garages and sheds: not in scope.

## Not verified

- Real frame rate (headless only, about 1 fps).
- Exact facade details and colours of each business (basic look from imagery); front orientation of a few buildings (strip at 1325 S Oakwood, Fareway, Southwest Elementary were set by hand).
- Use of the truck shed behind Hy-Vee and of the unnamed stores and steel buildings (left signless).
- The diesel canopy at Beck's spans an OSM service lane (the real truck lane); scan-models reports it as 1 road hit, left as is.
- An earlier full (not `--quick`) scan-models run showed a few 40 m/s drive / air tunnelling passes on thin metal and mansard walls (chicago-n, richmond, bestor). `--quick` is clean.
