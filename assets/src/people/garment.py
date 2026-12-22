# A piece of clothing: mesh from a CC0 MakeHuman item (or cut from one), draped by Blender's cloth for real folds, its uv
# islands repacked to fill its own layer, and the layer painted from the folds, the open sky, the cloth and its seams.
import hashlib, os, subprocess
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
from scipy.spatial import cKDTree
from skin import *
from hands import relax

WORK = os.environ.get('PEOPLE_WORK', '/tmp/people-work'); os.makedirs(WORK, exist_ok=True)
BLENDER = os.environ.get('BLENDER', 'blender')
CL = lambda n: DATA + f'clothes/{n}/{n}.mhpxy'
_B = {}; SZ = 640


def ref(b):
    if b not in _B: C, Fi = body(b); C = relax(C); _B[b] = (C, Fi, Fi.x(C, W0))
    return _B[b]


def comps(fv, n):
    e = np.concatenate([fv[:, [0, 1]], fv[:, [1, 2]], fv[:, [2, 3]]]); return connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), (n, n)), False)[1]


def pack_uv(uv, fu, pad=.006, aspect=None):
    """islands (as they are, no turning) shelf-packed into the unit square, as big as they'll go"""
    c = comps(fu, len(uv)); used = np.unique(fu); ids = np.unique(c[used]); box = {}
    for i in ids: v = uv[used[c[used] == i]]; box[i] = (v.min(0), v.max(0) - v.min(0))
    order = sorted(ids, key=lambda i: -box[i][1][1]); lo, hi, best = .05, 6., None
    for _ in range(28):
        s = (lo + hi) / 2; x = y = pad; h = 0; at = {}; ok = True
        for i in order:
            w, k = box[i][1] * s
            if x + w + pad > 1: x = pad; y += h + pad; h = 0
            if x + w + pad > 1 or y + k + pad > 1: ok = False; break
            at[i] = (x, y); x += w + pad; h = max(h, k)
        if ok: lo, best = s, at
        else: hi = s
    out = uv.copy()
    for i in ids: m = c == i; out[m] = (uv[m] - box[i][0]) * lo + best[i]
    return out


class Garment:
    def __init__(s, name, path, b=0, keep=None, slot='top', cut=None, repack=True, loosen=0.0, edit=None):
        s.name, s.b, s.slot = name, b, slot; C, Fi, s.B = ref(b); p = Proxy(path); s.path = p
        X = Fi.x(p.fit(C), p.carry(W0)); W = p.carry(W0); c = comps(p.fv, p.n); m = np.isin(c, keep) if keep is not None else np.ones(p.n, bool)
        f = m[p.fv].all(1)
        if cut is not None: f &= cut(X[p.fv].mean(1), W[p.fv].mean(1))
        fv, fu = p.fv[f], p.fu[f]; u, inv = np.unique(fv, return_inverse=True); s.V, s.W, s.F = X[u], W[u], inv.reshape(-1, 4)
        s.comp = c[u].astype(float); u, inv = np.unique(fu, return_inverse=True); s.uv0 = p.uv[u]; s.FU = inv.reshape(-1, 4); s.uv = pack_uv(s.uv0, s.FU) if repack else s.uv0.copy()
        if edit is not None: s.V = edit(s.V, s.W)
        s.S = s.V.copy(); s.hi = None

    def drape(s, pin, levels=2, grow=.05, frames=40, bend=.6, thick=.004, grav=1, press=0, extra=None):
        """cloth simulation (cached); the low mesh moves with it"""
        BV, BT = s.B, tris(FVs)
        if extra is not None: BV, BT = np.concatenate([BV, extra[0]]), np.concatenate([BT, extra[1] + len(s.B)])
        a = dict(V=s.V, F=s.F, pin=pin(s.V, s.W), bodyV=BV, bodyT=BT, cfg=np.array([levels, grow, frames, thick, bend, grav, press], float))
        h = hashlib.md5(b''.join(np.ascontiguousarray(np.round(v, 4)).tobytes() for v in a.values())).hexdigest()[:12]; o = f'{WORK}/{s.name}_{h}.npz'
        if not os.path.exists(o):
            np.savez(f'{WORK}/in_{s.name}.npz', **a); r = subprocess.run([BLENDER, '-b', '-P', os.path.dirname(os.path.abspath(__file__)) + '/drape.py', '--', f'{WORK}/in_{s.name}.npz', o], capture_output=True, text=True)
            if not os.path.exists(o): raise RuntimeError(r.stdout[-800:] + r.stderr[-800:])
        z = np.load(o); s.hi = (z['P'], z['P0'], tris(z['F'])); D = z['P'][:len(s.V)]; bad = np.linalg.norm(D - s.V, axis=1) > .2
        s.S = np.where(bad[:, None], s.V, D); return s

    def verts(s):
        """a vertex per (place, uv)"""
        k = s.F.astype(np.int64) * 200000 + s.FU; u, inv = np.unique(k.ravel(), return_inverse=True); s.vi, s.ui = u // 200000, u % 200000; s.T = tris(inv.reshape(-1, 4)); return s

    def maps(s, S=SZ, others=()):
        """what the painters work from, as images over the layer: place, normal, open sky, folds"""
        s.verts(); T = tris(s.F); N = normals(s.S, T); s.N = N; A = ao(s.S, N, [(s.S, T), (s.B, tris(FVs)), *others], dist=.12, bias=.004)
        at = np.concatenate([s.V[s.vi], N[s.vi], A[s.vi, None], s.uv0[s.ui], s.S[s.vi]], 1); I, hit = raster(s.uv[s.ui], s.T, at, S)
        r = dict(P=I[..., :3], N=I[..., 3:6], ao=I[..., 6], u0=I[..., 7:9], Q=I[..., 9:12], hit=hit > 0, S=S)
        if s.hi is not None:
            P, P0, HT = s.hi; hn = normals(P, HT); q = hn.copy()
            for _ in range(26): q = nb_mean(q, HT)
            q /= np.linalg.norm(q, axis=1, keepdims=True) + 1e-9; d = hn - q
            f = np.column_stack([bulge(P, hn, HT, 3), bulge(P, hn, HT, 24), d[:, 1], (d * q[:, [2, 1, 0]] * [1, 0, -1]).sum(1), ao(P, hn, [(P, HT)], n=48, dist=.05, bias=.001)])
            ok = r['hit']; dd, j = cKDTree(P0).query(r['P'][ok], k=4); w = 1 / (dd + 1e-4)**2; w /= w.sum(1, keepdims=True)
            fo = np.zeros((S, S, 5)); fo[ok] = (f[j] * w[..., None]).sum(1); r['fold'] = spread(fo, ok)
        # distance to the piece's open edges (hems) and to its uv borders (seams), in metres
        e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); q, n = np.unique(e, axis=0, return_counts=True); rim = np.unique(q[n == 1])
        s.rim = rim; b = q[n == 1]; r['hem'] = cKDTree(np.concatenate([s.V[b[:, 0]] * (1 - k) + s.V[b[:, 1]] * k for k in np.linspace(0, 1, 9)]) if len(rim) else s.V).query(r['P'].reshape(-1, 3))[0].reshape(S, S) if len(rim) else np.full((S, S), 9.)
        e = np.sort(np.concatenate([s.T[:, [0, 1]], s.T[:, [1, 2]], s.T[:, [2, 0]]]), 1); q, n = np.unique(e, axis=0, return_counts=True); b = q[n == 1]; a0, a1 = s.V[s.vi[b[:, 0]]], s.V[s.vi[b[:, 1]]]
        r['seam'] = cKDTree(np.concatenate([a0 * (1 - k) + a1 * k for k in np.linspace(0, 1, 6)])).query(r['P'].reshape(-1, 3))[0].reshape(S, S); return r


def shade(m, fold=1.0, sky=.55):
    """the light worked into every cloth: folds, hollows, a little from above"""
    L = np.ones((m['S'],) * 2)
    if 'fold' in m:
        f = m['fold']; L *= 1 + fold * (np.clip(f[..., 0] * 260, -.3, .22) + np.clip(f[..., 1] * 42, -.3, .2) + .34 * np.clip(f[..., 2], -.8, .8) + .12 * np.clip(f[..., 3], -.8, .8)); L *= 1 - .5 * fold * (1 - smooth(f[..., 4], .25, .95))
    L *= 1 - sky + sky * smooth(m['ao'], .05, .85); return L * (1 + .06 * m['N'][..., 1])


def finish(L, M, m):
    return spread(np.stack([np.clip(L * .5, 0, 1), np.clip(M, 0, 1)], 2), m['hit'])
