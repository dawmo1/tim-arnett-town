// Car mods (Arnett Auto / personal cars): how a v.mods record looks on the car and sounds.
// v.mods = { engine 0-4, brakes 0-3, suspension 0-3, turbo 0|1, armor 0-5, bp 0|1, nitro 0|1, trans 0-3, spoiler 0-3,
//   paint: { c1, c2, f, p } (c1 = v.color, c2 secondary or null = factory, f = FINISHES index, p pearl colour or null),
//   rims: { s, c } (s = RIMS index, 0 stock; c = colour or null), tint 0-3, neon colour or null, horn 0-5, plate '' or text }
// Everything is applied in place on the existing mesh, so it is safe to call again after any change.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { gltf } from './assets.js';
import { paintMaterial, GLASS, finishPaint, glassMaterial, carMat, carSpace } from './carmodel.js';
import { paintMat, TYPES } from './vehicles.js';
import * as fx from './fx.js';
import { applyDecals } from './decals.js';
import { censor, hateName } from './chatfilter.js';

export const FINISHES = ['Gloss', 'Metallic', 'Matte', 'Pearlescent', 'Chrome'];
export const RIMS = ['Stock', 'Five spoke', 'Multi spoke', 'Deep dish', 'Mesh', 'Turbine', 'Tri spoke', 'Split six', 'Steelie', 'Wire', 'Beadlock', 'Star'];
export const TINTS = ['None', 'Light smoke', 'Dark smoke', 'Limo', 'Green', 'Blue', 'Bronze', 'Pure black'];
// [glass colour, opacity] per tint (TINTS index)
const TINT_GLASS = [null, [0x050607, 0.68], [0x050607, 0.84], [0x050607, 0.95], [0x0d3a1c, 0.8], [0x0c2550, 0.8], [0x3a2410, 0.82], [0x000000, 0.985]];
export const HORNS = ['Stock', 'Truck', 'Sports', 'Clown', 'Musical', 'Air horn'];
export const PALETTE = [['Black', 0x0c0d0f], ['Graphite', 0x2b2e33], ['Silver', 0xb9bcbf], ['White', 0xf2f2f0], ['Arnett Red', 0xc62828], ['Wine', 0x6e1a2a],
  ['Orange', 0xe8661c], ['Cornfield Gold', 0xe0a526], ['Lime', 0x7cc322], ['Bluff Green', 0x2e7d32], ['Teal', 0x00897b], ['River Blue', 0x1565c0],
  ['Navy', 0x14254a], ['Purple', 0x5e35b1], ['Hot Pink', 0xe91e8c], ['Bronze', 0x8c6239],
  ['Candy Red', 0x9b0d14], ['Sunset Orange', 0xff6f3c], ['Lemon', 0xf5e050], ['Mint', 0x8fe3c1], ['Forest', 0x1e4d2b], ['Sky Blue', 0x6fb7ff],
  ['Royal Blue', 0x2440c8], ['Midnight Purple', 0x2a0f4a], ['Lavender', 0xb39ddb], ['Bubblegum', 0xff8fc8], ['Champagne', 0xd8c59a], ['Sand', 0xc2a878],
  ['Chocolate', 0x5d3a1a], ['Gunmetal', 0x3d4450], ['Ice White', 0xe6f2ff], ['Army Green', 0x4b5320]];
export const SPOILERS = ['None', 'Lip spoiler', 'GT wing', 'Drag wing'];
// cars with a boot lid or hatch a wing sits on (the GLB models; vehicles.js tuneOf adds a little grip)
export const spoilerOk = (T) => ['Sedan', 'Sports car', 'Hatchback', 'Muscle car', 'Convertible', 'Taxi', 'Compact sedan', "'90s sedan", 'Electric sedan'].includes(T.name);
// cars that leave the factory with a spoiler on the boot (built into the model): the menu's first choice is that one, and a fitted mod replaces it
const FACTORY = { 'Sports car': 'Stock wing', 'Muscle car': 'Stock ducktail' };
const FACTORY_WING = new Set(['Sports car']); // a raised wing that gets taken off when another is fitted (the ducktail is part of the boot lid)
export const spoilerNames = (T) => (FACTORY[T.name] ? [FACTORY[T.name], ...SPOILERS.slice(1)] : SPOILERS);
// tyre smoke and headlight colours (0.8.00): v.mods.smoke / v.mods.xenon, a colour or null (stock)
export const SMOKES = [['Red', 0xff3030], ['Orange', 0xff8a1a], ['Yellow', 0xffe03a], ['Green', 0x3aff6a], ['Blue', 0x3a7bff], ['Purple', 0xa24bff], ['Pink', 0xff5ab8], ['Black', 0x1a1a1a]];
export const XENONS = [['Xenon white', 0xe8f2ff], ['Ice blue', 0x9cc8ff], ['Deep blue', 0x5a86ff], ['Golden', 0xffcf6a], ['Green', 0x9cff9c], ['Purple', 0xc69cff], ['Pink', 0xff9cd6]];
export const NEONS = [['White', 0xffffff], ['Red', 0xff2a2a], ['Blue', 0x2a6bff], ['Electric blue', 0x00e5ff], ['Green', 0x2aff5a], ['Lime', 0xb6ff00], ['Yellow', 0xffd600], ['Orange', 0xff7a00], ['Purple', 0xb03aff], ['Pink', 0xff3ab8], ['Mint', 0x6dffc8], ['Gold', 0xffb300], ['Ice', 0xbfe9ff], ['Magenta', 0xff00d4]];

// the room above the tyres: the smallest gap (metres) between a tyre's top and the bodywork straight above it, over all
// the wheels; measured once per car shape with the shell at its stock height (cached on the model's root)
const gapRay = new THREE.Raycaster(), gapBox = new THREE.Box3(), gapV = new THREE.Vector3(), gapDown = new THREE.Vector3(0, -1, 0);
function archGap(v, P, root) {
  if (root.userData.archGap !== undefined) return root.userData.archGap;
  v.mesh.updateMatrixWorld(true);
  const wheelObjs = new Set(); for (const w of P.wheels) w.traverse((o) => wheelObjs.add(o));
  const body = []; root.traverse((o) => { if (o.isMesh && !wheelObjs.has(o) && o.visible !== false && !(o.material?.transparent && o.material.opacity < 0.5)) body.push(o); });
  const fx = Math.sin(v.h), fz = Math.cos(v.h), rx = Math.cos(v.h), rz = -Math.sin(v.h);
  let gap = 0.075;
  for (const w of P.wheels) {
    if (!w.userData.r) continue;
    gapBox.setFromObject(w.userData.spin || w);
    if (gapBox.isEmpty()) continue;
    const c = gapBox.getCenter(gapV.set(0, 0, 0)).clone(), top = gapBox.max.y, rad = (gapBox.max.y - gapBox.min.y) / 2;
    const half = Math.abs((gapBox.max.x - gapBox.min.x) * rx) + Math.abs((gapBox.max.z - gapBox.min.z) * rz); // (the tyre's width across the car, roughly)
    for (const [a, b] of [[0, 0], [0.35, 0], [-0.35, 0], [0, 0.45], [0, -0.45]]) {
      const ox = rx * half * a + fx * rad * b, oz = rz * half * a + fz * rad * b, ty = c.y + Math.sqrt(Math.max(0, rad * rad - (rad * b) ** 2));
      gapRay.set(gapV.set(c.x + ox, top + 1.5, c.z + oz), gapDown); gapRay.far = 1.5 + (top - c.y) + 0.02;
      const hit = gapRay.intersectObjects(body, false).find((h) => h.point.y > ty - 0.002);
      if (!hit) continue; // (nothing above that spot: open, no wing to hit)
      gap = Math.min(gap, hit.point.y - ty - 0.01);
    }
    if (v.T.bike) break;
  }
  return (root.userData.archGap = Math.max(0, gap));
}

// Military hardware (the fighter jet and the tank, military.js) comes in a factory livery: its model's own jet_ / tank_
// paint. A respray only shows once the livery is set to custom. That choice rides in rims.s (those models have no
// wheels, so the field is free; it keeps the saved garage record and the network record in their existing format):
// 0 = the factory livery, 1 = custom paint (paint.c1 / c2 / f / p as on a car).
export const LIVERY = 'rims.s';
export const liveryCustom = (v) => !!(v.T.mil && v.mods && v.mods.rims && v.mods.rims.s);
export const newMods = (v) => ({ engine: 0, brakes: 0, suspension: 0, turbo: 0, armor: 0, bp: 0, nitro: 0, paint: { c1: v.color, c2: null, f: 0 }, rims: { s: 0, c: null }, tint: 0, neon: null, horn: 0, plate: '' });
export const modsOf = (v) => (v.mods = { ...newMods(v), ...(v.mods || {}) });
// damage the car takes (main.js damageVehicle multiplies by this): armor 5 = half
export const armorMul = (v) => 1 - 0.1 * ((v.mods && v.mods.armor) || 0);

// template material name of each car mesh geometry (clones share geometry, so this survives the material swaps)
let names = null, namesFrom = 0; // (built again once the late cars3 / cars4 files are in)
function nameOf(m) {
  const files = ['cars', 'cars2', 'cars3', 'cars4'].filter((f) => gltf(f));
  if (!names || files.length !== namesFrom) { names = new Map(); namesFrom = files.length; for (const f of files) gltf(f).scene.traverse((o) => { if (o.isMesh) names.set(o.geometry, o.material.name); }); }
  return names.get(m.geometry);
}
// military.glb's materials: the body colour and the darker panels (radome, walkways, the tank's darker camo parts)
const MIL_SLOT = { jet_paint: 1, tank_paint: 1, jet_dark: 2, tank_dark: 2 };
const SECONDS = [0xf2f2f0, 0xf4f4f4, 0xd8d8d8, 0x2e7d32];
// 1 primary paint, 2 secondary paint, 3 plate/decal, 0 anything else; remembered on the mesh the first time
function slot(m, v) {
  if (m.userData.slot !== undefined) return m.userData.slot;
  const n = nameOf(m) ?? MIL_SLOT[(m.userData.orig || m.material)?.name];
  let s = typeof n === 'number' ? n : n === 'paint' ? 1 : n === 'paint2' ? 2 : n === 'plate' || n === 'decal' ? 3 : 0;
  if (n === undefined) { // dented (geometry cloned) before we first saw it, or a box car: go by the material it still has
    const mt = m.material.userData?.scuffOf || m.material; // (a scraped car's own copy of the paint)
    if (mt === paintMat(v.color) || [0, 1, 2, 3].some((d) => mt === paintMaterial(v.color, d))) s = 1;
    else if (SECONDS.some((c) => [0, 1, 2, 3].some((d) => mt === paintMaterial(c, d)))) s = 2;
  }
  return (m.userData.slot = s);
}

// ---------- materials (cached, shared by every car with the same look) ----------
const cache = new Map();
const cached = (k, make) => { let m = cache.get(k); if (!m) cache.set(k, (m = make())); return m; };
// paint jobs come from carmodel.js (clear coat, flake, pearl sheen, iridescence, chrome: see makePaint)
const finishMat = (c, f, p) => finishPaint(c, f || 0, f === 2 || f === 4 ? null : p ?? null);
const rimMat = (c) => cached(`r${c}`, () => (c === null ? carMat({ color: 0xdfe3e8, metalness: 1, roughness: 0.1, envMapIntensity: 1.6 }) : carMat({ color: c, metalness: 0.6, roughness: 0.28, envMapIntensity: 1.2 })));
const tintMat = (t) => cached(`t${t}`, () => { const [c, o] = TINT_GLASS[t] || TINT_GLASS[2]; return glassMaterial(c, o); });
let glowTex = null;
function neonMats(c) {
  return cached(`n${c}`, () => {
    if (!glowTex) { // soft rounded glow, brightest just inside the car's outline
      const cv = document.createElement('canvas'); cv.width = cv.height = 64; const g = cv.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 4, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,.55)'); gr.addColorStop(0.7, 'rgba(255,255,255,.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64); glowTex = new THREE.CanvasTexture(cv);
    }
    const strip = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(2.5), toneMapped: false });
    const pool = new THREE.MeshBasicMaterial({ color: c, map: glowTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    return { strip, pool };
  });
}
// plate: a per-text copy of the shared decal atlas with the plate area redrawn (taxi signs etc. keep their spots)
// shortcut: one cached atlas per text ever shown (typing previews add a few), fine for a handful of plates
// a plate the DMV takes (Phase 5, 2026-12-20): 1-8 of A-Z, 0-9 and spaces, nothing the chat filter stars out and no
// hate-group names or numbers (chatfilter.js). Checked when it's bought and again when any car's plate is drawn, so a
// plate that got through some other way reads REVOKED on every screen.
export const cleanPlate = (t) => String(t || '').toUpperCase().replace(/[^A-Z0-9 ]/g, '').slice(0, 8);
export function plateOk(t) { const c = cleanPlate(t); return !!c.trim() && c === String(t) && censor(c) === c && !hateName(c); }
function plateMat(text, src) {
  if (!plateOk(text)) text = 'REVOKED';
  return cached(`l${text}`, () => {
    const c = document.createElement('canvas'); c.width = c.height = 512; const g = c.getContext('2d');
    if (src.map && src.map.image) g.drawImage(src.map.image, 0, 0);
    const [x, y, w, h] = [0, 384, 256, 128]; // atlas uv box (0,0)-(0.5,0.25), same as carmodel.js
    g.fillStyle = '#f4f1e6'; g.fillRect(x, y, w, h); g.fillStyle = '#2a4e8a'; g.fillRect(x, y, w, h * 0.22);
    g.textAlign = 'center'; g.fillStyle = '#fff'; g.font = `bold ${h * 0.16}px Arial`; g.fillText('IOWA', x + w / 2, y + h * 0.17);
    g.fillStyle = '#16233d'; g.font = `bold ${h * 0.42}px Arial Narrow, Arial`; g.fillText(text, x + w / 2, y + h * 0.75, w * 0.92);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4;
    const m = src.clone(); m.map = t; return m;
  });
}

// ---------- rims: built once per style to fit the template wheel's rim, in wheel (spin) space ----------
const rimFits = {}, rimGeos = {}; // by the wheel's kind (car, bike, truck, farm)
function fitRim(spin) {
  const kind = spin.userData.kind || 'wheel';
  if (rimFits[kind] !== undefined) return rimFits[kind];
  const box = new THREE.Box3(), mtx = new THREE.Matrix4();
  spin.updateMatrixWorld(true);
  const inv = spin.matrixWorld.clone().invert();
  spin.traverse((m) => { if (m.isMesh && (m.material.name === 'rim' || m.userData.rim)) { m.geometry.computeBoundingBox(); box.union(m.geometry.boundingBox.clone().applyMatrix4(mtx.multiplyMatrices(inv, m.matrixWorld))); } });
  if (box.isEmpty()) return (rimFits[kind] = false);
  // spin-local = the template wheel's own units (every car of a kind shares it); the axle is the rim's thinnest axis
  const sz = box.getSize(new THREE.Vector3()), axis = sz.x <= sz.y && sz.x <= sz.z ? 'x' : sz.y <= sz.z ? 'y' : 'z';
  const R = Math.max(...['x', 'y', 'z'].filter((k) => k !== axis).map((k) => sz[k])) / 2;
  return (rimFits[kind] = { kind, c: box.getCenter(new THREE.Vector3()), axis, hw: sz[axis] / 2, R });
}
// built with the axle along X around the origin, then turned onto the real axle
function rimGeo(style, F) {
  const key = F.kind + style;
  if (rimGeos[key]) return rimGeos[key];
  const parts = [], R = F.R * 0.96, t = R * 0.11, xs = [F.hw - t / 2, -F.hw + t / 2], put = (g, x, y = 0, z = 0, ax = 0) => { g.rotateX(ax); g.translate(x, y, z); parts.push(g.toNonIndexed()); };
  const cyl = (r, w, n = 18) => new THREE.CylinderGeometry(r, r, w, n).rotateZ(Math.PI / 2);
  const spokes = (x, n, w, r0, r1, off = 0, depth = t) => { for (let i = 0; i < n; i++) { const a = off + (i / n) * Math.PI * 2, r = (r0 + r1) / 2; put(new THREE.BoxGeometry(depth, r1 - r0, w), x, Math.cos(a) * r, Math.sin(a) * r, a); } };
  put(cyl(R * 0.82, t * 0.4, 20), 0); // brake disc behind the spokes
  for (const x of xs) {
    put(new THREE.TorusGeometry(R * 0.94, R * 0.06, 5, 26).rotateY(Math.PI / 2), x); // lip
    put(cyl(R * 0.18, t * 1.6, 12), x); // hub
    if (style === 1) spokes(x, 5, R * 0.2, R * 0.15, R * 0.92);
    else if (style === 2) spokes(x, 10, R * 0.08, R * 0.15, R * 0.92);
    else if (style === 3) { put(cyl(R * 0.62, t, 22), x); spokes(x, 6, R * 0.12, R * 0.6, R * 0.92); } // deep dish: flat centre, short spokes out to the lip
    else if (style === 4) { spokes(x, 12, R * 0.05, R * 0.15, R * 0.92, 0); spokes(x, 12, R * 0.05, R * 0.15, R * 0.92, Math.PI / 12 + 0.12, t * 0.8); put(new THREE.TorusGeometry(R * 0.55, R * 0.03, 4, 22).rotateY(Math.PI / 2), x); }
    else if (style === 5) { put(cyl(R * 0.9, t * 0.6, 26), x); spokes(x, 14, R * 0.04, R * 0.3, R * 0.88, 0.1, t * 2.2); }
    else if (style === 6) spokes(x, 3, R * 0.3, R * 0.15, R * 0.92, Math.PI / 6);
    else if (style === 7) { spokes(x, 6, R * 0.07, R * 0.15, R * 0.92, -0.09); spokes(x, 6, R * 0.07, R * 0.15, R * 0.92, 0.09); }
    else if (style === 8) { put(cyl(R * 0.88, t * 0.7, 24), x); put(new THREE.TorusGeometry(R * 0.6, R * 0.05, 4, 24).rotateY(Math.PI / 2), x); put(new THREE.TorusGeometry(R * 0.3, R * 0.06, 4, 18).rotateY(Math.PI / 2), x); } // steelie: a pressed disc
    else if (style === 9) { spokes(x, 20, R * 0.025, R * 0.2, R * 0.92, 0, t * 0.45); spokes(x, 20, R * 0.025, R * 0.2, R * 0.92, Math.PI / 20, t * 0.45); put(cyl(R * 0.28, t * 1.8, 8), x); } // wire wheel with a knock-off hub
    else if (style === 10) { spokes(x, 8, R * 0.12, R * 0.15, R * 0.8); put(new THREE.TorusGeometry(R * 0.86, R * 0.07, 5, 26).rotateY(Math.PI / 2), x); for (let i = 0; i < 16; i++) { const a = (i / 16) * Math.PI * 2; put(cyl(R * 0.035, t * 1.4, 6), x, Math.cos(a) * R * 0.86, Math.sin(a) * R * 0.86); } } // beadlock ring and bolts
    else if (style === 11) { spokes(x, 5, R * 0.16, R * 0.15, R * 0.92); spokes(x, 5, R * 0.05, R * 0.15, R * 0.92, Math.PI / 5, t * 0.7); } // star: five wide, five thin
  }
  const g = mergeGeometries(parts);
  if (F.axis === 'y') g.rotateZ(Math.PI / 2); else if (F.axis === 'z') g.rotateY(-Math.PI / 2);
  g.translate(F.c.x, F.c.y, F.c.z);
  return (rimGeos[key] = g);
}
function applyRims(v, P, m) {
  const st = m.rims || { s: 0, c: null }, mat = rimMat(st.c ?? null);
  for (const w of P.wheels) {
    const spin = w.userData.spin; if (!spin) continue;
    let old = spin.userData.modRim;
    if (old) { spin.remove(old); spin.userData.modRim = null; }
    const F = st.s ? fitRim(spin) : null;
    spin.traverse((c) => {
      if (!c.isMesh || !(c.material.name === 'rim' || c.userData.rim)) return;
      if (!c.userData.rimOrig) c.userData.rimOrig = c.material;
      c.userData.rim = true; c.material = st.c === null || st.c === undefined ? c.userData.rimOrig : mat; c.visible = !F;
    });
    if (F) { old = new THREE.Mesh(rimGeo(st.s, F), mat); old.castShadow = true; spin.add(old); spin.userData.modRim = old; }
  }
}

// ---------- spoilers: a few boxes on the boot lid, sized from the model's own rear deck ----------
const deckOf = new Map(); // ti -> { y, z, w } in the model root's space (the top of the last 45 cm of painted body)
function deck(v, root) {
  if (deckOf.has(v.ti)) return deckOf.get(v.ti);
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), mtx = new THREE.Matrix4(), p = new THREE.Vector3(), pts = [];
  let zMin = Infinity;
  root.traverse((o) => {
    if (!o.isMesh || o.userData.mn !== 'paint' || !o.geometry.attributes.position) return;
    const P = o.geometry.attributes.position; mtx.multiplyMatrices(inv, o.matrixWorld);
    for (let i = 0; i < P.count; i += 2) { p.fromBufferAttribute(P, i).applyMatrix4(mtx); pts.push(p.x, p.y, p.z); if (p.z < zMin) zMin = p.z; }
  });
  let y = -Infinity, w = 0;
  for (let i = 0; i < pts.length; i += 3) if (pts[i + 2] < zMin + 0.45) { if (pts[i + 1] > y) y = pts[i + 1]; w = Math.max(w, Math.abs(pts[i])); }
  const d = pts.length ? { y, z: zMin, w: w * 2 } : null;
  deckOf.set(v.ti, d);
  return d;
}
const spoilerGeos = new Map(), STRUT = new THREE.MeshStandardMaterial({ color: 0x121314, roughness: 0.5, metalness: 0.3 });
function spoilerGeo(ti, s, D) {
  const k = ti + ':' + s; if (spoilerGeos.has(k)) return spoilerGeos.get(k);
  const wing = [], strut = [], W = D.w * 0.88, z0 = D.z + 0.22;
  const B = (a, w, h, d, x, y, z, tilt = 0) => a.push(new THREE.BoxGeometry(w, h, d).rotateX(tilt).translate(x, y, z));
  if (s === 1) B(wing, W * 0.92, 0.035, 0.2, 0, D.y + 0.025, z0 - 0.08, -0.25); // lip on the boot edge
  else {
    const hgt = s === 2 ? 0.22 : 0.4, ch = s === 2 ? 0.3 : 0.38;
    B(wing, W, 0.035, ch, 0, D.y + hgt, z0, -0.12);
    for (const x of [-1, 1]) { B(strut, 0.035, hgt, 0.1, x * W * 0.3, D.y + hgt / 2, z0); B(wing, 0.025, 0.12, ch + 0.06, x * W / 2, D.y + hgt, z0); }
  }
  const g = { wing: mergeGeometries(wing), strut: strut.length ? mergeGeometries(strut) : null };
  g.wing.setAttribute('aCar', g.wing.attributes.position); // built in the car's own space (the paint shader's dirt and scrapes): the same attribute, no copy (a dent clones the geometry, which splits them)
  spoilerGeos.set(k, g);
  return g;
}
// the factory wing lives in the boot lid's trim mesh: a copy of its index without the triangles that stand above the rear deck
const noWing = new WeakMap(); // geometry -> the same geometry minus the wing
function factoryWing(v, root, D, show) {
  const trunk = v.mesh.userData.parts?.parts?.trunk; if (!trunk) return;
  root.updateMatrixWorld(true);
  const inv = root.matrixWorld.clone().invert(), mtx = new THREE.Matrix4(), a = new THREE.Vector3();
  trunk.traverse((m) => {
    if (!m.isMesh || m.userData.mn !== 'trim') return;
    if (!m.userData.stockGeo) m.userData.stockGeo = m.geometry;
    const g0 = m.userData.stockGeo;
    if (show) { m.geometry = g0; return; }
    let g = noWing.get(g0);
    if (!g) {
      const P = g0.attributes.position, I = g0.index, n = I ? I.count : P.count, keep = [];
      mtx.multiplyMatrices(inv, m.matrixWorld);
      for (let t = 0; t < n; t += 3) {
        let y = 0, z = 0;
        for (let k = 0; k < 3; k++) { a.fromBufferAttribute(P, I ? I.getX(t + k) : t + k).applyMatrix4(mtx); y += a.y / 3; z += a.z / 3; }
        if (!(y > D.y + 0.03 && z < D.z + 0.7)) for (let k = 0; k < 3; k++) keep.push(I ? I.getX(t + k) : t + k);
      }
      g = g0.clone(); g.setIndex(keep); noWing.set(g0, g);
    }
    m.geometry = g;
  });
}
function applySpoiler(v, root, s, paint) {
  const old = root.userData.spoiler; if (old) { root.remove(old); root.userData.spoiler = null; }
  if (!spoilerOk(v.T)) return;
  const D = deck(v, root); if (!D || !Number.isFinite(D.y)) return;
  if (FACTORY_WING.has(v.T.name)) factoryWing(v, root, D, !s);
  if (!s) return;
  const G = spoilerGeo(v.ti, s, D), g = new THREE.Group(), w = new THREE.Mesh(G.wing, paint); w.castShadow = true; g.add(w);
  if (G.strut) g.add(new THREE.Mesh(G.strut, STRUT));
  root.add(g); root.userData.spoiler = g;
}

// ---------- the one entry point ----------
export function applyMods(v) {
  if (!v || !v.mods || !v.mesh) return;
  const m = modsOf(v), P = v.mesh.userData.parts; if (!P) return;
  if (m.nitro && !v.T.nitroMul) v.T = { ...v.T, nitroMul: 2 }; // vehicles.js reads T.nitroMul
  else if (!m.nitro && v.T.nitroMul && TYPES[v.ti] && !TYPES[v.ti].nitroMul) v.T = TYPES[v.ti]; // (the stock tank back: the plain type again)
  const pt = m.paint || (m.paint = { c1: v.color, c2: null, f: 0 });
  const p1 = finishMat(pt.c1, pt.f || 0, pt.p), p2 = pt.c2 === null || pt.c2 === undefined ? null : finishMat(pt.c2, pt.f || 0, pt.p);
  const mil = !!v.T.mil, own = !mil || liveryCustom(v); // (military hardware: its factory livery until a custom one is bought)
  if (mil && own) { const r = v.mesh.userData.body.children[0]; if (r && !r.userData.carSpaced) { carSpace(r); r.userData.carSpaced = true; } } // (the car paint's grime and rain read each vertex's place: aCar)
  v.mesh.userData.body.traverse((o) => {
    if (!o.isMesh) return;
    const s = slot(o, v);
    if (s === 0) return;
    if (!o.userData.orig) o.userData.orig = o.material;
    if (mil && s !== 3) { o.material = own ? (s === 1 ? p1 : p2 || o.userData.orig) : o.userData.orig; return; }
    if (s === 1) o.material = p1;
    else if (s === 2) o.material = p2 || o.userData.orig;
    else if (s === 3) o.material = m.plate ? plateMat(m.plate, o.userData.orig) : o.userData.orig;
  });
  v.color = pt.c1; // after the slots are known (they may go by the old colour); writeVeh sends it, so other players see the primary
  // window tint (cracked / shattered glass keeps its damage look)
  if (P.glass && !P.cracked) { const g = m.tint ? tintMat(m.tint) : GLASS; P.glassMat = g; for (const x of P.glass) x.material = g; }
  if (P.model && !mil) applyRims(v, P, m);
  // suspension (Dain, 2026-12-14 evening: "the tires of cars when they get lower suspension just get smaller, fix that
  // but I don't want them to clip, I want it to look super nice"): the tyres keep their full size and stay on the road;
  // only the shell comes down (2.5 cm a level), so they tuck up into the arches like a real lowered car. How far it can
  // come down is measured per car: straight down onto the body over each tyre's top (across its width and a little
  // fore and aft), the gap between the tyre and the wing above it, less 1 cm of skin. The shell never drops further
  // than the tightest gap, so no tyre ever pokes through. (Before: the tyre's radius shrank by the whole drop.)
  const root = P.model && v.mesh.userData.body.children[0];
  if (root) {
    if (root.userData.baseY === undefined) root.userData.baseY = root.position.y;
    root.position.y = root.userData.baseY;
    for (const w of P.wheels) { // (tyres back to their own size: older code shrank them)
      const u = w.userData; if (!u.r) continue;
      if (u.yb === undefined) u.yb = u.y0 ?? w.position.y;
      u.spin?.traverse((c) => { if (c.isMesh && c.userData.sy0 !== undefined) { c.scale.y = c.userData.sy0; c.scale.z = c.userData.sz0; } });
      u.y0 = u.yb; w.position.y = u.y0 - (v.sy || 0);
    }
    const want = 0.025 * Math.max(0, Math.min(3, m.suspension || 0));
    const gap = archGap(v, P, root), drop = want > 0 ? Math.min(want, gap) : 0;
    P.gap = gap; // (carmodel.js animateWheels: a bump only pushes a tyre up into what's left of this gap)
    P.drop = drop; P.tuck = drop; root.position.y = root.userData.baseY - drop;
  }
  if (root) applySpoiler(v, root, m.spoiler | 0, p1);
  // neon: emissive strips under the sills plus one additive glow on the road (no real lights)
  if (v.mesh.userData.neon) { v.mesh.remove(v.mesh.userData.neon); v.mesh.userData.neon.traverse((o) => o.geometry && o.geometry.dispose()); v.mesh.userData.neon = null; }
  if (m.neon !== null && m.neon !== undefined && !v.exploded && !v.T.bike && !v.T.boat && !v.T.heli) {
    const { strip, pool } = neonMats(m.neon), L = v.T.len, Wd = v.T.wid, g = new THREE.Group();
    // the strips run between the axles, clear of the tyres (they used to pass through them)
    let z0 = -L * 0.35, z1 = L * 0.35;
    if (P.wheels.length) {
      v.mesh.updateMatrixWorld(true); const wp = new THREE.Vector3(), ws = new THREE.Vector3();
      for (const w of P.wheels) {
        const z = v.mesh.worldToLocal(w.getWorldPosition(wp)).z, r = 0.33 * w.getWorldScale(ws).y / (v.mesh.scale.y || 1) + 0.06;
        if (z < 0) z0 = Math.max(z0, z + r); else z1 = Math.min(z1, z - r);
      }
      if (z1 - z0 < 0.4) { const c = (z0 + z1) / 2; z0 = c - 0.2; z1 = c + 0.2; }
    }
    const s = new THREE.Mesh(mergeGeometries([-1, 1].map((k) => new THREE.BoxGeometry(0.04, 0.03, z1 - z0).translate(k * (Wd / 2 - 0.15), 0.16, (z0 + z1) / 2))), strip);
    const q = new THREE.Mesh(new THREE.PlaneGeometry(Wd + 1.4, L + 1.2).rotateX(-Math.PI / 2).translate(0, 0.05, 0), pool);
    q.renderOrder = 1; g.add(s, q); v.mesh.add(g); v.mesh.userData.neon = g;
  }
  applyDecals(v); // decals and custom images (decals.js: m.dec)
}

// ---------- horns (synthesized; stock one is fx's) ----------
const fall = (d) => Math.max(0, 1 - d / 140);
function osc(ac, out, type, f, t0, dur, vol, f2) {
  const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + t0;
  o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.015); g.gain.setValueAtTime(vol, t + dur * 0.8); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(out); o.start(t); o.stop(t + dur + 0.02);
}
export function horn(v, dist = 0, which) {
  const h = which ?? (v && v.mods && v.mods.horn) ?? 0;
  if (!h) { fx.soundHorn(dist, undefined, undefined, !!(v && (v.T.truck || v.T.bus || v.T.cabbed)), fx.hornPitch(v)); return; }
  const { ac, out } = fx.audio(); if (!ac) return;
  const k = 0.16 * fall(dist * 1.5); if (k <= 0.01) return;
  if (h === 1) { osc(ac, out, 'sawtooth', 147, 0, 0.7, k); osc(ac, out, 'sawtooth', 185, 0, 0.7, k * 0.8); osc(ac, out, 'square', 220, 0, 0.7, k * 0.4); }
  else if (h === 2) { osc(ac, out, 'square', 587, 0, 0.18, k * 0.7); osc(ac, out, 'square', 740, 0, 0.18, k * 0.6); osc(ac, out, 'square', 587, 0.22, 0.18, k * 0.7); osc(ac, out, 'square', 740, 0.22, 0.18, k * 0.6); }
  else if (h === 3) { osc(ac, out, 'triangle', 300, 0, 0.22, k * 1.4, 900); osc(ac, out, 'triangle', 900, 0.26, 0.3, k * 1.4, 260); }
  else if (h === 4) [523, 659, 784, 1046, 784].forEach((f, i) => osc(ac, out, 'square', f, i * 0.13, 0.12, k * 0.6));
  else if (h === 5) { osc(ac, out, 'sawtooth', 233, 0, 1.0, k * 1.1); osc(ac, out, 'sawtooth', 277, 0, 1.0, k); osc(ac, out, 'sawtooth', 349, 0, 1.0, k * 0.8); }
}
