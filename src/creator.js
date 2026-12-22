// Character creator (main menu "Character", and right after you make an account), GTA Online style: you stand in a
// police lineup, the camera turns around you and moves in for the face and hair, and a list on the left steps through
// everything the look array holds (src/people/looks.js). Saves the same look array the clothing store and the
// network use, so nothing else changes.
import * as THREE from 'three';
import { makeCharacter, animateCharacter, disposeCharacter, normLook } from './character.js';
import { BODIES, SKIN, HAIRC, CLOTH, TOPS, BOTTOMS, SHOES, HAIRS, HATS, GLASSES, BEARDS, MALE_FACES, FEMALE_FACES, randomLook, isFemale } from './people/looks.js';

const hex = (c) => '#' + c.toString(16).padStart(6, '0');
const NAME = {
  base: 'Average', heavy: 'Heavy', slim: 'Slim', female: 'Woman', muscle: 'Muscular', curvy: 'Curvy', fit: 'Athletic', dad: 'Dad bod',
  tee: 'T-shirt', tank: 'Tank top', polo: 'Polo', shirt_s: 'Short-sleeve shirt', shirt_l: 'Dress shirt & tie', hoodie: 'Hoodie', zip: 'Zip jacket',
  suit: 'Suit jacket', sweater: 'Sweater', flannel: 'Flannel', track: 'Track jacket', blouse: 'Blouse', varsity: 'Varsity jacket', coat: 'Long coat',
  hivis: 'Hi-vis vest', puffer: 'Puffer jacket', denim: 'Denim jacket', jersey: 'Sports jersey', scrubs: 'Scrubs', chore: 'Work jacket',
  graphic: 'Quad Cities tee', camo: 'Camo hunting jacket', cardigan: 'Cardigan', torn: 'Torn T-shirt',
  jeans: 'Jeans', slacks: 'Slacks', shorts: 'Shorts', cargo: 'Cargo pants', sweats: 'Sweatpants', skirt: 'Skirt', leggings: 'Leggings',
  sneaker: 'Sneakers', dress: 'Dress shoes', boot: 'Boots',
  short: 'Short', crew: 'Crew cut', buzz: 'Buzz cut', curly: 'Curly', afro: 'Afro', mohawk: 'Mohawk', balding: 'Bald patch', long: 'Long', bob: 'Bob',
  shoulder: 'Shoulder length', pony: 'Ponytail', bun: 'Bun', dreads: 'Dreadlocks', sidepart: 'Side part', slick: 'Slicked back', fade: 'Skin fade',
  pixie: 'Pixie cut', wavy: 'Long waves', braids: 'Braids', manbun: 'Man bun', flattop: 'Flat top', spiky: 'Spiky', cornrows: 'Cornrows', pompadour: 'Pompadour', mullet: 'Mullet',
  cap: 'Baseball cap', beanie: 'Beanie', hard: 'Hard hat', trucker: 'Seed cap', cowboy: 'Cowboy hat', bucket: 'Bucket hat',
  full: 'Full beard', goatee: 'Goatee', mustache: 'Mustache', chinstrap: 'Chin strap', boxed: 'Short beard', shades: 'Sunglasses', clear: 'Glasses',
};
const SKIN_N = ['Porcelain', 'Fair', 'Light', 'Tan', 'Olive', 'Brown', 'Dark brown', 'Deep'];
const HAIRC_N = ['Black', 'Dark brown', 'Brown', 'Chestnut', 'Auburn', 'Golden blonde', 'Blonde', 'Grey', 'White', 'Red', 'Pink', 'Blue', 'Salt and pepper'];
const CLOTH_N = ['White', 'Black', 'Charcoal', 'Grey', 'Navy', 'Blue', 'Sky blue', 'Red', 'Maroon', 'Green', 'Olive', 'Khaki', 'Tan', 'Brown', 'Gold',
  'Orange', 'Pink', 'Purple', 'Teal', 'Denim', 'Cream', 'Slate', 'Silver', 'Magenta'];
// what the store sells (no uniforms or mascot suits)
const TOP_OK = ['tee', 'tank', 'polo', 'shirt_s', 'shirt_l', 'hoodie', 'zip', 'suit', 'sweater', 'flannel', 'track', 'blouse', 'varsity', 'coat', 'hivis',
  'puffer', 'denim', 'jersey', 'scrubs', 'chore', 'graphic', 'camo', 'cardigan', 'torn'].map((n) => TOPS.indexOf(n));
const BOT_OK = ['jeans', 'slacks', 'shorts', 'cargo', 'sweats', 'skirt', 'leggings', 'scrubs'].map((n) => BOTTOMS.indexOf(n));
const HAT_OK = [0, ...['cap', 'beanie', 'hard', 'trucker', 'cowboy', 'bucket'].map((n) => HATS.indexOf(n))];
const range = (n) => [...Array(n).keys()];
// rows: [label, look index, allowed values, value name, camera shot, colour swatch?]
const faces = (L) => (isFemale(L) ? FEMALE_FACES : MALE_FACES);
const FACE_N = { 0: 'Face 1', 1: 'Face 2', 2: 'Face 3', 3: 'Face 4', 4: 'Face 5', 5: 'Face 6', 10: 'Young', 12: 'Older', 6: 'Face 1', 7: 'Face 2', 8: 'Face 3', 9: 'Face 4', 11: 'Young', 13: 'Older' };
const ROWS = [
  { cat: 'Heritage' },
  { label: 'Body', k: 1, vals: () => [0, 2, 4, 7, 1, 3, 6, 5], name: (v) => NAME[BODIES[v]], shot: 'body' },
  { label: 'Face', k: 2, vals: faces, name: (v) => FACE_N[v] || 'Face', shot: 'face' },
  { label: 'Skin tone', k: 3, vals: () => range(SKIN.length), name: (v) => SKIN_N[v], sw: (v) => SKIN[v], shot: 'face' },
  { cat: 'Hair' },
  { label: 'Hair', k: 4, vals: () => range(HAIRS.length), name: (v) => (v ? NAME[HAIRS[v]] || HAIRS[v] : 'Bald'), shot: 'face' },
  { label: 'Hair colour', k: 5, vals: () => range(HAIRC.length), name: (v) => HAIRC_N[v], sw: (v) => HAIRC[v], shot: 'face' },
  { label: 'Facial hair', k: 16, vals: () => range(BEARDS.length), name: (v) => (v ? NAME[BEARDS[v]] : 'None'), shot: 'face' },
  { cat: 'Clothes' },
  { label: 'Top', k: 6, vals: () => TOP_OK, name: (v) => NAME[TOPS[v]] || TOPS[v], shot: 'top' },
  { label: 'Top colour', k: 7, vals: () => range(CLOTH.length), name: (v) => CLOTH_N[v], sw: (v) => CLOTH[v], shot: 'top' },
  { label: 'Second colour', k: 8, vals: () => range(CLOTH.length), name: (v) => CLOTH_N[v], sw: (v) => CLOTH[v], shot: 'top' },
  { label: 'Legs', k: 9, vals: () => BOT_OK, name: (v) => NAME[BOTTOMS[v]] || BOTTOMS[v], shot: 'legs' },
  { label: 'Legs colour', k: 10, vals: () => range(CLOTH.length), name: (v) => CLOTH_N[v], sw: (v) => CLOTH[v], shot: 'legs' },
  { label: 'Shoes', k: 11, vals: () => range(SHOES.length), name: (v) => NAME[SHOES[v]], shot: 'feet' },
  { label: 'Shoe colour', k: 12, vals: () => range(CLOTH.length), name: (v) => CLOTH_N[v], sw: (v) => CLOTH[v], shot: 'feet' },
  { cat: 'Extras' },
  { label: 'Hat', k: 13, vals: () => HAT_OK, name: (v) => (v ? NAME[HATS[v]] : 'None'), shot: 'face' },
  { label: 'Hat colour', k: 14, vals: () => range(CLOTH.length), name: (v) => CLOTH_N[v], sw: (v) => CLOTH[v], shot: 'face' },
  { label: 'Glasses', k: 15, vals: () => range(GLASSES.length), name: (v) => (v ? NAME[GLASSES[v]] : 'None'), shot: 'face' },
  { label: 'Tattoos', k: 17, vals: () => [0, 1], name: (v) => (v ? 'Arm sleeves' : 'None'), shot: 'top' },
];
// camera framings: [height of the look point, distance, height of the camera]
const SHOTS = { body: [0.95, 3.8, 1.2], face: [1.56, 1.45, 1.6], top: [1.3, 2.1, 1.4], legs: [0.65, 2.2, 0.85], feet: [0.25, 1.7, 0.55] };

// the lineup wall: a painted canvas (height lines in feet, the plaque), drawn once
function lineupTexture() {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 640; // 10.24 x 3.2 m
  const g = c.getContext('2d');
  const grd = g.createLinearGradient(0, 0, 0, 640); grd.addColorStop(0, '#5d6c78'); grd.addColorStop(1, '#3c4852'); g.fillStyle = grd; g.fillRect(0, 0, 2048, 640);
  const ppm = 640 / 3.2; // pixels per metre; the wall is 3.2 m tall
  g.strokeStyle = 'rgba(235,240,245,.75)'; g.fillStyle = 'rgba(235,240,245,.85)'; g.font = '600 26px "Barlow Condensed", Arial Narrow, sans-serif';
  for (let inch = 36; inch <= 96; inch += 2) { // a full line every 6 inches, short ticks between
    const y = 640 - inch * 0.0254 * ppm, major = inch % 6 === 0;
    g.lineWidth = major ? 2.5 : 1.5; g.beginPath(); g.moveTo(major ? 0 : 640, y); g.lineTo(major ? 2048 : 680, y); g.stroke();
    if (!major) { g.beginPath(); g.moveTo(1368, y); g.lineTo(1408, y); g.stroke(); }
    if (major) { const t = `${Math.floor(inch / 12)}'${inch % 12 ? inch % 12 + '"' : ''}`; g.fillText(t, 600, y - 6); g.fillText(t, 1410, y - 6); }
  }
  g.fillStyle = 'rgba(0,0,0,.55)'; g.fillRect(864, 28, 320, 52);
  g.fillStyle = '#e9eef2'; g.font = '600 30px "Barlow Condensed", Arial Narrow, sans-serif'; g.textAlign = 'center'; g.fillText('QUAD CITIES BOOKING', 1024, 64);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}

// ctx: { scene, camera, root (the creator's DOM panel), sound(name), still }
export function createCreator(ctx) {
  const { scene, camera, root } = ctx;
  const C = { active: false, at: new THREE.Vector3(), yaw: 0, spin: 0, row: 1, L: null, ch: null, set: null, shot: SHOTS.body, cam: null };
  let stage = null;
  function buildStage() {
    stage = new THREE.Group();
    const wall = new THREE.Mesh(new THREE.PlaneGeometry(10.24, 3.2), new THREE.MeshBasicMaterial({ map: lineupTexture(), fog: false }));
    wall.position.set(0, 1.6, -0.9); stage.add(wall);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 3), new THREE.MeshBasicMaterial({ color: 0x2b3238, fog: false }));
    floor.rotation.x = -Math.PI / 2; floor.position.set(0, 0, 0.6); stage.add(floor);
    scene.add(stage);
  }
  // the list: categories, then rows of  Label   ‹ value ›
  const list = root.querySelector('.ccList'), title = root.querySelector('.ccTitle');
  function render() {
    list.replaceChildren();
    ROWS.forEach((r, i) => {
      if (r.cat) { const h = document.createElement('li'); h.className = 'ccCat'; h.textContent = r.cat; list.append(h); return; }
      const li = document.createElement('li'); li.className = 'ccRow' + (i === C.row ? ' on' : ''); li.dataset.i = i;
      const v = C.L[r.k], b = document.createElement('b'); b.textContent = r.label;
      const val = document.createElement('span'); val.className = 'ccVal';
      const prev = document.createElement('button'); prev.type = 'button'; prev.textContent = '‹'; prev.setAttribute('aria-label', 'Previous ' + r.label); prev.dataset.d = -1;
      const next = document.createElement('button'); next.type = 'button'; next.textContent = '›'; next.setAttribute('aria-label', 'Next ' + r.label); next.dataset.d = 1;
      const em = document.createElement('em'); em.textContent = r.name(v) ?? '';
      if (r.sw) { const s = document.createElement('i'); s.className = 'ccSw'; s.style.background = hex(r.sw(v)); em.prepend(s); }
      const vals = r.vals(C.L), n = document.createElement('small'); n.textContent = `${Math.max(0, vals.indexOf(v)) + 1} / ${vals.length}`;
      val.append(prev, em, next); li.append(b, val, n); list.append(li);
    });
    list.querySelector('.ccRow.on')?.scrollIntoView({ block: 'nearest' });
  }
  function rebuild() {
    const pos = C.ch ? C.ch.g.rotation.y : C.yaw;
    if (C.ch) { scene.remove(C.ch.g); disposeCharacter(C.ch); }
    C.ch = makeCharacter(C.L, { now: 1 }); C.ch.g.position.copy(C.at); C.ch.g.rotation.y = pos; scene.add(C.ch.g);
  }
  function change(i, d) {
    const r = ROWS[i]; if (!r || r.cat) return;
    const vals = r.vals(C.L), cur = Math.max(0, vals.indexOf(C.L[r.k]));
    C.L[r.k] = vals[(cur + d + vals.length) % vals.length];
    if (r.k === 1 && !faces(C.L).includes(C.L[2])) C.L[2] = faces(C.L)[0]; // a woman's or a man's face to match the body
    if (r.k === 1 && !isFemale(C.L) && C.L[9] === BOTTOMS.indexOf('skirt')) C.L[9] = BOTTOMS.indexOf('jeans');
    ctx.sound('click'); rebuild(); render();
  }
  function select(i) {
    if (i === C.row || !ROWS[i] || ROWS[i].cat) return;
    C.row = i; C.shot = SHOTS[ROWS[i].shot] || SHOTS.body; ctx.sound('click');
    for (const li of list.querySelectorAll('.ccRow')) li.classList.toggle('on', +li.dataset.i === i);
    list.querySelector('.ccRow.on')?.scrollIntoView({ block: 'nearest' });
  }
  const step = (d) => { let i = C.row; do { i = (i + d + ROWS.length) % ROWS.length; } while (ROWS[i].cat); select(i); };
  list.addEventListener('click', (e) => {
    const li = e.target.closest('.ccRow'); if (!li) return;
    const i = +li.dataset.i, b = e.target.closest('button');
    select(i); if (b) change(i, +b.dataset.d);
  });
  list.addEventListener('mouseover', (e) => { const li = e.target.closest('.ccRow'); if (li && matchMedia('(hover: hover)').matches) select(+li.dataset.i); });
  // drag (or swipe) on the stage turns you around
  let drag = null;
  addEventListener('pointerdown', (e) => { if (C.active && !e.target.closest('#creator .ccPanel, #creator .ccBar')) drag = e.clientX; });
  addEventListener('pointermove', (e) => { if (drag !== null && C.active) { C.spin = 0; C.ch.g.rotation.y += (e.clientX - drag) * 0.012; drag = e.clientX; } });
  addEventListener('pointerup', () => { drag = null; });
  function onKey(e) {
    if (!C.active) return;
    const k = e.key;
    if (k === 'ArrowUp' || k === 'ArrowDown') { e.preventDefault(); step(k === 'ArrowDown' ? 1 : -1); }
    else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); change(C.row, k === 'ArrowRight' ? 1 : -1); }
    else if (k === 'q' || k === 'Q' || k === 'e' || k === 'E') { C.ch.g.rotation.y += k.toLowerCase() === 'q' ? -0.4 : 0.4; C.spin = 0; }
    else if (k === 'Enter') { e.preventDefault(); finish(true); }
    else if (k === 'Escape') { e.preventDefault(); finish(false); }
    else if (k === 'x' || k === 'X') randomise();
    e.stopImmediatePropagation();
  }
  addEventListener('keydown', onKey, true);
  function randomise() { const keep = isFemale(C.L); C.L = randomLook(Math.random, { female: keep }); C.L[18] = 0; ctx.sound('confirm'); rebuild(); render(); }
  root.querySelector('.ccRandom').addEventListener('click', randomise);
  root.querySelector('.ccSave').addEventListener('click', () => finish(true));
  root.querySelector('.ccCancel').addEventListener('click', () => finish(false));
  function finish(save) {
    if (!C.active) return;
    C.active = false; root.hidden = true;
    scene.remove(C.ch.g); disposeCharacter(C.ch); C.ch = null; stage.visible = false;
    ctx.sound(save ? 'confirm' : 'back');
    const r = C.done; C.done = null; r(save ? C.L.slice() : null);
  }
  // open(look, {x, z}, heading): resolves with the new look, or null if you backed out
  C.open = (look, where, titleText = 'Character') => {
    if (C.active) return Promise.resolve(null);
    if (!stage) buildStage();
    C.L = normLook(look).slice(); C.L[18] = 0; // no masks in the lineup
    C.at.set(where.x, 400, where.z); stage.position.copy(C.at); stage.visible = true;
    const sd = ctx.sunDir(); C.face = Math.atan2(sd.x, sd.z); stage.rotation.y = C.face; // the camera stands on the sunny side
    C.row = 1; C.shot = SHOTS.body; C.spin = 0.35; C.cam = null; C.yaw = C.face;
    title.textContent = titleText;
    rebuild(); render();
    root.hidden = false; C.active = true;
    return new Promise((res) => { C.done = res; });
  };
  // per frame while open: idle pose, slow turntable, the camera eases between framings
  const _p = new THREE.Vector3(), _l = new THREE.Vector3();
  C.update = (dt) => {
    if (!C.active) return false;
    if (!ctx.still) C.ch.g.rotation.y += C.spin * dt;
    animateCharacter(C.ch, dt, { speed: 0, weapon: 'none' });
    const [ly, dist, cy] = C.shot; // (the menu camera's view offset already puts you right of the list)
    const fx = Math.sin(C.face), fz = Math.cos(C.face);
    _p.set(C.at.x + fx * dist, C.at.y + cy, C.at.z + fz * dist); _l.set(C.at.x, C.at.y + ly, C.at.z);
    if (!C.cam) C.cam = { p: _p.clone(), l: _l.clone() };
    const k = ctx.still ? 1 : 1 - Math.exp(-dt * 5);
    C.cam.p.lerp(_p, k); C.cam.l.lerp(_l, k);
    camera.position.copy(C.cam.p); camera.lookAt(C.cam.l);
    if (Math.abs(camera.fov - 40) > 0.01) { camera.fov = 40; camera.updateProjectionMatrix(); }
    return true;
  };
  return C;
}
