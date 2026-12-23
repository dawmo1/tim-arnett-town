# The town's animals: dogs (eight breeds), cats, squirrels, rabbits, deer, the possum and raccoon, farm animals, birds.
#   blender -b -P assets/src/animals.py [-- name name ...]   -> assets/models/animals.bin (then node tools/gz-glb.mjs)
#
# Each body is a set of round cones along the real bones and muscles (withers, shoulder, elbow, pastern, stifle, hock...)
# melted together into one smooth skin, then thinned to a game mesh: a near one (~1,100 triangles for a dog) and a far one
# (~150). Everything else comes from the same shapes: which bone moves a point (the closest cones), how shaded it is
# (space round it), where the coat changes colour (two masks, 0.5 = the edge; the shader adds the fur's ragged line).
# Colours aren't in the file: one Labrador is yellow, black or chocolate (src/animals.js).
# Axes as in the game: x to the animal's left, y up, z forward; metres; feet on y = 0.
import bpy, sys, os, json, struct, math
import numpy as np
import openvdb
from numpy import array as V

ROOT = os.environ.get('TAT_ROOT') or os.path.abspath(os.path.join(os.path.dirname(__file__), '../..')) + '/'
FUR, EYE, SKIN, HORN, COLLAR, PINK = 0, 1, 2, 3, 4, 5
QB = ['pelvis', 'loin', 'chest', 'neck', 'head', 'jaw', 'earL', 'earR', 't1', 't2', 't3', 'fuL', 'ffL', 'fpL', 'fuR', 'ffR', 'fpR', 'htL', 'hsL', 'hmL', 'hpL', 'htR', 'hsR', 'hmR', 'hpR']
BB = ['body', 'neck', 'head', 'w1L', 'w2L', 'w1R', 'w2R', 'tail', 'lgL', 'ftL', 'lgR', 'ftR']

def cone_d(P, a, b, ra, rb, n=None, k=1.0):
    a = V(a, float); b = V(b, float) + 1e-6; P = P.astype(np.float32)
    pa = P - a
    if n is not None:
        n = V(n, float); n = n / np.linalg.norm(n); pa = pa + (pa @ n)[..., None] * n * (1 / k - 1); ba = b - a; ba = ba + (ba @ n) * n * (1 / k - 1)
    else: ba = b - a
    l2 = ba @ ba; rr = ra - rb; a2 = max(l2 - rr * rr, 1e-9); il2 = 1 / l2
    y = pa @ ba; z = y - l2; w = pa * l2 - y[..., None] * ba; x2 = (w * w).sum(-1); y2 = y * y * l2; z2 = z * z * l2; kk = np.sign(rr) * rr * rr * x2
    d = (np.sqrt(np.maximum(x2 * a2 * il2, 0)) + y * rr) * il2 - ra
    m1 = np.sign(z) * a2 * z2 > kk; m2 = np.sign(y) * a2 * y2 < kk
    d = np.where(m2, np.sqrt(x2 + y2) * il2 - ra, d); d = np.where(m1, np.sqrt(x2 + z2) * il2 - rb, d)
    return d * (0.5 + 0.5 * k)

class Part:
    def __init__(s, kind=FUR, tris=100, far=0, vox=0.004, name=''):
        s.p = []; s.kind = kind; s.tris = tris; s.far = far; s.vox = vox; s.name = name
    def cone(s, bone, a, b, ra, rb=None, n=None, k=1.0, bl=0.03, cut=False):
        s.p.append((bone, a, b, ra, ra if rb is None else rb, n, k, bl, cut)); return s
    def lr(s, bone, a, b, ra, rb=None, n=None, k=1.0, bl=0.03):
        for sd, L in ((1, 'L'), (-1, 'R')):
            f = lambda q: (q[0] * sd, q[1], q[2])
            s.cone(bone + L if bone not in ('body', 'chest', 'head', 'neck', 'pelvis', 'loin', 'tail', 't1', 't2', 't3', 'jaw') else bone, f(a), f(b), ra, rb, f(n) if n is not None else None, k, bl)
        return s
    def sdf(s, P):
        d = np.full(P.shape[:-1], 9.0, np.float32)
        for (_, a, b, ra, rb, n, k, bl, cut) in s.p:
            e = cone_d(P, a, b, ra, rb, n, k)
            if cut: h = np.clip(0.5 - 0.5 * (e + d) / bl, 0, 1); d = d * (1 - h) - e * h + bl * h * (1 - h)
            else: h = np.clip(0.5 + 0.5 * (d - e) / bl, 0, 1); d = d * (1 - h) + e * h - bl * h * (1 - h)
        return d
    def grid(s):
        lo = np.min([np.minimum(q[1], q[2]) - max(q[3], q[4]) for q in s.p if not q[8]], 0) - s.vox * 4
        hi = np.max([np.maximum(q[1], q[2]) + max(q[3], q[4]) for q in s.p if not q[8]], 0) + s.vox * 4
        N = np.ceil((hi - lo) / s.vox).astype(int) + 1; D = np.full(N, 0.2, np.float32)
        for (_, a, b, ra, rb, n, k, bl, cut) in s.p: # (each cone only where it can matter)
            m = max(ra, rb) + bl + s.vox * 3
            i0 = np.clip(np.floor((np.minimum(a, b) - m - lo) / s.vox).astype(int), 0, N - 1); i1 = np.clip(np.ceil((np.maximum(a, b) + m - lo) / s.vox).astype(int) + 1, 1, N)
            G = np.stack(np.meshgrid(*[lo[i] + np.arange(i0[i], i1[i], dtype=np.float32) * s.vox for i in range(3)], indexing='ij'), -1)
            sl = tuple(slice(i0[i], i1[i]) for i in range(3)); d = D[sl]; e = cone_d(G, a, b, ra, rb, n, k)
            if cut: h = np.clip(0.5 - 0.5 * (e + d) / bl, 0, 1); D[sl] = d * (1 - h) - e * h + bl * h * (1 - h)
            else: h = np.clip(0.5 + 0.5 * (d - e) / bl, 0, 1); D[sl] = d * (1 - h) + e * h - bl * h * (1 - h)
        return D, lo
    def grad(s, P):
        e = s.vox * 0.8; g = np.stack([s.sdf(P + o * e) - s.sdf(P - o * e) for o in np.eye(3)], -1); return g / np.maximum(np.linalg.norm(g, axis=-1, keepdims=True), 1e-9)

def decimate(P, F, tris, keep=None): # (weighted passes: the head, feet and joints keep more; one pass alone stops early)
    for i in range(7):
        if len(F) <= tris * 1.04: break
        P, F = thin(P, F, tris if i > 1 or not keep else max(tris, len(F) * .12), keep(P) * [.93, .9, .85, .7, .5, .2, 0][i] if keep else None, i < 4)
    return P, F
def thin(P, F, tris, keep, sym):
    me = bpy.data.meshes.new('m'); me.from_pydata(P.tolist(), [], F.tolist()); ob = bpy.data.objects.new('m', me); bpy.context.collection.objects.link(ob)
    m = ob.modifiers.new('d', 'DECIMATE'); m.ratio = min(1, tris / len(F)); m.use_collapse_triangulate = True
    if keep is not None:
        vg = ob.vertex_groups.new(name='k')
        q = np.round(keep * 40) / 40
        for w in np.unique(q): vg.add(np.nonzero(q == w)[0].tolist(), float(w), 'REPLACE')
        m.vertex_group = 'k'; m.vertex_group_factor = 1.0; m.invert_vertex_group = True
    if sym and min(P[:, 0]) < -0.003 < 0.003 < max(P[:, 0]): m.use_symmetry = True; m.symmetry_axis = 'X'
    ev = ob.evaluated_get(bpy.context.evaluated_depsgraph_get()); r = ev.to_mesh(); r.calc_loop_triangles()
    p = np.empty(len(r.vertices) * 3, np.float32); r.vertices.foreach_get('co', p); f = np.empty(len(r.loop_triangles) * 3, np.int32); r.loop_triangles.foreach_get('vertices', f)
    ev.to_mesh_clear(); bpy.data.objects.remove(ob); bpy.data.meshes.remove(me)
    return p.reshape(-1, 3), f.reshape(-1, 3)

class Animal:
    def __init__(s, name, bones, scale=1.0):
        s.name = name; s.B = bones; s.J = {b: (0, 0, 0) for b in bones}; s.parts = []; s.extra = []; s.scale = scale; s.coat = None; s.keep = None; s.info = {}
        s.body = s.part(FUR, 1130, 140, 0.004, 'body')
    def part(s, *a): p = Part(*a); s.parts.append(p); return p
    def joint(s, **k): s.J.update(k)
    def legs(s, **k): # both sides at once: fu=(x, y, z)
        for b, q in k.items(): s.J[b + 'L'] = q; s.J[b + 'R'] = (-q[0], q[1], q[2])
    # an eyeball, set into the skin where the line from inside the head comes out
    def eyes(s, at, d, r, sink=0.45, bone='head', far=False):
        for sd in (1, -1):
            c = V([at[0] * sd, at[1], at[2]], float); dr = V([d[0] * sd, d[1], d[2]], float); dr /= np.linalg.norm(dr)
            t = np.linspace(0, 0.3, 1500); q = c + t[:, None] * dr; sd_ = s.body.sdf(q); o = q[np.argmax(sd_ > 0)] - dr * r * sink
            P, F = [], []; up = V([0, 1, 0.0]); u = np.cross(up, dr); u /= np.linalg.norm(u); w = np.cross(dr, u); small = 'bird' in s.info; NS = 6 if small else 7; rings = (1.45, .6) if small else (1.5, 0.95, 0.42) # (a bird's is a few triangles)
            for i, (ph) in enumerate(rings):
                for j in range(NS): a = 2 * math.pi * (j + 0.5 * i) / NS; P.append(dr * math.cos(ph) + (u * math.cos(a) + w * math.sin(a)) * math.sin(ph))
            P.append(dr)
            for i in range(len(rings) - 1):
                for j in range(NS): a = i * NS + j; b = i * NS + (j + 1) % NS; F += [(a, b, a + NS), (b, b + NS, a + NS)]
            for j in range(NS): k = len(rings) - 1; F.append((k * NS + j, k * NS + (j + 1) % NS, (k + 1) * NS))
            N = V(P); loc = np.stack([N @ u, N @ w, N @ dr], -1)
            s.extra.append(dict(kind=EYE, bone=bone, P=o + N * r, N=N, F=V(F), M=loc * 0.5 + 0.5, far=far))
    # a band round the neck: rays out from the neck's middle to the skin
    def collar(s, a, b, w=0.024, seg=12, lift=0.004, bone='neck'):
        a = V(a, float); ax = V(b, float) - a; ax /= np.linalg.norm(ax); u = V([1.0, 0, 0]); v = np.cross(ax, u); P, N, F = [], [], []
        for j in range(seg):
            t = 2 * math.pi * j / seg; dr = u * math.cos(t) + v * math.sin(t); q = a + np.linspace(0.005, 0.3, 1200)[:, None] * dr; r = np.linalg.norm(q[np.argmax(s.body.sdf(q) > 0)] - a) + lift
            for e in (-0.5, -0.32, 0.32, 0.5): P.append(a + dr * (r - (0.006 if abs(e) > 0.4 else 0)) + ax * w * e); N.append(dr + ax * (1.2 * np.sign(e) if abs(e) > 0.4 else 0.2 * np.sign(e)))
        for j in range(seg):
            for i in range(3): p = j * 4 + i; q = ((j + 1) % seg) * 4 + i; F += [(p, q, p + 1), (q, q + 1, p + 1)]
        N = V(N); N /= np.linalg.norm(N, axis=1, keepdims=True); s.extra.append(dict(kind=COLLAR, bone=bone, P=V(P), N=N, F=V(F), M=np.full((len(P), 3), 0.5), far=False))
        s.info['collar'] = [round(float(c) * s.scale, 4) for c in P[(seg // 4) * 4 + 1]] # (where the leash starts)
    def build(s):
        out = []
        dens = {}
        for lod in (0, 1):
            Ps, Ns, Ks, Ms, Bs, Ws, Fs = [], [], [], [], [], [], []; base = 0
            for pt in s.parts:
                tris = pt.far if lod else pt.tris
                if not tris: continue
                if id(pt) not in dens:
                    D, lo = pt.grid(); g = openvdb.FloatGrid(0.2); g.copyFromArray(D); p, q = g.convertToQuads(isovalue=0.0)
                    p = p.astype(np.float32) * pt.vox + lo; q = q.astype(np.int64); f = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
                    dens[id(pt)] = (p, f)
                p, f = dens[id(pt)]
                keep = s.keep if (s.keep and pt is s.body and not lod) else None
                p, f = decimate(p, f, tris, keep)
                n = pt.grad(p) if not lod else pt.grad(p)
                # faces the right way round (outward)
                fn = np.cross(p[f[:, 1]] - p[f[:, 0]], p[f[:, 2]] - p[f[:, 0]]); fl = (fn * n[f].sum(1)).sum(-1) < 0; f[fl] = f[fl][:, ::-1]
                # shade: how much room there is off the skin, in the whole animal
                r = s.info.get('ao', 0.05); occ = np.minimum.reduce([q.sdf(p + n * r) for q in s.parts]) / r; ao = np.clip(0.42 + 0.58 * np.clip(occ, 0, 1), 0, 1)
                kinds = np.full(len(p), pt.kind)
                M = np.zeros((len(p), 3)); M[:, 2] = ao
                if s.coat and pt.kind in (FUR,): b, c = s.coat(p, n, pt.name); M[:, 0] = np.clip(b, 0, 1); M[:, 1] = np.clip(c, 0, 1)
                if pt.name == 'jaw': kinds = np.where((n[:, 1] > 0.55), PINK, kinds)
                # bones: the closest cones
                bones = sorted({q[0] for q in pt.p if not q[8]}); d = np.stack([np.minimum.reduce([cone_d(p, *q[1:7]) for q in pt.p if q[0] == b and not q[8]]) for b in bones], -1)
                eps = s.info.get('soft', 0.012); w = (eps / (eps + np.maximum(d, 0))) ** 3; nb = min(4, len(bones)); ix = np.argsort(-w, 1)[:, :nb]; ww = np.take_along_axis(w, ix, 1); ww[ww < 0.05 * ww[:, :1]] = 0; ww /= ww.sum(1, keepdims=True)
                I = np.zeros((len(p), 4), int); W = np.zeros((len(p), 4)); I[:, :nb] = V([s.B.index(b) for b in bones])[ix]; W[:, :nb] = ww
                Ps.append(p); Ns.append(n); Ks.append(kinds); Ms.append(M); Bs.append(I); Ws.append(W); Fs.append(f + base); base += len(p)
            for e in s.extra:
                if lod and not e['far']: continue
                n = len(e['P']); I = np.zeros((n, 4), int); I[:, 0] = s.B.index(e['bone']); W = np.zeros((n, 4)); W[:, 0] = 1
                Ps.append(e['P']); Ns.append(e['N']); Ks.append(np.full(n, e['kind'])); Ms.append(e['M']); Bs.append(I); Ws.append(W); Fs.append(e['F'] + base); base += n
            P, N, K, M, B, W, F = [np.concatenate(x) for x in (Ps, Ns, Ks, Ms, Bs, Ws, Fs)]
            out.append((P * s.scale, N, K, M, B, W, F)); print(s.name, 'lod', lod, 'tris', len(F), 'verts', len(P))
        s.out = out; return s

# ---------- small helpers for coats: a soft field with 0.5 at the edge ----------
def ed(x, w=0.05): return np.clip(0.5 + x / (2 * w), 0, 1)     # x > 0 inside
def ball(p, c, r, w=0.05): return ed(r - np.linalg.norm((p - V(c)), axis=1), w)
def both(p, c, r, w=0.05): q = p.copy(); q[:, 0] = np.abs(q[:, 0]); return ball(q, c, r, w)
def mx(*a): return np.maximum.reduce(np.broadcast_arrays(*a))
def mn(*a): return np.minimum.reduce(np.broadcast_arrays(*a))

# ---------- dogs ----------
def dog(name, scale, leg=1.0, girth=1.0, chest=1.0, tuck=1.0, length=1.0, muzL=1.0, muzR=1.0, skull=1.0, neckL=1.0, neckR=1.0, bone=1.0, ear='flop', tail='otter', coat=None, slope=0.0, ruff=0.0, feather=0.0, cheek=1.0, stop=1.0):
    skull *= 1.09; neckL *= .90; neckR *= 1.04; muzR *= 1.06; bone *= 1.08
    A = Animal(name, QB, scale); b = A.body; up = 0.30 * (leg - 1); Z = lambda z: z * length; g = girth
    ty = lambda y, z: y + up + slope * z # (a shepherd's back falls away behind)
    zc = 0.15 * (length - 1)
    # trunk
    b.cone('chest', (0, ty(.432, .16) - .012 * (chest - 1), Z(.16)), (0, ty(.458, 0), Z(0)), .134 * g * chest, .122 * g, (1, 0, 0), .76)
    b.cone('chest', (0, ty(.415, .22), Z(.215)), (0, ty(.45, .18), Z(.19)), .088 * g * chest, .10 * g, (1, 0, 0), .95)
    b.cone('loin', (0, ty(.462, -.02), Z(-.02)), (0, ty(.482, -.16), Z(-.16)), .117 * g * (.5 + .5 * tuck), .094 * g * tuck, (1, 0, 0), .84)
    b.cone('pelvis', (0, ty(.480, -.17), Z(-.17)), (0, ty(.468, -.26), Z(-.255)), .092 * g, .080 * g, (1, 0, 0), .98)
    b.cone('chest', (0, ty(.545, .13), Z(.13)), (0, ty(.548, -.02), Z(-.02)), .036, .03, bl=.05).cone('loin', (0, ty(.548, -.02), Z(-.02)), (0, ty(.548, -.16), Z(-.16)), .03, .03, bl=.05)
    # neck and head: everything above the withers moves with zc (a longer body), then by the neck
    nz, ny = .125 * neckL, .155 * neckL; hx, hy, hz = 0, ty(.515, .2) + ny, Z(.205) + nz
    b.cone('neck', (0, ty(.495, .19), Z(.19)), (0, hy - .012, hz - .012), .098 * neckR * (.5 + .5 * g), .066 * neckR, (1, 0, 0), .86, .05)
    if ruff: b.cone('neck', (0, ty(.47, .2), Z(.235)), (0, hy - .05, hz - .01), .085 * ruff, .07 * ruff, (1, 0, 0), 1.0, .05)
    H = lambda x, y, z: (x * skull, hy + y * skull, hz + z * skull)
    b.cone('head', H(0, .026, .018), H(0, .018, .062), .067 * skull, .056 * skull, (1, 0, 0), .98, .03)
    b.lr('head', H(.028, -.004, .036), H(.026, -.012, .062), .043 * skull * cheek, .034 * skull * cheek, bl=.03)
    ml = .10 * muzL; mz = .078
    M = lambda x, y, z: (x * skull * muzR, hy + (y - .012) * skull, hz + (mz + z * ml / .10) * skull)
    b.cone('head', M(0, .003, 0), M(0, -.006, .10), .041 * skull * muzR, .0275 * skull * muzR, bl=.022 * stop)
    b.lr('head', M(.012, -.012, .02), M(.011, -.017, .088), .026 * skull * muzR, .0195 * skull * muzR, bl=.012) # (the lips)
    b.lr('head', H(.03, .043, .062), H(.022, .038, .078), .015 * skull, .011 * skull, bl=.018) # (brows)
    A.part(FUR, 44, 0, .003, 'jaw').cone('jaw', M(0, -.036, -.03), M(0, -.036, .072), .025 * skull * muzR, .0155 * skull * muzR, (0, 1, 0), .8)
    A.part(SKIN, 26, 8, .002, 'nose').cone('head', M(0, .013, .112), M(0, .004, .116), .0148 * skull, .010 * skull, (0, 0, 1), .85, .006).lr('head', M(.007, .009, .114), M(.007, .008, .115), .0098 * skull, None, bl=.006)
    # ears
    e = A.part(FUR, 72, 20, .0028, 'ear'); eb = (.052, .068, .012)
    if ear == 'flop': e.lr('ear', H(.050, .066, .008), H(.079, .018, .022), .029 * skull, .034 * skull, (.85, .45, .25), .24, .01).lr('ear', H(.079, .018, .022), H(.079, -.036, .036), .034 * skull, .016 * skull, (1, .1, .15), .2, .02)
    elif ear == 'long': e.lr('ear', H(.054, .050, .008), H(.084, -.005, .020), .025 * skull, .034 * skull, (.9, .4, .2), .2, .01).lr('ear', H(.084, -.005, .020), H(.082, -.078, .034), .034 * skull, .021 * skull, (1, .05, .15), .16, .02)
    elif ear == 'up': e.lr('ear', H(.040, .066, .006), H(.056, .150, .012), .037 * skull, .007 * skull, (.35, .0, 1), .26, .01); eb = (.04, .07, .006)
    elif ear == 'big': e.lr('ear', H(.040, .064, .004), H(.054, .172, .016), .042 * skull, .007 * skull, (.3, .0, 1), .24, .01); eb = (.04, .07, .004)
    elif ear == 'fold': e.lr('ear', H(.043, .064, .014), H(.062, .096, .022), .024 * skull, .022 * skull, (.4, .1, 1), .28, .01).lr('ear', H(.062, .096, .022), H(.066, .056, .056), .022 * skull, .006 * skull, (.5, .5, .6), .26, .015)
    elif ear == 'rose': e.lr('ear', H(.047, .062, .006), H(.072, .094, -.004), .023 * skull, .018 * skull, (.5, .3, .8), .3, .01).lr('ear', H(.072, .094, -.004), H(.094, .078, .008), .017 * skull, .006 * skull, (.3, .9, .4), .3, .015)
    A.eyes(H(.018, .022, .040), (.42, .10, .9), .0128 * (.6 * skull + .4), .42)
    # legs
    bo = bone; sy = lambda y: y + up; W = .074 * (.6 + .4 * g); f = lambda x, y, z: (x, y * leg, z)
    S, E, C, T = (W, ty(.385, .21), Z(.205)), (W + .004, .305 * leg + .0, Z(.15)), (W, .108 * leg, Z(.158)), (W, .030, Z(.158) + .024)
    b.lr('chest', (W - .022, ty(.500, .13), Z(.125)), (W - .004, S[1], S[2]), .055 * g, .052 * g, (1, 0, 0), .62, .035)
    b.lr('fu', S, E, .050 * g, .040 * bo, (1, 0, 0), .8, .03)
    b.lr('ff', E, C, .034 * bo, .0205 * bo, bl=.02).lr('ff', C, T, .0205 * bo, .0185 * bo, bl=.015)
    b.lr('fp', (W, .022 * bo, T[2] - .002), (W, .017 * bo, T[2] + .028), .0245 * bo, .0195 * bo, (0, 1, 0), .92, .014)
    P, K, Q, R = (W - .014, ty(.450, -.235), Z(-.232)), (W + .002, .312 * leg + .35 * slope * -.2, Z(-.165)), (W, .158 * leg, Z(-.292)), (W, .030, Z(-.292) + .034)
    b.lr('ht', P, K, .086 * g, .054 * (.5 * g + .5 * bo), (1, 0, 0), .60, .04).lr('ht', (P[0], P[1] - .06, P[2] - .025), (K[0] - .004, K[1] + .015, K[2] - .045), .055 * g, .035 * g, (1, 0, 0), .7, .03)
    b.lr('hs', K, Q, .043 * bo, .0205 * bo, (1, 0, 0), .85, .025)
    b.lr('hm', Q, R, .0205 * bo, .0175 * bo, bl=.012)
    b.lr('hp', (W, .021 * bo, R[2] - .002), (W, .0165 * bo, R[2] + .03), .0235 * bo, .019 * bo, (0, 1, 0), .92, .014)
    # tail
    r = (0, ty(.500, -.3), Z(-.315))
    TL = {'otter': [(0, -.05, -.10), (0, -.11, -.18), (0, -.15, -.25), .030, .024, .018, .009], 'bush': [(0, -.10, -.07), (0, -.21, -.10), (0, -.30, -.08), .036, .044, .040, .014],
          'curl': [(0, .10, -.055), (0, .175, .03), (0, .150, .115), .038, .048, .046, .02], 'whip': [(0, -.05, -.09), (0, -.10, -.17), (0, -.12, -.25), .022, .016, .011, .006],
          'up': [(0, .075, -.05), (0, .155, -.07), (0, .225, -.055), .019, .016, .0145, .010], 'plume': [(0, -.02, -.10), (0, -.05, -.20), (0, -.09, -.30), .034, .040, .038, .012], 'nub': [(0, .01, -.03), (0, .02, -.05), (0, .025, -.06), .036, .034, .028, .022]}[tail]
    q = [r] + [(r[0] + t[0], r[1] + t[1], r[2] + t[2]) for t in TL[:3]]
    b.cone('t1', q[0], q[1], TL[3], TL[4], bl=.03).cone('t2', q[1], q[2], TL[4], TL[5], bl=.02).cone('t3', q[2], q[3], TL[5], TL[6], bl=.02)
    if tail in ('plume', 'bush'): b.cone('t2', (0, q[1][1] - .02, q[1][2]), (0, q[2][1] - .035, q[2][2]), .025, .03, (1, 0, 0), .45, .03)
    if feather: # long hair under the chest and belly, down the backs of the thighs and forelegs
        b.cone('chest', (0, ty(.36, .2), Z(.2)), (0, ty(.345, 0), Z(.02)), .055 * feather, .045 * feather, (1, 0, 0), .8, .05).cone('loin', (0, ty(.355, 0), Z(0)), (0, ty(.385, -.14), Z(-.13)), .045 * feather, .03 * feather, (1, 0, 0), .8, .05)
        b.lr('ht', (W - .01, ty(.40, -.28), Z(-.285)), (W, K[1] - .06, Z(-.265)), .045 * feather, .022 * feather, (1, 0, 0), .5, .03).lr('ff', (E[0], E[1] - .01, E[2] - .03), (C[0], C[1] + .05, C[2] - .018), .022 * feather, .012 * feather, (1, 0, 0), .5, .02)
    A.joint(pelvis=(0, ty(.47, -.2), Z(-.2)), loin=(0, ty(.49, -.1), Z(-.1)), chest=(0, ty(.49, .03), Z(.03)), neck=(0, ty(.50, .17), Z(.17)), head=(0, hy + .005, hz), jaw=M(0, -.03, -.04), earL=H(*eb), earR=H(-eb[0], *eb[1:]), t1=q[0], t2=q[1], t3=q[2])
    A.legs(fu=S, ff=E, fp=C, ht=P, hs=K, hm=Q, hp=R)
    A.info.update(foot=.0, fz=T[2], hz=R[2], neckc=0)
    a, c = V((0, ty(.495, .19), Z(.19))), V((0, hy, hz)); A.collar(a + (c - a) * .60, c, .022 * (.4 + .6 / max(scale, .5)))
    A.keep = lambda p: np.clip(mx(ed(p[:, 2] - (hz - .03), .03) * ed(p[:, 1] - (hy - .07), .03) * 1.0, .62 * ed(.05 * leg - p[:, 1], .02), .45 * ed(.22 * leg - p[:, 1], .04), .75 * ed(-.31 - p[:, 2], .03), np.full(len(p), .42)), 0, 1)
    A.pt = dict(up=up, ty=ty, Z=Z, H=H, M=M, hy=hy, hz=hz, W=W, leg=leg, S=S, E=E, C=C, K=K, Q=Q, tail=q)
    A.coat = (lambda p, n, part: coat(A.pt, p, n, part)) if coat else None
    return A

def plain(t, p, n, part): # paler underneath and behind the legs
    return np.zeros(len(p)), np.clip(ed(-n[:, 1] - .55, .8) * .42, 0, 1)
def shep(t, p, n, part): # B: the black saddle, muzzle, ears; C: cream on the legs and chest
    y = p[:, 1] - t['up']; z = p[:, 2]
    if part in ('ear',): return np.where(n[:, 2] > .2, .35, .95), np.zeros(len(p))
    sad = mn(ed(y - (.445 + .12 * np.maximum(0, z - .1) - .1 * np.minimum(0, z + .18)), .05), ed(t['hz'] - .02 - z, .05))
    tl = ed(-z - .30, .03) * ed(p[:, 1] - t['tail'][2][1] * 1.0, .08) * .9
    mz = ed(z - (t['hz'] + .085), .025); fh = mn(ed(p[:, 1] - (t['hy'] + .052), .025), ed(z - t['hz'] + .02, .03)) * .75
    return mx(sad, tl, mz, fh, .9 if part == 'jaw' else np.zeros(len(p))), mx(ed(.13 * t['leg'] - p[:, 1], .1), .6 * both(p, (.03, t['hy'] - .02, t['hz'] + .03), .04))
def husky(t, p, n, part): # B: the dark coat; C: white face, chest, belly and legs
    y = p[:, 1] - t['up']; z = p[:, 2]; hy, hz = t['hy'], t['hz']; ax = np.abs(p[:, 0])
    if part == 'ear': return np.where(n[:, 2] > .3, .25, .98), np.zeros(len(p))
    if part == 'jaw': return np.zeros(len(p)), np.ones(len(p))
    hd = ed(z - hz - .005, .03) * ed(p[:, 1] - hy + .06, .03)
    back = ed(y - (.405 + .10 * ed(z - .16, .06)), .05); cap = mx(ed(p[:, 1] - (hy + .043), .02), mn(ed(.011 - ax, .012), ed(p[:, 1] - hy + .01, .02))) # (the cap, and the bar down the nose)
    b = np.where(hd > .5, cap, back); th = ed(-z - .2, .05) * ed(y - .30, .06); b = np.where(hd > .5, b, mx(b, th))
    return b, 1 - b
def tri(t, p, n, part): # beagle: B black saddle; C white blaze, muzzle, chest, legs, tail tip
    y = p[:, 1] - t['up']; z = p[:, 2]; ax = np.abs(p[:, 0]); hy, hz = t['hy'], t['hz']
    if part == 'ear': return np.zeros(len(p)), np.zeros(len(p))
    if part == 'jaw': return np.zeros(len(p)), np.ones(len(p))
    b = mx(mn(ed(y - .455, .04), ed(.17 - z, .05)), mn(ed(-z - .29, .03), ed(t['tail'][3][1] - .07 - p[:, 1], .03)))
    c = mx(ed(.235 * t['leg'] - p[:, 1], .05), mn(ed(.41 - y, .035), ed(z + .12, .05)), mn(ed(z - .235, .03), ed(.62 - y, .03) * ed(.075 - ax, .03)), mn(ed(z - hz - .070, .02), ed(hy + .012 - p[:, 1], .02)), mn(ed(.009 + .012 * ed(hy - p[:, 1] + .02, .02) - ax, .010), ed(z - hz - .03, .02)), mn(ed(p[:, 1] - t['tail'][3][1] + .045, .02), ed(-z - .29, .02)))
    return b, c
def jack(t, p, n, part): # terrier: white; B: tan head with a white blaze, C: patches of the third colour
    z = p[:, 2]; ax = np.abs(p[:, 0]); hy, hz = t['hy'], t['hz']
    if part == 'ear': return np.ones(len(p)), np.zeros(len(p))
    if part == 'jaw': return np.zeros(len(p)), np.zeros(len(p))
    hd = mn(ed(z - hz + .015, .025), ed(p[:, 1] - hy + .035, .02), ed(ax - .010 - .03 * ed(z - hz - .07, .02), .008), ed(hz + .092 - z, .015))
    return mx(hd, mn(ball(p, (0, .55 + t['up'], -.27), .095), np.ones(len(p)))), mx(ball(p, (.09, .51 + t['up'], .02), .085), ball(p, (0, .56, -.30), .05) * 0)
def pit(t, p, n, part): # B: nothing; C: white chest, toes, blaze
    z = p[:, 2]; ax = np.abs(p[:, 0]); y = p[:, 1] - t['up']; hy, hz = t['hy'], t['hz']
    if part == 'ear': return np.zeros(len(p)), np.zeros(len(p))
    if part == 'jaw': return np.zeros(len(p)), np.full(len(p), .9)
    return np.zeros(len(p)), mx(mn(ed(.445 - y, .03), ed(z - .205, .03), ed(.075 - ax, .03)), ed(.052 - p[:, 1], .02), mn(ed(.008 - ax, .008), ed(z - hz - .05, .02), ed(p[:, 1] - hy + .02, .02)), mn(ed(hy - .018 - p[:, 1], .012), ed(z - hz - .07, .02)))
def gold(t, p, n, part): # C: pale feathering
    y = p[:, 1] - t['up']; return np.zeros(len(p)), mx(ed(.40 - y, .10) * .8, ed(-p[:, 2] - .27, .05) * ed(.47 - y, .06) * .9)
def corgi(t, p, n, part): # C: white legs, chest, collar, blaze, muzzle
    y = p[:, 1] - t['up']; z = p[:, 2]; ax = np.abs(p[:, 0]); hy, hz = t['hy'], t['hz']
    if part == 'ear': return np.zeros(len(p)), np.zeros(len(p))
    if part == 'jaw': return np.zeros(len(p)), np.ones(len(p))
    return np.zeros(len(p)), mx(ed(.10 - p[:, 1], .03), mn(ed(.385 - y, .03), ed(z + .25, .05)), mn(ed(z - .20, .03), ed(.045 - np.abs(p[:, 1] - (.50 + t['up']) - .55 * (.29 - z)) * .7, .02)), mn(ed(.011 + .02 * ed(z - hz - .07, .02) - ax, .01), ed(z - hz - .02, .02), ed(p[:, 1] - hy + .06, .02)), mn(ed(z - hz - .085, .02), ed(hy + .03 - p[:, 1], .02)))

# ---------- the other four-legged ones, from their own joints ----------
# S E C T: shoulder, elbow, wrist, front foot; P K Q R: hip, knee, hock, hind foot (x, y, z); r: how thick at each
def beast(name, trunk, neck, head, S, E, C, T, P, K, Q, R, fr, hr, foot, tail, tris=700, far=110, vox=0.004, keep=.3, thigh=.62, soft=.012, ao=.05, hoof=False, kshank=.9):
    A = Animal(name, QB, 1.0); b = A.body; b.tris = tris; b.far = far; b.vox = vox; A.info.update(soft=soft, ao=ao)
    for (bn, a, c, ra, rb, k, bl) in trunk: b.cone(bn, a, c, ra, rb, (1, 0, 0), k, bl)
    for (a, c, ra, rb, k, bl) in neck: b.cone('neck', a, c, ra, rb, (1, 0, 0), k, bl)
    for h in head: (b.lr if h[1][0] else b.cone)('head', *h)
    bl = fr[1] * .7
    b.lr('chest', (S[0] * .72, S[1] + (S[1] - E[1]) * .75, S[2] - (S[2] - E[2]) * .9), S, fr[0], fr[0], (1, 0, 0), .6, fr[0] * .6)
    b.lr('fu', S, E, fr[0], fr[1], (1, 0, 0), .8, fr[0] * .5).lr('ff', E, C, fr[1] * .9, fr[2], bl=bl).lr('ff', C, T, fr[2], fr[3], bl=bl * .7)
    b.lr('ht', P, K, hr[0], hr[1], (1, 0, 0), thigh, hr[0] * .5).lr('hs', K, Q, hr[1] * .85, hr[2], (1, 0, 0), kshank, hr[1] * .5).lr('hm', Q, R, hr[2], hr[3], bl=hr[2] * .6)
    fw, fl = foot
    if hoof:
        h = A.part(HORN, 72, 0, vox * .8, 'hoof')
        for bn, t in (('fp', T), ('hp', R)): h.lr(bn, (t[0], fw * .95, t[2] + fl * .2), (t[0], fw * .75, t[2] + fl), fw, fw * .8, (0, 1, 0), .9, fw * .3); b.lr(bn, (t[0], fw * 1.9, t[2]), (t[0], fw * 1.5, t[2] + fl * .4), fw * .95, None, None, 1, fw * .5)
    else:
        for bn, t in (('fp', T), ('hp', R)): b.lr(bn, (t[0], fw * .92, t[2]), (t[0], fw * .75, t[2] + fl), fw, fw * .8, (0, 1, 0), .92, fw * .5)
    q = tail[0]; rr = tail[1]
    for i, bn in enumerate(('t1', 't2', 't3')): b.cone(bn, q[i], q[i + 1], rr[i], rr[i + 1], tail[2] if len(tail) > 2 else None, tail[3] if len(tail) > 2 else 1, max(rr[i] * .7, vox * 2))
    A.legs(fu=S, ff=E, fp=C, ht=P, hs=K, hm=Q, hp=R)
    A.joint(t1=q[0], t2=q[1], t3=q[2], neck=neck[0][0], head=neck[-1][1])
    zm = (P[2] + S[2]) / 2; ym = P[1]; A.joint(pelvis=(0, P[1], P[2] * .9), loin=(0, ym, zm - (S[2] - P[2]) * .18), chest=(0, ym, zm + (S[2] - P[2]) * .15))
    A.info.update(fz=T[2], hz=R[2])
    hd = V(neck[-1][1]); hr_ = max(h[2] for h in head)
    A.keep = lambda p: np.clip(mx(ed(p[:, 2] - (hd[2] - hr_ * .8), hr_ * .5) * ed(p[:, 1] - (hd[1] - hr_ * 1.6), hr_ * .5), .5 * ed(C[1] - p[:, 1], C[1] * .4), np.full(len(p), keep)), 0, 1)
    return A

def cat():
    A = beast('cat', [('chest', (0, .205, .10), (0, .212, .02), .064, .062, .74, .03), ('loin', (0, .212, 0), (0, .222, -.09), .061, .055, .78, .03), ('pelvis', (0, .222, -.10), (0, .222, -.14), .055, .047, .9, .03), ('chest', (0, .258, .08), (0, .262, -.06), .02, .02, 1, .03)],
        [((0, .238, .115), (0, .300, .172), .044, .034, .95, .025)],
        [((0, .312, .188), (0, .310, .200), .0385, .035, (1, 0, 0), 1, .015), ((.016, .298, .200), (.015, .294, .212), .024, .020, None, 1, .014), ((0, .300, .218), (0, .296, .230), .0185, .0135, (1, 0, 0), 1.25, .01), ((.007, .2935, .231), (.007, .2925, .234), .010, None, None, 1, .006)],
        (.036, .185, .118), (.037, .145, .085), (.034, .052, .092), (.034, .016, .102), (.032, .205, -.125), (.038, .140, -.085), (.036, .076, -.152), (.036, .016, -.132), (.026, .018, .0105, .0095), (.044, .027, .0105, .009), (.0115, .015),
        ([(0, .240, -.180), (0, .222, -.265), (0, .200, -.345), (0, .235, -.415)], [.0135, .012, .011, .007]), 760, 120, .0024, .28, .6, .007, .03)
    A.part(FUR, 26, 0, .0016, 'jaw').cone('jaw', (0, .281, .200), (0, .2815, .2255), .0125, .0085, (0, 1, 0), .8)
    A.part(SKIN, 12, 0, .0012, 'nose').cone('head', (0, .3035, .2425), (0, .3005, .2425), .0042, .003)
    A.part(FUR, 52, 16, .0016, 'ear').lr('ear', (.0225, .334, .184), (.032, .372, .188), .019, .003, (.35, 0, 1), .3, .006)
    A.joint(jaw=(0, .285, .195), earL=(.022, .336, .184), earR=(-.022, .336, .184))
    A.eyes((.010, .312, .198), (.36, .06, .93), .0092, .5); A.collar((0, .275, .149), (0, .300, .172), .011, 10, .0025)
    def coat(p, n, part):
        ax = np.abs(p[:, 0]); y, z = p[:, 1], p[:, 2]
        if part == 'ear': return np.where(n[:, 2] > .3, .1, .7), np.where(n[:, 2] > .3, .3, 0)
        if part == 'jaw': return np.zeros(len(p)), np.ones(len(p))
        return ed(y - .225, .05), mx(mn(ed(.040 - y, .012), np.ones(len(p))), mn(ed(.21 - y + .5 * np.maximum(0, z - .12), .016), ed(z - .085, .02), ed(.034 - ax, .012)), mn(ed(z - .212, .008), ed(.302 - y, .008)))
    A.coat = coat; return A
def squirrel():
    A = beast('squirrel', [('chest', (0, .072, .050), (0, .076, .010), .032, .036, .88, .015), ('loin', (0, .078, 0), (0, .082, -.035), .038, .041, .9, .015), ('pelvis', (0, .080, -.040), (0, .076, -.060), .041, .034, .95, .015)],
        [((0, .084, .058), (0, .108, .082), .024, .020, 1, .012)],
        [((0, .114, .090), (0, .110, .102), .0205, .016, (1, 0, 0), .95, .008), ((0, .107, .110), (0, .103, .120), .0105, .0065, None, 1, .008)],
        (.018, .062, .055), (.021, .042, .040), (.019, .018, .050), (.019, .008, .056), (.022, .070, -.045), (.028, .046, -.018), (.027, .030, -.062), (.027, .008, -.050), (.013, .0085, .0055, .005), (.027, .016, .0065, .0055), (.0068, .016),
        ([(0, .078, -.080), (0, .098, -.116), (0, .178, -.108), (0, .222, -.146)], [.015, .033, .036, .020], (1, 0, 0), .85), 520, 90, .0018, .3, .7, .004, .015)
    A.part(FUR, 28, 8, .0011, 'ear').lr('ear', (.0125, .128, .084), (.0165, .146, .083), .0078, .003, (.5, 0, 1), .35, .003); A.joint(earL=(.0125, .128, .084), earR=(-.0125, .128, .084), jaw=(0, .1, .1))
    A.eyes((.004, .113, .096), (.85, .12, .5), .0052, .4)
    A.coat = lambda p, n, part: (np.where(part == 'ear', .3, ed(-p[:, 2] - .085, .02) * ed(np.abs(p[:, 0]) - .010, .02) * .8), mx(mn(ed(.062 - p[:, 1], .012), ed(p[:, 2] + .05, .02), ed(.018 - np.abs(p[:, 0]), .010)), ed(np.abs(p[:, 0]) - .017, .012) * ed(-p[:, 2] - .10, .02) * .9)); return A
def rabbit():
    A = beast('rabbit', [('chest', (0, .092, .070), (0, .108, .010), .042, .054, .85, .02), ('loin', (0, .110, 0), (0, .116, -.055), .058, .062, .88, .02), ('pelvis', (0, .108, -.060), (0, .098, -.085), .060, .046, .95, .02)],
        [((0, .112, .085), (0, .150, .118), .034, .028, 1, .016)],
        [((0, .158, .128), (0, .152, .146), .0285, .022, (1, 0, 0), .9, .012), ((0, .148, .156), (0, .144, .166), .0165, .012, (1, 0, 0), .95, .01)],
        (.024, .080, .078), (.027, .055, .058), (.024, .024, .070), (.024, .009, .078), (.030, .095, -.055), (.038, .062, -.015), (.036, .038, -.080), (.036, .010, -.055), (.018, .011, .0075, .007), (.044, .024, .009, .008), (.0095, .034),
        ([(0, .110, -.118), (0, .118, -.128), (0, .124, -.134), (0, .130, -.138)], [.020, .021, .019, .014]), 560, 100, .0022, .3, .7, .006, .025)
    A.part(FUR, 60, 24, .0016, 'ear').lr('ear', (.012, .180, .118), (.022, .222, .104), .0095, .0135, (.6, .1, .8), .3, .006).lr('ear', (.022, .222, .104), (.027, .262, .092), .0135, .004, (.6, .1, .8), .28, .006); A.joint(earL=(.012, .180, .118), earR=(-.012, .180, .118), jaw=(0, .14, .14))
    A.eyes((.006, .158, .136), (.9, .1, .42), .0078, .4)
    A.coat = lambda p, n, part: (np.where(n[:, 2] > .3, .0, .3) if part == 'ear' else ed(p[:, 1] - .15, .06) * .5, np.zeros(len(p)) if part == 'ear' else mx(ed(-p[:, 2] - .112, .008), ed(.052 - p[:, 1], .014) * .9, mn(ed(.150 - p[:, 1], .012), ed(p[:, 2] - .125, .012)) * .8)); return A
def deer(): # a white-tailed doe
    A = beast('deer', [('chest', (0, .72, .26), (0, .755, .02), .175, .165, .70, .06), ('loin', (0, .76, 0), (0, .795, -.24), .160, .130, .76, .06), ('pelvis', (0, .80, -.26), (0, .79, -.36), .135, .105, .82, .06), ('chest', (0, .91, .20), (0, .90, -.1), .04, .03, 1, .08)],
        [((0, .82, .30), (0, 1.02, .46), .115, .072, .72, .07), ((0, 1.02, .46), (0, 1.19, .535), .072, .058, .8, .04)],
        [((0, 1.225, .555), (0, 1.215, .620), .066, .056, (1, 0, 0), .88, .03), ((0, 1.200, .650), (0, 1.155, .775), .048, .029, (1, 0, 0), .86, .03), ((.024, 1.200, .60), (.02, 1.180, .65), .036, .03, None, 1, .03)],
        (.085, .66, .315), (.088, .555, .215), (.080, .290, .235), (.078, .045, .245), (.075, .78, -.33), (.090, .575, -.245), (.080, .365, -.440), (.078, .045, -.395), (.066, .044, .0185, .0155), (.125, .066, .021, .016), (.021, .032),
        ([(0, .845, -.455), (0, .800, -.505), (0, .735, -.535), (0, .665, -.545)], [.028, .036, .036, .012], (0, .3, 1), .6), 900, 140, .007, .28, .55, .02, .09, True)
    A.part(FUR, 24, 0, .004, 'jaw').cone('jaw', (0, 1.155, .625), (0, 1.128, .752), .028, .017, (1, 0, 0), .8)
    A.part(SKIN, 18, 8, .0035, 'nose').cone('head', (0, 1.166, .800), (0, 1.154, .803), .0165, .013)
    A.part(FUR, 64, 24, .004, 'ear').lr('ear', (.045, 1.268, .535), (.105, 1.318, .525), .027, .038, (.2, -.2, 1), .28, .01).lr('ear', (.105, 1.318, .525), (.165, 1.362, .518), .038, .008, (.2, -.2, 1), .24, .02)
    A.joint(jaw=(0, 1.165, .60), earL=(.045, 1.268, .535), earR=(-.045, 1.268, .535)); A.eyes((.015, 1.225, .605), (.86, .14, .42), .0165, .4)
    def coat(p, n, part):
        ax = np.abs(p[:, 0]); y, z = p[:, 1], p[:, 2]
        if part == 'ear': return np.where(n[:, 2] > .3, 0, .4), np.where(n[:, 2] > .3, .8, 0)
        if part == 'jaw': return np.zeros(len(p)), np.ones(len(p))
        ey = both(p, (.056, 1.232, .625), .034, .014)
        return mx(ed(y - .88, .12) * ed(.42 - z, .05) * .6, mn(ed(z - .765, .015), ed(y - 1.145, .01)), ed(z + .5, .02) * 0), mx(mn(ed(.62 - y, .035), ed(z + .42, .05), ed(.075 - ax + .3 * np.maximum(0, .58 - y), .03), ed(y - .50, .04)), mn(ed(-z - .44, .02), ed(y - .5, .05), mx(ed(-n[:, 2] * .1 - .02, .03), ed(-z - .47, .02)), ed(.055 - ax, .02)), mn(ed(1.165 - y, .02), ed(z - .52, .02), ed(y - 1.03, .03), ed(.66 - z, .03)), ey * .62, mn(ed(1.145 - y, .012), ed(z - .70, .02)))
    A.coat = coat; return A
def possum():
    A = beast('possum', [('chest', (0, .140, .10), (0, .150, .02), .068, .080, .88, .03), ('loin', (0, .152, 0), (0, .158, -.09), .083, .084, .9, .03), ('pelvis', (0, .152, -.10), (0, .140, -.15), .080, .058, .95, .03)],
        [((0, .150, .13), (0, .160, .195), .056, .042, 1, .025)],
        [((0, .162, .215), (0, .152, .250), .039, .030, (1, 0, 0), .95, .015), ((0, .147, .265), (0, .138, .325), .023, .0095, None, 1, .015)],
        (.042, .115, .115), (.050, .085, .080), (.046, .035, .092), (.046, .012, .102), (.042, .125, -.115), (.054, .080, -.070), (.050, .045, -.130), (.050, .012, -.112), (.032, .022, .011, .010), (.052, .030, .012, .010), (.012, .022),
        ([(0, .135, -.200), (0, .120, -.330), (0, .105, -.450), (0, .125, -.560)], [.020, .0125, .0095, .005]), 640, 110, .003, .28, .7, .009, .035)
    A.part(PINK, 12, 0, .0016, 'nose').cone('head', (0, .139, .334), (0, .137, .335), .0075); A.part(FUR, 24, 0, .0016, 'jaw').cone('jaw', (0, .130, .250), (0, .1275, .308), .014, .0065, (0, 1, 0), .8)
    A.part(SKIN, 44, 10, .0018, 'ears').lr('ear', (.026, .196, .200), (.040, .216, .196), .012, .0155, (.4, 0, 1), .25, .006); A.joint(jaw=(0, .136, .235), earL=(.026, .194, .2), earR=(-.026, .194, .2)); A.eyes((.006, .160, .245), (.6, .45, .66), .0062, .4)
    A.coat = lambda p, n, part: (mx(ed(.055 - p[:, 1], .02), ed(p[:, 1] - .19, .05) * .45), mx(ed(p[:, 2] - .185, .02), mn(ed(-p[:, 2] - .235, .015), np.ones(len(p))))); return A
def raccoon():
    A = beast('raccoon', [('chest', (0, .175, .09), (0, .200, .0), .070, .092, .85, .03), ('loin', (0, .205, -.01), (0, .215, -.10), .096, .100, .88, .03), ('pelvis', (0, .205, -.11), (0, .185, -.15), .094, .070, .95, .03)],
        [((0, .195, .12), (0, .222, .180), .058, .048, 1, .03)],
        [((0, .230, .205), (0, .222, .232), .053, .042, (1, 0, 0), 1.08, .02), ((.032, .214, .215), (.03, .21, .22), .034, .03, None, 1, .02), ((0, .212, .255), (0, .202, .298), .026, .013, None, 1, .016)],
        (.045, .150, .105), (.052, .110, .070), (.048, .042, .085), (.048, .013, .098), (.045, .175, -.115), (.058, .110, -.065), (.052, .060, -.135), (.052, .013, -.112), (.034, .023, .012, .011), (.062, .034, .013, .011), (.0135, .026),
        ([(0, .185, -.205), (0, .165, -.290), (0, .140, -.370), (0, .125, -.440)], [.034, .042, .038, .016]), 700, 110, .0034, .28, .7, .01, .04)
    A.part(SKIN, 14, 0, .002, 'nose').cone('head', (0, .205, .311), (0, .201, .312), .0088); A.part(FUR, 24, 0, .002, 'jaw').cone('jaw', (0, .190, .235), (0, .188, .283), .016, .009, (0, 1, 0), .8)
    A.part(FUR, 44, 14, .002, 'ear').lr('ear', (.036, .272, .195), (.050, .300, .194), .020, .009, (.4, 0, 1), .3, .006); A.joint(jaw=(0, .198, .22), earL=(.036, .27, .195), earR=(-.036, .27, .195)); A.eyes((.012, .222, .230), (.5, .16, .85), .0072, .4)
    def coat(p, n, part): # B: the black mask, tail rings and paws; C: white brows and muzzle
        ax = np.abs(p[:, 0]); y, z = p[:, 1], p[:, 2]
        if part == 'ear': return np.where(n[:, 2] > .3, .2, .6), np.where(n[:, 2] > .3, .8, 0)
        if part == 'jaw': return np.zeros(len(p)), np.ones(len(p))
        m = mn(both(p, (.040, .224, .238), .030, .012), np.ones(len(p))); rg = mn(ed(np.sin((z + .19) * 78) * .012, .012), ed(-z - .2, .01))
        return mx(m, rg, ed(.05 - y, .015)), mn(1 - m, mx(mn(ed(.018 - np.abs(y - .254), .008), ed(z - .205, .01)), mn(ed(z - .258, .01), ed(ax - .006, .008))))
    A.coat = coat; return A
def goat():
    A = beast('goat', [('chest', (0, .53, .20), (0, .545, .02), .145, .160, .78, .05), ('loin', (0, .545, 0), (0, .560, -.20), .168, .145, .85, .05), ('pelvis', (0, .575, -.22), (0, .565, -.30), .120, .095, .85, .05), ('chest', (0, .685, .16), (0, .685, -.15), .03, .03, 1, .06)],
        [((0, .62, .25), (0, .80, .38), .098, .064, .75, .05)],
        [((0, .835, .400), (0, .822, .455), .060, .054, (1, 0, 0), .9, .025), ((0, .805, .490), (0, .752, .575), .045, .031, (1, 0, 0), .92, .025)],
        (.085, .47, .245), (.088, .375, .165), (.080, .185, .180), (.080, .040, .185), (.080, .56, -.27), (.092, .39, -.195), (.082, .235, -.335), (.080, .040, -.305), (.058, .038, .0215, .0185), (.095, .056, .023, .019), (.022, .026),
        ([(0, .655, -.375), (0, .69, -.405), (0, .72, -.41), (0, .745, -.40)], [.022, .026, .022, .012], (0, .5, 1), .7), 820, 130, .0055, .28, .6, .016, .07, True)
    A.part(FUR, 24, 0, .004, 'jaw').cone('jaw', (0, .765, .455), (0, .722, .558), .027, .020, (1, 0, 0), .9); A.part(FUR, 20, 0, .004, 'beard').cone('jaw', (0, .720, .535), (0, .64, .525), .018, .005)
    A.part(FUR, 48, 18, .0035, 'ear').lr('ear', (.048, .842, .398), (.125, .815, .420), .021, .013, (.2, 1, .3), .3, .01); h = A.part(HORN, 72, 24, .0035, 'horn').lr('head', (.024, .885, .392), (.036, .965, .345), .0165, .012, bl=.01).lr('head', (.036, .965, .345), (.050, 1.005, .255), .012, .005, bl=.01)
    A.part(SKIN, 12, 0, .003, 'nose').cone('head', (0, .752, .603), (0, .742, .600), .016, .013, (0, 0, 1), .7); A.joint(jaw=(0, .775, .44), earL=(.048, .842, .398), earR=(-.048, .842, .398)); A.eyes((.015, .832, .445), (.88, .1, .4), .0135, .4)
    A.coat = lambda p, n, part: (mx(mn(ed(p[:, 1] - .67, .06), ed(.2 - p[:, 2], .05)) * .5, ed(.12 - p[:, 1], .05) * .7), np.zeros(len(p))); return A
def sheep():
    A = beast('sheep', [('chest', (0, .50, .20), (0, .52, .02), .185, .205, .88, .05), ('loin', (0, .52, 0), (0, .53, -.20), .210, .200, .90, .05), ('pelvis', (0, .53, -.22), (0, .51, -.30), .190, .150, .92, .05), ('chest', (0, .66, .2), (0, .68, -.2), .08, .08, 1, .06)],
        [((0, .60, .27), (0, .72, .385), .130, .092, .9, .05)],
        [((0, .745, .425), (0, .735, .470), .064, .056, (1, 0, 0), .92, .012), ((0, .725, .500), (0, .682, .575), .047, .034, (1, 0, 0), .92, .025)],
        (.10, .42, .235), (.10, .33, .170), (.092, .165, .182), (.092, .038, .186), (.095, .47, -.27), (.105, .33, -.200), (.094, .205, -.315), (.092, .038, -.290), (.085, .055, .024, .020), (.125, .070, .025, .020), (.023, .026),
        ([(0, .57, -.41), (0, .51, -.45), (0, .45, -.455), (0, .40, -.45)], [.035, .035, .03, .018]), 900, 140, .0058, .32, .7, .016, .08, True)
    b = A.body; rs = np.random.RandomState(4)
    for i in range(90): # the fleece: clumps all over
        z = rs.uniform(-.36, .30); a = rs.uniform(-1.9, 1.9); r = .165 if z > .2 or z < -.28 else .196; b.cone('chest' if z > .05 else 'loin' if z > -.18 else 'pelvis', (math.sin(a) * r * .9, .535 + math.cos(a) * r, z), (math.sin(a) * r * .9, .535 + math.cos(a) * r, z + .005), rs.uniform(.03, .045), bl=.018)
    for i in range(16): a = rs.uniform(-2, 2); t = rs.uniform(.1, 1); b.cone('neck', (math.sin(a) * .085, .60 + .15 * t + math.cos(a) * .085, .27 + .11 * t), (math.sin(a) * .085, .60 + .15 * t + math.cos(a) * .085, .275 + .11 * t), .035, bl=.018)
    for i in range(5): b.cone('head', (rs.uniform(-.03, .03), .80 + rs.uniform(-.01, .01), .40 + rs.uniform(-.02, .03)), (0, .80, .41), .028, bl=.015)
    A.part(FUR, 24, 0, .004, 'jaw').cone('jaw', (0, .690, .475), (0, .655, .558), .028, .021, (1, 0, 0), .9); A.part(FUR, 48, 18, .0035, 'ear').lr('ear', (.055, .752, .415), (.130, .720, .430), .021, .012, (.2, 1, .3), .3, .01)
    A.part(SKIN, 12, 0, .003, 'nose').cone('head', (0, .688, .605), (0, .676, .600), .017, .013, (0, 0, 1), .7); A.joint(jaw=(0, .70, .45), earL=(.055, .752, .415), earR=(-.055, .752, .415)); A.eyes((.015, .752, .462), (.88, .1, .4), .013, .4)
    A.coat = lambda p, n, part: (np.ones(len(p)) if part in ('ear', 'jaw') else mx(mn(ed(p[:, 2] - .435, .015), ed(.79 - p[:, 1], .02)), ed(.30 - p[:, 1], .03)), np.zeros(len(p))); return A
def pig():
    A = beast('pig', [('chest', (0, .43, .28), (0, .45, .02), .195, .215, .84, .06), ('loin', (0, .45, 0), (0, .46, -.24), .220, .205, .88, .06), ('pelvis', (0, .46, -.26), (0, .44, -.36), .200, .160, .92, .06)],
        [((0, .46, .32), (0, .475, .45), .185, .140, .9, .06)],
        [((0, .478, .49), (0, .455, .56), .125, .095, (1, 0, 0), .95, .04), ((.05, .41, .49), (.045, .40, .54), .075, .06, None, 1, .05), ((0, .430, .60), (0, .400, .690), .072, .050, (1, 0, 0), 1.0, .04)],
        (.115, .33, .32), (.115, .250, .265), (.108, .120, .275), (.108, .036, .280), (.11, .40, -.32), (.122, .260, -.255), (.110, .155, -.360), (.108, .036, -.335), (.095, .062, .034, .029), (.135, .080, .036, .030), (.030, .026),
        ([(0, .52, -.50), (0, .55, -.535), (.02, .52, -.555), (0, .50, -.535)], [.014, .011, .010, .007]), 820, 130, .0062, .28, .7, .02, .08, True)
    A.part(PINK, 24, 10, .004, 'nose').cone('head', (0, .398, .728), (0, .390, .728), .046, None, (0, .25, 1), .35); A.part(FUR, 24, 0, .005, 'jaw').cone('jaw', (0, .355, .555), (0, .345, .665), .046, .030, (0, 1, 0), .8)
    A.part(FUR, 52, 20, .0045, 'ear').lr('ear', (.075, .575, .475), (.115, .600, .545), .045, .040, (.3, 1, -.3), .22, .02).lr('ear', (.115, .600, .545), (.125, .535, .610), .040, .010, (.3, .6, .6), .22, .02)
    A.joint(jaw=(0, .37, .53), earL=(.075, .575, .475), earR=(-.075, .575, .475)); A.eyes((.03, .500, .54), (.62, .2, .72), .0125, .4)
    A.coat = lambda p, n, part: (np.zeros(len(p)), np.zeros(len(p))); return A
def llama():
    A = beast('llama', [('chest', (0, .98, .30), (0, 1.0, .02), .205, .225, .84, .08), ('loin', (0, 1.0, 0), (0, 1.02, -.26), .225, .210, .86, .08), ('pelvis', (0, 1.02, -.28), (0, 1.0, -.38), .205, .16, .92, .08), ('chest', (0, 1.17, .2), (0, 1.17, -.25), .06, .06, 1, .08)],
        [((0, 1.10, .35), (0, 1.32, .47), .18, .128, .88, .08), ((0, 1.32, .47), (0, 1.60, .50), .128, .10, .92, .05)],
        [((0, 1.655, .515), (0, 1.645, .575), .078, .064, (1, 0, 0), .92, .03), ((0, 1.62, .62), (0, 1.585, .700), .050, .038, (1, 0, 0), .95, .03), ((0, 1.73, .505), (0, 1.735, .52), .05, .045, None, 1, .04)],
        (.115, .88, .34), (.115, .72, .255), (.10, .36, .27), (.098, .05, .275), (.105, .98, -.34), (.12, .72, -.255), (.102, .44, -.43), (.10, .05, -.40), (.12, .085, .048, .034), (.165, .105, .05, .034), (.032, .045),
        ([(0, 1.13, -.50), (0, 1.10, -.58), (0, 1.0, -.62), (0, .90, -.62)], [.05, .06, .055, .025]), 900, 140, .0085, .28, .65, .025, .1, True)
    A.part(FUR, 24, 0, .006, 'jaw').cone('jaw', (0, 1.575, .575), (0, 1.548, .685), .034, .024, (1, 0, 0), .9); A.part(FUR, 56, 20, .005, 'ear').lr('ear', (.045, 1.735, .495), (.062, 1.82, .50), .024, .026, (.3, 0, 1), .3, .01).lr('ear', (.062, 1.82, .50), (.050, 1.90, .515), .026, .007, (.3, 0, 1), .3, .01)
    A.part(SKIN, 14, 0, .004, 'nose').cone('head', (0, 1.60, .735), (0, 1.588, .734), .018, .014, (0, 0, 1), .7); A.joint(jaw=(0, 1.585, .56), earL=(.045, 1.73, .495), earR=(-.045, 1.73, .495)); A.eyes((.02, 1.66, .57), (.85, .1, .5), .018, .4)
    A.coat = lambda p, n, part: (np.zeros(len(p)), mx(mn(ed(p[:, 2] - .56, .04), ed(1.68 - p[:, 1], .04)), ed(.42 - p[:, 1], .12)) * .8); return A

# ---------- birds ----------
def bird(name, tris, far, vox, body, neck, head, beak, eye, leg=None, folded=None, wings=None, tail=None, feet=None, soft=.004, ao=.02, coat=None, beakK=None):
    A = Animal(name, BB, 1.0); b = A.body; b.tris = tris; b.far = far; b.vox = vox; A.info.update(soft=soft, ao=ao, bird=1)
    for (a, c, ra, rb, k, bl) in body: b.cone('body', a, c, ra, rb, (1, 0, 0), k, bl)
    for (a, c, ra, rb, bl) in neck: b.cone('neck', a, c, ra, rb, None, 1, bl)
    for (a, c, ra, rb, bl) in head: b.cone('head', a, c, ra, rb, None, 1, bl)
    for (a, c, ra, rb, n, k, bl) in tail or []: b.cone('tail', a, c, ra, rb, n, k, bl)
    for (a, c, ra, rb, n, k, bl) in folded or []: b.lr('body', a, c, ra, rb, n, k, bl)
    bk = A.part(HORN, beak[1], beak[2], vox * .5, 'beak')
    for (a, c, ra, rb) in beak[0]: bk.cone('head', a, c, ra, rb, (0, 1, 0) if beakK else None, beakK or 1, .004)
    if eye: A.eyes(*eye)
    A.joint(body=(0, body[0][0][1], (body[0][0][2] + body[0][1][2]) / 2), neck=neck[0][0], head=head[0][0], tail=tail[0][0] if tail else (0, 0, 0))
    if leg: # hip, ankle, foot, thickness
        h, m, t, r = leg; l = A.part(SKIN, feet[1], 0, vox * .55, 'leg'); l.lr('lg', h, m, r, r * .8, None, 1, r * .5).lr('ft', m, t, r * .75, r * .7, None, 1, r * .5)
        for (dx, dz) in feet[0]: l.lr('ft', t, (t[0] + dx, r * .7, t[2] + dz), r * .75, r * .55, None, 1, r * .5)
        A.legs(lg=h, ft=m)
    if wings: # inner and outer panels: a flat, slightly swept blade on each side
        w = A.part(FUR, wings[0], wings[1], vox * .75, 'wing')
        for (bn, a, c, ra, rb, k) in wings[2]: w.lr(bn, a, c, ra, rb, (0, 1, 0), k, .006)
        A.legs(w1=wings[3], w2=wings[4])
    A.coat = coat; A.keep = lambda p: np.clip(mx(ed(np.linalg.norm(neck[0][0]) * 0 + p[:, 1] - head[0][0][1] + head[0][2] * 1.2, head[0][2]), np.full(len(p), .35)), 0, 1)
    return A
def pigeon(fly):
    y = .035 if fly else 0; Y = lambda q: (q[0], q[1] - .03 + (.0 if not fly else 0), q[2])
    c = lambda p, n, part: ((mx(mn(ed(-p[:, 2] - .015, .02), ed(np.abs(p[:, 0]) - .016, .012), ed(.15 + p[:, 2], .015)) * .9, ed(-p[:, 2] - .155, .006)) if part == 'body' else ed(np.abs(p[:, 0]) - .235, .03)), ed(p[:, 1] - .155, .02) * ed(p[:, 2] - .03, .02) if part == 'body' else np.zeros(len(p)))
    bd = [((0, .118, .035), (0, .116, -.03), .046, .044, .92, .02), ((0, .116, -.03), (0, .108, -.09), .042, .020, .95, .02)]; nk = [((0, .138, .060), (0, .182, .082), .032, .021, .015)]; hd = [((0, .198, .088), (0, .197, .094), .0195, .017, .008)]
    bk = ([((0, .196, .108), (0, .190, .130), .0055, .0025), ((0, .199, .110), (0, .198, .114), .0045, .003)], 12, 0); tl = [((0, .108, -.09), (0, .098, -.170), .022, .030, (0, 1, .1), .2, .015)]
    if not fly: return bird('pigeon', 148, 40, .0022, bd, nk, hd, bk, ((0, .200, .094), (.95, .1, .3), .0048, .4), ((.018, .080, .0), (.020, .030, -.004), (.020, .005, .004), .0042), [((.034, .128, .025), (.030, .114, -.060), .036, .024, (1, .15, 0), .42, .008), ((.030, .114, -.060), (.012, .106, -.135), .022, .008, (.8, .6, 0), .4, .008)], None, tl, ([(0, .024), (.013, .018), (-.013, .018), (0, -.016)], 46), coat=c)
    W = [('w1', (.030, .135, .030), (.130, .140, .040), .040, .038, .13), ('w1', (.035, .133, -.005), (.125, .138, -.002), .038, .040, .10), ('w2', (.130, .140, .040), (.235, .142, .010), .036, .026, .11), ('w2', (.150, .139, .000), (.265, .141, -.040), .038, .010, .1), ('w2', (.235, .142, .010), (.300, .143, -.030), .022, .006, .12)]
    return bird('pigeonfly', 108, 30, .0022, bd, nk, hd, bk, ((0, .200, .094), (.95, .1, .3), .0048, .4), None, None, (84, 24, W, (.026, .135, .02), (.130, .140, .02)), tl, coat=c)
def gull():
    W = [('w1', (.045, .050, .045), (.200, .070, .085), .055, .046, .13), ('w1', (.045, .048, .0), (.190, .067, .030), .050, .052, .1), ('w2', (.200, .070, .085), (.420, .055, .040), .042, .028, .11), ('w2', (.210, .068, .045), (.360, .058, .015), .045, .030, .1), ('w2', (.420, .055, .040), (.660, .025, -.075), .028, .006, .12)]
    return bird('gull', 116, 34, .0036, [((0, .02, .07), (0, .02, -.06), .056, .052, .95, .03), ((0, .02, -.06), (0, .024, -.17), .048, .020, .95, .03)], [((0, .03, .10), (0, .045, .150), .042, .031, .02)], [((0, .050, .172), (0, .048, .182), .029, .025, .012)],
        ([((0, .046, .200), (0, .040, .245), .0085, .004)], 14, 6), ((0, .055, .182), (.92, .15, .4), .0052, .4), None, None, (84, 28, W, (.035, .045, .03), (.200, .068, .06)), [((0, .024, -.16), (0, .022, -.250), .030, .046, (0, 1, 0), .16, .02)], soft=.008, ao=.03,
        coat=lambda p, n, part: ((ed(np.abs(p[:, 0]) - .52, .035), ed(n[:, 1] - .05, .3) * ed(np.abs(p[:, 0]) - .02, .02)) if part == 'wing' else (ed(-p[:, 2] - .205, .008) * ed(.23 + p[:, 2] * 1.0, .008) * 1.0, ed(p[:, 1] - .055, .012) * ed(.07 - p[:, 2], .03))))
def duck(): # floats at y = 0
    c = lambda p, n, part: (mx(mn(ed(p[:, 2] - .085 + .3 * np.maximum(0, .1 - p[:, 1]), .012), ed(p[:, 1] + .02, .02)), mn(ed(-p[:, 2] - .165, .012), ed(.13 - p[:, 1], .02))), mx(mn(ed(.006 - np.abs(p[:, 1] - .117 + .35 * (p[:, 2] - .13)), .007), ed(p[:, 2] - .06, .02)), mn(ed(-p[:, 2] - .19, .012), ed(p[:, 1] - .05, .02))))
    A = bird('duck', 186, 50, .0036, [((0, .025, .10), (0, .030, -.06), .074, .078, 1.05, .03), ((0, .035, -.06), (0, .055, -.17), .072, .036, 1.0, .03), ((0, .055, -.17), (0, .085, -.235), .036, .010, 1.3, .03)], [((0, .070, .125), (0, .150, .150), .043, .029, .025), ((0, .150, .150), (0, .180, .160), .028, .028, .02)], [((0, .198, .172), (0, .194, .190), .0325, .027, .015)],
        ([((0, .186, .212), (0, .178, .262), .0135, .0155)], 20, 8), ((0, .205, .186), (.9, .15, .42), .0056, .4), None, [((.052, .060, .06), (.045, .065, -.10), .050, .034, (1, .35, 0), .45, .012), ((.045, .065, -.10), (.012, .078, -.19), .034, .008, (.8, .7, 0), .4, .012)], soft=.01, ao=.04, coat=c, beakK=.45)
    return A
def goose(): # a Canada goose
    c = lambda p, n, part: (mx(ed(p[:, 1] - .50 + .8 * (p[:, 2] - .19), .012), ed(-p[:, 2] - .30, .02)) if part == 'body' else np.zeros(len(p)), mx(mn(both(p, (.032, .762, .262), .021, .010), ed(p[:, 2] - .235, .01)), mn(ed(-p[:, 2] - .20, .025), ed(.33 - p[:, 1], .02)), mn(ed(p[:, 2] - .13, .03), ed(.44 - p[:, 1], .03)) * .85))
    return bird('goose', 460, 80, .0052, [((0, .345, .13), (0, .350, -.06), .110, .118, .98, .04), ((0, .350, -.06), (0, .345, -.22), .112, .055, .98, .04), ((0, .345, -.22), (0, .350, -.33), .050, .014, 1.3, .03)], [((0, .400, .19), (0, .52, .265), .068, .038, .05), ((0, .52, .265), (0, .74, .245), .033, .028, .03)], [((0, .775, .262), (0, .770, .285), .037, .030, .02)],
        ([((0, .765, .312), (0, .752, .362), .018, .010)], 20, 8), ((0, .785, .282), (.9, .2, .4), .0068, .4), ((.058, .27, -.02), (.062, .115, -.035), (.062, .012, -.01), .0125), [((.085, .385, .10), (.080, .370, -.10), .085, .062, (1, .2, 0), .42, .02), ((.080, .370, -.10), (.030, .365, -.27), .060, .014, (.8, .6, 0), .4, .02)], None, None, ([(0, .070), (.035, .058), (-.035, .058)], 80), soft=.012, ao=.05, coat=c)
def emu():
    A = bird('emu', 620, 110, .008, [((0, 1.02, .16), (0, 1.06, -.08), .19, .22, .92, .08), ((0, 1.05, -.08), (0, .98, -.30), .21, .12, .95, .08), ((0, .96, -.28), (0, .80, -.40), .10, .03, 1.1, .08)], [((0, 1.12, .26), (0, 1.32, .40), .10, .052, .07), ((0, 1.32, .40), (0, 1.62, .42), .046, .036, .04)], [((0, 1.665, .435), (0, 1.660, .465), .046, .038, .03)],
        ([((0, 1.655, .495), (0, 1.640, .580), .021, .008)], 20, 8), ((0, 1.675, .462), (.92, .15, .35), .013, .4), ((.105, .90, .02), (.115, .44, -.06), (.115, .035, -.02), .034), None, None, None, ([(0, .13), (.05, .10), (-.05, .10)], 130), soft=.025, ao=.1,
        coat=lambda p, n, part: (mx(ed(p[:, 1] - 1.68, .03), ed(p[:, 1] - 1.15, .1) * .4), mn(ed(p[:, 1] - 1.38, .06), ed(1.66 - p[:, 1], .02)) * .8))
    A.body.lr('lg', (.10, .92, .02), (.112, .56, -.03), .105, .042, None, 1, .05); return A

ALL = {
    'lab': lambda: dog('lab', 1.0, coat=plain, cheek=1.05, girth=1.05, tuck=1.08),
    'shepherd': lambda: dog('shepherd', 1.07, leg=1.03, slope=.10, muzL=1.22, muzR=.92, skull=1.0, ear='big', tail='bush', coat=shep, ruff=.85, feather=.7, length=1.05, stop=1.3),
    'husky': lambda: dog('husky', 0.98, leg=1.05, muzL=1.02, muzR=.95, ear='up', tail='curl', coat=husky, ruff=1.12, feather=.75, girth=1.03, tuck=1.05),
    'beagle': lambda: dog('beagle', .68, leg=.90, ear='long', tail='up', coat=tri, girth=1.02, muzR=1.06, skull=1.1, length=1.02),
    'terrier': lambda: dog('terrier', .56, leg=.98, ear='fold', tail='up', coat=jack, girth=.96, muzL=1.02, skull=1.16, length=.92, bone=1.0, tuck=.95),
    'pitbull': lambda: dog('pitbull', .90, leg=.94, ear='rose', tail='whip', coat=pit, girth=1.10, chest=1.05, tuck=.88, muzL=.78, muzR=1.24, skull=1.12, cheek=1.22, neckR=1.18, bone=1.1, neckL=.92),
    'golden': lambda: dog('golden', 1.0, ear='flop', tail='plume', coat=gold, girth=1.03, tuck=1.06, ruff=1.08, feather=1.15, cheek=1.0, muzR=1.02),
    'corgi': lambda: dog('corgi', .72, leg=.52, ear='big', tail='nub', coat=corgi, girth=1.06, ruff=1.1, length=1.12, skull=1.1, muzL=.95, tuck=1.08, feather=.5, neckL=.95),
    'cat': cat, 'squirrel': squirrel, 'rabbit': rabbit, 'deer': deer, 'possum': possum, 'raccoon': raccoon, 'goat': goat, 'sheep': sheep, 'pig': pig, 'llama': llama,
    'pigeon': lambda: pigeon(False), 'pigeonfly': lambda: pigeon(True), 'gull': gull, 'duck': duck, 'goose': goose, 'emu': emu }

# ---------- the file: a JSON head, then each mesh (positions 16 bit, everything else bytes) ----------
def write(list_, path):
    head, blobs, at = [], [], 0
    for A in list_:
        e = {'n': A.name, 'J': [[round(float(c) * A.scale, 4) for c in A.J[b]] for b in A.B], 'i': {k: v for k, v in A.info.items() if k in ('bird', 'collar')}, 'L': []}
        e['i']['fz'] = round(A.info.get('fz', 0) * A.scale, 4); e['i']['hz'] = round(A.info.get('hz', 0) * A.scale, 4)
        for (P, N, K, M, B, W, F) in A.out:
            q = float(np.abs(P).max()) / 32767; nv = len(P)
            w8 = np.round(W * 255).astype(int); w8[:, 0] += 255 - w8.sum(1)
            blob = b''.join([np.round(P / q).astype('<i2').tobytes(), np.round(np.clip(N, -1, 1) * 127).astype('i1').tobytes(), np.round(np.clip(M, 0, 1) * 255).astype('u1').tobytes(), K.astype('u1').tobytes(), B.astype('u1').tobytes(), w8.astype('u1').tobytes()])
            blob += b'\0' * (-len(blob) % 2) + F.astype('<u2').tobytes(); blob += b'\0' * (-len(blob) % 4)
            e['L'].append([at, nv, len(F) * 3, q]); blobs.append(blob); at += len(blob)
        head.append(e)
    js = json.dumps(head, separators=(',', ':')).encode(); js += b' ' * (-len(js) % 4)
    with open(path, 'wb') as f: f.write(struct.pack('<I', len(js)) + js + b''.join(blobs))
    print('wrote', path, (len(js) + at) // 1024, 'KB')

bpy.ops.wm.read_factory_settings(use_empty=True)
names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
write([ALL[n]().build() for n in (names or ALL)], os.environ.get('ANIMALS_OUT') or ROOT + 'assets/models/animals.bin')
