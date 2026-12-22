# The MakeHuman base (CC0 since 2020: base mesh, targets, clothes, hair, skins, weights) as plain numpy arrays, and the fit
# of its people onto our own 19-bone skeleton. The data isn't in this repo (300 MB): set MH_DATA to the makehuman/data
# folder of the 1.2.0 release and MH_PACKS to the unpacked CC0 asset packs (files2.makehumancommunity.org/asset_packs).
# Frame: metres, Y up, the person faces +Z, their left is +X (the same as the game).
import json, os
import numpy as np

DATA = os.environ.get('MH_DATA', '/tmp/makehuman/data') + '/'
PACKS = os.environ.get('MH_PACKS', '')
T = np.load(DATA + 'targets.npz', allow_pickle=True)
B = np.load(DATA + '3dobjs/base.npz')
COORD, FV, FU, UV, GROUP = B['coord'].astype(np.float64), B['fvert'].astype(int), B['fuvs'].astype(int), B['texco'].astype(np.float64), B['group']
NV = len(COORD)
SKEL = json.load(open(DATA + 'rigs/default.mhskel'))
_s = B['fgstr'].tobytes().decode(); _i = list(B['fgidx'])
GROUPS = [_s[a:b].strip('\0') for a, b in zip(_i, _i[1:] + [len(_s)])]


def target(name):
    """dense (NV, 3) offsets of one target, e.g. 'head/head-oval'"""
    d = np.zeros((NV, 3)); d[T[f'targets/{name}.index']] = T[f'targets/{name}.vector'] * 1e-3
    return d


def add(C, name, w):
    if w: C[T[f'targets/{name}.index']] += T[f'targets/{name}.vector'] * (1e-3 * w)


def both(C, name, w):
    """a detail slider: w > 0 = -incr / -up / ..., pairs of l- and r- together"""
    pre, suf = name.split('|'); pos, neg = suf.split(',')
    for side in (('l-', 'r-') if '{}' in pre else ('',)):
        add(C, pre.replace('{}', side) + (pos if w > 0 else neg), abs(w))


def tri(x, lo, mid, hi):
    """weights of the three stops of a 0..1 slider"""
    return {lo: max(0, 1 - 2 * x), mid: 1 - abs(2 * x - 1), hi: max(0, 2 * x - 1)}


def macro(gender=1.0, old=0.0, muscle=0.5, weight=0.5, race=(1, 0, 0), ideal=0.5, cup=0.5, firm=0.6, child=0.0):
    """the main sliders; gender 1 = man, 0 = woman; race = (caucasian, african, asian) shares"""
    C = COORD.copy()
    G = {'male': gender, 'female': 1 - gender}
    A = {'young': 1 - old - child, 'old': old, 'child': child}
    M = tri(muscle, 'minmuscle', 'averagemuscle', 'maxmuscle'); W = tri(weight, 'minweight', 'averageweight', 'maxweight')
    r = np.array(race, float); r /= r.sum()
    for g, gw in G.items():
        for a, aw in A.items():
            if gw * aw <= 0: continue
            for n, rw in zip(('caucasian', 'african', 'asian'), r):
                if rw: add(C, f'macrodetails/{n}-{g}-{a}', gw * aw * rw)
            for m, mw in M.items():
                for w, ww in W.items():
                    k = gw * aw * mw * ww
                    if k <= 0: continue
                    add(C, f'macrodetails/universal-{g}-{a}-{m}-{w}', k)
                    if True:
                        p = 'idealproportions' if ideal > 0.5 else 'uncommonproportions'
                        add(C, f'macrodetails/proportions/{g}-{a}-{m}-{w}-{p}', k * abs(ideal * 2 - 1))
                    if g == 'female':
                        for c, cw in tri(cup, 'mincup', 'averagecup', 'maxcup').items():
                            for f, fw in tri(firm, 'minfirmness', 'averagefirmness', 'maxfirmness').items():
                                if cw * fw and not (c == 'averagecup' and f == 'averagefirmness'):
                                    add(C, f'breast/{g}-{a}-{m}-{w}-{c}-{f}', k * cw * fw)
    return C


def joint(C, name):
    return C[SKEL['joints'][name]].mean(0)


def head_of(C, bone): return joint(C, SKEL['bones'][bone]['head'])


def tail_of(C, bone): return joint(C, SKEL['bones'][bone]['tail'])


def weights():
    """(NV, bones) weights of the full MakeHuman rig, and the bone names"""
    d = json.load(open(DATA + 'rigs/default_weights.mhw'))['weights']
    names = list(SKEL['bones']); W = np.zeros((NV, len(names)))
    for n, l in d.items():
        if n in SKEL['bones'] and len(l):
            a = np.array(l); W[a[:, 0].astype(int), names.index(n)] = a[:, 1]
    s = W.sum(1, keepdims=True); W[(s < 1e-6)[:, 0], names.index('root')] = 1
    return W / np.maximum(W.sum(1, keepdims=True), 1e-9), names


class Proxy:
    """a piece of clothing / hair bound to the base mesh (.mhclo or MakeHuman's own compiled .mhpxy)"""

    def __init__(s, path):
        s.path = path; d = os.path.dirname(path) + '/'; s.dir = d
        s.delete = np.zeros(NV, bool)
        if path.endswith('.mhpxy'):
            z = np.load(path, allow_pickle=True)
            s.ref, s.w, s.off = z['ref_vIdxs'].astype(int), z['weights'].astype(float), z['offsets'].astype(float)
            if s.ref.ndim == 1 or s.ref.shape[1] == 1: s.ref = np.repeat(s.ref.reshape(-1, 1), 3, 1); s.w = np.tile([1., 0, 0], (len(s.ref), 1))
            if 'deleteVerts' in z and len(z['deleteVerts']) == NV: s.delete[:] = z['deleteVerts']
            s.scale = [(int(z['tmat_scale_idx'][2 * k]), int(z['tmat_scale_idx'][2 * k + 1]), float(z['tmat_scale'][k])) for k in range(3)] if 'tmat_scale_idx' in z and len(z['tmat_scale_idx']) == 6 else None
            o = np.load(d + z['obj_file'].tobytes().decode().replace('.obj', '.npz'))
            s.fv, s.fu, s.uv, s.n = o['fvert'].astype(int), o['fuvs'].astype(int), o['texco'].astype(float), len(o['coord'])
        else:
            ref, w, off, sc, sec, obj = [], [], [], {}, None, None
            for l in open(path, encoding='utf8', errors='replace'):
                p = l.split()
                if not p or p[0].startswith('#'): continue
                if p[0] == 'obj_file': obj = p[1]
                elif p[0] in ('x_scale', 'y_scale', 'z_scale'): sc[p[0][0]] = (int(p[1]), int(p[2]), float(p[3]))
                elif p[0] == 'verts': sec = 'v'
                elif p[0] == 'delete_verts': sec = 'd'
                elif sec == 'v' and p[0].lstrip('-').isdigit():
                    if len(p) == 1: ref.append([int(p[0])] * 3); w.append([1, 0, 0]); off.append([0, 0, 0])
                    else: ref.append([int(x) for x in p[:3]]); w.append([float(x) for x in p[3:6]]); off.append([float(x) for x in p[6:9]] if len(p) >= 9 else [0, 0, 0])
                elif sec == 'd':
                    q = [x for x in p]; k = 0
                    while k < len(q):
                        if k + 2 < len(q) and q[k + 1] == '-': s.delete[int(q[k]):int(q[k + 2]) + 1] = True; k += 3
                        elif q[k].isdigit(): s.delete[int(q[k])] = True; k += 1
                        else: k += 1
                else: sec = None
            s.ref, s.w, s.off = np.array(ref), np.array(w, float), np.array(off, float)
            s.scale = [sc[k] for k in 'xyz'] if len(sc) == 3 else None
            s._obj(d + obj)

    def _obj(s, path):
        v, uv, fv, fu = 0, [], [], []
        for l in open(path, encoding='utf8', errors='replace'):
            p = l.split()
            if not p: continue
            if p[0] == 'v': v += 1
            elif p[0] == 'vt': uv.append([float(p[1]), float(p[2])])
            elif p[0] == 'f':
                a = [x.split('/') for x in p[1:]]
                vi = [int(x[0]) - 1 for x in a]; ui = [int(x[1]) - 1 if len(x) > 1 and x[1] else 0 for x in a]
                for k in range(0, len(vi) - 2, 2) if len(vi) > 4 else [0]:
                    q = [0, k + 1, k + 2, min(k + 3, len(vi) - 1)] if len(vi) > 4 else (list(range(4)) if len(vi) == 4 else [0, 1, 2, 2])
                    fv.append([vi[i] for i in q]); fu.append([ui[i] for i in q])
        s.fv, s.fu, s.uv, s.n = np.array(fv), np.array(fu), np.array(uv or [[0, 0]], float), v

    def fit(s, C):
        o = s.off.copy()
        if s.scale:
            for k, (a, b, den) in enumerate(s.scale): o[:, k] *= abs(C[a, k] - C[b, k]) / den
        return (C[s.ref] * s.w[:, :, None]).sum(1) + o

    def carry(s, W):
        """anything per base vertex (weights) carried over to the piece"""
        w = np.abs(s.w); w = w / np.maximum(w.sum(1, keepdims=True), 1e-9)
        return (W[s.ref] * w[:, :, None]).sum(1)


def tris(fv):
    """quads (triangles stored as a, b, c, c or a, b, c, a) to triangles"""
    a = np.concatenate([fv[:, [0, 1, 2]], fv[:, [0, 2, 3]]])
    return a[(a[:, 0] != a[:, 1]) & (a[:, 1] != a[:, 2]) & (a[:, 0] != a[:, 2])]


def normals(P, tri):
    n = np.zeros_like(P); f = np.cross(P[tri[:, 1]] - P[tri[:, 0]], P[tri[:, 2]] - P[tri[:, 0]])
    for k in range(3): np.add.at(n, tri[:, k], f)
    return n / np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
