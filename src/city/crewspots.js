// The crew businesses' buildings (src/crewbiz.js): real warehouse / industrial footprints with plain map buildings (no
// region model over them, nothing ownable close by, none on Rock Island Arsenal). x, z: the door, just outside the wall
// nearest a road; h faces into the building. doors.js keeps street props and parked cars out of the way. Kept apart
// from crewbiz.js so the tile builder (and tools/scan-placement.mjs in node) can read it without the online code.
export const SPOTS = [
  { id: 'print-dav', k: 'print', name: 'Jason Way print works', area: 'north Davenport', x: 731.7, z: -7391.9, h: -3.12 },
  { id: 'print-ri', k: 'print', name: 'Southwest Rock Island print works', area: 'Rock Island', x: -1753.9, z: 2703.8, h: -2.02 },
  { id: 'lab-dav', k: 'lab', name: 'Research Parkway warehouse', area: 'north Davenport', x: -2963.5, z: -9134.5, h: 3.13 },
  { id: 'lab-riv', k: 'lab', name: 'Riverdale warehouse', area: 'Riverdale', x: 10267.6, z: -2332.1, h: 0.87 },
  { id: 'dock-ri', k: 'dock', name: 'Sylvan Slough dock', area: '1st Avenue, Rock Island, on the river', x: 3067.5, z: 1569.8, h: 0.01 },
  { id: 'dock-qci', k: 'dock', name: 'Airport cargo hangar', area: 'Quad City International Airport', x: 6203.1, z: 9014.3, h: 1.56 },
];
