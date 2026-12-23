// The Quad Cities' landmarks and the moving river/rail world, hand-built on top of the map data:
// the Centennial and Government bridge structures (every real bridge is drivable from the road data), the lit Skybridge, Modern Woodmen Park with its
// Ferris wheel and light towers, the LeClaire Park bandshell, the Vander Veer fountain, the Adler
// marquee, the Hotel Blackhawk sign, NorthPark's sign, "Re-elect Mayor Tim Arnett" billboards,
// a made-up riverboat casino, barge tows on the Mississippi up to Le Claire, freight trains on the real lines with
// crossing gates, the Channel Cat water taxi, "Welcome to ___" signs at the real town limits, speedboats, and a
// helicopter on a downtown rooftop (stairs from the street).
// Trains, barges and the Channel Cat run on the shared clock, so every player sees them in the same place.
import { signSpot } from './city/roadside.js';
import { cutEntries } from './entryplaces.js'; // (the doorways nobody could see: a wall or a painted panel across them)
import { skinBody, skinGlass, skinRow, skinShop, windowTrim } from './city/skins.js';
import * as THREE from 'three';
import * as W from './world.js';
import { G, D, pointOnEdge, terrainHeight, railY, WATER_Y, lots, edgesNear, setWalkway } from './city/data.js';
import { addBoxes, removeBoxes, makeBox } from './city/collide.js';
import { hideGates } from './lockdam.js';
import * as balmys from './balmys.js';
import { mat } from './character.js';
import { RHYTHM_MODELS, updateRhythm } from './rhythmsite.js';
import { STORY } from './story/mode.js';
import { textTexture } from './util.js';
import { WX, GLOW } from './city/mats.js';
import { loadLazy, dropLazy } from './assets.js';
import { addHall, removeHall } from './interiors.js';
import { ROOMS } from './landmark-rooms.js';
import { onRegion } from './regions/index.js';
import { meshBoxesJob } from './modelcollide.js';
import { shopHalls, cutShopDoors } from './walkin.js';
import { floorsJob, addFloors, removeFloors } from './modelfloors.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

let scene, ctx;
const night = [];  // [material, max emissive] lit at night
const built = new Set();
let ferris = null, wheelT = 0, fountain = null;
export const doors = []; // {x, y, z, to: {x, y, z, h}, label}

export function initLandmarks(s, c) {
  scene = s; ctx = c;
  initTrain(); initRiver(); initFerry(); initBillboards(); initModels();
  // town modules' models (src/regions/<id>.js, files under assets/models/regions/<id>/): streamed like the ones above
  onRegion((r) => { for (const st of r.stores || []) if (st.room && !st.model) walkIns.push(st.room); for (const L of r.models) { if (L.house) L.halls = L.hallsIntact = roomHalls(L); addShops(L, r); MODELS.push(L); if (!L.ground) solidify(L); } });
  W.onStream('built', (t) => tryBuild(t));
  for (const rec of W.builtTiles.values()) tryBuild(rec.t);
}
const box = (g, c, sx, sy, sz, x, y, z, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(sx, sy, sz), m || mat(c)); b.position.set(x, y, z); b.castShadow = true; b.receiveShadow = true; g.add(b); return b; };
const glow = (color, k = 1) => { const m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveIntensity: 0, roughness: 0.4 }); night.push([m, k]); return m; };
const group = (x, y, z, h = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = h; scene.add(g); return g; };
function signMesh(lines, w, h, opts) { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshStandardMaterial({ map: textTexture(lines, opts), side: THREE.DoubleSide, emissive: 0xffffff, emissiveIntensity: 0, emissiveMap: textTexture(lines, opts) })); night.push([m.material, opts.glow ?? 0.6]); return m; }
const near = (t, x, z) => Math.abs(t.ox + 100 - x) < 260 && Math.abs(t.oz + 100 - z) < 260;

// Build each landmark once, when the tiles around it have loaded (so it sits on real ground).
function tryBuild(t) {
  const todo = [
    ...BRIDGES.map((B) => ['bridge-' + B.file, () => t.ox + TILE_M > B.box[0] - 300 && t.ox < B.box[2] + 300 && t.oz + TILE_M > B.box[1] - 300 && t.oz < B.box[3] + 300 && buildBridge(B)]),
    ['skybridge', () => near(t, 225, 390) && buildSkybridge()],
    ['ballpark', () => near(t, -372, 559) && buildBallpark(-372, 559)],
    ['fountain', () => near(t, 197, -2183) && buildFountain(197, -2183)],
    ['casino', () => near(t, 520, 330) && buildCasino(520)],
    ['helipad', () => near(t, 150, 120) && buildHelipad()],
    ['marina', () => near(t, 2605, -561) && buildMarina(2605, -561)],
    ['leclaire-boats', () => near(t, -60, 520) && buildMarina(-60, 470)],
  ];
  for (const [k, fn] of todo) if (!built.has(k) && fn()) built.add(k);
  buildSigns(t);
}
const TILE_M = 200;
// first water when walking from (x, z) in direction (dx, dz)
function waterFrom(x, z, dx, dz, max = 800) { for (let d = 0; d < max; d += 4) if (!W.isLand(x + dx * d, z + dz * d)) return { x: x + dx * d, z: z + dz * d }; return null; }

// ---------- Blender landmarks (assets/src/landmarks.py -> assets/models/landmarks/<file>.glb) ----------
// Each model is built around its anchor (game x/z), base at y, facing as in the city. The OSM buildings
// under `clear` ([cx, cz, half x, half z]) are dropped from the tile data (city/data.js lots), `solid`
// ([cx, cz, half x, half z, height, base above y, heading (default the model's)]) are its walls. Models stream in within LOAD m and out past DROP m.
// L.path: the file under assets/models/ when it isn't landmarks/<file>.glb (region models: regions/<id>/<file>.glb).
// who's in High Five Lanes: [x, z, heading, pose, up, role]
const HIFIVE = [[9392.6, -7612, -1.57, 'coffee', 0, 'bar'], [9392.6, -7606, -1.57, 'coffee', 0, 'bar'], [9428.6, -7614.6, 0.3, 'chat', 0], [9429.2, -7613.4, 2.9, 'chat', 0], [9428.4, -7598.2, 1.2, 'chat', 0], [9429.6, -7597.4, -1.8, 'chat', 0], [9417, -7588, 2.6, 'chat', 0], [9418.1, -7588.6, -0.8, 'chat', 0], [9406.5, -7581.6, 3.14, 'stand', 0], [9391.4, -7607.5, 1.57, 'stand', 0]];
const MODELS = [
  { file: 'blackhawk', x: 451.6, z: 96.5, y: 7.5, clear: [[451.6, 96.5, 21, 18]], solid: [[448.25, 86.9, 21.15, 12.7, 50], [472.75, 91, 3.35, 8.6, 50], [433.35, 109.2, 6.25, 9.6, 10],
    [469.85, 109.2, 6.25, 9.6, 10], [451.6, 109.2, 24.5, 9.6, 40, 10], ...roomWalls(451.6, 109.2, 0, 24, 18.4, 10, [['s', -2, 2]])] }, // lobby (blackhawk_int) behind the 3rd St doors
  { file: 'adler', x: 342.4, z: 91.2, y: 8.6, clear: [[342.4, 91.2, 18, 16.5]], solid: [[342.4, 104.7, 19.7, 5.2, 21, 6.8], [342.4, 86, 19.7, 13.5, 10, 18.5], [327.35, 104.7, 4.65, 5.2, 7],
    [357.45, 104.7, 4.65, 5.2, 7], ...roomWalls(342.4, 104.7, 0, 20, 9.4, 7, [['s', -3, 3], ['n', -4, 4]]), ...roomWalls(342.4, 86.05, 0, 37.8, 25.1, 19, [['s', -4, 4]]),
    [342.4, 77.5, 18.9, 4.5, 1.1], [333.35, 92.3, 7.85, 6.3, 1.5], [351.45, 92.3, 7.85, 6.3, 1.5]] }, // lobby + auditorium (adler_int); the stage; the raked seats either side of the centre aisle
  { file: 'figge', x: 109, z: 340, y: 3.4, clear: [[109, 340, 46, 18]], solid: [[109, 340, 46, 18, 19, 7], [66, 340, 4, 18, 7], [152, 340, 4, 18, 7],
    ...roomWalls(109, 340, 0, 78, 36, 7, [['n', -3, 3]]), [141.5, 350, 2.5, 6, 3, 0]] }, // grand lobby (figge_int) from 2nd St; the stair
  { file: 'banktower', x: 141, z: 164.7, y: 8.0, clear: [[141, 164.7, 13.5, 21]], solid: [[141, 164.7, 15.2, 22.9, 68, 14], [141, 179, 15.2, 8.6, 14],
    ...roomWalls(141, 157, 0, 27, 26, 14, [['n', -2, 2]])], open: [[141, 142.4, 2, 1.9]] }, // the banking hall (bankhall.js builds it and what stands in it) from 3rd St (open: the front door's way in, kept clear of the model's own collision)
  { file: 'putnam', x: 189.5, z: 215.7, y: 6.3, clear: [[189.5, 215.7, 8.5, 20.5]], solid: [[189.5, 215.7, 10.2, 22.1, 49]] },
  { file: 'cityhall', x: 81.5, z: -27.5, y: 12.6, clear: [[81.7, -27.5, 21, 15]], solid: [[81.7, -27.5, 22.9, 17.2, 46, 5], [81.5, -12.85, 3.8, 3.8, 31, 5], [60.2, -27.5, 1.4, 17.2, 6],
    [103, -27.5, 1.6, 17.2, 6], [81.7, -43, 22.9, 1.7, 6], [68.55, -13.4, 9.75, 3.1, 6], [94.65, -13.4, 9.95, 3.1, 6],
    ...roomWalls(81.5, -12.85, 0, 5.6, 7.3, 6, [['s', -1.5, 1.5], ['n', -1.5, 1.5]]), ...roomWalls(81.5, -28.75, 0, 39, 24.5, 6, [['s', -1.5, 1.5]]), [81.5, -38.5, 9, 2, 1.2]] }, // tower door -> council chambers (cityhall_int)
  { file: 'bandshell', x: -180, z: 530, y: 2.7, clear: [[-180, 530, 3, 6]], solid: [[-187.5, 530, 1.6, 4, 5]] }, // Bix bandshell, opens east to the lawn
  // Modern Woodmen Park grandstand: one box per stretch of the curved bowl, from just outside the brick wall to just
  // short of the field wall (made from the outer/field outlines in landmarks.py; 7th value = box heading)
  { file: 'ballpark', x: -400, z: 520, y: 3.0, clear: [[-431, 530, 3, 10], [-414, 545, 3, 8]], solid: [[-427.2, 541.1, 6.1, 13.8, 14.5, 0, 1.836], [-426.5, 533.1, 6.2, 15.5, 14.5, 0, 1.571],
    [-425.1, 524.3, 6.2, 16.1, 14.5, 0, 1.395], [-421.8, 517.7, 6.2, 17.3, 14.5, 0, 1.126], [-416.9, 510.8, 6.2, 17.9, 14.5, 0, 0.937], [-411.4, 506.2, 6.2, 18.8, 14.5, 0, 0.687],
    [-405, 502.3, 6.2, 18.9, 14.5, 0, 0.46], [-397.3, 499.1, 6.2, 18.7, 14.5, 0, 0.278], [-391.7, 497.5, 6.2, 17.8, 14.5, 0, -0.049], [-379.8, 496.8, 6.2, 16.6, 14.5, 0, -0.03],
    [-368.1, 495.5, 6.2, 14.9, 14.5, 0, -0.03], [-356.4, 493.9, 6.2, 13, 14.5, 0, -0.032], [-344.8, 493.1, 6.2, 11.8, 14.5, 0, -0.038], [-333.2, 492.5, 6.2, 10.8, 14.5, 0, -0.038]] },
  { file: 'ambrose', x: -287, z: -1693, y: 45.7, clear: [[-287, -1693, 3, 3]], solid: [[-286.6, -1688, 42.5, 12, 20, 4.8], [-292.15, -1706.1, 2.7, 5.2, 25, 4.8], [-261, -1702, 17, 7, 16],
    [-314.9, -1691.25, 14.1, 3.25, 5], [-297.6, -1679.5, 31.5, 3.5, 5], [-249.4, -1683, 5.2, 6, 16], [-272.25, -1682.5, 5.75, 5.5, 16],
    ...roomWalls(-292.15, -1706.1, 0, 4.5, 10.4, 5, [['n', -1, 1], ['s', -1, 1]]), ...roomWalls(-289.4, -1694.45, 0, 21.8, 12.9, 5, [['n', -3.75, -1.75], ['s', -2, 2]]),
    ...roomWalls(-297.55, -1685.75, 0, 62.1, 4.5, 5, [['n', 6.15, 10.15]])] }, // tower door -> entry hall -> corridor (ambrose_int)
  { file: 'conservatory', x: 196, z: -2394, y: 37.4, clear: [[196, -2394, 15, 8]], solid: [[173, -2394, 14, 12, 4, 4.4], [200, -2394, 12, 12, 6, 9.5], [221.5, -2394, 8.5, 8, 4, 3.9],
    ...roomWalls(173, -2394, 0, 26, 22, 5, [['e', -2, 2]]), ...roomWalls(200, -2394, 0, 22, 22, 10, [['w', -2, 2], ['e', -2, 2]]), ...roomWalls(221.5, -2394, 0, 15, 14, 5, [['w', -2, 2], ['e', -1.5, 1.5]]),
    [200, -2394, 3.2, 3.2, 0.5]] }, // east door -> wings and the palm house (conservatory_int)
  { file: 'northpark', x: 150, z: -4330, y: 36.2, load: 900, clear: [[150, -4320, 2, 2]], solid: [] }, // the mall shell (replaces the OSM mall; the anchors stay OSM); walls: northpark_int
  { file: 'rivercenter', x: 461, z: 172, y: 5.1, clear: [[461, 172, 40, 20], [513, 157, 8, 12]], solid: [[415.75, 185.5, 14.75, 16.5, 20], [465, 172, 35, 27, 8, 12], [513, 157, 10, 14, 20],
    [421, 130, 2.2, 11.6, 4.2, 6], ...roomWalls(415.5, 155.25, 0, 29, 25.5, 19, [['n', -3, 3], ['e', -3, 3]]), ...roomWalls(465, 172, 0, 70, 54, 13, [['w', -19.75, -13.75]])] }, // atrium + Great River Hall (rivercenter_int)
];
// Solid entries for a hall's four walls, in the room frame interiors.js uses (game x = cx + u cos + v sin,
// z = cz - u sin + v cos): doors [[side, a, b]] leave gaps, side 'n' (v = -d/2), 's' (+d/2), 'w' (u = -w/2), 'e';
// a..b run along the wall (u on n/s, v on e/w).
function roomWalls(cx, cz, rot, w, d, h, doors = []) {
  const c = Math.cos(rot), s = Math.sin(rot), out = [];
  const at = (u, v) => [cx + u * c + v * s, cz - u * s + v * c];
  for (const [side, len, fixed, alongU] of [['n', w, -d / 2, true], ['s', w, d / 2, true], ['w', d, -w / 2, false], ['e', d, w / 2, false]]) {
    const off = fixed + Math.sign(fixed) * 0.4;
    let t = -len / 2;
    for (const [, a, b] of [...doors.filter((g) => g[0] === side).sort((p, q) => p[1] - q[1]), [side, len / 2, len / 2]]) {
      if (a - t > 0.1) {
        const m = (t + a) / 2, [x, z] = alongU ? at(m, off) : at(off, m);
        out.push(alongU ? [x, z, (a - t) / 2, 0.4, h, 0, rot] : [x, z, 0.4, (a - t) / 2, h, 0, rot]);
      }
      t = b;
    }
  }
  return out;
}
// Davenport interiors (assets/src/landmarks.py *_int): the rooms modelled inside the landmarks above, walked into
// through their real doors; each landmark's solid above leaves the room and its doors open.
const INT = (file, x, z, y, halls) => ({ file, x, z, y, load: 160, solid: [], clear: [], halls: halls.map(([name, cx, cz, w, d, ly]) => ({ name, kind: 'hall', x: cx, z: cz, w, d, rot: 0, ly })) });
MODELS.push(
  INT('blackhawk_int', 451.6, 96.5, 7.5, [['Hotel Blackhawk', 451.6, 109.2, 24, 18.4, 8.5]]),
  INT('adler_int', 342.4, 91.2, 8.6, [['Adler Theatre', 342.4, 104.7, 20, 9.4, 5.8], ['Adler Theatre', 342.4, 86.05, 37.8, 25.1, 14]]),
  INT('figge_int', 109, 340, 3.4, [['Figge Art Museum', 109, 340, 78, 36, 6]]),
  // (the Davenport Bank's hall is built by bankhall.js now: its floor over the ground, Dain 2026-12-19)
  INT('cityhall_int', 81.5, -27.5, 12.6, [['City Hall', 81.5, -12.85, 5.6, 7.3, 4], ['City Hall', 81.5, -28.75, 39, 24.5, 4]]),
  INT('rivercenter_int', 461, 172, 5.1, [['RiverCenter', 415.5, 155.25, 29, 25.5, 12], ['RiverCenter', 465, 172, 70, 54, 10]]),
  INT('ambrose_int', -287, -1693, 45.7, [['Ambrose Hall', -292.15, -1706.1, 4.5, 10.4, 4], ['Ambrose Hall', -289.4, -1694.45, 21.8, 12.9, 4], ['Ambrose Hall', -297.55, -1685.75, 62.1, 4.5, 3.8]]),
  INT('conservatory_int', 196, -2394, 37.4, [['Vander Veer Conservatory', 173, -2394, 26, 22, 4], ['Vander Veer Conservatory', 200, -2394, 22, 22, 8], ['Vander Veer Conservatory', 221.5, -2394, 15, 14, 3.5]]),
);
// collision for the big irregular footprints (OSM outlines rasterised into 6-8 m strips by the build script)
const BOXES_LOCK = [[1147.4,597.8,111.5,3.1,13,0,0.775],[1119.3,569.2,121.5,3.3,13,0,0.775],[1127.7,505.2,70.8,3.0,13,0,0.775]]; // river wall, middle wall, auxiliary land wall
// Quad Cities landmarks (roadmap 2). ground: base height from the terrain once the anchor's tile is in (y + dy);
// halls: walk-in interiors modelled in the GLB (<file>_int) that interiors.js treats as rooms
// ({name, kind, x, z, w, d, rot, fx, fz}: centre, size along the room's own x/z, heading; fx/fz: where the casino
// furniture and the pooled light go). Positions are game x/z projected from OSM (docs/landmarks-references.md).
// the Isle's own slot banks (assets/src/landmarks.py isle(): 4 back-to-back rows of 12 machines at x 5838..5849): a stool
// in front of every machine is a slots spot ([x, z, r, act, heading you face])
const ISLE_SLOTS = [4, 13, 22, 31].flatMap((gz) => Array.from({ length: 12 }, (_, i) => [[5838 + i, gz - 1.2, 0.6, 'slots', 0], [5838 + i, gz + 2.2, 0.6, 'slots', Math.PI]]).flat());
MODELS.push(
  { file: 'isle', x: 5862, z: 36, ground: true, floorOver: [5832, -4, 5916, 38], load: 900, clear: [[5850, 40, 78, 72], [5950.5, -13, 9, 29], [5922, 105, 20, 5]],
    solid: [[5874, -4.5, 42, 0.5, 9], [5874, 38.5, 42, 0.5, 9], [5831.5, 17, 0.5, 21, 9], [5916.5, 10, 0.5, 14, 9], [5916.5, 35, 0.5, 3, 9], // casino hall walls (door: east, z 24..32)
      [5850, -17.5, 78, 12.5, 10], [5801.5, 32.5, 29.5, 37.5, 10], [5795.5, 91, 30.5, 21, 10], [5838.5, 56.5, 33.5, 13.5, 10], [5878, 67.5, 6.5, 20, 10],
      [5859.5, 100, 32.5, 13, 34], [5897, 100, 6, 13, 10], [5896, 45.5, 12, 3.3, 10], [5925.5, 4, 9.5, 9, 14], [5920, 13.3, 4, 0.7, 10], [5911, 41, 4, 3, 10],
      [5950.5, -12.5, 9.5, 29.5, 46], [5920.5, -5, 7.5, 7.5, 14],
      [5844, 4.5, 6.2, 1.1, 2.3], [5844, 13.5, 6.2, 1.1, 2.3], [5844, 22.5, 6.2, 1.1, 2.3], [5844, 31.5, 6.2, 1.1, 2.3], [5864, -1.2, 8, 1.6, 1.2]], // slot banks, Lone Wolf bar
    halls: [{ name: 'The Lucky Arnett', pid: 'islecasino', kind: 'casino', x: 5874, z: 17, w: 42, d: 84, rot: -Math.PI / 2, fx: 5898, fz: 17, spots: ISLE_SLOTS }] },
  { file: 'tbk', x: 9457, z: -7690, ground: true, dy: 0.1325, load: 900, clear: [[9457, -7690, 90, 61], [9421.7, -7605, 35, 26]],
    solid: [...roomWalls(9456.5, -7689.8, 0, 175, 118.4, 15, [['s', -46.5, -30.5]]), ...roomWalls(9421.5, -7605.5, 0, 67, 50, 9.5, [['n', -11.5, 4.5], ['s', -7.5, 7.5]]),
      ...(STORY ? [[9452, -7599.5, 0.6, 11, 1.2], [9421.7, -7598, 4, 0.6, 1.2]] : [])], // (online High Five Lanes is in the front hall instead of the model's lobby: activities/highfive.js)
    emptied: STORY ? null : [[9387.6, 9455.6, -7631.2, -7579.8, 8.2], [9369.6, 9457.6, -7748.4, -7631.4, 5, 0.08], [9458.4, 9543.4, -7748.4, -7631.4, 5, 0.08]], holes: [[9409.9, 9426.1, -7630.55, -7629.7, 3.95]], // (the fieldhouse's outside wall ran across the way through to it)
    halls: [{ name: 'TBK Bank Sports Complex', kind: 'hall', x: 9456.5, z: -7689.8, w: 175, d: 118.4, rot: 0, ly: 11, light: [0xffffff, 0] },
      { name: 'TBK Bank Sports Complex', kind: 'hall', x: 9421.5, z: -7605.5, w: 67, d: 50, rot: 0, ly: STORY ? 6.5 : 2.2, light: [0xfff4e0, STORY ? 14 : 2.5], crowd: STORY ? null : HIFIVE }] },
  { file: 'buffalobill', x: 19588, z: -8275, ground: true, clear: [[19588, -8275, 13, 42]],
    solid: [...roomWalls(19587, -8257, -0.11, 12.6, 41, 7, [['w', -1.5, 2.5], ['n', -3, 3]]), ...roomWalls(19590.5, -8297, -0.11, 14, 34, 11, [['s', -3, 3]])],
    halls: [{ name: 'Buffalo Bill Museum', kind: 'hall', x: 19587, z: -8257, w: 12.6, d: 41, rot: -0.11, ly: 3.6 },
      { name: 'Buffalo Bill Museum', kind: 'hall', x: 19590.5, z: -8297, w: 14, d: 34, rot: -0.11, ly: 8 }] },
  { file: 'antique', x: 19429, z: -7973.5, ground: true, clear: [[19429, -7973.5, 5.5, 8]],
    solid: roomWalls(19428.9, -7973.5, 0, 8.6, 13.8, 8, [['s', -1.3, 0.7]]),
    halls: [{ name: 'Antique Archaeology', kind: 'hall', x: 19428.9, z: -7973.5, w: 8.6, d: 13.8, rot: 0, ly: 3 }] },
  // Moline / Rock Island
  { file: 'pavilion', x: 4980, z: 1778, ground: true, clear: [[4980, 1778, 20, 12]], solid: roomWalls(4980.05, 1778.1, 0.4545, 49, 32.2, 12, [['n', -3, 3]]),
    halls: [{ name: 'John Deere Pavilion', kind: 'hall', x: 4980.05, z: 1778.1, w: 49, d: 32.2, rot: 0.4545, ly: 9, light: [0xffffff, 16] }] },
  { file: 'arena', x: 4770, z: 1725, ground: true, load: 1000, clear: [[4770, 1725, 40, 40]], solid: [] }, // walls: arena_int below
  { file: 'oldmain', x: 2333, z: 2126.5, ground: true, clear: [[2333, 2126.5, 10, 6]], solid: [] }, // walls: oldmain_int
  { file: 'circa21', x: 337, z: 1545, ground: true, clear: [[337, 1545, 10, 15], [315, 1533, 6, 8]], solid: [[315.5, 1533, 8.2, 11, 9]] }, // the theatre's walls: circa21_int
  { file: 'deerehq', x: 12637, z: 5202, ground: true, load: 900, clear: [[12637, 5202, 40, 12], [12755, 5195, 15, 20]], solid: [[12637.2, 5202.5, 51.5, 17.2, 30]] }, // display building walls: deerehq_int
  // Arsenal Island: the Clock Tower building, Lock and Dam 15 (roller dam + locks, on the water)
  { file: 'clocktower', x: 1140, z: 778, ground: true, load: 900, clear: [[1147, 778, 12, 12], [1138, 765, 4, 4]],
    solid: [[1161.8, 769.9, 9, 9, 13, 0, 0.624]] }, // the main block and the tower: clocktower_int
  { file: 'lockdam', x: 728.65, z: 549.55, y: WATER_Y, load: 1200, clear: [], solid: [[728.65, 549.55, 189.2, 9, 20, 0, -0.683]] },
  { file: 'lock15', x: 1133.45, z: 583.55, y: WATER_Y, load: 1000, clear: [], solid: BOXES_LOCK, onLoad: hideGates }, // (its gates: lockdam.js)
  // Quad Cities International Airport: terminal + concourses, the tower and the Elliott hangar
  { file: 'mli', x: 5930, z: 7740, ground: true, load: 1500, clear: [[5930, 7735, 60, 60], [5945, 7855, 20, 15], [5835, 7780, 30, 25]], solid: [] }, // walls: mli_int
  { file: 'mlitower', x: 5698, z: 8971, ground: true, load: 1500, clear: [[5698, 8971, 5, 5], [5904, 8990, 30, 60]], solid: [[5698, 8971, 5.2, 5.2, 39], [5904, 8990, 35.5, 65.5, 20]] },
);
// Roadmap-5 interiors (assets/src/landmarks_int.py -> <file>_int.glb, src/landmark-rooms.js): built on the same
// ground height as the exterior, they bring the building's walls (with its real doors open), the people inside and the
// counters. halls: [{name, x, z, w, d, rot, up, ly, light}] (up: the floor above the anchor's height; null: the builder's own
// halls from landmark-rooms.js); each hall gets the crowd and counters standing inside it.
function RINT(file, x, z, halls, load = 280, y) { // y: a fixed base height instead of the ground's
  const R = ROOMS[file] || { solid: [], crowd: [], spots: [], halls: [] }, hs = (halls || R.halls || []).map((h) => ({ kind: 'hall', rot: 0, ...h, crowd: [], spots: [] }));
  const owner = (px, pz) => hs.find((h) => { const dx = px - h.x, dz = pz - h.z, c = Math.cos(h.rot), s = Math.sin(h.rot); return Math.abs(dx * c - dz * s) < h.w / 2 && Math.abs(dx * s + dz * c) < h.d / 2; });
  for (const p of R.crowd) owner(p[0], p[1])?.crowd.push(p);
  for (const p of R.spots) owner(p[0], p[1])?.spots.push(p);
  for (const h of hs) { if (!h.crowd.length) h.crowd = null; if (!h.spots.length) h.spots = null; }
  return { file: file + '_int', x, z, ...(y === undefined ? { ground: true } : { y }), load, clear: [], solid: R.solid, halls: hs };
}
MODELS.push(
  // Vibrant Arena: the rotunda lobby, the ring concourse and the bowl
  RINT('arena', 4770, 1725, [{ name: 'Vibrant Arena', x: 4780, z: 1725, w: 100, d: 100, up: 0.5, ly: 16, light: [0xfff2dc, 30] },
    { name: 'Vibrant Arena', x: 4832, z: 1740, w: 16, d: 16, up: 0.5, ly: 9, light: [0xfff2dc, 10] }], 320),
  // NorthPark Mall: the concourses, centre court, food court, the wing to Von Maur (halls from the builder)
  RINT('northpark', 150, -4330, null, 450, 36.2),
  // Quad Cities International Airport: ticketing, baggage claim, the checkpoint, concourses A and B
  RINT('mli', 5930, 7740, null, 330),
  // Deere & Company World HQ: the display building (lobby, display floor with the machines and the Girard mural)
  RINT('deerehq', 12637, 5202, null, 300),
  // Circa '21 Dinner Playhouse: the lobby and the tiered dinner theatre
  RINT('circa21', 337, 1545, null, 220),
  // Augustana's Old Main: the rotunda under the dome, the hall, a classroom and the old library
  RINT('oldmain', 2333, 2126.5, null, 220),
  // the Arsenal's Clock Tower Building: tower vestibule, the Corps of Engineers' lobby and corridors
  RINT('clocktower', 1140, 778, null, 220),
  // Watch Tower Lodge (Black Hawk State Historic Site; the exterior is the countryside region's model): the great hall
  // and the Hauberg Indian Museum
  RINT('lodge', 400, 6560, null, 220),
);
MODELS.push(balmys.MODEL); // Balmy's Quad Cities Casino (src/balmys.js)
const LOAD = 700, DROP = 900;
MODELS.push(...RHYTHM_MODELS); // the Rhythm Ditty Casino Resort on Elmore Ave (rhythmsite.js)
for (const L of MODELS) for (const [x, z, hw, hd] of L.clear) lots.extra.push({ x, z, fx: 0, fz: 1, hw, hd });
// Online the airport has buildings of its own (src/airport): the old models stay story mode's; their ground is kept clear in both
if (!STORY) { for (let i = MODELS.length - 1; i >= 0; i--) if (/^mli(tower|_int)?$/.test(MODELS[i].file)) MODELS.splice(i, 1); for (const [x, z, hw, hd] of [[5687, 7552, 34, 13], [6339, 7833, 19, 9], [6674, 8027, 27, 11], [6500, 8560, 8, 4], [7254, 8306, 11, 11]]) lots.extra.push({ x, z, fx: 0, fz: 1, hw, hd }); }
let LM = null; // the four shared landmark materials, swapped in by name
// Weathering on the landmarks' painted walls (graphics pass, 2026-12-19): flat vertex colours get faint rain streaks
// down the walls and broad blotches (shared macro noise in world space); the glass reflects a bit more of the sky.
function weathered(m) {
  m.onBeforeCompile = (sh) => {
    sh.uniforms.lmMac = WX.macro;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLmW; varying vec3 vLmN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLmW = (modelMatrix * vec4(position, 1.0)).xyz; vLmN = mat3(modelMatrix) * normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D lmMac; varying vec3 vLmW; varying vec3 vLmN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
        { vec3 nn = normalize(vLmN); float side = 1.0 - smoothstep(0.35, 0.75, abs(nn.y));
          float along = abs(nn.x) > abs(nn.z) ? vLmW.z : vLmW.x;
          float st = texture2D(lmMac, vec2(along * 0.09, vLmW.y * 0.012)).g - 0.5; // streaks: stretched up the wall
          float bl = texture2D(lmMac, vLmW.xz * 0.004).r - 0.5;
          diffuseColor.rgb *= 1.0 + (st * 0.13 + bl * 0.14) * side + bl * 0.1 * (1.0 - side); }`);
  };
  m.customProgramCacheKey = () => 'lmWeather';
  return m;
}
function lmMats() {
  if (LM) return LM;
  const base = { vertexColors: true, flatShading: true };
  const lit = skinGlass(new THREE.MeshStandardMaterial({ ...base, roughness: 0.25, metalness: 0.3, emissive: 0xffc77a, emissiveIntensity: 0 }), WX, true), inLit = new THREE.MeshStandardMaterial({ ...base, roughness: 0.25, emissive: 0xffc77a, emissiveIntensity: 0 });
  const neon = new THREE.MeshStandardMaterial({ ...base, roughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0 });
  neon.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= vColor.rgb;'); };
  night.push([lit, 1.2], [inLit, 1.2], [neon, 2.5]);
  LM = { lm_body: skinBody(new THREE.MeshStandardMaterial({ ...base, roughness: 0.85 }), WX), lm_house: skinBody(new THREE.MeshStandardMaterial({ ...base, roughness: 0.85 }), WX, true), lm_glass: skinGlass(new THREE.MeshStandardMaterial({ ...base, roughness: 0.1, metalness: 0.35 }), WX), lm_lit: lit, lm_neon: neon, lm_copper: balmys.copperMat(),
    lm_row: skinRow(new THREE.MeshStandardMaterial({ ...base, roughness: 0.8 }), WX), lm_shop: skinShop(new THREE.MeshStandardMaterial({ ...base, roughness: 0.1 }), WX, GLOW), // (State Street's brick rows: state-street.mjs)
    in_body: weathered(new THREE.MeshStandardMaterial({ ...base, roughness: 0.85 })), in_glass: new THREE.MeshStandardMaterial({ ...base, roughness: 0.1, metalness: 0.25 }), in_lit: inLit }; // (in_: the rooms inside, which keep their painted surfaces)
  // the same four for the far levels (_lod1), which get no shadows: a material drawn both with and without shadows
  // makes three.js work out its shader settings again at every switch between the two (each frame, downtown)
  for (const k in LM) { LM[k].clippingPlanes = CUT; LM[k].clipIntersection = true; LM[k].clipShadows = true; } // (one cut box, see setLandmarkCut)
  for (const k in LM) LM[k].userData.lm = k;
  LMF = {};
  for (const k in LM) { const c = LM[k].clone(); c.onBeforeCompile = LM[k].onBeforeCompile; c.customProgramCacheKey = LM[k].customProgramCacheKey; c.clippingPlanes = CUT; LMF[k] = c; const nt = night.find((e) => e[0] === LM[k]); if (nt) night.push([c, nt[1]]); }
  return LM;
}
let LMF = null;
// A box cut out of every landmark model (world space; only one at a time): the Davenport Bank's front door, where the
// model's facade runs straight across the doorway (heistbank.js buildFront sets it while the entrance is built). The
// planes are always there (no shader recompile when it moves); with no cut they enclose a box far off the map.
const CUT = [new THREE.Plane(new THREE.Vector3(-1, 0, 0), 0), new THREE.Plane(new THREE.Vector3(1, 0, 0), 0), new THREE.Plane(new THREE.Vector3(0, 0, -1), 0), new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Plane(new THREE.Vector3(0, -1, 0), 0), new THREE.Plane(new THREE.Vector3(0, 1, 0), 0)];
export function setLandmarkCut(b) { // { x0, x1, y0, y1, z0, z1 } or null
  const o = b || { x0: 1e7, x1: 1e7 + 1, y0: 1e7, y1: 1e7 + 1, z0: 1e7, z1: 1e7 + 1 };
  CUT[0].constant = o.x0; CUT[1].constant = -o.x1; CUT[2].constant = o.z0; CUT[3].constant = -o.z1; CUT[4].constant = o.y0; CUT[5].constant = -o.y1;
}
setLandmarkCut(null);
export const landmarkMats = () => [...Object.values(lmMats()), ...Object.values(LMF), chaseMat(true), chaseMat(false), ...balmys.warmMats()]; // for main.js's shader prewarm
function initModels() {
  { const L = MODELS.find((m) => m.file === 'balmys'); L.onLoad = (root) => balmys.onLoad(root, chaseMat(true), lmMats().lm_neon); L.onUnload = balmys.onUnload; }
  // the I-74 twin basket-handle arches over the main span (landmarks/i74.glb): centre and heading from OSM (the
  // carriageways cross the main span at x 5482 / 5520, z 455, bearing 169 deg). The map's bridge profiles hold the deck
  // level across the main span at 18 m over the river (tools/bridge-profile.mjs KNOWN), where the arches' feet are.
  MODELS.push({ file: 'i74', x: 5501, z: 455, y: WATER_Y + 18, h: 0.1888, load: 2500, drive: 4.6 }); // (drive: traffic passes between the arches' feet)
  for (const L of MODELS) if (!L.ground) solidify(L);
}
// The region's walk-in shops in this model's buildings (walkin.js; a region store with room and model: <this file>): halls
// with absolute floor heights, a doorway cut through the facade when it loads, and no hand-made box over their rooms
function addShops(L, r) {
  const shops = (r.stores || []).filter((s) => s.room && s.model === L.file);
  if (!shops.length) return;
  L.shops = shops; L.halls = [...(L.halls || []), ...shopHalls(shops)];
  const a0 = L.h || 0;
  if (L.solid) L.solid = L.solid.filter(([x, z, hx, hz, , , a = a0]) => !shops.some(({ room: q }) => { const dx = q.x - x, dz = q.z - z; return Math.abs(dx * Math.cos(a) - dz * Math.sin(a)) < hx && Math.abs(dx * Math.sin(a) + dz * Math.cos(a)) < hz; }));
}
// Collision owners are per placed model (L.uid), not per file: several entries share a file (billboards, arches, the
// bridge modules) and two towns each have a 'cityhall', and one copy's boxes used to replace the other's.
let uidN = 0;
const uidOf = (L) => (L.uid ??= ++uidN);
// A region house's door leaves (L.doors, written by tools/add-region-model.mjs: [cx, cz, half x, half z, height, base, turn]
// in the model's axes like solid, turned by turn for a leaf drawn standing open at an angle): is the point (x, z) in one
// (pad m round it), at a height between its base and top?
function inDoor(L, x, z, y, pad = 0) {
  if (!L.doors || L.ruined || L.y === undefined) return false;
  for (const [cx, cz, hx, hz, h, up, t = 0] of L.doors) {
    const a = (L.h || 0) + t, c = Math.cos(a), s = Math.sin(a), dx = x - cx, dz = z - cz, u = dx * c - dz * s, v = dx * s + dz * c;
    if (Math.abs(u) <= hx + pad && Math.abs(v) <= hz + pad && y >= L.y + up - 0.1 && y <= L.y + up + h + 0.1) return true;
  }
  return false;
}
// The door leaves are left out of the drawn model, so its doorways stand open: their triangles (every corner in the
// leaf's box) are folded away before the collision is made from the model (a house's drawn walls are solid; see meshSolid)
function openDoors(L, root) {
  if (!L.doors || L.ruined) return;
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  root.traverse((o) => {
    const g = o.isMesh && o.geometry, idx = g && g.index, pos = g && g.attributes.position; if (!idx || !pos) return;
    let n = 0;
    for (let t = 0; t < idx.count; t += 3) {
      let all = true;
      for (let k = 0; k < 3 && all; k++) { v.fromBufferAttribute(pos, idx.getX(t + k)).applyMatrix4(o.matrixWorld); all = inDoor(L, v.x, v.z, v.y, 0.03); }
      if (all) { const a = idx.getX(t); idx.setX(t + 1, a); idx.setX(t + 2, a); n++; }
    }
    if (n) idx.needsUpdate = true;
  });
}
// A hand-made wall piece running across a door leaf (square to the model) is cut at the doorway (0.15 m wider each side)
function doorGaps(L, solid) {
  if (!L.doors || L.ruined || L.y === undefined) return solid;
  const c = Math.cos(L.h || 0), s = Math.sin(L.h || 0), out = [];
  for (const b of solid) {
    let parts = [b];
    for (const [cx, cz, dhx, dhz, dh, dup, t] of L.doors) {
      if (t) continue;
      const next = [];
      for (const p of parts) {
        const [x, z, hx, hz, h, up = 0] = p, along = hx >= hz ? 0 : 1, dx = cx - x, dz = cz - z, du = dx * c - dz * s, dv = dx * s + dz * c;
        const [da, dc, ha, hc, la] = along ? [dv, du, hz, hx, dhz] : [du, dv, hx, hz, dhx];
        if (p.length > 6 || hc > 0.2 || Math.abs(dc) > hc + 0.2 || up > dup + 1 || up + h < dup + 0.5 || da + la + 0.15 < -ha || da - la - 0.15 > ha) { next.push(p); continue; }
        for (const [a0, a1] of [[-ha, da - la - 0.15], [da + la + 0.15, ha]]) {
          if (a1 - a0 < 0.1) continue;
          const m = (a0 + a1) / 2, ou = along ? 0 : m, ov = along ? m : 0;
          next.push([x + ou * c + ov * s, z - ou * s + ov * c, along ? hx : (a1 - a0) / 2, along ? (a1 - a0) / 2 : hz, h, up]);
        }
      }
      parts = next;
    }
    out.push(...parts);
  }
  return out;
}
// A 1:1 town's walk-in shop inside a region model (src/regions/<id>.js `stores` with a room; interiors.js builds the room
// itself): the shop window at its door (room.door along the front, room.bay its half width) is cut out of whatever model
// draws it (its glass and the panel under it, up to 2.95 m: the transom stays), and the model makes no collision in the
// room or round it to head height (meshSolid halls), so the room's own walls and doorway are what you walk into.
const walkIns = []; // the region stores' rooms
// L.emptied: [[x0, x1, z0, z1, height, over], ...]: what the model's own rooms (_int) have in those boxes goes, for a room built by
// hand (over: only what stands up higher than that, so the floor and its lines stay)
function emptyRoom(L) { for (const b of L.emptied) emptyBox(L, b); }
function emptyBox(L, [x0, x1, z0, z1, h, over = -9]) {
  const v = new THREE.Vector3(); L.obj.updateMatrixWorld(true);
  L.int.traverse((o) => {
    const idx = o.isMesh && o.geometry?.index, pos = idx && o.geometry.attributes.position; if (!pos) return; let n = 0;
    for (let t = 0; t < idx.count; t += 3) { let all = true, up = -9; for (let k = 0; k < 3 && all; k++) { v.fromBufferAttribute(pos, idx.getX(t + k)).applyMatrix4(o.matrixWorld); all = v.x > x0 && v.x < x1 && v.z > z0 && v.z < z1 && v.y < L.y + h; up = Math.max(up, v.y - L.y); } if (all && up > over) { const a = idx.getX(t); idx.setX(t + 1, a); idx.setX(t + 2, a); n++; } }
    if (n) idx.needsUpdate = true;
  });
}
// L.holes: [x0, x1, z0, z1, height] boxes (world metres) cut out of the model's own walls, where one of its walls runs
// straight across a way through: every triangle in the box's z range is split along the box's edges, the inside part goes
function cutHoles(L, root) {
  root.updateMatrixWorld(true); const v = new THREE.Vector3();
  for (const [x0, x1, z0, z1, h] of L.holes) root.traverse((o) => {
    const g = o.isMesh && o.geometry, idx = g?.index, pos = idx && g.attributes.position; if (!pos) return; const names = Object.keys(g.attributes), P = [], add = []; let hit = null;
    const sides = [[0, -1, x0], [0, 1, x1], [1, 1, L.y + h]]; // (outside: x < x0, x > x1, y over the top)
    for (let t = 0; t < idx.count; t += 3) {
      for (let k = 0; k < 3; k++) { v.fromBufferAttribute(pos, idx.getX(t + k)).applyMatrix4(o.matrixWorld); P[k] = [v.x, v.y, v.z]; }
      if (P.some((q) => q[2] < z0 || q[2] > z1) || [[0, -1, x0], [0, 1, x1], [1, 1, L.y + h]].some(([a, d, w]) => P.every((q) => (q[a] - w) * d >= 0)) || P.every((q) => q[1] < L.y)) continue;
      const i0 = [0, 1, 2].map((k) => idx.getX(t + k)); let poly = P.map((q, k) => ({ q, w: [+(k === 0), +(k === 1), +(k === 2)] })); (hit ||= []).push(t);
      for (const [a, d, w] of sides) { // the part past this edge is kept, the rest goes on to the next edge
        const keep = [], rest = []; for (let k = 0; k < poly.length; k++) { const A = poly[k], B = poly[(k + 1) % poly.length], da = (A.q[a] - w) * d, db = (B.q[a] - w) * d; (da >= 0 ? keep : rest).push(A); if ((da >= 0) !== (db >= 0)) { const f = da / (da - db), M = { q: A.q.map((c, j) => c + (B.q[j] - c) * f), w: A.w.map((c, j) => c + (B.w[j] - c) * f) }; keep.push(M); rest.push(M); } }
        for (let k = 1; k + 1 < keep.length; k++) add.push([i0, keep[0].w, keep[k].w, keep[k + 1].w]); poly = rest; if (poly.length < 3) break;
      }
    }
    if (!hit) return; const n0 = pos.count, I = Array.from(idx.array); for (const t of hit) I[t + 1] = I[t + 2] = I[t]; for (let k = 0; k < add.length * 3; k++) I.push(n0 + k);
    for (const nm of names) { const A = g.attributes[nm], c = A.itemSize, B = new Float32Array((n0 + add.length * 3) * c); for (let i = 0; i < n0; i++) for (let j = 0; j < c; j++) B[i * c + j] = A.getComponent(i, j); add.forEach(([i0, ...W3], q) => W3.forEach((w, k) => { for (let j = 0; j < c; j++) B[(n0 + q * 3 + k) * c + j] = w[0] * A.getComponent(i0[0], j) + w[1] * A.getComponent(i0[1], j) + w[2] * A.getComponent(i0[2], j); })); g.setAttribute(nm, new THREE.BufferAttribute(B, c)); }
    g.setIndex(I);
  });
}
function cutWalkIns(L, root) {
  const cuts = walkIns.filter((r) => Math.hypot(r.x - L.x, r.z - L.z) < 400);
  if (!cuts.length) return;
  root.updateMatrixWorld(true);
  const v = new THREE.Vector3();
  const inCut = (x, y, z) => cuts.some((r) => {
    const c = Math.cos(r.rot), s = Math.sin(r.rot), dx = x - r.x, dz = z - r.z, u = dx * c - dz * s, w = dx * s + dz * c;
    return Math.abs(u - r.door) <= r.bay + 0.08 && Math.abs(w + r.d / 2 + 0.5) <= 0.75 && y >= r.y - 0.15 && y <= r.y + 2.95;
  });
  root.traverse((o) => {
    const g = o.isMesh && o.geometry, idx = g && g.index, pos = g && g.attributes.position; if (!idx || !pos) return;
    let n = 0;
    for (let t = 0; t < idx.count; t += 3) {
      let all = true;
      for (let k = 0; k < 3 && all; k++) { v.fromBufferAttribute(pos, idx.getX(t + k)).applyMatrix4(o.matrixWorld); all = inCut(v.x, v.y, v.z); }
      if (all) { const a = idx.getX(t); idx.setX(t + 1, a); idx.setX(t + 2, a); n++; }
    }
    if (n) idx.needsUpdate = true;
  });
}
function solidify(L) {
  if (!L.solid) return;
  removeBoxes('lm-' + uidOf(L));
  addBoxes('lm-' + uidOf(L), doorGaps(L, L.solid).map(([x, z, hx, hz, h, up = 0, a = L.h || 0]) => {
    const ux = Math.cos(a), uz = -Math.sin(a);
    if (!up) return trimPier(makeBox(x, z, ux, uz, hx, hz, L.y - 3, h + 3), L.roads);
    const b = makeBox(x, z, ux, uz, hx, hz, L.y + up, h); if (up >= 2) b.high = true; // (over head height: see collide.js pushOutCircle)
    return b;
  }));
}
// A hand-made box standing under a street (a bridge pier, an abutment) that pokes up through the road surface is cut
// down to just under it, so cars on the deck don't hit an invisible post. roads: [[x0, z0, y0, x1, z1, y1, half width]]
// (meshSolid fetches them when the model loads, then solidifies again).
function trimPier(b, roads) {
  if (!roads?.length) return b;
  let top = b.y0 + b.h;
  for (const [cx, cz] of [[0, 0], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const x = b.cx + (b.ux * b.hu * cx + b.vx * b.hv * cz) * 0.9, z = b.cz + (b.uz * b.hu * cx + b.vz * b.hv * cz) * 0.9;
    for (const r of roads) {
      const px = r[3] - r[0], pz = r[4] - r[1], l2 = px * px + pz * pz || 1, t = Math.max(0, Math.min(1, ((x - r[0]) * px + (z - r[1]) * pz) / l2));
      if (Math.hypot(r[0] + px * t - x, r[1] + pz * t - z) > r[6]) continue;
      const y = r[2] + (r[5] - r[2]) * t;
      if (b.y0 < y - 0.5 && top > y - 0.25 && top < y + 1.5) top = y - 0.25; // (further up it isn't a pier under this deck: left for the scan to show)
    }
  }
  b.h = top - b.y0;
  return b;
}
// L.h: heading (rotation.y); L.len: stretch a 100 m bridge module to this length; L.load: own load radius.
const inInt = (o) => { for (; o; o = o.parent) if (/_int$/.test(o.name)) return true; return false; };
const HOUSE = /(^|\/)(\d+-[\w-]+-(dr|st|ct)|quarters1)$/; // (region models that are a single wooden house)
function placeModel(L, g) {
  const inside = /_int$/.test(L.file);
  const M = lmMats(), root = new THREE.Group(), lod = new THREE.LOD(), sc = g.scene.clone();
  root.position.set(L.x, L.y, L.z); root.rotation.order = 'YXZ'; root.rotation.y = L.h || 0; root.rotation.x = -(L.pitch || 0); if (L.len) root.scale.z = L.len / 100; root.add(lod);
  // L.own: a textured model (tools/add-region-model.mjs) keeps its own materials
  sc.traverse((o) => { if (o.isMesh) { const near = /_lod0/.test(o.name) || /_lod0/.test(o.parent?.name); if (!L.own) { const S = near ? M : LMF, k = o.material.name, inn = inside || inInt(o); o.material = ((inn || L.file === 'i74') && S[k.replace('lm_', 'in_')]) || (HOUSE.test(L.file) && !/glass|lit|neon/.test(k) ? S.lm_house : S[k]) || S.lm_body; } o.castShadow = o.receiveShadow = near; } });
  const lod0 = sc.children.find((o) => o.name.endsWith('_lod0'));
  for (const o of [...sc.children]) {
    if (o === lod0) lod.addLevel(o, 0);
    else if (o.name.endsWith('_lod1')) lod.addLevel(o, L.lod || 260); // (L.lod: a region district's own switch distance)
    else if (o.name.endsWith('_int') && lod0) { lod0.add(o); o.traverse((m) => { m.castShadow = false; }); } // interiors hide with the detailed level
    else root.add(o); // moving parts
  }
  scene.add(root); L.obj = root;
  L.int = lod0 && lod0.children.find((o) => o.name.endsWith('_int')); // (hidden from a distance: updateModels)
  if (L.int && L.own) { L.int.visible = false; L.int.traverse((m) => { m.receiveShadow = true; }); }
  L.rooms = L.halls?.map((h) => addHall({ ...h, y: h.abs ?? L.y + (h.up ?? 0.02) }));
  cutShopDoors(L.shops, root);
  openDoors(L, root); cutWalkIns(L, root); if (L.emptied && L.int) emptyRoom(L); if (L.holes) cutHoles(L, root); cutEntries(L, root);
  meshSolid(L, root);
  L.onLoad?.(root);
}
// Collision from the model's own triangles (modelcollide.js), on top of its hand-made `solid` boxes, while it's loaded.
// Walk-in rooms keep their hand-made walls at floor level: this model's halls and those of a companion model at the same
// spot (an exterior and its _int). L.drive: a bridge's structure only collides from that height over the deck up.
// L.noGen: hand boxes only (none so far). The work is spread over frames (a few ms each, runGenJobs) and kept per file, so
// the ruin swap and reloads don't redo it. Collision never depends on what's drawn: it's made from the full model (the
// near level and the rooms), whatever the LOD, the 45 m room hiding or the shadows show.
const genJobs = [];
// L.open: [[cx, cz, half x, half z]] doorways the model's own (generated) collision must leave clear up to head height
// (the Davenport Bank's front door had a post of it in the middle: you couldn't walk in)
function openGaps(L, boxes) {
  if (!L.open?.length || !boxes) return boxes;
  return boxes.filter((b) => b.y0 > L.y + 3 || !L.open.some(([cx, cz, hx, hz]) => {
    const ex = Math.abs(b.ux) * b.hu + Math.abs(b.vx) * b.hv, ez = Math.abs(b.uz) * b.hu + Math.abs(b.vz) * b.hv;
    return Math.abs(b.cx - cx) < ex + hx && Math.abs(b.cz - cz) < ez + hz;
  }));
}
function meshSolid(L, root) {
  removeBoxes('lmg-' + uidOf(L)); removeFloors('lmg-' + uidOf(L));
  if (L.noGen) return;
  const file = L.path || L.file;
  if (L.gen && L.genFile === file) { addBoxes('lmg-' + uidOf(L), L.gen); addFloors('lmg-' + uidOf(L), L.floors); return; }
  root.updateMatrixWorld(true);
  const meshes = [];
  root.traverse((o) => { if (o.isMesh && o.geometry?.attributes.position) { for (let p = o; p && p !== root; p = p.parent) if (/_lod1$/.test(p.name)) return; meshes.push(o); } });
  const halls = [];
  for (const M of MODELS) {
    if (!M.halls || Math.hypot(M.x - L.x, M.z - L.z) > 400) continue;
    const y = M.y ?? (M.ground ? terrainHeight(M.x, M.z) + (M.dy || 0) : L.y);
    // (a house with its door leaves known keeps its drawn walls solid in its rooms: modelcollide.js)
    for (const h of M.halls) { const hy = h.abs ?? y + (h.up ?? 0.02); halls.push({ ...h, rot: h.rot || 0, y: hy, y1: hy + (h.ramp ? h.ramp[4] - h.ramp[3] : 0), walls: !!M.doors && !M.ruined }); }
  }
  for (const r of walkIns) if (Math.hypot(r.x - L.x, r.z - L.z) < 400) halls.push({ x: r.x, z: r.z, w: r.w, d: r.d, rot: r.rot, y: r.y, y1: r.y + 0.6 }); // (a walk-in shop's room, its floor up to 0.6 m over the model's base: cutWalkIns)
  // the streets through and round it (their own road chunks first): a model never walls off a carriageway at road level
  let R = 0; const v = new THREE.Vector3();
  for (const m of meshes) { m.geometry.computeBoundingSphere?.(); const bs = m.geometry.boundingSphere; if (bs) { v.copy(bs.center).applyMatrix4(m.matrixWorld); R = Math.max(R, Math.hypot(v.x - L.x, v.z - L.z) + bs.radius * m.matrixWorld.getMaxScaleOnAxis()); } }
  const job = { L, file, it: null };
  genJobs.push(job);
  W.ensureRoads(L.x - R - 400, L.z - R - 400, L.x + R + 400, L.z + R + 400).then(() => { // (a long street reaching in can belong to a chunk further out)
    const roads = [];
    for (const id of edgesNear(L.x, L.z, R + 30)) {
      const e = G.edges[id]; if (!e || (e.flags & 1) || e.cls === 'service') continue; // (tunnels; service lanes into a landmark's lot are its own business)
      const n = Math.max(1, Math.ceil(e.len / 2)); let p = pointOnEdge(e, 0);
      for (let k = 1; k <= n; k++) { const q = pointOnEdge(e, (e.len * k) / n); roads.push([p.x, p.z, p.y, q.x, q.z, q.y, e.width / 2 - 0.2]); p = q; }
    }
    job.it = meshBoxesJob(meshes, { x: L.x, z: L.z, h: L.h || 0, y: L.y, halls, roads, from: L.drive || 0, pitch: L.pitch || 0, doors: !L.ruined && L.doors, col: !L.ruined && L.doors ? 0.125 : 0 });
    // floors, stairs, porches and ceilings (modelfloors.js) for the region houses and blocks you walk on or into
    job.fit = !L.drive && (L.house || L.own) ? floorsJob(meshes) : null;
    if (!L.roads && roads.length && L.solid?.length) { L.roads = roads; solidify(L); } // (hand-made piers trimmed to the roads)
  });
}
function runGenJobs(ms) {
  const t0 = performance.now();
  while (genJobs.length && performance.now() - t0 < ms) {
    const j = genJobs.find((q) => q.it || !q.L.obj) || null; if (!j) return; // (the rest wait for their road chunks)
    if (!j.L.obj || (j.L.path || j.L.file) !== j.file) { genJobs.splice(genJobs.indexOf(j), 1); continue; } // unloaded or swapped meanwhile
    if (!j.boxed) {
      const r = j.it.next();
      if (r.done) { j.boxed = openGaps(j.L, r.value); addBoxes('lmg-' + uidOf(j.L), j.boxed); }
      continue;
    }
    const r = j.fit ? j.fit.next() : { done: true, value: null };
    if (r.done) { genJobs.splice(genJobs.indexOf(j), 1); Object.assign(j.L, { gen: j.boxed, genFile: j.file, floors: r.value }); addFloors('lmg-' + uidOf(j.L), r.value); }
  }
}
// A region house's walk-in floors (tools/add-region-model.mjs: house {name, floors: [{x, z, w, d, up, ramp?}]}): one hall per
// storey (and per stairs, as a ramp) in the model's own frame, lit warm inside (interiors.js storeyAt).
function roomHalls(L) {
  const low = Math.min(...L.house.floors.map((f) => f.up));
  return L.house.floors.map((f) => ({ name: L.house.name, kind: 'hall', storey: true, x: f.x, z: f.z, w: f.w, d: f.d, rot: L.h || 0, up: f.up, ramp: f.ramp || null,
    lvl: f.up > low + 1.5 ? 1 : 0, ly: 2.3, light: L.house.light || [0xffe2b8, 9] }));
}
// Story mode: a region model with an id and a ruin (L.ruin: <ruin>.glb next to it, made by add-region-model.mjs --ruin) is
// switched between 'intact' and 'destroyed' here. It is local to this player and never sent online (Dain, 2026-12-02: the
// WaterTwerks safehouse blows up in a story mission for that player only; online it always stands). The ruin has no rooms
// and its walls are rubble you can climb over. Returns false for an unknown id or a model without a ruin.
export function setModelState(id, state) {
  const L = MODELS.find((m) => m.id === id); if (!L || !L.ruin || !L.path) return false;
  const ruined = state === 'destroyed'; if (!!L.ruined === ruined) return true;
  L.ruined = ruined;
  L.path = L.path.replace(/[^/]+\.glb$/, `${ruined ? L.ruin : L.file}.glb`);
  if (L.obj) { scene.remove(L.obj); L.obj = null; dropTrim(L); L.int = null; L.onUnload?.(); removeBoxes('lmg-' + uidOf(L)); removeFloors('lmg-' + uidOf(L)); }
  for (const R of L.rooms || []) removeHall(R);
  L.rooms = null; L.halls = ruined ? null : L.hallsIntact;
  L.solidIntact ??= L.solid;
  L.solid = ruined ? L.solidIntact.filter((b) => (b[5] || 0) < 1.5).map((b) => [b[0], b[1], b[2], b[3], Math.min(b[4], 1.1), b[5] || 0]) : L.solidIntact;
  if (L.y !== undefined) solidify(L); // (else when it streams in)
  modelT = 0; // load the other version at once
  return true;
}
export const modelState = (id) => { const L = MODELS.find((m) => m.id === id); return L ? (L.ruined ? 'destroyed' : 'intact') : null; };
let modelT = 0;
// Window frames on a model you're near (skins.js windowTrim): made once the player is within TRIM of its edge (one model a
// look, so a town's models never all come at once), shown only that close, gone with the model.
const TRIM = 120, BARE = new Set(['figge', 'deerehq', 'arena', 'i74', 'balmys']); // (BARE: glass walls with bars of their own)
let trimmed = false;
function trimWindows(L, focus) {
  const lod0 = L.obj.children[0]?.levels?.[0]?.object; if (!lod0) return;
  if (L.rad === undefined) { const s = new THREE.Box3().setFromObject(lod0).getBoundingSphere(new THREE.Sphere()); L.rad = s.radius; L.cx = s.center.x; L.cz = s.center.z; }
  const near = Math.hypot(L.cx - focus.x, L.cz - focus.z) - L.rad < TRIM;
  if (L.trim?.parent !== lod0 && L.trim !== null) { // (null: it has no windows)
    if (!near || trimmed) return; trimmed = true;
    const g = windowTrim(lod0); L.trim = null; if (!g) return;
    const m = L.trim = new THREE.Mesh(g, LM.in_body); m.name = 'trim'; m.userData.trim = true; m.receiveShadow = true; lod0.add(m);
  }
  L.inn ??= MODELS.filter((o) => o.file === L.file + '_int').flatMap((o) => o.halls || []); // (inside its halls the frames would show through the walls)
  if (L.trim) L.trim.visible = near && !L.inn.some((r) => !r.rot && Math.abs(focus.x - r.x) < r.w / 2 && Math.abs(focus.z - r.z) < r.d / 2);
}
const dropTrim = (L) => { L.trim?.geometry.dispose(); L.trim = undefined; };
function updateModels(dt, focus) {
  if ((modelT -= dt) > 0 || !focus) return; modelT = 0.5; trimmed = false;
  for (const L of MODELS) {
    const d = Math.hypot(L.x - focus.x, L.z - focus.z), file = L.path || `landmarks/${L.file}.glb`, load = L.load || LOAD;
    if (L.obj && !L.own && !BARE.has(L.file)) trimWindows(L, focus);
    if (L.int && L.own) L.int.visible = d < 45; // a house's rooms only when you're at it
    if (d < load && !L.obj && !L.loading) {
      if (L.y === undefined) { // ground: wait for the anchor's tile so the base sits on the detailed terrain
        if (!W.tiles.has(`${Math.floor(L.x / 200)}_${Math.floor(L.z / 200)}`)) continue;
        L.y = terrainHeight(L.x, L.z) + (L.dy || 0);
        if (L.floorOver) { // lift the whole model so its hall floor stands over the highest ground inside it (no ground through the floor)
          const [x0, z0, x1, z1] = L.floorOver; let top = -Infinity;
          for (let i = 0; i <= 12; i++) for (let j = 0; j <= 12; j++) top = Math.max(top, W.groundHeight(x0 + (i / 12) * (x1 - x0), z0 + (j / 12) * (z1 - z0)));
          if (L.y + 0.02 < top + 0.06) L.y = top + 0.04;
        }
        solidify(L);
      }
      L.loading = true;
      loadLazy(file).then((g) => { L.loading = false; if (g && !L.obj && file === (L.path || `landmarks/${L.file}.glb`)) placeModel(L, g); });
    } else if (d > load + DROP - LOAD && L.obj) {
      scene.remove(L.obj); L.obj = null; dropTrim(L); L.onUnload?.(); removeBoxes('lmg-' + uidOf(L)); removeFloors('lmg-' + uidOf(L));
      for (const R of L.rooms || []) removeHall(R);
      L.rooms = null;
      // bridge modules share one file: free it when the last copy goes
      if (!MODELS.some((o) => (o.path || o.file) === (L.path || L.file) && (o.obj || o.loading))) loadLazy(file).then((g) => { g?.scene.traverse(freeModel); dropLazy(file); });
    }
  }
}

// a dropped model's geometry and its own textures (a textured region model kept ~30 on the GPU per visit)
function freeModel(o) {
  o.geometry?.dispose();
  for (const m of [].concat(o.material || [])) for (const k in m) if (m[k]?.isTexture) m[k].dispose();
}
// ---------- river crossings: the bridges' structures ----------
// Every real bridge is drivable straight from the road graph (its deck heights come from the map data's bridge
// profiles, tools/bridge-profile.mjs). This adds the steel on top, lined up with those decks: the Centennial Bridge's
// five tied arches (US 67, Gaines Street to Rock Island's 15th Street: two one-way carriageways side by side, so the
// arches straddle the line between them) and the Government Bridge's swing span + through truss. Each module sits
// on the deck at its start and pitches to meet the deck at its end. (The I-74 arches are a MODELS entry above; the
// Centennial Expressway's Rock River bridge, also "Centennial" in OSM, is a plain girder bridge.)
const BRIDGES = [
  { file: 'centennial', box: [-505, 300, -145, 1420], match: (e) => /US 67/.test(e.ref) && /Gaines|15th Street/.test(e.name) },
  { file: 'government', box: [770, 270, 1000, 710], match: (e) => /Government/.test(e.name) },
];
// the bridge's carriageways as point lines (from the end with the smallest z), and the line midway between them
function bridgeLine(match) {
  const set = G.bridges.filter(match); if (!set.length) return null;
  const byNode = new Map(); for (const e of set) for (const k of [e.a, e.b]) { if (!byNode.has(k)) byNode.set(k, []); byNode.get(k).push(e); }
  const used = new Set(), chains = [];
  const ends = [...byNode.keys()].filter((k) => byNode.get(k).length === 1).sort((p, q) => G.nodes.z[p] - G.nodes.z[q]);
  for (const k0 of ends) {
    let k = k0, pts = [];
    for (;;) {
      const e = byNode.get(k).find((q) => !used.has(q)); if (!e) break; used.add(e);
      const fwd = e.a === k, n = Math.max(2, Math.ceil(e.len / 4));
      for (let i = pts.length ? 1 : 0; i <= n; i++) { const p = pointOnEdge(e, fwd ? (e.len * i) / n : e.len - (e.len * i) / n); pts.push([p.x, p.z, p.y]); }
      k = fwd ? e.b : e.a;
    }
    if (pts.length > 2) chains.push(pts);
  }
  if (!chains.length) return null;
  chains.sort((p, q) => q.length - p.length);
  let mid = chains[0];
  if (chains[1]) mid = chains[0].map(([x, z, y]) => { let best = null, bd = 30; for (const q of chains[1]) { const d = Math.hypot(q[0] - x, q[1] - z); if (d < bd) { bd = d; best = q; } } return best ? [(x + best[0]) / 2, (z + best[1]) / 2, Math.min(y, best[2])] : [x, z, y]; }); // (the lower deck: the module's own deck slab never covers a road)
  const P = pathOf(mid.flatMap(([x, z]) => [x, z]));
  P.y = (s) => { s = Math.max(0, Math.min(P.len, s)); let i = 1; while (i < P.cum.length - 1 && P.cum[i] < s) i++; const k = (s - P.cum[i - 1]) / (P.cum[i] - P.cum[i - 1] || 1); return mid[i - 1][2] + (mid[i][2] - mid[i - 1][2]) * k; };
  return P;
}
// a span module from s to s + len along P: on the deck at its start, pitched to the deck at its end
function spanModule(file, P, s, len, load = 1500) {
  const q = pathPose(P, s), y0 = P.y(s), y1 = P.y(s + len);
  MODELS.push({ file, x: q.x, z: q.z, y: y0, h: q.h, len: file === 'centennial' ? len : undefined, pitch: Math.atan2(y1 - y0, len), load, drive: 4.6 });
}
function buildBridge(B) {
  const P = bridgeLine(B.match); if (!P) return false; // its road chunk isn't in yet
  // the stretch over the water
  let s0 = -1, s1 = -1;
  for (let s = 0; s <= P.len; s += 6) { const q = pathPose(P, s); if (terrainHeight(q.x, q.z) <= WATER_Y + 0.05) { if (s0 < 0) s0 = s; s1 = s; } }
  if (s0 < 0) { s0 = P.len * 0.15; s1 = P.len * 0.85; }
  const wet = s1 - s0;
  if (B.file === 'centennial') {
    const spans = 5, sl = (wet + 40) / spans;
    for (let k = 0; k < spans; k++) spanModule('centennial', P, s0 - 20 + sl * k, sl);
  } else {
    // the swing span over the lock by the Iowa shore, then 60 m truss panels (landmarks/govswing.glb, govtruss.glb)
    spanModule('govswing', P, s0, 102);
    for (let s = 102; s + 30 < wet; s += 60) spanModule('govtruss', P, s0 + s, 60);
  }
  return true;
}

// ---------- "Welcome to ___" at the real town limits (D.index.signs: [x, z, heading in, town index, interstate]) ----------
const signDone = new Set();
function buildSigns(t) {
  const S = D.index.signs || [];
  for (let i = 0; i < S.length; i++) {
    const [, , , ti, big] = S[i]; let [x, z, h] = S[i];
    if (signDone.has(i) || x < t.ox || x >= t.ox + TILE_M || z < t.oz || z >= t.oz + TILE_M) continue;
    signDone.add(i);
    const town = D.index.towns[ti]; if (!town) continue;
    // the data gives a point on the town line, often in a lane or a junction: the nearest clear verge for drivers coming in (city/roadside.js)
    const w = big ? 7 : 4.2, at = signSpot(x, z, h, w + 0.4); if (!at) continue;
    x = at.x; z = at.z; h = at.h - Math.PI;
    const y = terrainHeight(x, z), g = group(x, y, z, h + Math.PI); // faces drivers coming in
    const ht = big ? 2.6 : 1.9, post = big ? 3.2 : 1.6;
    const sg = signMesh(['WELCOME TO', town.name.toUpperCase()], w, ht, big ? { bg: '#1b5e20', fg: '#ffffff', size: 70, border: '#ffffff', glow: 0.15 } : { bg: '#4e342e', fg: '#fff3d6', size: 64, border: '#d7b98e', glow: 0.15 });
    sg.position.set(0, post + ht / 2, 0.08); g.add(sg);
    box(g, big ? 0x9e9e9e : 0x5d4037, w + 0.2, ht + 0.2, 0.12, 0, post + ht / 2, 0);
    for (const sx of [-w / 2 + 0.3, w / 2 - 0.3]) box(g, big ? 0x9e9e9e : 0x3e2723, 0.18, post + 0.1, 0.18, sx, post / 2, 0);
    addBoxes('welcome' + i, [makeBox(x, z, Math.cos(h), -Math.sin(h), w / 2, 0.25, y - 1, post + ht + 1)]);
  }
}

// ---------- Skybridge: the glass footbridge over River Drive, lit up at night ----------
function buildSkybridge() { // glass tube over River Drive with lift towers (landmarks/skybridge.glb, 161 m along +z)
  const x = 225, z0 = 310, z1 = 471, y = Math.max(terrainHeight(x, z0), terrainHeight(x, z1));
  MODELS.push({ file: 'skybridge', x, z: z0, y });
  return true;
}

// ---------- Modern Woodmen Park: field, grandstand, light towers, Ferris wheel ----------
function buildBallpark(cx, cz) {
  const y = terrainHeight(cx, cz) + 0.15, h = -0.6; // home plate up-river, outfield toward the bridge
  const g = group(cx, y, cz, h), wg = group(0, 0, 0); // wg: placed in world x/z
  // (the grandstand is landmarks/ballpark.glb, MODELS above: home plate ~(-390, 535), the bowl wraps it to the
  // north-west, foul lines run south and east). Light towers stand outside the field like the real park's: two
  // behind the stands along the baselines, two past the outfield corners, two in the power alleys.
  const towers = [[-447, 538], [-345, 475], [-387, 645], [-281, 516], [-335, 647], [-266, 566]];
  for (const [x, z] of towers) {
    const ty = terrainHeight(x, z);
    box(wg, 0x777777, 0.6, 33, 0.6, x, ty + 16.5, z);
    const bank = box(wg, 0, 4, 2.4, 0.6, x, ty + 33, z, glow(0xfff8e1, 2)); bank.lookAt(-343, y, 573); // aimed at the middle of the field
  }
  addBoxes('ballpark-towers', towers.map(([x, z]) => makeBox(x, z, 1, 0, 0.45, 0.45, terrainHeight(x, z) - 1, 34)));
  // Ferris wheel in foul ground past the third-base stands, clear of the bridge ramp to the west
  const fy = terrainHeight(-438, 600) - y; // group-local (-31, 71) = world (-438, 600)
  const fw = new THREE.Group(); fw.position.set(-31, 18 + fy, 71); g.add(fw);
  box(g, 0x9e9e9e, 0.5, 19, 0.5, -33, 9 + fy, 69).rotation.z = 0.25; box(g, 0x9e9e9e, 0.5, 19, 0.5, -29, 9 + fy, 73).rotation.z = -0.25;
  const wheel = new THREE.Group(); fw.add(wheel);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(15, 0.35, 6, 40), glow(0xffeb3b, 1.5)); wheel.add(rim);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const sp = new THREE.Mesh(new THREE.BoxGeometry(0.2, 15, 0.2), mat(0xbdbdbd)); sp.position.set(Math.cos(a) * 7.5, Math.sin(a) * 7.5, 0); sp.rotation.z = a - Math.PI / 2; wheel.add(sp);
    const car = new THREE.Mesh(new THREE.BoxGeometry(1.6, 1.4, 1.6), mat([0xe53935, 0x1e88e5, 0xfdd835, 0x43a047][i % 4])); car.position.set(Math.cos(a) * 15, Math.sin(a) * 15 - 1, 0); wheel.add(car); car.userData.gondola = true;
  }
  ferris = wheel;
  // the name over the arches on the grandstand's straight north wall, facing River Drive
  const sg = signMesh(['MODERN WOODMEN PARK'], 18, 2.2, { bg: '#0d2a4a', fg: '#ffffff', size: 60, w: 1024, h: 128 }); sg.position.set(-369.5, 3.0 + 11.5, 481.1); sg.rotation.y = Math.PI; wg.add(sg);
  return true;
}
function buildFountain(x, z) {
  const y = terrainHeight(x, z), g = group(x, y, z);
  const pool = new THREE.Mesh(new THREE.CylinderGeometry(9, 9.4, 0.8, 32), mat(0xbcaaa4)); pool.position.y = 0.4; g.add(pool);
  const water = new THREE.Mesh(new THREE.CylinderGeometry(8.5, 8.5, 0.1, 32), new THREE.MeshStandardMaterial({ color: 0x4fc3f7, roughness: 0.1 })); water.position.y = 0.75; g.add(water);
  box(g, 0xbcaaa4, 1.2, 3, 1.2, 0, 1.5, 0);
  fountain = new THREE.Mesh(new THREE.ConeGeometry(1.4, 6, 12, 1, true), new THREE.MeshStandardMaterial({ color: 0xe1f5fe, transparent: true, opacity: 0.55, side: THREE.DoubleSide, roughness: 0.1 }));
  fountain.position.y = 3.2; g.add(fountain);
  addBoxes('fountain', [makeBox(x, z, 1, 0, 9, 9, y - 1, 1.8)]);
  return true;
}

// ---------- the Arnett Belle: a made-up riverboat casino by the riverfront ----------
// The boat is landmarks/belle.glb (a showboat sternwheeler: decks, stacks, the marquee, the landing pontoon, the
// paddlewheel node belle_wheel and the marquee bulbs belle_chase). Drawn here: the gangway with its striped canopy and
// lanterns, the landing on the bank (red carpet, velvet ropes, the marquee gate, ticket booth, valet stand, lamps) and two
// searchlights sweeping the sky at night. The bulbs (the GLB's belle_chase and the gate's) share one chasing material.
export const casino = { door: null, x: 0, z: 0 };
const BELLE_Y = WATER_Y - 0.6; export const BELLE_DECK = BELLE_Y + 3; // the model's base, and its main deck (the boarding door's sill)
let chaseMats = null, chaseT = { value: 0 };
function chaseMat(vc) { // bulbs that chase along the marquee (a wave of light running through them), lit day and night
  if (!chaseMats) {
    const mk = (v) => {
      const m = new THREE.MeshStandardMaterial({ color: v ? 0xffffff : 0xfff2cc, vertexColors: v, flatShading: true, roughness: 0.4, emissive: v ? 0xffffff : 0xffe7a8, emissiveIntensity: 1 });
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uChase = chaseT;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying float vChase;').replace('#include <begin_vertex>', '#include <begin_vertex>\n\tvChase = (position.x + position.y + position.z) * 1.6;');
        sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vChase;\nuniform float uChase;')
          .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n\ttotalEmissiveRadiance *= ${v ? 'vColor.rgb * ' : ''}(0.25 + 0.75 * step(0.5, fract(vChase * 0.5 - uChase)));`);
      };
      m.customProgramCacheKey = () => 'chase' + (v ? 1 : 0);
      return m;
    };
    chaseMats = [mk(false), mk(true)];
  }
  return chaseMats[vc ? 1 : 0];
}
function buildCasino(x0) {
  const w = waterFrom(x0, 150, 0, 1); if (!w) return false;
  const x = w.x, z = w.z + 34, h = Math.PI / 2; // moored along the bank
  // the boat (landmarks/belle.glb): sternwheeler parallel to the bank, boarding door mid-ship facing the shore
  MODELS.push({ file: 'belle', x, z, y: BELLE_Y, load: 900, onLoad: (r) => {
    casino.wheel = r.getObjectByName('belle_wheel');
    r.getObjectByName('belle_chase')?.traverse((o) => { if (o.isMesh) { o.material = chaseMat(true); o.castShadow = false; } });
  }, onUnload: () => { casino.wheel = null; } });
  // hull walls (boats bump into it, the gangway ends at it): the hull with the wheel and its arch astern (to x - 46.5) and
  // the landing pontoon on the shore side (z - 9.3 to z - 13); and a gangway from the bank up to the boarding door
  const hx = Math.sin(h), hz = Math.cos(h);
  addBoxes('casino', [makeBox(x - 5.25, z, hz, -hx, 9, 41.25, WATER_Y - 3, 6), makeBox(x, z - 11.1, 1, 0, 18, 1.85, WATER_Y - 3, 3.9)]);
  const gw = group(x, 0, w.z + 12, 0); box(gw, 0x8d6e63, 3, 0.3, 1, 0, -0.15, 0); box(gw, 0x5d4037, 0.1, 1, 1, 1.4, 0.5, 0); box(gw, 0x5d4037, 0.1, 1, 1, -1.4, 0.5, 0);
  casino.x = x; casino.z = z; casino.gw = gw; casino.door = { x, z: 0 };
  casino.store = ctx.onCasino?.(casino.door, 0) || null; // face 0: the boat is +z of the door, you come back out facing the shore
  placeGangway(w.z);
  buildBeams(x, z);
  return true;
}
// The gangway runs from just up the bank to the hull, rising to the boarding door. It's a walkway (a deck you stand on:
// city/data.js setWalkway, so it's land, not the river under it) with solid rails, and the casino's door (E) is at its
// top, by the boat (it used to be a drawn plank over the water, with the door back on the grass).
function placeGangway(bank) {
  const x = casino.x, edge = casino.z - 9, z0 = bank - 1.5, len = Math.max(4, edge - z0);
  const y0 = terrainHeight(x, z0), y1 = BELLE_DECK, gw = casino.gw;
  gw.position.set(x, (y0 + y1) / 2, z0 + len / 2); gw.rotation.set(-Math.atan2(y1 - y0, len), 0, 0); gw.scale.set(1, 1, Math.hypot(len, y1 - y0));
  setWalkway('belle', { ax: x, az: z0, ay: y0, bx: x, bz: edge + 0.2, by: y1, hw: 1.3 });
  const lo = Math.min(y0, y1) - 1, hi = Math.max(y0, y1) + 1.1; // the rails: a wall at every height along the ramp (rounds pass)
  removeBoxes('casino-gangway');
  addBoxes('casino-gangway', [1.45, -1.45].map((s) => Object.assign(makeBox(x + s, z0 + len / 2 + 0.75, 1, 0, 0.08, len / 2 - 0.75, lo, hi - lo), { thru: true })));
  casino.door.z = edge - 1.2;
  if (casino.store) { casino.store.x = x; casino.store.z = edge - 1.2; }
  buildLanding(x, z0, y0, edge + 0.2, y1);
}
// ---- the canopy over the gangway and the landing on the bank (rebuilt whenever the gangway moves) ----
let landMats = null;
function landingMats() {
  if (landMats) return landMats;
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.6, ...o });
  landMats = {
    gold: std(0xd9a93a, { metalness: 0.7, roughness: 0.32 }), red: std(0xb71c1c, { roughness: 0.55 }), velvet: std(0x8e1520, { roughness: 0.9 }),
    white: std(0xf4f0e6), black: std(0x1b1b1d, { roughness: 0.45 }), carpet: std(0xc0202a, { roughness: 0.9 }),
    awnR: std(0xc62828, { side: THREE.DoubleSide, roughness: 0.8 }), awnW: std(0xf6f1e4, { side: THREE.DoubleSide, roughness: 0.8 }),
    glass: glow(0xffe1a0, 1.4), lamp: glow(0xfff1c4, 2.6),
  };
  landMats.glass.emissive.set(0xffcf80); landMats.lamp.emissive.set(0xffe7b0);
  return landMats;
}
function partSet() { // geometries gathered per material, merged into one mesh each
  const by = new Map(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, 'YXZ'), one = new THREE.Vector3(1, 1, 1), up = new THREE.Vector3(0, 1, 0);
  const put = (k, g) => { (by.get(k) || by.set(k, []).get(k)).push(g.index ? g.toNonIndexed() : g); };
  const add = (k, g, x, y, z, ry = 0, rx = 0, rz = 0) => { e.set(rx, ry, rz); g.applyMatrix4(new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q.setFromEuler(e), one)); put(k, g); };
  return {
    box: (k, sx, sy, sz, x, y, z, ry, rx, rz) => add(k, new THREE.BoxGeometry(sx, sy, sz), x, y, z, ry, rx, rz),
    cyl: (k, r0, r1, hgt, x, y, z, seg = 8) => add(k, new THREE.CylinderGeometry(r1, r0, hgt, seg), x, y + hgt / 2, z),
    ball: (k, r, x, y, z) => add(k, new THREE.SphereGeometry(r, 8, 6), x, y, z),
    rod: (k, a, b, r, seg = 5) => { const d = new THREE.Vector3().subVectors(b, a), l = d.length(); if (l < 1e-3) return; const g = new THREE.CylinderGeometry(r, r, l, seg); g.applyMatrix4(new THREE.Matrix4().compose(a.clone().addScaledVector(d, 0.5), new THREE.Quaternion().setFromUnitVectors(up, d.normalize()), one)); put(k, g); },
    tris: (k, pts) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(new Array((pts.length / 3) * 2).fill(0), 2)); g.computeVertexNormals(); put(k, g); },
    done(g, mats) {
      for (const [k, arr] of by) {
        const geo = mergeGeometries(arr, false); for (const a of arr) a.dispose();
        const m = mats[k] === 'chase' ? chaseMat(false) : mats[k];
        const mesh = new THREE.Mesh(geo, m); mesh.castShadow = !['glass', 'lamp', 'chase'].includes(k); mesh.receiveShadow = true; g.add(mesh);
      }
    },
  };
}
function buildLanding(x, z0, y0, z1, y1) {
  if (casino.deco) { scene.remove(casino.deco); casino.deco.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); for (const s of casino.signs || []) { s.material.map?.dispose(); s.material.emissiveMap?.dispose(); const i = night.findIndex((n) => n[0] === s.material); if (i >= 0) night.splice(i, 1); s.material.dispose(); } }
  const M = landingMats(), P = partSet(), V = (a, b, c) => new THREE.Vector3(a, b, c);
  const g = new THREE.Group(); scene.add(g); casino.deco = g; casino.signs = [];
  const len = z1 - z0, rise = y1 - y0, at = (t) => [z0 + len * t, y0 + rise * t]; // a point up the gangway (z, walkway y)
  const pitch = Math.atan2(rise, len), L = Math.hypot(len, rise);
  // red carpet up the gangway, gold handrails
  P.box('carpet', 1.6, 0.03, L, x, (y0 + y1) / 2 + 0.03, z0 + len / 2, 0, -pitch);
  for (const s of [1.38, -1.38]) P.box('gold', 0.07, 0.07, L, x + s, (y0 + y1) / 2 + 1.0, z0 + len / 2, 0, -pitch);
  // canopy: posts both sides, a pitched awning in red and white stripes with a scalloped valance, lanterns at the posts
  const n = Math.max(3, Math.round(len / 3.2));
  for (let k = 0; k <= n; k++) {
    const [z, y] = at(k / n);
    for (const s of [1.5, -1.5]) {
      P.box('gold', 0.11, 2.75, 0.11, x + s, y + 1.375, z); P.box('gold', 0.2, 0.18, 0.2, x + s, y + 0.09, z);
      P.box('black', 0.05, 0.36, 0.05, x + s * 0.88, y + 2.36, z); P.box('glass', 0.2, 0.28, 0.2, x + s * 0.88, y + 2.08, z); P.box('black', 0.26, 0.05, 0.26, x + s * 0.88, y + 2.24, z);
    }
  }
  const stripes = Math.max(4, Math.round(len / 0.9)), ridge = 3.25, eave = 2.7, ew = 1.72;
  for (let j = 0; j < stripes; j++) {
    const [za, ya] = at(j / stripes), [zb, yb] = at((j + 1) / stripes), k = j % 2 ? 'awnW' : 'awnR';
    for (const s of [1, -1]) {
      P.tris(k, [x, ya + ridge, za, x + s * ew, ya + eave, za, x + s * ew, yb + eave, zb, x, ya + ridge, za, x + s * ew, yb + eave, zb, x, yb + ridge, zb]);
      const zm = (za + zb) / 2, ym = (ya + yb) / 2; // valance scallop
      P.tris(j % 2 ? 'awnR' : 'awnW', [x + s * ew, ya + eave, za, x + s * ew, yb + eave, zb, x + s * ew, ym + eave - 0.32, zm]);
    }
    if (j % 2 === 0) P.box('lamp', 0.09, 0.09, 0.09, x, (ya + yb) / 2 + ridge - 0.12, (za + zb) / 2); // a string of bulbs under the ridge
  }
  for (const s of [1, -1]) P.box('gold', 0.06, 0.06, L, x + s * ew, (y0 + y1) / 2 + eave - 0.02, z0 + len / 2, 0, -pitch);
  P.box('gold', 0.06, 0.06, L, x, (y0 + y1) / 2 + ridge + 0.02, z0 + len / 2, 0, -pitch);
  // the landing on the bank: red carpet to the gangway, velvet ropes on brass posts, the marquee gate, booth, valet, lamps
  const ground = (px, pz) => terrainHeight(px, pz);
  const cz0 = z0 - 11, steps = 11;
  for (let k = 0; k < steps; k++) {
    const za = cz0 + k, zb = za + 1, ya = ground(x, za) + 0.035, yb = ground(x, zb) + 0.035;
    P.tris('carpet', [x - 1.1, ya, za, x - 1.1, yb, zb, x + 1.1, yb, zb, x - 1.1, ya, za, x + 1.1, yb, zb, x + 1.1, ya, za]);
    P.tris('gold', [x - 1.18, ya - 0.005, za, x - 1.18, yb - 0.005, zb, x - 1.1, yb, zb, x - 1.18, ya - 0.005, za, x - 1.1, yb, zb, x - 1.1, ya, za]);
    P.tris('gold', [x + 1.1, ya, za, x + 1.1, yb, zb, x + 1.18, yb - 0.005, zb, x + 1.1, ya, za, x + 1.18, yb - 0.005, zb, x + 1.18, ya - 0.005, za]);
  }
  for (const s of [1.55, -1.55]) {
    let prev = null;
    for (let zz = cz0 + 1.6; zz <= z0 - 0.4; zz += 1.7) {
      const y = ground(x + s, zz);
      P.cyl('gold', 0.16, 0.13, 0.06, x + s, y, zz, 10); P.cyl('gold', 0.035, 0.035, 0.92, x + s, y, zz, 6); P.ball('gold', 0.07, x + s, y + 0.97, zz);
      const top = V(x + s, y + 0.86, zz);
      if (prev) { const mid = prev.clone().lerp(top, 0.5); mid.y -= 0.18; P.rod('velvet', prev, mid, 0.03); P.rod('velvet', mid, top, 0.03); }
      prev = top;
    }
  }
  const boxes = [];
  // the gate: red and gold pillars with lamps, and a lit marquee over the carpet
  const gz = cz0 + 0.3;
  for (const s of [2.3, -2.3]) {
    const y = ground(x + s, gz);
    P.box('red', 0.62, 4.6, 0.62, x + s, y + 2.3, gz); P.box('gold', 0.8, 0.3, 0.8, x + s, y + 0.15, gz); P.box('gold', 0.78, 0.22, 0.78, x + s, y + 4.65, gz);
    P.box('gold', 0.66, 0.1, 0.66, x + s, y + 1.2, gz); P.ball('lamp', 0.26, x + s, y + 5.95, gz); P.cyl('gold', 0.12, 0.06, 0.9, x + s, y + 4.76, gz, 6);
    boxes.push(makeBox(x + s, gz, 1, 0, 0.4, 0.4, y - 1, 7));
  }
  const gy = Math.max(ground(x + 2.3, gz), ground(x - 2.3, gz));
  P.box('red', 5.2, 1.55, 0.3, x, gy + 4.2, gz); P.box('gold', 5.4, 0.14, 0.4, x, gy + 5.02, gz); P.box('gold', 5.4, 0.14, 0.4, x, gy + 3.38, gz);
  for (let k = 0; k < 20; k++) for (const sz of [0.17, -0.17]) { P.box('chase', 0.1, 0.1, 0.05, x - 2.45 + k * 4.9 / 19, gy + 5.18, gz + sz); P.box('chase', 0.1, 0.1, 0.05, x - 2.45 + k * 4.9 / 19, gy + 3.22, gz + sz); }
  for (const sz of [1, -1]) {
    const sg = signMesh(['THE ARNETT BELLE', 'RIVERBOAT CASINO · BOARD HERE'], 4.8, 1.3, { w: 1024, h: 278, bg: '#6e0c10', fg: '#ffd54f', size: 92, border: '#d9a93a', glow: 0.9 });
    sg.material.side = THREE.FrontSide; sg.position.set(x, gy + 4.2, gz + sz * 0.18); if (sz > 0) sg.rotation.y = 0; else sg.rotation.y = Math.PI;
    g.add(sg); casino.signs.push(sg);
  }
  // ticket booth (east of the carpet): a round kiosk, glazed, under a gilt dome
  const bx = x + 4.6, bz = cz0 + 5.5, by = ground(bx, bz);
  P.cyl('red', 1.15, 1.15, 1.05, bx, by, bz, 12); P.cyl('gold', 1.2, 1.2, 0.08, bx, by + 1.05, bz, 12); P.cyl('glass', 1.05, 1.05, 1.05, bx, by + 1.13, bz, 12);
  for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2; P.box('gold', 0.08, 1.05, 0.08, bx + Math.cos(a) * 1.08, by + 1.65, bz + Math.sin(a) * 1.08); }
  P.cyl('white', 1.3, 1.3, 0.3, bx, by + 2.18, bz, 12); P.cyl('gold', 1.25, 0.15, 0.9, bx, by + 2.48, bz, 12); P.ball('gold', 0.16, bx, by + 3.5, bz);
  boxes.push(makeBox(bx, bz, 1, 0, 1.2, 1.2, by - 1, 4.5));
  const tk = signMesh(['TICKETS · CHIPS'], 2.0, 0.34, { w: 512, h: 88, bg: '#14213d', fg: '#ffd54f', size: 56, border: '#d9a93a', glow: 0.8 });
  tk.position.set(bx - 1.32, by + 2.18, bz); tk.rotation.y = -Math.PI / 2; g.add(tk); casino.signs.push(tk);
  // valet stand (west of the carpet): a podium with a striped umbrella and a sign
  const vx = x - 4.2, vz = cz0 + 6.5, vy = ground(vx, vz);
  P.box('black', 0.8, 1.1, 0.55, vx, vy + 0.55, vz); P.box('gold', 0.9, 0.06, 0.65, vx, vy + 1.13, vz);
  P.cyl('black', 0.03, 0.03, 2.4, vx + 0.6, vy, vz, 6);
  for (let k = 0; k < 8; k++) { const a0 = (k / 8) * Math.PI * 2, a1 = ((k + 1) / 8) * Math.PI * 2; P.tris(k % 2 ? 'awnW' : 'awnR', [vx + 0.6, vy + 2.65, vz, vx + 0.6 + Math.cos(a0) * 1.2, vy + 2.2, vz + Math.sin(a0) * 1.2, vx + 0.6 + Math.cos(a1) * 1.2, vy + 2.2, vz + Math.sin(a1) * 1.2]); }
  const vs = signMesh(['VALET'], 0.9, 0.32, { w: 256, h: 92, bg: '#6e0c10', fg: '#ffd54f', size: 64, border: '#d9a93a', glow: 0.8 });
  vs.position.set(vx + 0.41, vy + 0.75, vz); vs.rotation.y = Math.PI / 2; g.add(vs); casino.signs.push(vs);
  boxes.push(makeBox(vx, vz, 1, 0, 0.5, 0.35, vy - 1, 2.2));
  // Victorian lamp posts by the gangway's foot and the gate
  for (const [lx, lz] of [[x + 2.3, z0 - 0.6], [x - 2.3, z0 - 0.6], [x + 2.6, cz0 + 5.5], [x - 2.6, cz0 + 5.5]]) {
    const ly = ground(lx, lz);
    P.cyl('black', 0.2, 0.16, 0.5, lx, ly, lz); P.cyl('black', 0.07, 0.06, 3.4, lx, ly + 0.5, lz, 6);
    P.box('black', 0.9, 0.06, 0.06, lx, ly + 3.75, lz); for (const s of [0.42, -0.42]) { P.ball('lamp', 0.2, lx + s, ly + 3.55, lz); P.cyl('black', 0.16, 0.03, 0.14, lx + s, ly + 3.75, lz, 6); }
    boxes.push(makeBox(lx, lz, 1, 0, 0.18, 0.18, ly - 1, 4));
  }
  P.done(g, { ...M, chase: 'chase' });
  removeBoxes('casino-landing'); addBoxes('casino-landing', boxes);
}
// two searchlights on the texas deck's aft corners sweeping the sky at night (additive cones fading out with height)
function buildBeams(x, z) {
  const geo = new THREE.CylinderGeometry(7, 0.35, 150, 18, 6, true).translate(0, 75, 0), pos = geo.attributes.position, col = [];
  for (let i = 0; i < pos.count; i++) { const f = Math.pow(1 - pos.getY(i) / 150, 1.6); col.push(f, f * 0.96, f * 0.85); }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  const m = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
  casino.beams = [];
  for (const [bx, by, ph] of [[-17.5, 5.4, 0], [-17.5, -5.4, Math.PI]]) {
    const piv = group(x + bx, BELLE_Y + 16.0, z - by), beam = new THREE.Mesh(geo, m);
    beam.rotation.z = 0.42; beam.frustumCulled = false; piv.add(beam); piv.userData.ph = ph; casino.beams.push(piv);
  }
  casino.beamMat = m;
}
function updateCasino(dt, tSec, n) {
  chaseT.value = (tSec * 1.4) % 1000;
  if (chaseMats) { const k = 1.1 + n * 2.0; chaseMats[0].emissiveIntensity = chaseMats[1].emissiveIntensity = k; }
  if (casino.beams) {
    const vis = n > 0.05; casino.beamMat.opacity = n * 0.12;
    for (const b of casino.beams) { b.visible = vis; if (vis) { b.rotation.y = tSec * 0.35 + b.userData.ph; b.children[0].rotation.z = 0.38 + Math.sin(tSec * 0.23 + b.userData.ph) * 0.14; } }
  }
}
// The bank found at build time can be the coarse one (the detailed tiles further along weren't in yet), which left the
// gangway out in the river. Once the tiles by the boat are in, find the real bank and move it there.
function settleCasino(focus) {
  if (casino.settled || !casino.gw || !focus || Math.hypot(focus.x - casino.x, focus.z - casino.z) > 500) return;
  const x = casino.x, edge = casino.z - 9; // the boat's shore side
  for (const z of [edge, edge - 60]) if (!W.tiles.has(`${Math.floor(x / 200)}_${Math.floor(z / 200)}`)) return;
  casino.settled = true;
  let bank = edge;
  while (bank > edge - 200 && terrainHeight(x, bank) <= WATER_Y + 0.05) bank -= 0.5; // (the raw ground: the gangway is land too)
  if (bank <= edge - 200) return;
  placeGangway(bank);
}

// ---------- rooftop helicopter (stairs from the street) ----------
export const helipad = { x: 0, z: 0, y: 0, ready: false };
function buildHelipad() {
  // the tallest flat roof downtown that the pad fits on (the towers are landmark models now, so the OSM roofs left
  // standing top out around 20-25 m: any flat roof from 15 m up will do)
  // (wait for every downtown tile, so it's the same roof for everyone whichever way they came in)
  for (let tx = -1; tx <= 1; tx++) for (let tz = -1; tz <= 1; tz++) if (D.tileSet?.has(`${tx}_${tz}`) && !W.tiles.has(`${tx}_${tz}`)) return false;
  const cands = [];
  for (const t of W.tiles.values()) {
    if (t.tx < -1 || t.tx > 1 || t.tz < -1 || t.tz > 1) continue;
    for (const [rel, by, h, pitched] of t.b) {
      if (pitched || h < 15) continue;
      let cx = 0, cz = 0; const n = rel.length / 2; for (let i = 0; i < rel.length; i += 2) { cx += rel[i]; cz += rel[i + 1]; } cx = cx / n + t.ox; cz = cz / n + t.oz;
      cands.push({ x: cx, z: cz, top: by + h });
    }
  }
  // the pad fits, and there's roof for the stair hut on the side facing the street (else the helicopter can't be reached)
  const onRoof = (c, x, z) => W.roofAt(x, z) >= c.top - 0.5;
  const fits = (c) => {
    if (![[0, 0], [6, 0], [-6, 0], [0, 6], [0, -6]].every(([dx, dz]) => onRoof(c, c.x + dx, c.z + dz))) return false;
    const q = W.nearestEdge(c.x, c.z, 120); if (!q) return false;
    const l = Math.hypot(q.x - c.x, q.z - c.z) || 1;
    return onRoof(c, c.x + ((q.x - c.x) / l) * 7.5, c.z + ((q.z - c.z) / l) * 7.5);
  };
  const best = cands.sort((a, b) => b.top - a.top).find(fits);
  if (!best) return false;
  const g = group(best.x, best.top + 0.05, best.z);
  const pad = new THREE.Mesh(new THREE.CircleGeometry(7, 32).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ map: textTexture('H', { w: 256, h: 256, bg: '#3b4048', fg: '#ffc94a', size: 200, border: '#ffc94a' }) }));
  g.add(pad);
  for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; const l = new THREE.Mesh(new THREE.SphereGeometry(0.15, 6, 5), glow(0x76ff03, 3)); l.position.set(Math.cos(a) * 7.2, 0.1, Math.sin(a) * 7.2); g.add(l); }
  helipad.x = best.x; helipad.z = best.z; helipad.y = best.top + 0.05; helipad.ready = true;
  ctx.addHeli(best.x, helipad.y, best.z);
  // stairwell: a door at street level on the side facing the nearest road, and a door hut on the roof
  const q = W.nearestEdge(best.x, best.z, 120);
  if (q) {
    const dx = q.x - best.x, dz = q.z - best.z, l = Math.hypot(dx, dz) || 1;
    let sx = best.x, sz = best.z; for (let d = 0; d < l; d += 0.5) { sx = best.x + (dx / l) * d; sz = best.z + (dz / l) * d; if (W.roofAt(sx, sz) < best.top - 1) break; }
    // back to the wall itself (to 5 cm): the door stands on it, not floating out on the sidewalk
    for (let k = 0; k < 10 && W.roofAt(sx - (dx / l) * 0.05, sz - (dz / l) * 0.05) < best.top - 1; k++) { sx -= (dx / l) * 0.05; sz -= (dz / l) * 0.05; }
    const wx = sx + (dx / l) * 0.06, wz = sz + (dz / l) * 0.06; // (the door slab is 10 cm thick)
    sx += (dx / l) * 1.2; sz += (dz / l) * 1.2;
    const rx = best.x + (dx / l) * 7.5, rz = best.z + (dz / l) * 7.5;
    if (W.roofAt(rx, rz) >= best.top - 0.5) {
      const hut = group(rx + (dx / l) * 1.5, best.top, rz + (dz / l) * 1.5, Math.atan2(dx, dz)); box(hut, 0x9e9e9e, 2.6, 2.6, 2.2, 0, 1.3, 0); box(hut, 0x37474f, 1, 2, 0.05, 0, 1, -1.11);
      { const a = Math.atan2(dx, dz); addBoxes('helipad-hut', [makeBox(hut.position.x, hut.position.z, Math.cos(a), -Math.sin(a), 1.3, 1.1, best.top - 0.5, 3.1)]); } // (the stair hut is solid)
      const door = group(wx, terrainHeight(sx, sz), wz, Math.atan2(-dx, -dz)); box(door, 0x37474f, 1.2, 2.2, 0.1, 0, 1.1, 0); const sg = signMesh(['ROOF ACCESS'], 1.4, 0.35, { w: 256, h: 64, bg: '#b71c1c', fg: '#fff', size: 36 }); sg.position.set(0, 2.5, -0.06); sg.rotation.y = Math.PI; door.add(sg); // (on the street side, reading the right way round: the group's +z looks into the building)
      doors.push({ x: sx, z: sz, y: terrainHeight(sx, sz), to: { x: rx, z: rz, y: best.top + 0.05, h: Math.atan2(-dx, -dz) }, label: 'Take the stairs to the roof' });
      doors.push({ x: rx, z: rz, y: best.top, to: { x: sx + (dx / l) * 1.5, z: sz + (dz / l) * 1.5, y: terrainHeight(sx, sz), h: Math.atan2(dx, dz) }, label: 'Take the stairs down' });
    }
  }
  return true;
}

// ---------- speedboats tied up by the bank ----------
function buildMarina(x, z) {
  const w = waterFrom(x, z, 0, 1, 400) || waterFrom(x, z, 0, -1, 400) || waterFrom(x, z, 1, 0, 400);
  if (!w) return false;
  const dock = group(w.x, WATER_Y + 0.25, w.z + 8, 0);
  box(dock, 0x8d6e63, 3, 0.3, 22, 0, 0, 0);
  for (let i = 0; i < 3; i++) ctx.addBoat(w.x + (i % 2 ? 4.5 : -4.5), w.z + 4 + i * 6, Math.PI / 2);
  return true;
}

// ---------- billboards: Re-elect Mayor Tim Arnett, on Brady and Kimberly ----------
const SLOGANS = ['He fixed one pothole. Probably.', "Davenport's favourite Tim.", 'Vote Tim. He is already here.', 'Tim Arnett: Mayor of the Mississippi.'];
function initBillboards() {
  const spots = [['Brady Street', 30, -1600], ['Brady Street', 30, -2700], ['Kimberly Road', -700, -3950], ['Kimberly Road', 800, -3970]];
  spots.forEach(async ([name, x, z], i) => {
    await W.ensureRoads(x - 500, z - 500, x + 500, z + 500);
    const q = W.nearestEdge(x, z, 400, (e) => e.name.includes(name)); if (!q) return;
    for (const side of [1, -1]) {
      const off = q.e.width / 2 + 7, bx = q.x - Math.cos(q.h) * off * side, bz = q.z + Math.sin(q.h) * off * side;
      if (!W.isLand(bx, bz)) continue;
      const y = terrainHeight(bx, bz), g = group(bx, y, bz, q.h + (side > 0 ? -Math.PI / 2 : Math.PI / 2));
      box(g, 0x5d5d5d, 0.4, 7, 0.4, -4, 3.5, 0); box(g, 0x5d5d5d, 0.4, 7, 0.4, 4, 3.5, 0);
      const s = signMesh(['RE-ELECT MAYOR TIM ARNETT', SLOGANS[i % SLOGANS.length]], 13, 5, { w: 1024, h: 394, bg: '#fff59d', fg: '#c62828', size: 74, border: '#c62828', glow: 0.5 });
      s.position.set(0, 8.5, 0.25); g.add(s);
      box(g, 0x424242, 13.4, 5.4, 0.3, 0, 8.5, 0);
      addBoxes('billboard' + i, [makeBox(bx, bz, Math.cos(q.h), -Math.sin(q.h), 0.4, 4.2, y - 1, 6)]);
      break;
    }
  });
}

// ---------- the river: barge tows going up and down, Le Claire to the bottom of the map ----------
const barges = [];
let riverPath = null;
function initRiver() {
  // the real channel centre line (OSM waterway=river, chained by the map build)
  if (D.index.river?.length > 4) { riverPath = pathOf(D.index.river); addTows(); return; }
  // older data: from the coarse land/water grid, one wet run per 100 m column, following the main channel
  const c = D.coarse, pts = [];
  let prevZ = null;
  const x0 = D.index.tx0 * TILE_M + 300, x1 = (D.index.tx1 + 1) * TILE_M - 300;
  for (let x = x0; x <= x1; x += 100) {
    const i = Math.round((x - c.x0) / c.step); if (i < 0 || i >= c.w) continue;
    let runs = [], start = null;
    for (let j = 0; j < c.h; j++) { const wet = c.kind[j * c.w + i] === 1; if (wet && start === null) start = j; if ((!wet || j === c.h - 1) && start !== null) { runs.push([start, j]); start = null; } }
    runs = runs.filter(([a, b]) => (b - a) * c.step > 150);
    if (!runs.length) continue;
    // the widest run to begin with, then whichever continues the channel
    const pickRun = prevZ === null ? runs.reduce((a, b) => (b[1] - b[0] > a[1] - a[0] ? b : a)) : runs.reduce((a, b) => (Math.abs(c.z0 + ((b[0] + b[1]) / 2) * c.step - prevZ) < Math.abs(c.z0 + ((a[0] + a[1]) / 2) * c.step - prevZ) ? b : a));
    const z = c.z0 + ((pickRun[0] + pickRun[1]) / 2) * c.step;
    if (prevZ !== null && Math.abs(z - prevZ) > 600) continue; // a side channel or the Rock River: skip the column
    pts.push([x, z]); prevZ = z;
  }
  for (let k = 0; k < 4; k++) for (let i = 1; i < pts.length - 1; i++) pts[i][1] = (pts[i - 1][1] + pts[i][1] * 2 + pts[i + 1][1]) / 4;
  if (pts.length < 3) return;
  const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  riverPath = { pts, cum, len: cum[cum.length - 1] };
  addTows();
}
function addTows() {
  // three tows (through Lock & Dam 15 at the Arsenal and Lock & Dam 14 below Le Claire)
  for (const [off, side] of [[0, -1], [0.37, 1], [0.71, -1]]) {
    const g = new THREE.Group(); scene.add(g); g.visible = false;
    for (let r = 0; r < 3; r++) for (let cI = 0; cI < 2; cI++) { box(g, 0x8d3b2a, 10.5, 2.4, 59, (cI - 0.5) * 10.8, 0.6, 24 + r * 60); box(g, 0x5d2a1e, 9.5, 0.6, 57, (cI - 0.5) * 10.8, 2, 24 + r * 60); }
    box(g, 0xf5f5f5, 12, 3, 22, 0, 1.2, -10); box(g, 0xf5f5f5, 8, 3, 10, 0, 4, -14); box(g, 0x263238, 8.1, 1, 10.1, 0, 4.6, -14); box(g, 0xf5f5f5, 5, 2.4, 5, 0, 7, -16); box(g, 0x1a237e, 5.1, 0.8, 5.1, 0, 7.4, -16);
    box(g, 0x212121, 0.8, 4, 0.8, 1.8, 9, -18); box(g, 0x212121, 0.8, 4, 0.8, -1.8, 9, -18);
    barges.push({ g, off, side, len: 200 });
  }
}
function pathPose(P, s) {
  s = Math.max(0, Math.min(P.len, s));
  let i = 1; while (i < P.cum.length - 1 && P.cum[i] < s) i++;
  const k = (s - P.cum[i - 1]) / (P.cum[i] - P.cum[i - 1] || 1), a = P.pts[i - 1], b = P.pts[i];
  return { x: a[0] + (b[0] - a[0]) * k, z: a[1] + (b[1] - a[1]) * k, h: Math.atan2(b[0] - a[0], b[1] - a[1]) };
}
const pathOf = (flat) => { const pts = []; for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]); const cum = [0]; for (let i = 1; i < pts.length; i++) cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])); return { pts, cum, len: cum[cum.length - 1] }; };

// ---------- the Channel Cat water taxi: Moline, Bettendorf and the Village of East Davenport ----------
// OSM's ferry route when the map has it; otherwise the real landings (approximate) linked across the river.
const ferry = { path: null, g: null, stops: [], x: 0, z: 0, h: 0 };
const CAT_LANDINGS = [[41.5104, -90.5156], [41.5180, -90.5010], [41.5262, -90.5466], [41.5240, -90.5130]]; // John Deere Commons, Ben Butterworth Pkwy, Lindsay Park, Leach Park
function initFerry() {
  const osm = (D.index.ferries || []).filter((f) => /Channel Cat/i.test(f.name)).sort((a, b) => b.pts.length - a.pts.length)[0];
  let flat = osm ? osm.pts : null;
  if (!flat) {
    const M_LAT = 110574, M_LON = 111320 * Math.cos((41.5236 * Math.PI) / 180);
    const ll = ([lat, lon]) => [(lon + 90.5776) * M_LON, -(lat - 41.5236) * M_LAT];
    const [a, b, c2, d] = CAT_LANDINGS.map(ll);
    flat = [...a, ...b, ...d, ...c2]; // Moline -> Moline east -> back across to Bettendorf -> down to East Davenport
  }
  ferry.path = pathOf(flat);
  if (ferry.path.len < 200) { ferry.path = null; return; }
  // stops: the route's ends and corners
  ferry.stops = [0, ...ferry.path.cum.slice(1, -1).filter((s, i) => { const P = ferry.path.pts, a = P[i], b = P[i + 1], c3 = P[i + 2]; return Math.abs(Math.atan2(b[0] - a[0], b[1] - a[1]) - Math.atan2(c3[0] - b[0], c3[1] - b[1])) > 1.2; }), ferry.path.len];
  const g = new THREE.Group(); scene.add(g); g.visible = false; ferry.g = g;
  box(g, 0xfafafa, 4.6, 1.2, 14, 0, 0.4, 0); box(g, 0x1565c0, 4.7, 0.3, 14.1, 0, 1.0, 0); box(g, 0xfff59d, 4, 0.15, 10, 0, 3.2, -0.5);
  for (const [px, pz] of [[-1.9, -5], [1.9, -5], [-1.9, 4], [1.9, 4]]) box(g, 0xeeeeee, 0.12, 2.1, 0.12, px, 2.1, pz);
  const sg = signMesh(['CHANNEL CAT'], 4, 0.6, { w: 512, h: 80, bg: '#1565c0', fg: '#ffffff', size: 56 }); sg.position.set(0, 3.6, 0); sg.rotation.y = Math.PI / 2; g.add(sg);
  const sg2 = sg.clone(); sg2.rotation.y = -Math.PI / 2; g.add(sg2);
}
function updateFerry(tSec, focus) {
  const P = ferry.path; if (!P) return;
  // runs the route out and back at 4 m/s, 45 s at each stop
  const legs = []; for (let i = 1; i < ferry.stops.length; i++) legs.push([ferry.stops[i - 1], ferry.stops[i]]);
  const all = [...legs, ...legs.slice().reverse().map(([a, b]) => [b, a])], dur = all.map(([a, b]) => Math.abs(b - a) / 4 + 45), T = dur.reduce((a, b) => a + b, 0);
  let t = tSec % T, k = 0; while (t > dur[k]) t -= dur[k++];
  const [a, b] = all[k], move = Math.max(0, t - 45) * 4, s = a + Math.sign(b - a) * Math.min(Math.abs(b - a), move), q = pathPose(P, s);
  ferry.x = q.x; ferry.z = q.z; ferry.h = b > a ? q.h : q.h + Math.PI;
  ferry.g.visible = !!focus && Math.hypot(q.x - focus.x, q.z - focus.z) < 1200;
  if (ferry.g.visible) { ferry.g.position.set(q.x, WATER_Y, q.z); ferry.g.rotation.y = ferry.h; }
}

// ---------- freight trains on the real lines (D.rail.lines: the long ones; crossings precomputed by the map build) ----------
const trains = [];
export const trainCars = []; // every car of every train (c.active when it's on the track)
function initTrain() {
  if (!D.rail || !D.rail.lines.length) return;
  const lines = D.rail.lines.slice(0, 5);
  lines.forEach((flat, li) => {
    const line = pathOf(flat);
    const tr = { line, cars: [], crossings: [], speed: li === 0 ? 9 : 11 + (li % 3), phase: li * 0.37, built: false };
    // two locomotives and a string of boxcars, hoppers and tankers (meshes are made the first time the train comes near)
    const kinds = ['loco', ...Array.from({ length: 16 + (li % 3) * 6 }, (_, i) => ['box', 'hopper', 'tank', 'box', 'hopper'][(i + li) % 5]), 'loco'];
    let off = 0;
    for (const k of kinds) { const len = k === 'loco' ? 21 : 16; const c = { k, g: null, len, off: off + len / 2, T: { len, wid: 3.1, hgt: 4.5, mass: 400 }, x: 0, z: 0, y: 0, h: 0, vx: 0, vz: 0, w: 0, li }; tr.cars.push(c); trainCars.push(c); off += len + 1; }
    tr.length = off;
    for (const [cl, s, x, z, rh, width] of D.rail.crossings || []) if (cl === li && railY(x, z) - terrainHeight(x, z) < 1.5) tr.crossings.push({ x, z, s, e: { width }, rh, down: 0, g: null }); // (none where the track is up on a bridge)
    trains.push(tr);
  });
}
function carMesh(c) {
  const g = new THREE.Group(); scene.add(g); g.visible = false;
  const k = c.k, len = c.len, col = k === 'loco' ? [0xd32f2f, 0xf9a825, 0x1565c0][c.li % 3] : k === 'box' ? [0x8d3b2a, 0x546e7a, 0x6d4c41][Math.floor(Math.random() * 3)] : k === 'hopper' ? 0x9e9e9e : 0x263238;
  box(g, 0x212121, 3, 0.8, len, 0, 0.9, 0);
  if (k === 'loco') { box(g, col, 3, 3.2, len * 0.75, 0, 2.9, -len * 0.1); box(g, 0xfafafa, 3.05, 0.4, len * 0.75, 0, 2.2, -len * 0.1); box(g, col, 3, 3.8, 3.5, 0, 3.2, len / 2 - 2.4); box(g, 0x1c2a33, 2.6, 0.9, 0.05, 0, 4.2, len / 2 - 0.62); }
  else if (k === 'tank') { const tk = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, len - 1, 12), mat(col)); tk.rotation.x = Math.PI / 2; tk.position.y = 2.8; g.add(tk); }
  else box(g, col, 3, k === 'hopper' ? 3 : 3.8, len - 0.6, 0, k === 'hopper' ? 2.8 : 3.2, 0);
  for (const zz of [len / 2 - 2, -len / 2 + 2]) box(g, 0x111111, 2.6, 0.9, 2.4, 0, 0.45, zz);
  return g;
}
function trainHead(tr, tSec) {
  const L = tr.line, d = (((tSec + tr.phase * 2 * L.len / tr.speed) * tr.speed) % (2 * L.len) + 2 * L.len) % (2 * L.len);
  return d <= L.len ? { s: d, dir: 1 } : { s: 2 * L.len - d, dir: -1 };
}
function buildGates(c) {
  const g = new THREE.Group(); scene.add(g); c.g = g; c.arms = []; c.lamps = [];
  const y = terrainHeight(c.x, c.z);
  for (const side of [-1, 1]) {
    // one gate on each side of the track, on the right-hand side of each lane of traffic
    const off = c.e.width / 2 + 0.7, along = 4.5 * side;
    const rx = -Math.cos(c.rh), rz = Math.sin(c.rh), fx = Math.sin(c.rh), fz = Math.cos(c.rh);
    const px = c.x + fx * along + rx * off * -side, pz = c.z + fz * along + rz * off * -side;
    const post = new THREE.Group(); post.position.set(px, y, pz); post.rotation.y = c.rh + (side > 0 ? 0 : Math.PI); g.add(post);
    box(post, 0xeeeeee, 0.25, 3.4, 0.25, 0, 1.7, 0);
    const cross = box(post, 0xffffff, 1.6, 0.25, 0.05, 0, 3.1, 0); cross.rotation.z = 0.7; const cross2 = box(post, 0xffffff, 1.6, 0.25, 0.05, 0, 3.1, 0); cross2.rotation.z = -0.7;
    for (const lx of [-0.35, 0.35]) { const l = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 6), glow(0xff1744, 4)); l.position.set(lx, 2.5, 0.15); post.add(l); c.lamps.push(l.material); }
    const arm = new THREE.Group(); arm.position.set(0, 1.1, 0); post.add(arm);
    const bar = box(arm, 0xffffff, c.e.width / 2 + 0.6, 0.18, 0.12, (c.e.width / 2 + 0.6) / 2 * side * -1 + 0, 0, 0);
    bar.position.x = -(c.e.width / 2 + 0.6) / 2;
    for (let k = 0; k < 4; k++) box(arm, 0xe53935, 0.4, 0.2, 0.14, -(k * 1.2 + 0.8), 0, 0);
    c.arms.push(arm);
  }
}
// Which crossings have their gates down right now (traffic stops there).
export function closedCrossings() { const out = []; for (const tr of trains) for (const c of tr.crossings) if (c.down > 0.5) out.push(c); return out; }

// ---------- per frame ----------
export function updateLandmarks(dt, tSec, focus, n) {
  updateModels(dt, focus);
  runGenJobs(3);
  for (const [m, k] of night) m.emissiveIntensity = n * k;
  if (ferris) { ferris.rotation.z += dt * 0.12; for (const c of ferris.children) if (c.userData.gondola) c.rotation.z = -ferris.rotation.z; }
  if (fountain) { fountain.scale.y = 0.85 + Math.sin(tSec * 2.1) * 0.15; }
  if (casino.wheel) casino.wheel.rotation.z += dt * 0.6;
  updateCasino(dt, tSec, n); updateRhythm(tSec, focus, n);
  settleCasino(focus); balmys.update(focus);
  updateFerry(tSec, focus);
  // barges
  if (riverPath) for (const b of barges) {
    const span = riverPath.len - b.len - 50, period = (2 * span) / 2.4;
    const d = ((tSec / period + b.off) % 1) * 2 * span, s = d <= span ? d : 2 * span - d, dirF = d <= span ? 1 : -1;
    const p = pathPose(riverPath, s + 25), nx = -Math.cos(p.h), nz = Math.sin(p.h);
    b.g.position.set(p.x + nx * 60 * b.side, WATER_Y - 0.8, p.z + nz * 60 * b.side);
    b.g.rotation.y = dirF > 0 ? p.h : p.h + Math.PI;
    b.x = b.g.position.x; b.z = b.g.position.z; b.h = b.g.rotation.y;
    b.g.visible = !!focus && Math.hypot(b.x - focus.x, b.z - focus.z) < 2500;
  }
  // trains
  const near2 = (x, z, r = 650) => focus && Math.hypot(x - focus.x, z - focus.z) < r;
  for (const tr of trains) {
    const head = trainHead(tr, tSec), L = tr.line;
    for (const c of tr.cars) {
      const s = head.s - c.off * head.dir;
      if (s <= 0 || s >= L.len) { if (c.g) c.g.visible = false; c.active = false; continue; }
      const p = pathPose(L, s);
      c.x = p.x; c.z = p.z; c.h = head.dir > 0 ? p.h : p.h + Math.PI; c.y = railY(p.x, p.z) + 0.25; // (up on the rail bridges over the river)
      c.vx = Math.sin(c.h) * tr.speed; c.vz = Math.cos(c.h) * tr.speed; c.active = true;
      const vis = near2(c.x, c.z);
      if (vis && !c.g) c.g = carMesh(c);
      if (c.g) { c.g.visible = vis; if (vis) { c.g.position.set(c.x, c.y, c.z); c.g.rotation.y = c.h; } }
    }
    // gates come down when the train is within 160 m of the crossing (or on it)
    const tail = head.s - tr.length * head.dir, lo = Math.min(head.s, tail) - 160, hi = Math.max(head.s, tail) + 160;
    for (const c of tr.crossings) {
      const want = c.s > lo && c.s < hi ? 1 : 0;
      c.down += Math.sign(want - c.down) * Math.min(Math.abs(want - c.down), dt * 0.5);
      if (near2(c.x, c.z, 400)) {
        if (!c.g) buildGates(c);
        c.g.visible = true;
        for (const a of c.arms) a.rotation.z = (1 - c.down) * 1.45;
        const lit = c.down > 0.05 && Math.floor(tSec * 3) % 2;
        c.lamps.forEach((m, i) => { m.emissiveIntensity = c.down > 0.05 ? ((i % 2) === (lit ? 1 : 0) ? 4 : 0.1) : 0; });
        // horn when the train nears a crossing close to you
        const ds = Math.abs(c.s - head.s);
        if (ds < 90 && ds > 60 && near2(c.x, c.z, 350) && (!c.hornT || tSec - c.hornT > 20)) { c.hornT = tSec; ctx.horn(c.x, c.z); }
      } else if (c.g) c.g.visible = false;
    }
  }
}
export function bargeList() { return barges.filter((b) => b.x !== undefined).map((b) => ({ x: b.x - Math.sin(b.h) * -60, z: b.z - Math.cos(b.h) * -60, h: b.h, T: { len: 200, wid: 22, hgt: 6, mass: 2000 }, vx: 0, vz: 0, w: 0, y: WATER_Y })); }
// For tools/scan-models.mjs (the headless collision probe): the model list and the functions that place and solidify them.
export const scanHooks = { MODELS, solidify, placeModel, BRIDGES, buildBridge, runGenJobs, genJobs, walkIns };
