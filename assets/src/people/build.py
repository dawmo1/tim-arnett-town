# Builds assets/models/folk.bin and assets/textures/folk_l.webp / folk_m.webp: everything src/people/folk.js puts people
# together from. MH_DATA=<makehuman/data> BLENDER=<blender> MESHOPT=<meshoptimizer 0.22
# module> python3 assets/src/people/build.py [only layers named ...]     (a few minutes; cloth simulations are cached)
import sys
from garment import *
from pack import *
import forms

ROOT = os.path.abspath(HERE + '/../../..')
OUT = Pack(); LAY = {}
Q = lambda a: np.clip(np.round(a * 1e4), -32767, 32767).astype('i2')
nrm8 = lambda n: np.clip(np.round(n * 127), -127, 127).astype('i1')
uv16 = lambda u: np.clip(np.round(np.column_stack([u[:, 0], 1 - u[:, 1]]) * 65535), 0, 65535).astype('u2')
SK4 = 4


def order(lods):
    """the corners the far level uses first, then the middle's, then the rest: each level reads one run of memory"""
    a = np.concatenate([l.ravel() for l in lods[::-1]]); u, i = np.unique(a, return_index=True); return u[np.argsort(i)]


def build_skin():
    C0, F0, X0 = ref(0); T = tris(FVs); N = normals(X0, T); P = X0[VI]
    # parts that need the triangles are blown up in the simplifier's eyes: face, hands
    Z = P.copy(); hw = W0[VI][:, BI['head']]; fr = hw * smooth(P[:, 2], .02, .07) * smooth(P[:, 1], 1.47, 1.52) * smooth(-P[:, 1], -1.70, -1.66)
    hc = np.array([0, 1.6, .03]); Z = Z + (P - hc) * (1.1 * hw + 2.6 * fr)[:, None]
    for sd in 'LR':
        h = W0[VI][:, BI['hand' + sd]]; c = J['wr'] * [1 if sd == 'L' else -1, 1, 1]; Z += (P - c) * (1.7 * h)[:, None]
        a = W0[VI][:, BI['forearm' + sd]] + W0[VI][:, BI['upper_arm' + sd]]; Z += 0 * a[:, None]
    foot = (W0[VI][:, BI['footL']] + W0[VI][:, BI['footR']]) > .6  # (always inside a shoe)
    t = TRI[~foot[TRI].all(1)]
    at = np.concatenate([N[VI], W0[VI] * .5], 1)
    lods = simplify([(Z, at[:, :3], [.35, .35, .35], t, [6400, 2000, 430], {})])[0]
    use = order(lods); new = np.full(len(VI), -1); new[use] = np.arange(len(use)); lods = [new[l] for l in lods]
    v = VI[use]; bi, bw = topw(W0[v]); P0 = X0[v]; k1 = int(max(l.max() for l in lods[1:])) + 1; cut = lambda a: OUT.cut(a, k1 * (np.asarray(a).size // len(v)))
    h = dict(at1=k1, p=cut(Q(P0)), uv=cut(uv16(UVN[use])), slot=cut((~isHead[use]).astype('u1')), bi=cut(bi), bw=cut(bw), weld=cut(weld(P0).astype('u2')))
    h['body'] = []
    global BODYX; BODYX = [ref(b)[2] for b in range(8)]
    for b in range(8): h['body'].append(cut((Q(BODYX[b][v]).astype(int) - Q(P0)).astype('i2')))
    # faces: how each differs from the plain head of its gender, fading out down the neck
    hv = np.nonzero(W0[v][:, [BI['head'], BI['neck']]].sum(1) > .02)[0]; kh = int((hv < k1).sum()); h['hv'] = OUT.cut(hv.astype('u2'), kh); h['face'] = []
    global FACEX; FACEX = []
    for f in range(len(FACES)):
        C, Fi, g = face(f); X = Fi.x(C, W0); D = (X - BODYX[REF[g]]) * smooth(X0[:, 1] + .35 * X0[:, 2], 1.455, 1.51)[:, None]; FACEX.append(BODYX[REF[g]] + D); h['face'].append(OUT.cut(Q(D[v[hv]]), kh * 3))
    # moving shapes: jaw 1, lids 2, brows 3 on the plain head; grips 4 / 5; tattoo places on the arms 7
    ex = lambda *n: F0.x(C0 + sum(w * target('expression/units/caucasian/' + k) for k, w in n), W0) - X0
    jaw = ex(('mouth-open', .75)); lid = ex(('eye-left-closure', 1), ('eye-right-closure', 1)); brow = ex(('eyebrows-left-up', 1), ('eyebrows-right-up', 1), ('eyebrows-left-inner-up', .6), ('eyebrows-right-inner-up', .6))
    C1, _ = body(0); from hands import grip; G = F0.x(grip(C1), W0) - X0
    M = np.zeros((len(v), 4)); mag = np.column_stack([np.linalg.norm(a[v], axis=1) for a in (jaw, lid, brow)]); k = mag.argmax(1)
    for i, a in enumerate((jaw, lid, brow)): m = (k == i) & (mag.max(1) > 2e-4) & (hw[use] > .3); M[m, :3] = a[v][m]; M[m, 3] = i + 1
    for i, sd in enumerate('LR'): m = W0[v][:, BI['hand' + sd]] > .3; M[m, :3] = G[v][m]; M[m, 3] = 4 + i
    mm = np.clip(np.round(M * [32767 / .15] * 1), -32767, 32767); mm[:, 3] = M[:, 3]
    for sd, sx in (('L', 1), ('R', -1)):  # round the arm (0..1 from the back of it) and along it, for the tattoo layers
        arm = (W0[v][:, BI['forearm' + sd]] + W0[v][:, BI['upper_arm' + sd]] > .5) & (M[:, 3] == 0) & (~isHead[use]); S_ = J['sh'] * [sx, 1, 1]; w_ = J['wr'] * [sx, 1, 1]; d = w_ - S_; L = np.linalg.norm(d); d /= L
        q = P0 - S_; al = q @ d / L; e1 = np.array([0, 0, 1.]); e2 = np.cross(d, e1); an = np.arctan2(q @ e1, q @ e2 * sx) / (2 * np.pi) + .5
        m = arm & (al > 0) & (al < 1); mm[m, 0] = (an[m] * .5 + (0 if sd == 'L' else .5)) * 32767; mm[m, 1] = al[m] * 32767; mm[m, 3] = 7
    h['mor'] = cut(mm.astype('i2')); h['idx'] = [OUT.cut(l.astype('u2'), 0 if i == 0 else l.size) for i, l in enumerate(lods)]; OUT.h['skin'] = h
    print('skin', len(use), [len(l) for l in lods]); return dict(use=use, v=v, P=P0, W=W0[v], lods=lods, N=N[v], k1=k1)


def bind(P, W, sk, k=4):
    """each point hangs off the k nearest skin points moving with the same bones"""
    k1 = sk['k1']; a = np.concatenate([sk['P'][:k1], sk['W'][:k1] * .12], 1); d, i = cKDTree(a).query(np.concatenate([P, W * .12], 1), k=k); w = 1 / (d + .012)**2; w /= w.sum(1, keepdims=True); q = np.floor(w * 255 + .5).astype(int); q[:, 0] += 255 - q.sum(1)
    return i.astype('u2'), q.astype('u1')


def covered(sk, V, T, reach=.09, force=None, open_=False):
    """skin triangles that a garment hides, per level (a triangle counts once its corners and middle all do)"""
    sc = rs.EmbreeScene(); TriangleMesh(sc, V[T].astype('f4')); P, N = sk['Pb'], sk['Nb']; out = []
    def hit(p, n): return sc.run((p - n * .012).astype('f4'), n.astype('f4'), query='DISTANCE') < reach
    if open_: h1 = hit; hit = lambda p, n: (p[:, 1] > .82) & (p[:, 1] < .98) & (np.abs(p[:, 0]) < .24) | h1(p, n) & ((p[:, 1] > .80) | (h1(p - [0, .05, 0], n * [1, .2, 1]) & (p[:, 1] > V[:, 1].min() + .17)))  # (bare legs below: keep the skin up to well inside the hem)
    pv = hit(P, N)
    if force: pv = pv | force(P, sk['W']); h0 = hit; hit = lambda p, n: h0(p, n) | force(p, None)
    for i, l in enumerate(sk['lods']):
        c = P[l].mean(1); n = N[l].mean(1); n /= np.linalg.norm(n, axis=1, keepdims=True) + 1e-9; m = pv[l].all(1) & ((i == 2) | hit(c, n)); m = np.packbits(m, bitorder='little'); out.append(OUT.cut(m, 0 if i == 0 else m.size))
    return out


def put_part(name, V, W, T, uv, sk, ref_=0, targets=(1, .45, .12), N=None, ds=0, cover=True, seam=None, rigid=None, mor=None, opts=None, force=None, open_=False, under=None):
    """V, W, uv per vertex (already split at uv seams), T triangles; targets = share of the triangles left per level, or counts"""
    n = len(T); tg = [int(t if t > 2 else t * n) for t in targets]; Nn = N if N is not None else normals(V, weld(V)[T])[weld(V)]
    B = BODYX[ref_][sk['v']]; sk = dict(sk, P=B); at = np.concatenate([Nn, uv * .3], 1)
    if under is None: lods = simplify([(V, at, [.12] * 3 + [.6] * 2, T, tg, opts or {})])[0]
    else:  # (the strip of shirt in an open jacket is thinned out by itself, or the coarse levels lose it)
        m = under[T].all(1); a, b = simplify([(V, at, [.12] * 3 + [.6] * 2, T[~m], [max(60, t - u) for t, u in zip(tg, (260, 110, 110))], {}), (V, at, [.05] * 3 + [.2] * 2, T[m], [260, 110, 110], {})]); lods = [np.concatenate(q) for q in zip(a, b)]
    use = order(lods); new = np.full(len(V), -1); new[use] = np.arange(len(use)); lods = [new[l] for l in lods]; V, W, uv, Nn = V[use], W[use], uv[use], Nn[use]
    bi, bw = topw(W); b, w = bind(V, W, sk); k1 = int(max(l.max() for l in lods[1:])) + 1 if len(lods) > 1 else len(V); cut = lambda a: OUT.cut(a, k1 * (np.asarray(a).size // len(V))); h = dict(at1=k1, p=cut(Q(V)), uv=cut(uv16(uv)), bi=cut(bi), bw=cut(bw), bind=cut(b), bindw=cut(w), ref=ref_, idx=[OUT.cut(l.astype('u2'), 0 if i == 0 and len(lods) > 1 else l.size) for i, l in enumerate(lods)], ds=ds)
    if N is None: h['weld'] = cut(weld(V).astype('u2'))
    else: h['n'] = cut(nrm8(Nn))
    if cover: sk['Pb'] = B; sk['Nb'] = normals(BODYX[ref_], tris(FVs))[sk['v']]; h['cover'] = covered(sk, V, lods[0], force=force, open_=open_)
    OUT.h['parts'][name] = h; print(f'{name}: {len(V)} v', [len(l) for l in lods]); return h


def eyes(sk):
    """two proper eyeballs' fronts: a cap of rings, iris and pupil painted on the shared eye layer"""
    C, Fi, X = ref(0); Vs, Ts, us = [], [], []; k0 = 0
    for s in 'lr':
        E = X[np.unique(FV[GROUP == GROUPS.index(f'helper-{s}-eye')])]; c = (E.max(0) + E.min(0)) / 2; r = (E.max(0) - E.min(0))[1] / 2 * 1.0
        turn = axis(np.array([0, 1., 0]), np.radians(4 if s == 'l' else -4)); R_ = [0, .25, .5, .8, 1.1, 1.42]; n = 12
        for j, a in enumerate(R_):
            for i in range(n if j else 1): t = 2 * np.pi * i / n; d = turn @ np.array([np.sin(a) * np.cos(t), np.sin(a) * np.sin(t), np.cos(a)]); Vs.append(c + d * r); us.append([.5 + .5 * a / 1.45 * np.cos(t), .5 + .5 * a / 1.45 * np.sin(t)])
        id_ = lambda j, i: k0 if j == 0 else k0 + 1 + (j - 1) * n + i % n
        for j in range(len(R_) - 1):
            for i in range(n):
                if j == 0: Ts.append([id_(0, 0), id_(1, i), id_(1, i + 1)])
                else: Ts += [[id_(j, i), id_(j + 1, i), id_(j + 1, i + 1)], [id_(j, i), id_(j + 1, i + 1), id_(j, i + 1)]]
        k0 = len(Vs)
    V = np.array(Vs); W = np.zeros((len(V), len(BONES))); W[:, BI['head']] = 1; put_part('eyes', V, W, np.array(Ts), np.array(us) * .5, sk, targets=(1, .5, .1), cover=False)


def eye_layer(S=768):
    y, x = np.mgrid[0:S, 0:S]; u, v = (x + .5) / S * 2, (1 - (y + .5) / S) * 2; r = np.hypot(u - .5, v - .5) * 2; t = np.arctan2(v - .5, u - .5); L = np.ones((S, S)); M = np.ones((S, S))
    iris = smooth(-r, -.435, -.41); M = 1 - .5 * iris; ray = noise(1, 720, 2.2, 4)[0][((t + np.pi) / (2 * np.pi) * 719).astype(int)]
    L = L * (1 - iris) + iris * (.92 + .2 * ray - .75 * smooth(r, .3, .43) + .35 * smooth(-np.abs(r - .22), -.08, 0) + .25 * smooth(-(v - .5), 0, .12)); L *= 1 - .22 * smooth(r, .5, 1) ; pup = smooth(-r, -.17, -.145); L *= 1 - .96 * pup
    g = smooth(-np.hypot(u - .43, v - .60), -.045, -.03); L = L * (1 - g) + 2 * g; M = M * (1 - g) + g; L *= 1 - .3 * smooth(v, .55, .85) * (r > .4)
    return np.stack([np.clip(L * .5, 0, 1), M], 2)


def layer(name, a): LAY[name] = a.astype(np.float16)


SMALL = []


def small(name, a):
    """a small picture gets a quarter of a layer; its piece's uvs go through `tile` below"""
    if name not in SMALL: SMALL.append(name)
    k = SMALL.index(name); ln = f'small{k // 4}'; S = SZ; h = S // 2; p = round(.012 * S); q = cv2.resize(a.astype(np.float32), (h - 2 * p, h - 2 * p), interpolation=cv2.INTER_AREA); q = cv2.copyMakeBorder(q, p, p, p, p, cv2.BORDER_REPLICATE)
    if ln not in LAY: LAY[ln] = np.full((S, S, 2), .5, np.float32)
    LAY[ln][k % 4 // 2 * h:(k % 4 // 2 + 1) * h, k % 2 * h:(k % 2 + 1) * h] = q; OUT.h.setdefault('small', {})[name] = ln


def tile(name, uv): k = SMALL.index(name) % 4; e = .012 * 2 / 2; return e + np.clip(uv, 0, 1) * (.5 - 2 * e) + [(k % 2) * .5, .5 - (k // 2) * .5]


SMALLPX = 192


def write(S=512, q=(72, 78)):
    """the layers go into one sheet each for light and mask, 10 across"""
    names = list(LAY); cols = 10; rows = (len(names) + cols - 1) // cols; sh = np.zeros((2, rows * S, cols * S), 'u1')
    for i, n in enumerate(names):
        a = LAY[n].astype(np.float32); a = a if a.shape[0] == S else cv2.resize(a, (S, S), interpolation=cv2.INTER_AREA); y, x = i // cols * S, i % cols * S
        for k in range(2): sh[k, y:y + S, x:x + S] = np.clip(a[..., k] * 255 + .5, 0, 255)
    OUT.h['layers'] = names; OUT.h['cols'] = cols; OUT.h['bones'] = BONES; OUT.write(ROOT + '/assets/models/folk.bin'); OUT.late.write(ROOT + '/assets/models/folk_near.bin')
    from PIL import Image
    for k, n in enumerate('lm'): Image.fromarray(np.repeat(sh[k][..., None], 3, 2)).save(ROOT + f'/assets/textures/folk_{n}.webp', quality=q[k], method=5)
    for k, n in enumerate('lm'): Image.fromarray(np.repeat(cv2.resize(sh[k], (cols * SMALLPX, rows * SMALLPX), interpolation=cv2.INTER_AREA)[..., None], 3, 2)).save(ROOT + f'/assets/textures/folk_{n}s.webp', quality=q[k], method=6)  # (the small sheets everyone starts with, all Low ever has)
    for f in ('models/folk.bin', 'models/folk_near.bin', 'textures/folk_ls.webp', 'textures/folk_ms.webp', 'textures/folk_l.webp', 'textures/folk_m.webp'): print(f, os.path.getsize(ROOT + '/assets/' + f) // 1024, 'KB')
