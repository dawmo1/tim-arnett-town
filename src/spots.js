// Hand-placed economy spots kept in the region modules (src/regions/<id>.js) that are needed map-wide, not only near
// you: `dealers` (dealers.js) and `biz` (biz.js: the businesses for sale). The modules are imported once here; they're
// plain data, and regions/index.js gets the same module objects when it loads them later.
const IDS = ['davenport-downtown', 'davenport', 'bettendorf', 'rock-island', 'moline', 'east-moline', 'countryside', 'geneseo'];
let all = null;
export function regionSpots(key) {
  all ||= Promise.all(IDS.map((id) => import(`./regions/${id}.js`).then((m) => ({ id, m: m.default || {} }), () => null)));
  return all.then((L) => L.flatMap((r) => (r && Array.isArray(r.m[key]) ? r.m[key].filter((s) => s && isFinite(s.x) && isFinite(s.z)).map((s) => ({ ...s, region: r.id })) : [])));
}
