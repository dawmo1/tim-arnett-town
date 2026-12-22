// Instasnap (Dain, 2026-12-18: "an instagram app where people can post to a feed with an in game camera and do a
// selfie or a photo of whatever they are looking at and post captions ... like comment and follow"). Online only.
// - The camera: the phone app's New post closes the phone and puts the game into camera mode (the HUD goes, a square
//   viewfinder): the view from your eyes, or F for a selfie (the camera out in front, you facing it, the mouse swings
//   it round). Click / Enter takes it: the frame just drawn is cropped square, 360 px, JPEG (about 15-30 KB), then a
//   caption and Post. Esc backs out.
// - Data (top level, rules from tools/rules-snap.mjs): snaps/{id} = { u, n, c caption, t } with the picture apart in
//   snapImg/{id} (a feed lists posts, then loads only the pictures it shows), snapLk/{id}/{uid} = true,
//   snapCm/{id}/{cid} = { u, n, m, t }, follows/{me}/{them} + followers/{them}/{me} = true (written together).
//   Stamps rl/{uid}/sn (a post, 2 minutes apart) and sc (a comment, 3 s).
// - Reports (review ACT-07): snapRep/{post}/{key} = { p poster, r reason, n your name, c? comment id, m? its text, t }
//   (key = your uid, or uid-commentId for a comment), stamp sr (10 s). Only admins read them (console: snaps). Blocking a
//   player hides their posts and comments here (src/blocks.js). Posts over 7 days old may be deleted by
//   anyone (the app tidies a few when it loads the feed), the poster deletes their own, admins any.
// - Reads are one-off gets (no live listeners): the feed is fetched when the app opens or you refresh.
import { net, fbDb } from './net.js';
import { censor } from './chatfilter.js';
import { STORY } from './story/mode.js';

export const FRAME = 0.78; // the viewfinder's share of the screen's short side (style.css #snapCam .snapFrame)
export const POST_GAP = 120000, CAP = 150, KEEP = 7 * 86400000, SIZE = 360, QUALITY = 0.62;
let ctx = null;
export function initSnap(c) { ctx = c; setInterval(() => { if (cam && !ctx.playing?.()) stopCamera(); }, 1000); } // (left the game with the camera up: no viewfinder over the menu)
export const online = () => !STORY && !!fbDb() && !!net.uid;
const TS = () => fbDb()?.M.serverTimestamp();
const myName = () => String(ctx?.name?.() || 'Player').slice(0, 24) || 'Player';

// ---------- the camera ----------
// cam: null, or { selfie, yaw, pitch, shot: null | dataURL, want: true while waiting for the next frame, el }
let cam = null;
export const cameraOn = () => !!cam;
export const selfie = () => !!cam?.selfie;
export function startCamera() {
  if (!online()) return 'Instasnap only works online';
  const me = ctx.me();
  if (me.dead) return 'Not right now';
  if (me.veh) return 'Get out of the vehicle to take a photo';
  ctx.closePhone?.();
  cam = { selfie: false, yaw: me.h, pitch: 0, shot: null, want: false, el: overlay() };
  ctx.setCam?.(cam.yaw, 0.02);
  ctx.hud?.(false); ctx.phoneProp?.(true);
  draw();
  return '';
}
export function stopCamera() {
  if (!cam) return;
  cam.el.remove(); cam = null;
  ctx.hud?.(true); ctx.phoneProp?.(false);
}
// the camera's place each frame (main.js updateCamera); false = not ours
export function camera(c3, dt, yaw, pitch) {
  if (!cam) return false;
  const me = ctx.me();
  if (me.dead || me.veh || !ctx.playing?.()) { stopCamera(); return false; }
  const head = { x: me.x, y: me.y + (me.crouch ? 1.05 : 1.62), z: me.z };
  if (cam.selfie) {
    // the camera at arm's length in front, the player turned to face it; the mouse swings it round and up / down
    const d = 1.15, p = Math.max(-0.5, Math.min(0.7, pitch));
    c3.position.set(head.x + Math.sin(yaw) * Math.cos(p) * d, head.y + 0.1 + Math.sin(p) * d, head.z + Math.cos(yaw) * Math.cos(p) * d);
    c3.lookAt(head.x, head.y - 0.05, head.z);
    ctx.face?.(yaw); // (me.h = yaw: facing the lens)
  } else {
    // from the eyes: a touch in front of the face so the head isn't in the shot
    const p = Math.max(-1.2, Math.min(1.2, pitch)), fx = Math.sin(yaw) * Math.cos(p), fy = -Math.sin(p), fz = Math.cos(yaw) * Math.cos(p);
    c3.position.set(head.x + Math.sin(yaw) * 0.32, head.y + 0.05, head.z + Math.cos(yaw) * 0.32);
    c3.lookAt(c3.position.x + fx, c3.position.y + fy, c3.position.z + fz);
    ctx.face?.(yaw); // (the body turns with the look)
  }
  if (c3.fov !== 62) { c3.fov = 62; c3.updateProjectionMatrix(); }
  void dt;
  return true;
}
// keys while the camera's up (main.js keydown); true = handled
export function key(e) {
  if (!cam) return false;
  if (cam.shot) { // the caption box: its own keys
    if (e.key === 'Escape') { e.preventDefault(); retake(); }
    return true;
  }
  if (e.key === 'Escape' || e.key === 'Backspace') { e.preventDefault(); stopCamera(); ctx.reopen?.(); return true; }
  if (e.repeat) return true;
  if (e.code === 'KeyF') { cam.selfie = !cam.selfie; ctx.setCam?.(ctx.me().h, cam.selfie ? 0.05 : 0.02); draw(); return true; }
  if (e.key === 'Enter' || e.code === 'Space') { e.preventDefault(); snapNow(); return true; }
  return true; // (nothing else: no walking off, no wheel, no phone)
}
export function click() { if (!cam || cam.shot) return false; snapNow(); return true; }
function snapNow() { if (cam && !cam.shot) { cam.want = true; ctx.sound?.('Latch'); } }
// right after the frame is drawn (main.js frame): grab it while the canvas still holds it
export const wantShot = () => !!cam && cam.want;
export function capture(canvas) {
  if (!cam || !cam.want) return;
  cam.want = false;
  try {
    const w = canvas.width, h = canvas.height, s = Math.round(Math.min(w, h) * FRAME); // (what the viewfinder shows)
    const c = document.createElement('canvas'); c.width = c.height = SIZE;
    const g = c.getContext('2d');
    g.drawImage(canvas, (w - s) / 2, (h - s) / 2, s, s, 0, 0, SIZE, SIZE);
    let url = c.toDataURL('image/jpeg', QUALITY);
    if (url.length > 68000) url = c.toDataURL('image/jpeg', 0.45); // (a busy scene: smaller)
    cam.shot = url;
  } catch (e) { console.warn('snap capture', e); ctx.feed?.("The photo didn't come out. Try again"); return; }
  flash(); draw();
}
function retake() { if (!cam) return; cam.shot = null; draw(); }

// the viewfinder / caption overlay
function overlay() {
  const el = document.createElement('div'); el.id = 'snapCam';
  document.body.appendChild(el);
  el.addEventListener('mousedown', (e) => { if (e.target.closest('button, textarea, input')) e.stopPropagation(); });
  return el;
}
function flash() { const f = document.createElement('div'); f.className = 'snapFlash'; cam?.el.appendChild(f); setTimeout(() => f.remove(), 500); }
let posting = false;
function draw() {
  if (!cam) return;
  const el = cam.el;
  if (!cam.shot) {
    el.className = 'shooting';
    el.innerHTML = `<div class="snapFrame"><i></i><i></i><i></i><i></i></div>
      <div class="snapTop"><b>Instasnap</b><span>${cam.selfie ? 'Selfie' : 'Camera'}</span></div>
      <div class="snapBar"><span><kbd>F</kbd> ${cam.selfie ? 'Camera' : 'Selfie'}</span><button class="snapShutter" aria-label="Take the photo"></button><span><kbd>Esc</kbd> Cancel</span></div>`;
    el.querySelector('.snapShutter').onclick = (e) => { e.stopPropagation(); snapNow(); };
    return;
  }
  el.className = 'composing';
  el.innerHTML = `<div class="snapCard"><div class="snapHead"><b>New post</b></div><img alt="Your photo"><textarea maxlength="${CAP}" placeholder="Write a caption..."></textarea>
    <div class="snapCount"></div><div class="snapBtns"><button class="snapRetake">Retake</button><button class="snapPost">Share</button></div><p class="snapMsg"></p></div>`;
  el.querySelector('img').src = cam.shot;
  const ta = el.querySelector('textarea'), cnt = el.querySelector('.snapCount'), msg = el.querySelector('.snapMsg');
  const upd = () => { cnt.textContent = `${ta.value.length} / ${CAP}`; }; upd();
  ta.addEventListener('input', upd);
  ta.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Escape') retake(); if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); share(); } });
  el.querySelector('.snapRetake').onclick = retake;
  el.querySelector('.snapPost').onclick = share;
  ctx.release?.(); document.exitPointerLock?.();
  setTimeout(() => ta.focus(), 30);
  async function share() {
    if (posting || !cam) return;
    posting = true; msg.textContent = 'Sharing...';
    const why = await post(cam.shot, ta.value).finally(() => { posting = false; });
    if (why) { msg.textContent = why; return; }
    stopCamera();
    ctx.feed?.('Posted to Instasnap');
    ctx.openApp?.('me');
  }
}

// ---------- the data ----------
const d = () => fbDb();
const get = async (path) => { const x = d(); if (!x) return null; return (await x.M.get(x.M.ref(x.db, path))).val(); };
const up = (o) => { const x = d(); return x.M.update(x.M.ref(x.db), o); };
const denied = (e) => /permission/i.test(String(e?.code || e?.message || ''));
const lastPost = () => { try { return +localStorage.getItem('tat-snap-last') || 0; } catch { return 0; } };
export function postWait() { return Math.max(0, lastPost() + POST_GAP - Date.now()); }
export async function post(img, caption) {
  if (!online()) return 'Instasnap only works online';
  const w = postWait(); if (w > 0) return `You can post again in ${Math.ceil(w / 1000)} s`;
  if (typeof img !== 'string' || !img.startsWith('data:image/jpeg;base64,')) return 'No photo';
  const c = censor(String(caption || '').replace(/\s+/g, ' ').trim()).slice(0, CAP);
  const x = d(), id = x.M.push(x.M.ref(x.db, 'snaps')).key;
  try {
    await up({ [`snapImg/${id}`]: img, [`snaps/${id}`]: { u: net.uid, n: myName(), c, t: TS() }, [`rl/${net.uid}/sn`]: { t: TS(), i: id } });
  } catch (e) { console.warn('snap post', e); return denied(e) ? "Couldn't post that (Instasnap may be closed right now, or you posted a moment ago)" : "Couldn't reach Instasnap. Try again"; }
  try { localStorage.setItem('tat-snap-last', String(Date.now())); } catch { /* full */ }
  cache.feed = null;
  import('./dailies.js').then((m) => m.mark('snap')).catch(() => {}); // (a daily objective)
  return '';
}
// a list of posts, newest first: { id, u, n, c, t }
const cache = { feed: null, imgs: new Map(), likes: new Map() };
const list = (o) => Object.entries(o || {}).filter(([, p]) => p && typeof p === 'object' && typeof p.u === 'string').map(([id, p]) => ({ id, u: p.u, n: String(p.n || 'Player'), c: String(p.c || ''), t: +p.t || 0 })).sort((a, b) => b.t - a.t);
export async function feed(force = false) {
  if (!online()) return [];
  if (!force && cache.feed && Date.now() - cache.feed.at < 30000) return cache.feed.list;
  const x = d();
  const o = (await x.M.get(x.M.query(x.M.ref(x.db, 'snaps'), x.M.orderByKey(), x.M.limitToLast(30)))).val();
  const l = list(o);
  cache.feed = { at: Date.now(), list: l };
  tidy(l);
  return l;
}
export async function byUser(uid, n = 30) {
  if (!online() || !uid) return [];
  const x = d();
  return list((await x.M.get(x.M.query(x.M.ref(x.db, 'snaps'), x.M.orderByChild('u'), x.M.equalTo(uid), x.M.limitToLast(n)))).val());
}
export async function following() {
  if (!online()) return [];
  const f = Object.keys((await get(`follows/${net.uid}`)) || {}).slice(0, 25);
  const all = (await Promise.all(f.map((u) => byUser(u, 8).catch(() => [])))).flat();
  return all.sort((a, b) => b.t - a.t).slice(0, 40);
}
export async function image(id) {
  if (cache.imgs.has(id)) return cache.imgs.get(id);
  const p = get(`snapImg/${id}`).then((v) => (typeof v === 'string' && v.startsWith('data:image/') ? v : null)).catch(() => null);
  cache.imgs.set(id, p);
  if (cache.imgs.size > 80) cache.imgs.delete(cache.imgs.keys().next().value);
  return p;
}
export async function likes(id, force = false) {
  if (!force && cache.likes.has(id)) return cache.likes.get(id);
  const o = (await get(`snapLk/${id}`).catch(() => null)) || {};
  const r = { n: Object.keys(o).length, mine: !!o[net.uid] };
  cache.likes.set(id, r);
  return r;
}
export async function like(id, on) {
  if (!online()) return 'Offline';
  try { await up({ [`snapLk/${id}/${net.uid}`]: on ? true : null }); } catch (e) { return denied(e) ? 'That post is gone' : 'Try again'; }
  const r = cache.likes.get(id) || { n: 0, mine: false };
  if (r.mine !== on) cache.likes.set(id, { n: Math.max(0, r.n + (on ? 1 : -1)), mine: on });
  return '';
}
export async function comments(id) {
  const o = (await get(`snapCm/${id}`).catch(() => null)) || {};
  return Object.entries(o).filter(([, c]) => c && typeof c === 'object').map(([cid, c]) => ({ cid, u: String(c.u || ''), n: String(c.n || 'Player'), m: String(c.m || ''), t: +c.t || 0 })).sort((a, b) => a.t - b.t);
}
let lastCm = 0;
export async function comment(id, text) {
  if (!online()) return 'Offline';
  const m = censor(String(text || '').replace(/\s+/g, ' ').trim()).slice(0, CAP);
  if (!m) return 'Write something first';
  if (Date.now() - lastCm < 3200) return 'One moment...';
  const x = d(), cid = x.M.push(x.M.ref(x.db, `snapCm/${id}`)).key;
  try { await up({ [`snapCm/${id}/${cid}`]: { u: net.uid, n: myName(), m, t: TS() }, [`rl/${net.uid}/sc`]: { t: TS(), i: `${id}/${cid}` } }); }
  catch (e) { return denied(e) ? "Couldn't comment (the post may be gone)" : 'Try again'; }
  lastCm = Date.now();
  return '';
}
export async function delComment(id, cid) { try { await up({ [`snapCm/${id}/${cid}`]: null }); return ''; } catch { return "Couldn't delete it"; } }
export async function remove(id) {
  try { await up({ [`snaps/${id}`]: null, [`snapImg/${id}`]: null, [`snapLk/${id}`]: null, [`snapCm/${id}`]: null }); }
  catch (e) { return denied(e) ? "That isn't yours to delete" : 'Try again'; }
  if (isAdmin()) up({ [`snapRep/${id}`]: null }).catch(() => {}); // (its reports go too; apart, so old rules can't block the delete)
  if (cache.feed) cache.feed.list = cache.feed.list.filter((p) => p.id !== id);
  return '';
}
// posts over a week old go (anyone may; a couple at a time from whoever loads the feed). The feed only holds the
// newest 30, so old ones are looked for by key from the start of the list.
let tidied = 0;
async function tidy() {
  if (Date.now() - tidied < 600000) return; tidied = Date.now();
  try {
    const x = d();
    const o = (await x.M.get(x.M.query(x.M.ref(x.db, 'snaps'), x.M.orderByKey(), x.M.limitToFirst(3)))).val();
    for (const p of list(o)) if (p.t && net.now() - p.t > KEEP + 60000) await remove(p.id).catch(() => {});
  } catch { /* fine */ }
}
// follows
export async function profile(uid) {
  const [fr, fg] = await Promise.all([get(`followers/${uid}`).catch(() => null), get(`follows/${uid}`).catch(() => null)]);
  return { followers: Object.keys(fr || {}).length, following: Object.keys(fg || {}).length, me: !!(fr || {})[net.uid] };
}
export async function follow(uid, on) {
  if (!online() || !uid || uid === net.uid) return '';
  try { await up({ [`follows/${net.uid}/${uid}`]: on ? true : null, [`followers/${uid}/${net.uid}`]: on ? true : null }); return ''; }
  catch (e) { return denied(e) ? 'Instasnap is closed right now' : 'Try again'; }
}
export const myUid = () => net.uid;
export const isAdmin = () => !!net.admins?.[net.uid];

// ---------- reports (review ACT-07) ----------
export const REASONS = ['Offensive or hateful', 'Sexual content', 'Harassment', 'Personal info', 'Spam', 'Something else'];
const reported = new Set(); // (post or post/comment, this session: the button says Reported)
export const wasReported = (id, cid) => reported.has(cid ? `${id}/${cid}` : id);
let lastRep = 0;
export async function report(p, reason, cm = null) {
  if (!online()) return 'Offline';
  if (!p?.id || !p.u) return 'Nothing to report';
  if (p.u === net.uid && !cm) return "That's your own post";
  if (Date.now() - lastRep < 10500) return 'One moment...';
  const r = String(reason || '').slice(0, 40) || 'Something else';
  const key = cm ? `${net.uid}-${cm.cid}` : net.uid;
  const rec = { p: p.u, r, n: myName(), t: TS(), ...(cm ? { c: cm.cid, m: String(cm.m || '').slice(0, CAP) } : {}) };
  try { await up({ [`snapRep/${p.id}/${key}`]: rec, [`rl/${net.uid}/sr`]: { t: TS(), i: p.id } }); }
  catch (e) {
    if (denied(e) && reported.has(cm ? `${p.id}/${cm.cid}` : p.id)) return "You've already reported that";
    return denied(e) ? "Couldn't send the report (reports may be closed right now, or you already reported it)" : 'Try again';
  }
  lastRep = Date.now(); reported.add(cm ? `${p.id}/${cm.cid}` : p.id);
  return '';
}
// admin console: reported posts, newest report first: [{ id, post: { u, n, c, t } | null, reps: [{ k, u, n, r, c?, m?, t }] }]
export async function reports(n = 30) {
  const o = (await get('snapRep')) || {}, out = [];
  for (const [id, rs] of Object.entries(o)) {
    if (!rs || typeof rs !== 'object') continue;
    const reps = Object.entries(rs).filter(([, r]) => r && typeof r === 'object').map(([k, r]) => ({ k, u: k.split('-')[0], n: String(r.n || '?'), r: String(r.r || ''), c: r.c ? String(r.c) : '', m: r.m ? String(r.m) : '', p: String(r.p || ''), t: +r.t || 0 })).sort((a, b) => b.t - a.t);
    if (reps.length) out.push({ id, reps, t: reps[0].t });
  }
  out.sort((a, b) => b.t - a.t);
  const top = out.slice(0, n);
  await Promise.all(top.map(async (x) => { x.post = await get(`snaps/${x.id}`).catch(() => null); }));
  return top;
}
export async function clearReports(id) { try { await up({ [`snapRep/${id}`]: null }); return ''; } catch (e) { return denied(e) ? 'Refused (not an admin, or the snapRep rules are not published)' : String(e?.message || e); } }
