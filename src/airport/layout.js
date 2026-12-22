// Quad Cities International (KMLI), Moline: where everything on the field is, in the map's metres. The runways, taxiways,
// gates and jet bridges stand where the real ones do (OpenStreetMap). No imports: tools/airport-build.mjs reads it too.
export const MLI = { x: 5930, z: 7800, name: 'Quad City International' };
export const DVN = { x: -720, z: -9640, name: 'Davenport Municipal' };

// Stands: where the nose stops, the tail's side of the lead-in line, the biggest aircraft it takes (n narrow-body,
// r regional jet, c cargo) and the jet bridge: its fixed end at the concourse wall (bx, bz).
const st = (id, x, z, tx, tz, k, bx, bz) => ({ id, x, z, h: Math.atan2(x - tx, z - tz), k, bx, bz, len: k === 'n' ? 38 : k === 'r' ? 32 : 28, r: k === 'n' ? 19.5 : 14, nw: k === 'n' ? 5 : k === 'r' ? 3.4 : 3 });
export const STANDS = [
  st('B15', 5748, 7758.4, 5700, 7751, 'n', 5788.5, 7745),
  st('B11', 5792.6, 7786.6, 5742.5, 7803.4, 'n', 5804.2, 7761.9),
  st('B9', 5840.6, 7816.5, 5804.4, 7829.5, 'n', 5842, 7790.5),
  st('B7', 5881, 7842.4, 5851.7, 7867, 'n', 5880, 7819),
  st('A1', 5917.4, 7871.2, 5893, 7889.5, 'r', 5924, 7851),
  st('A3', 5953.5, 7893.4, 5942, 7922, 'n', 5954.2, 7873.8),
  st('A4', 5989.8, 7845.9, 6023.5, 7844, 'r', 5964, 7858),
  st('A2', 5961.9, 7813.8, 6025, 7808, 'r', 5936, 7836),
  st('C1', 5662, 7592, 5662, 7622, 'c', 0, 0),
  st('C2', 5712, 7592, 5712, 7622, 'c', 0, 0),
];
