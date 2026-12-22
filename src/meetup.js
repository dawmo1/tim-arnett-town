// Starting next to someone, and a brand-new player's first spot (Phase 7, "first impressions").
// - Join a friend (review CRE-11 / CRE-IDEA-3): the Play map's "Join" rows are your friends and crewmates who are
//   playing (and whoever a ?join=<name> link names). Picking one starts you on a sidewalk 22-50 m from where their
//   last slow copy put them: on the street even if they're inside a room (rooms are built under the street at the
//   same spot), never on Arsenal Island (W.noGo).
// - The ?join=<name> link (the pause menu's Online tab shares it with your own name): once you're signed in, Play ->
//   Online starts you by that player if they're playing.
// - A brand-new character (no saved spot, nothing owned) who picks Random or Davenport starts downtown by the
//   riverfront instead of a random street in a 1.5 km circle (review CRE-02), and is offered a starter job close by.
// - One line per town for the Play map (review CRE-13).
import * as W from './world.js';
import { net } from './net.js';

// downtown Davenport between the Skybridge and the bank, a block up from the riverfront (LeClaire Park)
export const STARTER = { x: 95, z: 75 };
export const TOWN_LINE = {
  Davenport: 'Downtown, the riverfront and the Skybridge, the Arnett Belle casino boat, the Rhythm Ditty casino resort, the Davenport Bank, the most bars and shops.',
  Bettendorf: 'The Lucky Arnett casino, the I-74 bridge and quiet riverside suburbs.',
  'Rock Island': "Downtown on the river, Balmy's casino out by the interstate, and the Arsenal island: a restricted army base with tanks and jets.",
  Moline: 'Downtown, Vibrant Arena, the river path and the Quad City International Airport.',
  'East Moline': 'River town east of Moline: neighbourhoods, the riverfront and the rail yards.',
  'Le Claire': 'Small river town up the Iowa shore, north of Bettendorf.',
  'Port Byron': 'Quiet river village on the Illinois shore, across from Le Claire.',
  Milan: 'Small town south of Rock Island, along the Rock River.',
  Silvis: 'East of East Moline: rail yards and quiet streets.',
  Colona: 'Small town out east by I-80 and the Rock River.',
  'Coal Valley': 'Small town south of Moline, out among the hills.',
  Geneseo: 'Small-town Illinois far to the east: farmland, Main Street and a farm hangar for sale.',
};

// ?join=<name> from the address bar ('' = none)
export function joinName() {
  try { return String(new URLSearchParams(location.search).get('join') || '').trim().slice(0, 24); } catch { return ''; }
}
// the link that starts friends next to you
export const joinLink = (name) => `${location.origin}${location.pathname}${name ? '?join=' + encodeURIComponent(name) : ''}`;

// someone online and playing, by uid: { uid, n, x, z } or null
export function playerAt(uid) {
  const p = net.players[uid], s = p && Array.isArray(p.s) ? p.s : null;
  if (!s || uid === net.uid || typeof s[0] !== 'number' || typeof s[2] !== 'number' || !isFinite(s[0]) || !isFinite(s[2])) return null;
  return { uid, n: String(p.n || 'Player').slice(0, 16), x: s[0], z: s[2] };
}
// the uid of a player online whose name is `name` (any case), or null
export function uidByName(name) {
  const low = String(name || '').trim().toLowerCase();
  if (!low) return null;
  for (const [uid, p] of Object.entries(net.players)) if (p && uid !== net.uid && String(p.n || '').toLowerCase() === low) return uid;
  return null;
}
// the Play map's Join rows. o: { friend(uid), mate(uid) (crewmate or ally), extra (a uid to list anyway: ?join) }
export function people(o) {
  const out = [];
  for (const uid of Object.keys(net.players)) {
    const f = o.friend(uid), m = o.mate(uid);
    if (!f && !m && uid !== o.extra) continue;
    const p = playerAt(uid); if (!p) continue;
    const t = W.townAt(p.x, p.z)?.name;
    out.push({ id: 'p:' + uid, name: p.n, tag: f ? 'friend' : m ? 'crew' : 'join', sub: `Start next to ${p.n}${t ? ` · in ${t}` : ''}`, x: p.x, z: p.z, person: true });
  }
  return out.sort((a, b) => (a.tag === 'join' ? -1 : 0) - (b.tag === 'join' ? -1 : 0) || a.name.localeCompare(b.name));
}
// a sidewalk spot 22-50 m from them, facing them. Throws an Error with a message for the player when it can't.
export async function spawnBy(uid) {
  const p = playerAt(uid);
  if (!p) throw new Error("They aren't playing right now.");
  if (W.noGo(p.x, p.z)) throw new Error("They're on Arsenal Island: no starting there.");
  for (let i = 0; i < 10; i++) {
    const a = Math.random() * Math.PI * 2, d = 22 + Math.random() * 28, tx = p.x + Math.sin(a) * d, tz = p.z + Math.cos(a) * d;
    if (!W.isLand(tx, tz) || W.offMap(tx, tz) || W.noGo(tx, tz)) continue;
    const sp = await W.spawnNear(tx, tz, 0, false);
    if (!sp || W.noGo(sp.x, sp.z)) continue;
    const dd = Math.hypot(sp.x - p.x, sp.z - p.z);
    if (dd < 15 || dd > 140) continue;
    return { ...sp, h: Math.atan2(p.x - sp.x, p.z - sp.z), by: p.n };
  }
  const sp = await W.spawnNear(p.x, p.z, 0, false); // (water all round, say: the nearest sidewalk to them)
  if (!sp || W.noGo(sp.x, sp.z)) throw new Error("Couldn't find a street near them.");
  return { ...sp, by: p.n };
}
