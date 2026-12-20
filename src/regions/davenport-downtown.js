// Davenport: downtown and the riverfront. Real names, street features and signature models (see README.md).
// Pure data. Coordinates are game metres (x east, z south). Street grid in this box (from data/roads): 4th St z 8,
// 3rd St z 131, 2nd St z 252, River Dr z 367/378 (twin carriageways); Ripley x -77, Harrison x 46, Main x 168,
// Brady x 292, Perry x 413, Pershing x 535, Iowa x 658. Addresses: E/W numbering splits at Brady (100 W = Brady-Main,
// 200 W = Main-Harrison, 300 W = Harrison-Ripley; 100 E = Brady-Perry ...), even numbers on the north side.
// Research notes and sources: docs/regions/davenport-downtown.md. Models: assets/src/regions/davenport-downtown/build.py.
export default {
  id: 'davenport-downtown',
  name: 'Davenport: downtown and the riverfront',
  bounds: [-1500, -900, 2200, 900],
  // ATMs (src/atm.js): the sidewalk in front of real banks (OSM bank points), [x, z, heading the screen faces]
  atms: [
    [282.3, 287.4, 1.55], // CBI Bank and Trust
  ],
  names: [
    // 200 W 3rd St, north side (Main -> Harrison)
    { match: 556300687, name: 'Me & Billy Kitchen and Bar' }, // 200 W 3rd, NW corner of 3rd & Main
    { match: 556300686, name: 'Style District 220' },
    { match: 556300685, name: 'Bootleg Hill Honey Meads' },  // 226 W 3rd
    { match: 556300684, name: 'Source Bookstore' },          // 232 W 3rd
    { match: 675569226, name: '392 Caffe' },                 // 502 W 3rd
    { match: 675484484, name: 'Del-Rich Pawn' },             // 318 Brady
    { match: 555876450, name: "Devon's Complaint Dept." },   // 304 E 3rd (was Triple Crown)
    { match: 553137302, name: 'Barrel House 211' },          // 211 E 2nd
    { match: 556296622, name: 'Raccoon Motel' },             // 315 E 2nd
    { match: 341907441, name: 'Habano Cigar Lounge' },       // 432 E 4th
    { match: 553137305, name: 'Front Street Pub & Eatery' }, // 208 E River Dr
    { match: 553137307, name: 'Stompbox Brewery' },          // 210 E River Dr
    { match: 553131188, name: 'MidAmerican Energy Building' },
    { match: 675484486, name: "Sippi's American Grill" },     // 406 W 2nd
    { match: 468616090, name: 'Levee Inn' },
    { match: 166629443, name: 'CitiBus Ground Transportation Center' },
  ],
  places: [
    // --- signs (real names; positions from OSM footprints and the 2nd/3rd/Main grid) ---
    { kind: 'sign', x: 186, z: 442, text: 'MAIN STREET LANDING', style: 'shop', w: 3.2, height: 2.4 },
    { kind: 'sign', x: -120, z: 496, text: 'LECLAIRE PARK', style: 'shop', w: 2.8, height: 2.4 },
    { kind: 'sign', x: -501, z: 243, h: 0, text: 'GERMAN AMERICAN HERITAGE CENTER', style: 'shop', w: 3.4, height: 2.6 },
    { kind: 'sign', x: 178, z: 30, h: -Math.PI / 2, text: 'DAVENPORT PUBLIC LIBRARY', style: 'shop', w: 3.2, height: 2.4 },
    { kind: 'sign', x: 8, z: 404, text: 'IOWA WELCOME CENTER', style: 'pole', w: 3.0, height: 3.2, lit: true },
    { kind: 'sign', x: -86, z: 388, text: 'FREIGHT HOUSE FARMERS MARKET', style: 'pole', w: 3.4, height: 3.6, lit: true },
    // --- murals (Alternating Currents Mural Fest walls) and painted signs ---
    { kind: 'mural', x: 435, z: 310.7, h: 0, w: 16, hgt: 2.6, y: 0.3, text: 'EMERSON PLACE' }, // 5 garage-door murals, rear of 221 E 2nd (2023)
    { kind: 'mural', x: 554.8, z: 173, h: -Math.PI / 2, w: 14, hgt: 4, y: 1.5, text: 'ONCE UPON MOTOR ROW' }, // Klemme Motorsports, 301 E 3rd (2026)
    { kind: 'mural', x: 548.3, z: 292, h: -Math.PI / 2, w: 12, hgt: 4, y: 2.5, text: 'CARRY LOVE WITH YOU' }, // Ragged Records / Trash Can Annie, 311 E 2nd (2026)
    { kind: 'mural', x: 195, z: 262.6, h: Math.PI, w: 12, hgt: 1.4, y: 4.2, text: 'RIVER MUSIC EXPERIENCE' }, // Redstone Building, 129 Main (Common Chord)
    // --- sculpture: Quad City Arts rotating 2nd St sculptures ("The Nature of Healing" outside The Current, 2nd & Main) ---
    { kind: 'statue', x: 177, z: 243, h: Math.PI, scale: 1 },
    // --- generated: riverfront trail (LeClaire Park + Main Street Landing), Dillon plaza, primary-street corners ---
    {kind: 'prop', prop: 'bench', x: -400, z: 650, h: 0},
    {kind: 'prop', prop: 'bin', x: -397.5, z: 649.5},
    {kind: 'light', x: -380, z: 648},
    {kind: 'tree', x: -388, z: 636, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: -360, z: 650, h: 0},
    {kind: 'light', x: -340, z: 648},
    {kind: 'tree', x: -348, z: 636, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: -320, z: 638, h: 0},
    {kind: 'prop', prop: 'bin', x: -317.5, z: 637.5},
    {kind: 'light', x: -300, z: 636},
    {kind: 'tree', x: -308, z: 624, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: -280, z: 598, h: 0},
    {kind: 'light', x: -260, z: 596},
    {kind: 'tree', x: -268, z: 584, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: -240, z: 582, h: 0},
    {kind: 'prop', prop: 'bin', x: -237.5, z: 581.5},
    {kind: 'light', x: -220, z: 580},
    {kind: 'tree', x: -228, z: 568, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: -200, z: 578, h: 0},
    {kind: 'light', x: -180, z: 576},
    {kind: 'tree', x: -188, z: 564, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: -160, z: 570, h: 0},
    {kind: 'prop', prop: 'bin', x: -157.5, z: 569.5},
    {kind: 'light', x: -140, z: 568},
    {kind: 'tree', x: -148, z: 556, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: -120, z: 562, h: 0},
    {kind: 'light', x: -100, z: 560},
    {kind: 'tree', x: -108, z: 548, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: -80, z: 558, h: 0},
    {kind: 'prop', prop: 'bin', x: -77.5, z: 557.5},
    {kind: 'light', x: -60, z: 556},
    {kind: 'tree', x: -68, z: 544, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: -40, z: 550, h: 0},
    {kind: 'light', x: -20, z: 548},
    {kind: 'tree', x: -28, z: 536, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: 0, z: 542, h: 0},
    {kind: 'prop', prop: 'bin', x: 2.5, z: 541.5},
    {kind: 'light', x: 20, z: 540},
    {kind: 'tree', x: 12, z: 528, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: 40, z: 538, h: 0},
    {kind: 'light', x: 60, z: 536},
    {kind: 'tree', x: 52, z: 524, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: 80, z: 530, h: 0},
    {kind: 'prop', prop: 'bin', x: 82.5, z: 529.5},
    {kind: 'light', x: 100, z: 528},
    {kind: 'tree', x: 92, z: 516, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: 120, z: 526, h: 0},
    {kind: 'light', x: 140, z: 524},
    {kind: 'tree', x: 132, z: 512, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: 160, z: 510, h: 0},
    {kind: 'prop', prop: 'bin', x: 162.5, z: 509.5},
    {kind: 'light', x: 180, z: 508},
    {kind: 'tree', x: 172, z: 496, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: 200, z: 510, h: 0},
    {kind: 'light', x: 220, z: 508},
    {kind: 'tree', x: 212, z: 496, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: 240, z: 506, h: 0},
    {kind: 'prop', prop: 'bin', x: 242.5, z: 505.5},
    {kind: 'light', x: 260, z: 504},
    {kind: 'tree', x: 252, z: 492, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: 280, z: 498, h: 0},
    {kind: 'light', x: 300, z: 496},
    {kind: 'tree', x: 292, z: 484, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: 320, z: 490, h: 0},
    {kind: 'prop', prop: 'bin', x: 322.5, z: 489.5},
    {kind: 'light', x: 340, z: 488},
    {kind: 'tree', x: 332, z: 476, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: 360, z: 486, h: 0},
    {kind: 'light', x: 380, z: 484},
    {kind: 'tree', x: 372, z: 472, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: 400, z: 478, h: 0},
    {kind: 'prop', prop: 'bin', x: 402.5, z: 477.5},
    {kind: 'light', x: 420, z: 476},
    {kind: 'tree', x: 412, z: 464, tree: 0, scale: 1.1},
    {kind: 'prop', prop: 'bench', x: 167, z: 411, h: 3.1},
    {kind: 'prop', prop: 'bench', x: 176.5, z: 405.5, h: 4.2},
    {kind: 'prop', prop: 'bench', x: 176.5, z: 394.5, h: 5.2},
    {kind: 'prop', prop: 'bench', x: 157.5, z: 394.5, h: 7.3},
    {kind: 'prop', prop: 'bench', x: 157.5, z: 405.5, h: 8.4},
    {kind: 'prop', prop: 'planter', x: 172, z: 408.7},
    {kind: 'prop', prop: 'planter', x: 172, z: 391.3},
    {kind: 'prop', prop: 'planter', x: 162, z: 391.3},
    {kind: 'prop', prop: 'planter', x: 162, z: 408.7},
    {kind: 'tree', x: 182, z: 400, tree: 0, scale: 1.2},
    {kind: 'tree', x: 152, z: 400, tree: 0, scale: 1.2},
    {kind: 'tree', x: 167, z: 415, tree: 0, scale: 1.2},
    {kind: 'prop', prop: 'bench', x: 59, z: 123.5, h: 3.141592653589793},
    {kind: 'prop', prop: 'bin', x: 56, z: 123.5},
    {kind: 'prop', prop: 'bench', x: 33, z: 138.5, h: 0},
    {kind: 'prop', prop: 'bin', x: 36, z: 138.5},
    {kind: 'prop', prop: 'planter', x: 36, z: 123.5},
    {kind: 'prop', prop: 'planter', x: 56, z: 138.5},
    {kind: 'prop', prop: 'bench', x: 59, z: 244.5, h: 3.141592653589793},
    {kind: 'prop', prop: 'bin', x: 56, z: 244.5},
    {kind: 'prop', prop: 'bench', x: 33, z: 259.5, h: 0},
    {kind: 'prop', prop: 'bin', x: 36, z: 259.5},
    {kind: 'prop', prop: 'planter', x: 36, z: 244.5},
    {kind: 'prop', prop: 'planter', x: 56, z: 259.5},
    {kind: 'prop', prop: 'bench', x: 181, z: 123.5, h: 3.141592653589793},
    {kind: 'prop', prop: 'bin', x: 178, z: 123.5},
    {kind: 'prop', prop: 'bench', x: 155, z: 138.5, h: 0},
    {kind: 'prop', prop: 'bin', x: 158, z: 138.5},
    {kind: 'prop', prop: 'planter', x: 158, z: 123.5},
    {kind: 'prop', prop: 'planter', x: 178, z: 138.5},
    {kind: 'prop', prop: 'bench', x: 181, z: 244.5, h: 3.141592653589793},
    {kind: 'prop', prop: 'bin', x: 178, z: 244.5},
    {kind: 'prop', prop: 'bench', x: 155, z: 259.5, h: 0},
    {kind: 'prop', prop: 'bin', x: 158, z: 259.5},
    {kind: 'prop', prop: 'planter', x: 158, z: 244.5},
    {kind: 'prop', prop: 'planter', x: 178, z: 259.5},
    {kind: 'prop', prop: 'bench', x: 305, z: 123.5, h: 3.141592653589793},
    {kind: 'prop', prop: 'bin', x: 302, z: 123.5},
    {kind: 'prop', prop: 'bench', x: 279, z: 138.5, h: 0},
    {kind: 'prop', prop: 'bin', x: 282, z: 138.5},
    {kind: 'prop', prop: 'planter', x: 282, z: 123.5},
    {kind: 'prop', prop: 'planter', x: 302, z: 138.5},
    {kind: 'prop', prop: 'bench', x: 305, z: 244.5, h: 3.141592653589793},
    {kind: 'prop', prop: 'bin', x: 302, z: 244.5},
    {kind: 'prop', prop: 'bench', x: 279, z: 259.5, h: 0},
    {kind: 'prop', prop: 'bin', x: 282, z: 259.5},
    {kind: 'prop', prop: 'planter', x: 282, z: 244.5},
    {kind: 'prop', prop: 'planter', x: 302, z: 259.5},
    {kind: 'prop', prop: 'bench', x: 426, z: 123.5, h: 3.141592653589793},
    {kind: 'prop', prop: 'bin', x: 423, z: 123.5},
    {kind: 'prop', prop: 'bench', x: 400, z: 138.5, h: 0},
    {kind: 'prop', prop: 'bin', x: 403, z: 138.5},
    {kind: 'prop', prop: 'planter', x: 403, z: 123.5},
    {kind: 'prop', prop: 'planter', x: 423, z: 138.5},
    {kind: 'prop', prop: 'bench', x: 426, z: 244.5, h: 3.141592653589793},
    {kind: 'prop', prop: 'bin', x: 423, z: 244.5},
    {kind: 'prop', prop: 'bench', x: 400, z: 259.5, h: 0},
    {kind: 'prop', prop: 'bin', x: 403, z: 259.5},
    {kind: 'prop', prop: 'planter', x: 403, z: 244.5},
    {kind: 'prop', prop: 'planter', x: 423, z: 259.5},
  ],
  models: [
    // Kahl Building + Capitol Theatre, 326 W 3rd (1920): 10-storey white terra cotta L on 3rd & Ripley, brick auditorium + stage house
    { file: 'kahl', x: -40.65, z: 91.3, ground: true, load: 900, clear: [[-40.65, 91.3, 22.35, 23.6]],
      solid: [[-40.55, 106.0, 22.65, 8.9, 47], [-58.3, 82.5, 4.8, 14.7, 47], [-35.6, 82.4, 17.9, 14.6, 20], [-35.6, 74.3, 17.9, 6.1, 27]] },
    // Union Station + Burlington freight house, 120 S Harrison (1924): Iowa Welcome Center / Visit Quad Cities
    { file: 'unionstation', x: -14.45, z: 421.55, ground: true, load: 700, clear: [[-14.45, 421.55, 31.9, 8.7]],
      solid: [[1.15, 419.6, 16.3, 6.7, 11.5], [-30.7, 422.4, 15.6, 7.8, 6.2]] },
    // The Freight House (Milwaukee Road, 1917), 421 W River Dr: farmers market, Front Street taproom
    { file: 'freighthouse', x: -166.1, z: 396.0, ground: true, load: 800, clear: [[-166.1, 396.0, 77.2, 6.5]],
      solid: [[-176.6, 396.2, 66.6, 6.2, 6.6], [-99.5, 395.4, 10.5, 5.9, 10.4]] },
    // Dillon Memorial (1918) fountain at the foot of Main St, in the 1997 plaza
    { file: 'dillon', x: 167, z: 400, ground: true, load: 500, clear: [], solid: [[167, 400, 3.6, 3.6, 0.9], [167, 400, 1.5, 1.5, 13.4]] },
  ],
  // backstreet dealers (dealers.js): where one hangs about; night = only from 8 pm to 5 am. Checked off roads and buildings.
  dealers: [
    { name: 'Smokey', x: 99.7, z: 196.1, h: 3.14 }, // the alley behind the 2nd Street bars
    { name: 'Bridge Troll', x: -510.7, z: 355.4, h: 1.51, night: true }, // beside the Gaines Street ramp up to the Centennial Bridge
  ],
  // businesses you can buy (biz.js, sold on Lien Street): x, z = the sidewalk at the door, h = facing into the building
  biz: [
    { id: 'dav-club', type: 'club', name: 'Club Levee', x: -653.3, z: 243.1, h: 3.13 }, // the West 2nd Street nightclub building
  ],
  // Property for sale (property.js, the Dynasty Ate site): real buildings at real addresses (unit numbers made up). x, z, h:
  // the spot at the door on the street side and the way you face it; car: [x, z, heading] where you pull up to store a car.
  props: [
    { id: 'dav-lafayette', name: 'Lafayette Square Apartments', unit: 'Apt 2C', addr: '625 West 4th Street', town: 'Davenport', tier: 'cheap', price: 4800, slots: 2, x: -398.8, z: 23.6, h: 0.01, car: [-398.9, 13.1, -3.13], floors: 5 },
    { id: 'dav-mississippi', name: 'Mississippi Lofts', unit: 'Loft 604', addr: '106 East 3rd Street', town: 'Davenport', tier: 'mid', price: 18500, slots: 2, x: 315.5, z: 119.6, h: 3.14, car: [315.4, 126.7, -0.01], floors: 6 },
    { id: 'dav-edgewater', name: 'Edgewater on Third', unit: 'Unit 405', addr: 'West 3rd Street', town: 'Davenport', tier: 'mid', price: 16000, slots: 2, x: -127.9, z: 143.3, h: 0.01, car: [-128, 134.3, 3.16], floors: 5 },
    { id: 'dav-federal', name: 'Federal Street Garage', addr: 'Federal Street', town: 'Davenport', tier: 'garage', price: 14000, slots: 8, x: 1179.9, z: -122.3, h: -0.51, car: [1186.9, -126.8, 2.14], floors: 1 },
    // penthouses (property.js tier 'pent', Phase 5 2026-12-20): The Putnam (1910, 12 storeys, Main & 2nd; a landmark model, so the
    // door is a ring on the Main Street sidewalk outside its west wall, the garage pad in the curb lane)
    { id: 'dav-putnam', name: 'The Putnam', unit: 'Crown Penthouse', addr: '215 North Main Street', town: 'Davenport', tier: 'pent', price: 4850000, slots: 10, x: 177.6, z: 215.7, h: 1.57, car: [172.2, 224, 3.14], floors: 12 },
  ],
  notes: 'Town agent pass 1 (Wave 2). Names: 16 real businesses/buildings by OSM id. Places: signs, murals, a 2nd St sculpture, riverfront trail furniture (LeClaire Park + Main Street Landing), Dillon plaza, streetscape-plan corners. Models: Kahl/Capitol, Union Station, Freight House, Dillon Memorial. Left: Main Street Landing play tower/splash pad (opened 2026, no kind for it), River Music Experience/Redstone model, wrong OSM heights (see docs).',
};
