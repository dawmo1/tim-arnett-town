// Geneseo "Downtown" district (map box x 34600-35700, z 7500-8500): the non-house buildings that weren't modelled yet.
// This script picks each building's real footprint out of data/tiles (OSM way id, or the Microsoft footprint nearest a
// point), works out which walls face a street and which are party walls, and writes assets/src/regions/geneseo/downtown.json
// for downtown.py (Blender) to build. `--entries` prints the src/regions/geneseo.js model entries instead.
//   node assets/src/regions/geneseo/downtown-spec.mjs            (writes downtown.json)
//   node assets/src/regions/geneseo/downtown-spec.mjs --entries  (prints the region entries)
// Sources and the reasons for each look: docs/geneseo-downtown.md. Colours are sRGB hex.
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { loadRoads, tileGround } from '../../../../tools/data-read.mjs';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const DATA = ROOT + 'data/';
const X0 = 34500, X1 = 35800, Z0 = 7400, Z1 = 8600;

// ---- the buildings. sel: OSM way id, or [x, z] (the footprint whose centre is nearest). Fields:
//  style: shop | office | civic | fire | church | house | industrial | gas | shelter | stage | apartments
//  fl: storeys, H: wall height (default fl * 4 + parapet), wall / trim / roofc: colours, roof: flat | gable | hip,
//  signs: [[text, fraction along the front, size]], front: the street side to dress (E / W / N / S; default: nearest street)
//  parts: [[x0, z0, x1, z1, eave, ridge, axis 'x'|'z', roof]] pitched roof volumes (game coords) for odd footprints,
//  tower: [x, z, half width, top, spire top], doors: overhead door count on the front (fire, industrial)
const BRICK = '#8a4a36', BRICK2 = '#9c5f45', BRICK3 = '#7a3f30', TAN = '#b9976c', CREAM = '#e6dcc6', WHITEBR = '#e9e4d8';
const SPECS = [
  // ---- 200 N State, west side (Exchange St to Park St) and the corner by the tracks
  { c: 'dt-n-state-w', sel: 1349870540, style: 'shop', fl: 2, wall: BRICK, trim: CREAM, front: 'E', name: 'Storefront, 1xx N State (by the tracks)' },
  { c: 'dt-n-state-w', sel: 707268260, style: 'shop', fl: 2, wall: BRICK2, trim: CREAM, front: 'E', name: 'Storefront, 205 N State' },
  { c: 'dt-n-state-w', sel: 707268537, style: 'shop', fl: 2, wall: TAN, trim: CREAM, front: 'E', signs: [["JW'S SHOOTING PARLOR", 0.5, 0.42]], name: "JW's Shooting Parlor", addr: '207 N State St' },
  { c: 'dt-n-state-w', sel: 707268538, style: 'shop', fl: 2, wall: BRICK3, trim: CREAM, front: 'E', signs: [["LEAMEN'S", 0.5, 0.6]], name: "Leamen's Bar & Grill", addr: '209 N State St' },
  { c: 'dt-n-state-w', sel: 707268049, style: 'shop', fl: 2, wall: '#c9b79a', trim: '#f2ece0', front: 'E', signs: [['DONUT SHOP', 0.5, 0.5]], name: 'Geneseo Donut Shop', addr: '215 N State St' },
  { c: 'dt-n-state-w', sel: 707267569, style: 'shop', fl: 2, wall: BRICK, trim: CREAM, front: 'E', signs: [["RAELYN'S PUB", 0.5, 0.55]], name: "Raelyn's Pub & Eatery", addr: '217 N State St' },
  { c: 'dt-n-state-w', sel: 707266704, style: 'shop', fl: 2, wall: BRICK2, trim: CREAM, front: 'E', signs: [["TIM'S BARBER SHOP", 0.5, 0.42]], name: "Tim's Barber Shop", addr: '221 N State St' },
  // ---- 200 N State, east side, and the buildings along the tracks on E Exchange St
  { c: 'dt-n-state-e', sel: 707269009, style: 'shop', fl: 2, wall: BRICK3, trim: CREAM, front: 'W', signs: [["BARNEY'S KORNER", 0.5, 0.55]], name: "Barney's Korner Bar & Grill", addr: '206 N State St' },
  { c: 'dt-n-state-e', sel: 707270736, style: 'shop', fl: 2, wall: BRICK2, trim: CREAM, front: 'S', signs: [["SAM'S LA ROMA PIZZA", 0.5, 0.5]], name: "Sam's La Roma Pizza House", addr: '103 E Exchange St' },
  { c: 'dt-n-state-e', sel: 1511787166, style: 'shop', fl: 2, wall: BRICK, trim: CREAM, front: 'S', name: 'Storefront, 1xx E Exchange St' },
  { c: 'dt-n-state-e', sel: 707272170, style: 'office', fl: 2, wall: '#d8d2c4', trim: '#f4f1ea', front: 'S', name: 'Commercial building, 1xx E Exchange St' },
  { c: 'dt-n-state-e', sel: 1502551311, style: 'industrial', H: 8, wall: '#c7c3b8', trim: '#8c8a84', front: 'N', doors: 2, name: 'Industrial building by the tracks (E Exchange)' },
  { c: 'dt-n-state-e', sel: 1502551310, style: 'industrial', H: 7, wall: '#5d5a55', trim: '#8c8a84', front: 'N', doors: 2, name: 'Industrial building by the tracks (E Exchange)' },
  { c: 'dt-n-state-e', sel: 1524582535, style: 'shop', fl: 1, wall: BRICK2, trim: CREAM, front: 'W', name: 'Storefront, 218 N State', addr: '218 N State St' },
  { c: 'dt-n-state-e', sel: 1499741693, poly: [[35182.1, 7584.9], [35182, 7590], [35195.1, 7590.1], [35195.1, 7585.1]], style: 'stage', H: 5.5, wall: '#7a2a2a', trim: '#f0ece2', signs: [['CENTRAL BANK PAVILION', 0.5, 0.45]], name: 'Central Bank Pavilion (concert stage)', addr: '218 N State St' },
  // the church-tagged building south of Kingswood's parking lot (OSM 1539355763, no name): part of the campus. Kingswood
  // Church itself (300 N State, OSM 707265911, with its tower and sign) is north-kingswood, so no second tower or sign here
  { c: 'dt-kingswood', sel: 1539355763, style: 'church', wall: BRICK, trim: CREAM, roofc: '#3f3b38', roof: 'hip', H: 7.5, front: 'W',
    name: 'Kingswood Church campus building (south of the parking lot)', addr: '2xx N State St' },
  // ---- 100 N State, east side, and Geneseo Communications on E 1st St
  { c: 'dt-n-state-100e', sel: 1510720418, style: 'shop', fl: 3, wall: BRICK3, trim: CREAM, front: 'W', name: 'Three-storey block, 1st St corner (100 N State)' },
  { c: 'dt-n-state-100e', sel: 1349870535, style: 'shop', fl: 2, wall: TAN, trim: CREAM, front: 'W', name: 'Storefront, 1xx N State (east)' },
  { c: 'dt-n-state-100e', sel: 1581450786, style: 'shop', fl: 2, wall: BRICK, trim: CREAM, front: 'W', name: 'Storefront, 1xx N State (east)' },
  { c: 'dt-n-state-100e', sel: 1581450787, style: 'shop', fl: 2, wall: '#a8a49a', trim: '#e9e6de', front: 'W', name: 'Storefront, 1xx N State (east)' },
  { c: 'dt-n-state-100e', sel: 1581450788, style: 'shop', fl: 2, wall: BRICK2, trim: CREAM, front: 'W', name: 'Hair salon, 1xx N State (east)' },
  { c: 'dt-n-state-100e', sel: 1581450789, style: 'shop', fl: 2, wall: BRICK3, trim: CREAM, front: 'W', name: 'Music school, 1xx N State (east)' },
  { c: 'dt-n-state-100e', sel: 1349870539, style: 'office', fl: 2, H: 9, wall: '#8e5440', trim: '#d9d2c2', front: 'S', signs: [['GENESEO COMMUNICATIONS', 0.35, 0.6]], name: 'Geneseo Communications', addr: '111 E 1st St' },
  // ---- E 1st St row east of State
  { c: 'dt-e-1st', sel: 1510725171, style: 'shop', fl: 2, wall: BRICK, trim: CREAM, front: 'N', signs: [["SWEET MARIE'S", 0.5, 0.42]], name: "Sweet Marie's (ice cream)", addr: '118 E 1st St' },
  { c: 'dt-e-1st', sel: 1500957125, style: 'shop', fl: 1, wall: BRICK2, trim: CREAM, front: 'N', signs: [["CARL'S BARBER", 0.27, 0.36], ['THE LOCAL MOTIVE', 0.73, 0.36]], name: "Carl's Barber Shop and The Local Motive", addr: '122 and 126 E 1st St' },
  { c: 'dt-e-1st', sel: 1539345759, style: 'apartments', fl: 3, wall: '#b6a58a', trim: '#efe9dc', roof: 'flat', name: 'Apartments behind E 1st St' },
  // ---- City Hall, Police and Fire on S Oakwood Ave
  { c: 'dt-civic', sel: 707561542, style: 'civic', fl: 1, H: 5, wall: '#9a6a4e', trim: '#dcd3c0', front: 'E', signs: [['CITY OF GENESEO', 0.5, 0.6]], name: 'Geneseo City Hall (and Chamber of Commerce)', addr: '115 S Oakwood Ave' },
  { c: 'dt-civic', sel: 707561541, style: 'civic', fl: 1, H: 5, wall: '#9a6a4e', trim: '#dcd3c0', front: 'E', signs: [['GENESEO POLICE', 0.5, 0.6]], name: 'Geneseo Police Department', addr: '119 S Oakwood Ave' },
  { c: 'dt-civic', sel: 707246250, style: 'fire', wall: '#8f4d38', trim: '#e2dccd', roofc: '#2f5a40', front: 'E', doors: 4, signs: [['GENESEO FIRE DEPARTMENT', 0.5, 0.5]], name: 'Geneseo Fire Department', addr: '209 S Oakwood Ave',
    parts: [[35233.3, 7941.5, 35295, 7966, 5.5, 8.5, 'x'], [35260.6, 7966, 35294.5, 7988.4, 5.5, 8.5, 'z']] },
  // ---- W 1st St / Center St: bank, post office, offices
  { c: 'dt-w-1st', sel: 1349870541, style: 'civic', fl: 1, H: 6, wall: '#a5674c', trim: '#e8e1d0', front: 'N', signs: [['WELLS CARGO', 0.5, 0.7]], name: 'Wells Fargo (parody sign "Wells Cargo")' },
  { c: 'dt-w-1st', sel: 1349870542, style: 'civic', fl: 1, H: 4.8, wall: '#8c4c3a', trim: '#e6dfcf', front: 'S', signs: [['UNITED STATES POST OFFICE', 0.5, 0.36]], flag: true, name: 'Geneseo Post Office', addr: '120 W 1st St' },
  { c: 'dt-w-1st', sel: 1349870543, style: 'office', fl: 2, wall: '#b8b2a6', trim: '#ece8df', roof: 'gable', roofc: '#5e6064', front: 'E', name: 'Office building, 1xx S Center St' },
  { c: 'dt-w-1st', sel: 1516080513, style: 'office', fl: 1, H: 4, wall: '#a77b5c', trim: '#ebe3d2', roof: 'hip', roofc: '#5c4636', front: 'W', signs: [['GENESEO VISION CENTER', 0.5, 0.36]], name: 'Geneseo Vision Center', addr: '112 S Center St' },
  { c: 'dt-w-1st', sel: 1533075292, style: 'shop', fl: 1, H: 5, wall: '#d9cdb5', trim: '#f4efe4', front: 'E', signs: [['SUNRISE CAFE', 0.5, 0.55]], name: 'Sunrise Cafe' },
  { c: 'dt-w-1st', sel: [35022.9, 7863.6], style: 'office', fl: 1, H: 5, wall: '#cfc8b8', trim: '#efebe2', front: 'E', name: 'Commercial building, 1xx S Center St' },
  { c: 'dt-w-1st', sel: [35013.8, 7884.1], style: 'industrial', H: 5.5, wall: '#dcd8ce', trim: '#9a968c', front: 'E', doors: 1, name: 'Commercial garage building, 1xx S Center St' },
  { c: 'dt-w-1st', sel: 707561941, style: 'shop', fl: 1, H: 5, wall: '#7f5a46', trim: '#e0d6c2', front: 'S', signs: [['TRACKSIDE LIQUOR', 0.5, 0.55]], name: 'Trackside Liquor' },
  // ---- 200 S State, west side and S Center St: the museum block
  { c: 'dt-s-state-w', sel: 707246248, style: 'house', fl: 2, H: 8.2, wall: WHITEBR, trim: '#f7f4ec', roof: 'hip', roofc: '#6a6a68', front: 'E', porch: true, signs: [['GENESEO HISTORICAL MUSEUM', 0.5, 0.3]],
    parts: [[35112, 7941, 35135.8, 7963.4, 8.2, 11.5, 'z', 'hip'], [35108.5, 7954.7, 35123.3, 7970, 7.0, 9.5, 'x', 'hip']], name: 'Geneseo Historical Museum (Italianate white-brick house)', addr: '205 S State St' },
  { c: 'dt-s-state-w', sel: 707482781, style: 'house', fl: 2, H: 6.5, wall: '#8a3b2e', trim: '#efe8da', roof: 'gable', roofc: '#4f4a46', front: 'W', signs: [['CARRIAGE HOUSE', 0.5, 0.3]], name: 'Stees Brothers Carriage House (museum)', addr: '205 S Center St' },
  { c: 'dt-s-state-w', sel: 1524663321, style: 'office', fl: 1, H: 3.8, wall: '#c9b89a', trim: '#f1ebdd', roof: 'hip', roofc: '#5a4a3e', front: 'E', signs: [['STONE & PALMGREN', 0.5, 0.32]], name: 'Stone & Palmgren (law office)', addr: '211 S State St' },
  { c: 'dt-s-state-w', sel: 707246249, style: 'civic', fl: 1, H: 4.5, wall: '#a36b52', trim: '#e9e1cf', front: 'E', signs: [['VFW POST', 0.5, 0.55]], flag: true, name: 'VFW Post', addr: '223 S State St' },
  { c: 'dt-s-state-w', sel: 1533421758, style: 'office', fl: 1, H: 3.6, wall: '#b48a6a', trim: '#efe7d6', roof: 'gable', roofc: '#4d3c33', front: 'W', signs: [['DANIELS FAMILY DENTISTRY', 0.5, 0.3]], name: 'Daniels Family Dentistry', addr: '215 S Center St' },
  { c: 'dt-s-state-w', sel: 707482782, style: 'office', fl: 1, H: 3.8, wall: '#bfae94', trim: '#f0eadc', roof: 'hip', roofc: '#3f3b38', front: 'S', signs: [['FEHLMAN DENTAL', 0.5, 0.3]], name: 'Fehlman Dental Practice', addr: '116 W 2nd St' },
  { c: 'dt-s-state-w', sel: 1526852867, style: 'office', fl: 1, H: 3.6, wall: '#a9a59c', trim: '#ece9e1', roof: 'gable', roofc: '#3f3b38', front: 'S', name: 'Hair salon, W 2nd St' },
  // ---- 200 S State, east side
  { c: 'dt-s-state-e', sel: 1349870538, style: 'shop', fl: 2, wall: BRICK, trim: CREAM, front: 'W', name: 'Storefront, 2nd St corner (200 S State east)' },
  { c: 'dt-s-state-e', sel: 1349870537, style: 'shop', fl: 2, H: 7, wall: BRICK2, trim: CREAM, front: 'W', name: 'Storefront, 2xx S State (east)' },
  { c: 'dt-s-state-e', sel: 707246247, style: 'office', fl: 1, H: 3.8, wall: '#cdbfa6', trim: '#f2ece0', roof: 'hip', roofc: '#5a5754', front: 'W', name: 'Office, 2xx S State (east)' },
  { c: 'dt-s-state-e', sel: 707227779, style: 'office', fl: 1, H: 4.2, wall: '#c2a789', trim: '#f2ebdc', roof: 'hip', roofc: '#5b4334', front: 'W', name: 'Commercial building (hip roofs), 2xx S State (east)',
    parts: [[35187.3, 7999.7, 35204.5, 8036.5, 4.2, 7.5, 'z', 'hip'], [35176.6, 8008.9, 35206.8, 8025.3, 4.2, 7.5, 'x', 'hip']] },
  { c: 'dt-s-state-e', sel: 1562267643, style: 'house', fl: 2, H: 7.5, wall: '#9b5a42', trim: '#efe7d5', roof: 'hip', roofc: '#5b4636', front: 'S', porch: true, signs: [['CENTRAL SCHOOLHOUSE INN', 0.5, 0.28]], name: 'Central Schoolhouse Inn (historic school)', addr: '115 E North St' },
  // ---- churches
  { c: 'dt-presbyterian', sel: 707227573, style: 'church', wall: '#9a8a74', trim: '#e2dccd', roofc: '#5b5f63', front: 'S', H: 7.5,
    parts: [[35263.2, 8027.3, 35295.7, 8046.2, 7.5, 14.5, 'x']], tower: [35287.5, 8047.5, 3.2, 14, 26], signs: [['FIRST PRESBYTERIAN CHURCH', 0.3, 0.42]], name: 'First Presbyterian Church', addr: '133 E North St' },
  { c: 'dt-concordia', sel: 707228000, style: 'church', wall: '#a4523c', trim: '#e6dfcf', roofc: '#3d3e40', front: 'W', H: 7,
    parts: [[35331.4, 8100.1, 35354.2, 8116.9, 7, 13, 'x']], flat: '#d9d6cf', tower: [35334.5, 8103.5, 2.6, 13, 24], signs: [['CONCORDIA LUTHERAN CHURCH', 0.5, 0.36]], name: 'Concordia Lutheran Church', addr: '316 S Oakwood Ave' },
  { c: 'dt-first-lutheran', sel: 707245106, style: 'church', wall: '#9f5a44', trim: '#e6dfcf', roofc: '#4a4c50', front: 'N', H: 8,
    parts: [[35210.2, 8383.5, 35234.8, 8424, 8, 16, 'z']], flat: '#dedbd3', tower: [35213, 8389, 3, 17, 34], signs: [['FIRST LUTHERAN CHURCH', 0.5, 0.4]], name: 'First Lutheran Church', addr: '114 E Main St' },
  // ---- S Oakwood / E Main corner: the gas station and the shops round it
  { c: 'dt-main-oakwood', sel: 1510425790, style: 'shop', fl: 1, H: 4.2, wall: '#d6d1c6', trim: '#e9c21b', front: 'N', signs: [['SHELLCO', 0.5, 0.7]], name: 'Shell gas station (shown as the parody "Shellco"): store', addr: '425 S Oakwood Ave' },
  { c: 'dt-main-oakwood', sel: 1510425789, style: 'gas', H: 5.2, wall: '#f2f0ea', trim: '#e3241d', signs: [['SHELLCO', 0.5, 0.7]], name: 'Shell gas station (shown as the parody "Shellco"): pump canopy', addr: '425 S Oakwood Ave' },
  { c: 'dt-main-oakwood', sel: 1562167621, style: 'industrial', H: 6, wall: '#b8bcbf', trim: '#7f8386', front: 'E', doors: 2, name: 'Commercial garage, E Main St' },
  { c: 'dt-main-oakwood', sel: 1562167618, style: 'shop', fl: 2, wall: BRICK, trim: CREAM, front: 'S', name: 'Two-storey commercial block, E Main St' },
  { c: 'dt-main-oakwood', sel: 1562167619, style: 'office', fl: 1, H: 3.8, wall: '#b39a80', trim: '#efe8da', roof: 'hip', roofc: '#4a4440', front: 'S', name: 'Doctors\' office, E Main St' },
  { c: 'dt-main-oakwood', sel: 1562263016, style: 'shop', fl: 1, H: 4.5, wall: '#c4b49a', trim: '#f0e9da', front: 'N', name: 'Storefront, 1xx E Main St (south side)' },
  // ---- W Main St: Atkinson Hall
  { c: 'dt-w-main', sel: 1580332977, style: 'house', fl: 3, H: 10.5, wall: '#8e3f2f', trim: '#d8cbb0', roof: 'hip', roofc: '#4d4d4f', front: 'N', arched: true, signs: [['AMERICAN LEGION', 0.5, 0.36]], name: 'Atkinson Hall (1892, Romanesque Revival; American Legion Shearer Post 350)', addr: '108 W Main St' },
  { c: 'dt-w-main', sel: 1508659177, style: 'office', fl: 1, H: 4, wall: '#b9a58a', trim: '#efe8da', roof: 'hip', roofc: '#4b4744', front: 'N', name: 'Office, W Main St (south side)' },
  // ---- City Park structures
  { c: 'dt-park', sel: 706132437, style: 'shelter', H: 3.2, wall: '#6b4a32', trim: '#efe8da', roof: 'gable', roofc: '#3f5446', name: 'City Park picnic shelter' },
  { c: 'dt-park', sel: 706132436, style: 'shelter', H: 3.0, wall: '#8b4b3a', trim: '#efe8da', roof: 'hip', roofc: '#3f5446', walls: true, name: 'City Park restroom pavilion' },
  { c: 'dt-park', sel: 1530739533, style: 'shelter', H: 3.6, wall: '#efe8da', trim: '#efe8da', roof: 'shell', roofc: '#e9e6de', name: 'City Park amphitheatre roof' },
  // ---- west side: the plant on W Main, Union Federal, apartments; north-west: the buildings by the tracks on W Exchange
  { c: 'dt-w-main-plant', sel: 295266133, style: 'industrial', H: 8, wall: '#c9cbc8', trim: '#7d7f7c', front: 'N', doors: 4, name: 'Manufacturing plant, W Main St (420 W Main area; Springfield Armory\'s address, unconfirmed)' },
  { c: 'dt-union-federal', sel: 1507582164, style: 'civic', fl: 1, H: 4.6, wall: '#a8765a', trim: '#ebe4d4', front: 'N', signs: [['UNION FEDERAL', 0.5, 0.6]], name: 'Union Federal Savings & Loan' },
  { c: 'dt-apartments-w', sel: 707078667, style: 'apartments', fl: 3, wall: '#c8c2b4', trim: '#f3f0e8', roof: 'gable', roofc: '#555558', name: 'Apartment building, W Pearl St' },
  { c: 'dt-w-exchange', sel: [35023.4, 7559], style: 'industrial', H: 6, wall: '#e2e0da', trim: '#8f8d88', front: 'E', doors: 2, name: 'Commercial building, N Center St' },
  { c: 'dt-w-exchange', sel: [34972.5, 7627.5], style: 'industrial', H: 6, wall: '#e5e3dd', trim: '#8f8d88', front: 'N', doors: 3, name: 'Warehouse by the tracks, W Exchange St' },
  // ---- E Exchange St / Oakwood: Wirth Plumbing and the white-roofed commercial buildings
  { c: 'dt-e-exchange', sel: 1524720864, style: 'industrial', H: 5, wall: '#c6c2b6', trim: '#2f5c8a', front: 'S', doors: 2, signs: [['WIRTH PLUMBING HEATING COOLING', 0.5, 0.5]], name: 'Wirth Plumbing Heating Cooling', addr: '133 E Exchange St' },
  { c: 'dt-e-exchange', sel: [35325.6, 7670.6], style: 'industrial', H: 7, wall: '#d9d7d0', trim: '#8f8d88', front: 'W', doors: 2, name: 'Commercial building, N Oakwood Ave at the tracks' },
  { c: 'dt-e-exchange', sel: [35362.8, 7639.1], style: 'industrial', H: 6.5, wall: '#e4e2dc', trim: '#8f8d88', front: 'N', doors: 2, name: 'Commercial building, E Exchange St' },
  { c: 'dt-e-exchange', sel: [35247.7, 7587.6], style: 'industrial', H: 6, wall: '#dedcd6', trim: '#8f8d88', front: 'W', doors: 2, name: 'Commercial building, N Sommers Ave' },
];

// ---- data
const tiles = new Map();
const tileB = (tx, tz) => {
  const k = `${tx}_${tz}`; if (tiles.has(k)) return tiles.get(k);
  const f = DATA + `tiles/${k}.json`; let b = [];
  if (fs.existsSync(f)) b = JSON.parse(fs.readFileSync(f)).b.map(([rel, y, h, p, st, name, kind, x]) => {
    const pts = []; for (let i = 0; i < rel.length; i += 2) pts.push([rel[i] + tx * 200, rel[i + 1] + tz * 200]);
    return { pts, y, h, name, x: x || {}, tile: k };
  });
  tiles.set(k, b); return b;
};
const all = [];
for (let tx = Math.floor(X0 / 200); tx <= Math.floor(X1 / 200); tx++) for (let tz = Math.floor(Z0 / 200); tz <= Math.floor(Z1 / 200); tz++) all.push(...tileB(tx, tz));
const ctr = (P) => { let a = 0, x = 0, z = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length], c = p[0] * q[1] - q[0] * p[1]; a += c; x += (p[0] + q[0]) * c; z += (p[1] + q[1]) * c; } return [x / (3 * a), z / (3 * a)]; };
const inPoly = (x, z, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) { const [xi, zi] = P[i], [xj, zj] = P[j]; if ((zi > z) !== (zj > z) && x < ((xj - xi) * (z - zi)) / (zj - zi) + xi) c = !c; } return c; };
for (const b of all) b.c = ctr(b.pts);

const { edges } = loadRoads(DATA);
const roads = edges.filter((e) => e.name && e.pts.some((v, i) => i % 2 === 0 && v > X0 - 100 && v < X1 + 100 && e.pts[i + 1] > Z0 - 100 && e.pts[i + 1] < Z1 + 100));
const segDist = (x, z, a, b, c, d) => { const dx = c - a, dz = d - b, L = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - a) * dx + (z - b) * dz) / L)); return Math.hypot(x - a - t * dx, z - b - t * dz); };
const onRoad = (x, z) => { for (const e of roads) { const w = (e.width || 7) / 2 + 0.5; for (let i = 2; i < e.pts.length; i += 2) if (segDist(x, z, e.pts[i - 2], e.pts[i - 1], e.pts[i], e.pts[i + 1]) < w) return e.name; } return null; };

const ground = tileGround(DATA);
function pick(s) {
  if (s.poly) { const pts = s.poly; return { pts, y: Math.min(...pts.map(([x, z]) => ground(x, z))), h: s.H, name: s.name, x: { id: s.sel }, virtual: true, c: ctr(pts) }; } // not a map building (OSM stage)
  if (typeof s.sel === 'number') return all.find((b) => b.x.id === s.sel);
  let best = null, bd = 1e9; for (const b of all) { const d = Math.hypot(b.c[0] - s.sel[0], b.c[1] - s.sel[1]); if (d < bd) { bd = d; best = b; } }
  return bd < 8 ? best : null;
}

const out = {}, used = new Set();
for (const s of SPECS) {
  const b = pick(s);
  if (!b) { console.error('not found', s.sel, s.name); continue; }
  if (used.has(b)) { console.error('twice', s.sel); continue; }
  used.add(b);
  (out[s.c] ||= []).push({ s, b });
}

const clusters = [];
for (const [name, list] of Object.entries(out)) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9, ymin = 1e9;
  for (const { b } of list) { for (const [x, z] of b.pts) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); z0 = Math.min(z0, z); z1 = Math.max(z1, z); } ymin = Math.min(ymin, b.y); }
  const ax = Math.round((x0 + x1) / 2 * 10) / 10, az = Math.round((z0 + z1) / 2 * 10) / 10, ay = Math.round(ymin * 100) / 100;
  const blds = list.map(({ s, b }) => {
    // local Blender coords (x, -z), CCW
    let P = b.pts.map(([x, z]) => [+(x - ax).toFixed(2), +(-(z - az)).toFixed(2)]);
    let A = 0; for (let i = 0; i < P.length; i++) { const p = P[i], q = P[(i + 1) % P.length]; A += p[0] * q[1] - q[0] * p[1]; }
    if (A < 0) P = P.reverse();
    // drop near-duplicate points
    P = P.filter((p, i) => { const q = P[(i + 1) % P.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 0.3; });
    const E = P.map((p, i) => {
      const q = P[(i + 1) % P.length], dx = q[0] - p[0], dy = q[1] - p[1], L = Math.hypot(dx, dy);
      const nx = dy / L, ny = -dx / L; // outward (Blender)
      const mx = (p[0] + q[0]) / 2 + ax, mz = -((p[1] + q[1]) / 2) + az, gnx = nx, gnz = -ny; // game
      let party = false, st = 0, road = null;
      for (const o of all) { if (o === b) continue; if (Math.abs(o.c[0] - mx) > 80 || Math.abs(o.c[1] - mz) > 80) continue; if (inPoly(mx + gnx * 0.9, mz + gnz * 0.9, o.pts)) { party = true; break; } }
      if (!party) for (let t = 1.5; t <= 32; t += 1.5) { const r = onRoad(mx + gnx * t, mz + gnz * t); if (r) { st = t; road = r; break; } }
      const dir = Math.abs(gnx) > Math.abs(gnz) ? (gnx > 0 ? 'E' : 'W') : (gnz > 0 ? 'S' : 'N');
      return { L: +L.toFixed(2), party, st, road, dir };
    });
    // front edges: the edges facing the given side (or the nearest street), long enough
    let fdir = s.front;
    if (!fdir) { let best = null; E.forEach((e) => { if (e.st && e.L > 3 && (!best || e.st < best.st)) best = e; }); fdir = best ? best.dir : E.reduce((a, e) => (e.L > a.L ? e : a), E[0]).dir; }
    const front = E.map((e) => e.dir === fdir && !e.party && e.L > 2);
    if (!front.some(Boolean)) { let k = -1, bl = 0; E.forEach((e, i) => { if (e.dir === fdir && e.L > bl) { bl = e.L; k = i; } }); if (k >= 0) front[k] = true; }
    const main = front.reduce((k, f, i) => (f && (k < 0 || E[i].L > E[k].L) ? i : k), -1);
    const loc = (x, z) => [+(x - ax).toFixed(2), +(-(z - az)).toFixed(2)];
    return {
      id: b.x.id || null, name: s.name, addr: s.addr || null, style: s.style, base: +(b.y - ay).toFixed(2), osmH: b.h, P, E, front, main,
      fl: s.fl || 0, H: s.H || 0, wall: s.wall, trim: s.trim, roofc: s.roofc || null, roof: s.roof || 'flat', signs: s.signs || [], doors: s.doors || 0,
      porch: !!s.porch, arched: !!s.arched, flag: !!s.flag, walls: !!s.walls, flat: s.flat || null,
      parts: (s.parts || []).map(([a, b2, c, d, eave, ridge, axis, kind]) => { const p0 = loc(a, d), p1 = loc(c, b2); return [p0[0], p0[1], p1[0], p1[1], eave, ridge, axis, kind || 'gable']; }),
      tower: s.tower ? [...loc(s.tower[0], s.tower[1]), s.tower[2], s.tower[3], s.tower[4]] : null,
      virtual: !!b.virtual, c: [+b.c[0].toFixed(1), +b.c[1].toFixed(1)], gp: b.pts.map(([x, z]) => [+x.toFixed(1), +z.toFixed(1)]),
    };
  });
  clusters.push({ name, anchor: [ax, az], y: ay, ext: [x1 - x0, z1 - z0], blds });
}

if (process.argv.includes('--entries')) {
  // a 1 m clear box at a point inside each footprint: lotHits drops exactly the building it lands in
  const interior = (P) => { const [cx, cz] = ctr(P); if (inPoly(cx, cz, P)) return [cx, cz]; for (let r = 0.5; r < 20; r += 0.5) for (let a = 0; a < 6.28; a += 0.4) { const x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r; if (inPoly(x, z, P) && inPoly(x + 0.6, z + 0.6, P) && inPoly(x - 0.6, z - 0.6, P) && inPoly(x + 0.6, z - 0.6, P) && inPoly(x - 0.6, z + 0.6, P)) return [x, z]; } return [cx, cz]; };
  const lines = ['    // --- district: Downtown ---', '    // Geneseo downtown, non-house buildings (docs/geneseo-downtown.md); built by assets/src/regions/geneseo/downtown.py from',
    '    // downtown-spec.mjs (real OSM / Microsoft footprints). Exterior shells, no interiors; collision is generated from the models.'];
  for (const c of clusters) {
    const clear = c.blds.filter((b) => !b.virtual).map((b) => { const [x, z] = interior(b.gp); return `[${x.toFixed(1)}, ${z.toFixed(1)}, 0.5, 0.5]`; });
    const R = Math.round(Math.max(c.ext[0], c.ext[1]) / 2);
    lines.push(`    // ${c.blds.map((b) => b.name.replace(/ \(.*$/, '')).join('; ')}`);
    lines.push(`    { file: '${c.name}', x: ${c.anchor[0]}, z: ${c.anchor[1]}, y: ${c.y}, load: ${700 + R}, clear: [${clear.join(', ')}] },`);
  }
  lines.push('    // --- end district ---');
  console.log(lines.join('\n'));
} else {
  fs.writeFileSync(ROOT + 'assets/src/regions/geneseo/downtown.json', JSON.stringify(clusters));
  for (const c of clusters) console.log(c.name, c.anchor, c.y, c.blds.length, c.blds.map((b) => `${b.name.slice(0, 22)}:${b.E.map((e, i) => (b.front[i] ? 'F' : e.party ? 'p' : e.st ? 's' : '.')).join('')}`).join(' | '));
}
