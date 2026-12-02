// Geneseo, IL (Henry Co., "the Maple City"): the State St downtown and City Park, the Central Theatre row, the First
// Congregational Church, Geneseo High School (Maple Leafs), the parks, murals and the Hennepin Canal.
// Pure data. Sources and what is unverified: docs/regions/geneseo.md. Models: assets/src/regions/geneseo/geneseo.py.
// Coordinates are game metres (tools/map-config.mjs project()), mostly from OSM nodes/ways (ids in the notes).
const E = Math.PI / 2, W = -Math.PI / 2, N = Math.PI, S = 0; // headings: the way a sign/mural faces

export default {
  id: 'geneseo',
  name: 'Geneseo',
  bounds: [33350, 4650, 37750, 10850],
  names: [
    { match: 707598411, name: 'Central Theatre' }, // 111 N State: renamed from the (New) Geneseo Theatre (1924)
  ],
  places: [
    // ---- City Park (OSM ways 276742730 north block, 267003401 south block) and the State St boulevard
    { kind: 'sign', x: 35090, z: 8079, h: N, text: 'GENESEO CITY PARK', style: 'shop', w: 2.8 },
    { kind: 'sign', x: 35100, z: 8352, h: S, text: 'GENESEO CITY PARK', style: 'shop', w: 2.8 },
    { kind: 'statue', x: 35040, z: 8189, h: S }, // bronze statue (OSM node 13919219395)
    // veterans' memorial plaza, south block at State & Main: the 1891 Civil War memorial, flags, memorial benches
    { kind: 'statue', x: 35125, z: 8292, h: E, scale: 1.4 }, // war memorial (OSM way 1514063631)
    { kind: 'prop', prop: 'flagpole', x: 35133, z: 8292 }, // US flag, 7.6 m
    { kind: 'prop', prop: 'flagpole', x: 35130, z: 8288 }, // Navy
    { kind: 'prop', prop: 'flagpole', x: 35130, z: 8295 }, // Marine Corps
    { kind: 'prop', prop: 'bench', x: 35137, z: 8288, h: S },
    { kind: 'prop', prop: 'bench', x: 35137, z: 8296, h: N },
    { kind: 'prop', prop: 'bench', x: 35052, z: 8130, h: E },
    { kind: 'prop', prop: 'bench', x: 35052, z: 8160, h: E },
    { kind: 'prop', prop: 'bench', x: 35070, z: 8240, h: S },
    { kind: 'prop', prop: 'bin', x: 35020, z: 8289 },
    { kind: 'statue', x: 35141, z: 7940, h: E }, // Abraham Lincoln statue, State St at the Historical Museum
    { kind: 'sign', x: 35141, z: 7964, h: E, text: 'GENESEO HISTORICAL MUSEUM', style: 'shop', w: 3.0 }, // 205 S State
    { kind: 'sign', x: 35188, z: 7583, h: W, text: 'CENTRAL BANK PAVILION', style: 'shop', w: 3.0, lit: true }, // 218 N State, summer concerts
    { kind: 'prop', prop: 'flagpole', x: 35158, z: 8028 }, // VFW flag on the boulevard (223 S State)
    // ---- Geneseo Mural Project (geneseo.org/mural-project)
    { kind: 'mural', x: 35185, z: 7914.6, h: S, w: 14, hgt: 4, y: 1.2, text: 'WELCOME TO HISTORIC DOWNTOWN GENESEO' }, // 134 S State, 2022
    { kind: 'mural', x: 35180, z: 7732.3, h: N, w: 6, hgt: 3, y: 1.5, text: 'BRING ON THE BAND' }, // 112 N State, 2023
    { kind: 'mural', x: 35184, z: 8395.4, h: S, w: 10, hgt: 3, y: 1.2, text: 'THE FABRIC OF GENESEO' }, // 100 E Main, 2023
    // ---- Geneseo High School, 700 N State (Maple Leafs, kelly green and white), Bob Reade Field
    { kind: 'sign', x: 35166, z: 6640, h: W, text: 'GENESEO HIGH SCHOOL - MAPLE LEAFS', style: 'pole', w: 4.2, height: 3.2, lit: true },
    { kind: 'sign', x: 35352, z: 6730, h: N, text: 'BOB READE FIELD', style: 'shop', w: 3.4, height: 3.4 },
    { kind: 'sign', x: 35560, z: 6690, h: N, text: 'GENESEO MIDDLE SCHOOL', style: 'shop', w: 3.0 },
    // ---- parks and the canal
    { kind: 'sign', x: 35135, z: 9480, h: E, text: 'RICHMOND HILL PARK', style: 'shop', w: 3.0 }, // H K Robinson Dr
    { kind: 'sign', x: 34350, z: 9650, h: S, text: 'RICHMOND HILL PLAYERS', style: 'shop', w: 2.8 }, // 600 H K Robinson Dr
    { kind: 'sign', x: 36270, z: 5322, h: E, text: 'HENNEPIN CANAL PARKWAY', style: 'street', w: 3.0 }, // Grange Rd bridge, by the lock
    { kind: 'sign', x: 35262, z: 4690, h: E, text: 'IKES PARK - IZAAK WALTON LEAGUE', style: 'shop', w: 3.4 }, // 22870 IL 82
    { kind: 'sign', x: 35840, z: 8064, h: N, text: 'JOHN & CARLA EDWARDS AQUATIC CENTER', style: 'shop', w: 3.6 },
  ],
  models: [
    // City Park bandstand (OSM 706132429), white octagonal gazebo on a brick base, steps facing State St
    { file: 'bandstand', x: 35065.1, z: 8105, ground: true, load: 500, clear: [[35065.1, 8105, 5, 5]], solid: [[35065.1, 8105, 4.6, 4.6, 1]] },
    // 101-119 N State: Central Bank Illinois, the Central Theatre (marquee), Katsch, Brown & Ray, Mel Foster
    { file: 'storefronts', x: 35131, z: 7746, ground: true, load: 700, clear: [[35131, 7746, 14, 31]], solid: [[35130.8, 7746.3, 14.5, 31.4, 10]] },
    // First Congregational Church (UCC), 319 S State (OSM 707077022): nave, south porch + belfry and spire, west wing
    { file: 'congregational', x: 35128, z: 8180, ground: true, load: 900, clear: [[35128.2, 8179.8, 10, 20]],
      solid: [[35128.25, 8176.8, 9.7, 16.6, 15], [35130.15, 8196.4, 5.5, 3, 20], [35120.2, 8167.2, 1.8, 7, 4.5]] },
    // ---- Dain's story-mode houses (docs/geneseo-models.md), written by tools/add-region-model.mjs: own = the model's own
    // textures; house = its walk-in floors and stairs; id / ruin = story mode can blow it up (landmarks.js setModelState)
    {file: '121-s-vail-st', id: '121-s-vail-st', x: 34763.35, z: 7839.34, h: 1.61, ground: true, load: 450, own: true, clear: [[34765.85, 7839.25, 5.77, 5.29], [34748.32, 7830.86, 4.52, 4.79]], solid: [[34715.29, 7838.51, 14.5, 0.1, 1.7, 0.1], [34737.28, 7852.25, 0.1, 21.5, 1.7, 0.1], [34728.78, 7823.53, 0.1, 14, 1.7, 0.1], [34770.98, 7842.87, 0.8, 0.1, 3, 0.9], [34770.87, 7839.63, 0.85, 0.1, 3, 0.9], [34770.78, 7837.15, 0.63, 0.1, 3, 0.9], [34770.71, 7835.06, 0.57, 0.1, 3, 0.9], [34762.45, 7834.87, 0.1, 1.85, 3, 0.9], [34766.69, 7834.72, 0.1, 1.6, 3, 0.9], [34769.94, 7834.61, 0.1, 0.85, 3, 0.9], [34760.99, 7843.22, 0.8, 0.1, 3, 0.9], [34760.87, 7839.92, 1.7, 0.1, 3, 0.9], [34760.7, 7835.03, 1, 0.1, 3, 0.9], [34760.62, 7832.78, 0.45, 0.1, 3, 0.9], [34763.26, 7843.84, 0.1, 2.35, 3, 0.9], [34767.98, 7843.68, 0.1, 1.58, 3, 0.9], [34770.78, 7843.58, 0.1, 0.32, 3, 0.9], [34754.62, 7832.64, 0.1, 0.6, 3, 0.9], [34757.11, 7832.55, 0.1, 1.1, 3, 0.9], [34759.86, 7832.45, 0.1, 0.85, 3, 0.9], [34754.3, 7838.15, 0.6, 0.1, 3, 0.9], [34754.18, 7834.66, 2.1, 0.1, 3, 0.9], [34755.55, 7838.61, 0.1, 1.32, 3, 0.9], [34758.34, 7838.51, 0.1, 0.58, 3, 0.9], [34760.32, 7838.44, 0.1, 0.6, 3, 0.9], [34761.17, 7839.41, 0.1, 0.21, 1.2, 0.9], [34769.98, 7839.11, 0.1, 0.24, 1.41, 0.9], [34770.96, 7842.27, 1.4, 0.1, 3, 3.9], [34770.85, 7839.08, 1, 0.1, 3, 3.9], [34770.74, 7835.88, 1.4, 0.1, 3, 3.9], [34762.3, 7834.87, 0.1, 1.7, 3, 3.9], [34765.29, 7834.77, 0.1, 0.5, 3, 3.9], [34767.44, 7834.69, 0.1, 0.85, 3, 3.9], [34769.94, 7834.61, 0.1, 0.85, 3, 3.9], [34760.98, 7843.17, 0.85, 0.1, 3, 3.9], [34760.85, 7839.42, 2.1, 0.1, 3, 3.9], [34760.72, 7835.68, 0.85, 0.1, 3, 3.9], [34762.76, 7843.86, 0.1, 1.85, 3, 3.9], [34766.76, 7843.72, 0.1, 1.35, 3, 3.9], [34770, 7843.61, 0.1, 1.1, 3, 3.9], [34769.94, 7839.11, 0.1, 0.25, 1.46, 3.9], [34752.18, 7834.64, 0.17, 0.1, 2.7, 0.1], [34752.13, 7833.2, 0.38, 0.1, 2.7, 0.1], [34751.92, 7827.23, 0.6, 0.1, 2.7, 0.1], [34748.16, 7826.86, 0.1, 3.84, 2.7, 0.1], [34744.55, 7830.99, 4.09, 0.1, 2.7, 0.1], [34748.44, 7834.85, 0.1, 3.84, 2.7, 0.1], [34748.22, 7827.16, 0.1, 1.11, 1.06, 0.1], [34765.53, 7829.96, 1.05, 2.82, 1.87, 0.01], [34763.35, 7839.34, 0.06, 0.06, 2.2, 0.9], [34766.95, 7839.21, 0.06, 0.06, 2.2, 0.9], [34770.19, 7841.7, 1.3, 0.45, 0.89, 0.9], [34768.08, 7843.07, 0.45, 1, 0.89, 0.9], [34768.43, 7841.56, 0.6, 0.3, 0.47, 0.9], [34766.78, 7841.62, 0.95, 0.23, 1.74, 0.9], [34766.82, 7842.77, 0.13, 0.13, 1.02, 0.9], [34766.74, 7840.47, 0.13, 0.13, 1.02, 0.9], [34768.34, 7836.06, 1.2, 0.5, 0.78, 0.9], [34767.66, 7836.88, 0.01, 0.01, 0.47, 0.9], [34767.65, 7836.5, 0.01, 0.01, 0.47, 0.9], [34767.27, 7836.7, 0.21, 0.02, 0.94, 0.9], [34767.62, 7835.68, 0.01, 0.01, 0.47, 0.9], [34767.6, 7835.3, 0.01, 0.01, 0.47, 0.9], [34767.22, 7835.5, 0.21, 0.02, 0.94, 0.9], [34769.87, 7836.91, 0.39, 0.29, 0.42, 0.9], [34770.08, 7835.7, 0.38, 0.27, 0.42, 0.9], [34766.22, 7835.48, 0.49, 0.49, 1.07, 0.9], [34763.22, 7835.59, 0.49, 0.49, 0.92, 0.9], [34761.71, 7835.4, 0.41, 0.45, 1.62, 0.9], [34764.99, 7837.63, 1.25, 0.72, 0.86, 0.9], [34762.05, 7840.39, 0.01, 0.01, 0.47, 0.9], [34762.06, 7840.77, 0.01, 0.01, 0.47, 0.9], [34762.44, 7840.57, 0.21, 0.02, 0.94, 0.9], [34761.4, 7840.61, 1, 0.39, 1.42, 0.9], [34756.88, 7832.96, 0.31, 2.61, 0.94, 0.9], [34754.59, 7834.79, 1.31, 0.31, 1.24, 0.9], [34760.08, 7832.97, 0.38, 0.4, 1.82, 0.9], [34757.62, 7835.53, 0.9, 0.45, 1.22, 0.9], [34755.04, 7837.53, 0.9, 0.6, 0.87, 0.9], [34771.11, 7843.67, 0.08, 0.08, 2.2, 3.9], [34770.79, 7834.48, 0.08, 0.08, 2.2, 3.9], [34760.59, 7834.83, 0.08, 0.08, 2.2, 3.9], [34760.91, 7844.02, 0.08, 0.08, 2.2, 3.9], [34763.35, 7839.34, 0.06, 0.06, 2.2, 3.9], [34766.95, 7839.21, 0.06, 0.06, 2.2, 3.9], [34768.87, 7842.53, 0.81, 0.79, 2, 3.9], [34768.79, 7840.54, 0.81, 0.8, 2, 3.9], [34768.72, 7838.55, 0.8, 0.81, 2, 3.9], [34768.83, 7835.74, 0.52, 0.9, 1.72, 3.9], [34766.64, 7835.81, 0.51, 0.91, 1.72, 3.9], [34767.53, 7841.59, 0.24, 0.05, 1.49, 3.9], [34767.39, 7837.5, 0.24, 0.05, 1.49, 3.9], [34761.3, 7839.21, 0.83, 0.35, 1.18, 3.9], [34762.1, 7839.18, 0.03, 0.03, 0.4, 3.9], [34762.34, 7839.17, 0.25, 0.1, 1.3, 3.9], [34761.52, 7835.7, 0.49, 0.48, 0.9, 3.9], [34762.62, 7835.66, 0.49, 0.49, 1.05, 3.9], [34764.61, 7838.29, 0.8, 0.35, 0.95, 3.9], [34764.66, 7839.79, 0.23, 0.23, 1.15, 3.9], [34764.56, 7836.84, 0.23, 0.23, 1.15, 3.9], [34762.99, 7837.45, 0.45, 0.44, 0.54, 3.9], [34763.39, 7840.34, 0.45, 0.44, 0.54, 3.9], [34748.23, 7831.86, 0.86, 1.2, 0.65, 0.9], [34747.06, 7832.78, 0.13, 0.36, 0.71, 0.1], [34749.96, 7832.68, 0.13, 0.36, 0.71, 0.1], [34747, 7831.02, 0.14, 0.36, 0.71, 0.1], [34749.9, 7830.92, 0.14, 0.36, 0.71, 0.1], [34745.01, 7831.37, 1.5, 0.35, 0.9, 0.1], [34744.7, 7831.38, 1.5, 0.03, 1.4, 0.9], [34744.98, 7827.67, 0.38, 0.25, 1.1, 0.1], [34747.41, 7828.43, 0.31, 0.27, 0.62, 0.1], [34748.22, 7827.16, 0.04, 1.11, 1.06, 0.1], [34750.09, 7828.53, 0.52, 0.69, 0.6, 0.1]], house: {name: '121 S Vail St', floors: [{x: 34765.85, z: 7839.25, w: 9, d: 10, up: 0.92}, {x: 34757.47, z: 7835.54, w: 6, d: 6.5, up: 0.92}, {x: 34765.83, z: 7838.6, w: 7.7, d: 10, up: 3.9}, {x: 34772.15, z: 7839.03, w: 9.2, d: 2.6, up: 0.9}, {x: 34763.51, z: 7843.13, w: 1, d: 4.95, up: 0.9, ramp: ['v', 2.47, -1.73, 0.9, 3.9]}]}}, // 121 S Vail St, Geneseo, IL (tools/add-region-model.mjs)
    // add-region-model: new entries go above this line
  ],
  notes: 'Research and sources: docs/regions/geneseo.md. Trap range: no range inside Geneseo was found online; the nearest '
    + 'verified trap field is Bi-State Sportsman\'s, 571 Cleveland Rd, Colona (colona region). Ask Dain where the team shoots, '
    + 'then model it. Unverified looks: bandstand colours, church facade and steeple position, Civil War memorial figure.',
};
