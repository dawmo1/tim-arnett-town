# Hair, hats and the rest that's modelled here: caps of hair and cloth grown off the head by rays, tubes, lofted rings.
# A form is (V, uv, T, layer-square) pieces joined into one part; all of it rides on the head bone unless said.
from cloth import *

C0 = np.array([0, 1.645, -.012])
_H = {}


def headmesh(b=0):
    if b not in _H:
        X = ref(b)[2]; t = TRI[isHead[TRI].all(1)]; sc = rs.EmbreeScene(); al = tris(FVs); al = al[X[al].mean(1)[:, 1] > 1.40]; al = al[(np.abs(X[al].mean(1)[:, 0]) < .13)]; TriangleMesh(sc, X[al].astype('f4')); _H[b] = (sc, X, al)
    return _H[b]


def cast(D, b=0, c=C0):
    """how far the skin is from the head's middle in each direction (ears flattened)"""
    sc, X, _ = headmesh(b); s = D.shape; q = D.reshape(-1, 3); d = sc.run((c + q * .4).astype('f4'), (-q).astype('f4'), query='DISTANCE'); r = np.where(d < .39, .4 - d, .08); return r.reshape(s[:-1])


def smooth_ears(r, P, D):
    """rays that hit an ear use the head just round it"""
    ear = (np.abs(P[..., 0]) > .074) & (np.abs(P[..., 2] + .0) < .035) & (P[..., 1] < 1.68); return np.where(ear, np.minimum(r, .076 / np.maximum(np.abs(D[..., 0]), .3)), r)


def frame(p):
    p = np.array(p, float); p /= np.linalg.norm(p); a = np.cross([0, 1., 0] if abs(p[1]) < .9 else [0, 0, -1.], p); a /= np.linalg.norm(a); return p, a, np.cross(p, a)


# where hair stops on the skin: height by angle round the head (0 front, 180 back)
def line(front=1.702, temple=1.678, burn=1.596, ear=1.636, back=1.575, nape=1.530):
    A = [0, 28, 48, 60, 74, 82, 100, 116, 132, 155, 180]; Y = [front, front - .002, temple, temple - .035, burn + .008, burn, ear, ear - .012, back, nape + .008, nape]; return lambda az: np.interp(np.degrees(np.abs(az)), A, Y)


def shell(thick, edge=line(), pole=(0, 1, -.35), nu=36, nv=11, t0=0., inner=.0015, lift=0., b=0, vmap=(0, 1), post=None):
    """hair (or cloth) over the head: rows run from the pole out to the edge; thick(P, v, phi, az) in metres"""
    p, a, c = frame(pole); ph = np.linspace(0, 2 * np.pi, nu + 1); th = np.linspace(0, np.pi * .92, 260); D = np.cos(th)[None, :, None] * p + np.sin(th)[None, :, None] * (np.cos(ph)[:, None, None] * a + np.sin(ph)[:, None, None] * c); r = cast(D, b); P = C0 + D * r[..., None]; r = smooth_ears(r, P, D); P = C0 + D * r[..., None]
    az = np.arctan2(P[..., 0], P[..., 2] + .012); out = P[..., 1] < edge(az); k = np.argmax(out, 1); k[~out.any(1)] = 259; tm = th[k]; tm = np.convolve(np.r_[tm[-3:-1], tm, tm[1:3]], [.1, .2, .4, .2, .1], 'valid')
    v = np.linspace(0, 1, nv + 1)**.85; v = t0 + (1 - t0) * v; TH = tm[:, None] * v[None]; D = np.cos(TH)[..., None] * p + np.sin(TH)[..., None] * (np.cos(ph)[:, None, None] * a + np.sin(ph)[:, None, None] * c); r = cast(D, b); P = C0 + D * r[..., None]; r = smooth_ears(r, P, D); P = C0 + D * r[..., None]; az = np.arctan2(P[..., 0], P[..., 2] + .012)
    V_, PH = np.broadcast_to(v, TH.shape), np.broadcast_to(ph[:, None], TH.shape); t = thick(P, V_, PH, az); t = np.broadcast_to(t, TH.shape) * (1 - smooth(V_, .86, 1.0) * .8) + inner; N = D * .75 + np.array([0, .25, 0]); N /= np.linalg.norm(N, axis=-1, keepdims=True); Q = P + N * t[..., None]; Q[-1] = Q[0]; Q = post(Q, V_) if post else Q
    uv = np.stack([PH / (2 * np.pi), 1 - (vmap[0] + (vmap[1] - vmap[0]) * V_)], -1); return outward(grid(Q, uv))


def grid(Q, uv, flip=False):
    n, m = Q.shape[:2]; i = np.arange(n * m).reshape(n, m); a, b, c, d = i[:-1, :-1].ravel(), i[1:, :-1].ravel(), i[1:, 1:].ravel(), i[:-1, 1:].ravel(); T = np.concatenate([np.stack([a, b, c], 1), np.stack([a, c, d], 1)]); T = T[:, ::-1] if flip else T; V = Q.reshape(-1, 3); ar = np.linalg.norm(np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]), axis=1); return V, uv.reshape(-1, 2), T[ar > 1e-10]


def outward(p, c=C0):
    """turns a closed-ish piece the right way out"""
    V, uv, T = p; n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); return (V, uv, T[:, ::-1]) if (n * (V[T].mean(1) - c)).sum() < 0 else p


def tube(path, rad, n=7, uv=((0, 1), (0, 1)), flat=1., cap=True):
    path = np.array(path, float); m = len(path); t = np.gradient(path, axis=0); t /= np.linalg.norm(t, axis=1, keepdims=True); u0 = np.array([1., 0, .2]); Q = []; r = np.array([rad(k / (m - 1)) if callable(rad) else rad for k in range(m)])
    if cap: r[-1] = 1e-4
    for i in range(m):
        u0 = u0 - t[i] * (u0 @ t[i]); u0 /= np.linalg.norm(u0); w = np.cross(t[i], u0); a = np.linspace(0, 2 * np.pi, n + 1); Q.append(path[i] + r[i] * (np.cos(a)[:, None] * u0 + flat * np.sin(a)[:, None] * w))
    Q = np.array(Q).transpose(1, 0, 2); a, b = np.linspace(*uv[0], n + 1), 1 - np.linspace(*uv[1], m); U = np.stack(np.broadcast_arrays(a[:, None], b[None]), -1); return outward2(grid(Q, U), path)


def outward2(p, path):
    V, uv, T = p; M = V[T].mean(1); c = path[cKDTree(path).query(M)[1]]; n = np.cross(V[T[:, 1]] - V[T[:, 0]], V[T[:, 2]] - V[T[:, 0]]); return (V, uv, T[:, ::-1]) if (n * (M - c)).sum() < 0 else p


def loft(rings, v0=0., v1=1., u0=0., u1=1., c=None):
    """rings of points (each (n, 3), first = last) joined into a skin; v runs with the distance along"""
    Q = np.array(rings).transpose(1, 0, 2); d = np.r_[0, np.cumsum(np.linalg.norm(np.diff(Q, axis=1), axis=2).mean(0))]; d /= d[-1]; U = np.stack(np.broadcast_arrays(np.linspace(u0, u1, len(Q))[:, None], 1 - (v0 + (v1 - v0) * d)[None]), -1); p = grid(Q, U); return p if c is None else outward(p, np.array(c))


def oval(y, rx, rz, cz=0., n=28, sq=2., dy=None, front=None):
    a = np.linspace(-np.pi, np.pi, n + 1); s, c = np.sin(a), np.cos(a); k = (np.abs(s)**sq + np.abs(c)**sq)**(-1 / sq); z = rz * c * k
    if front is not None: z = np.where(c > 0, z * front, z)
    return np.stack([rx * s * k, y + (dy(a) if dy else 0 * a), cz + z], 1)


def join(*ps):
    V, U, T, o = [], [], [], 0
    for v, u, t in ps: V.append(v); U.append(u); T.append(t + o); o += len(v)
    return np.concatenate(V), np.concatenate(U), np.concatenate(T)


def quad(p, q):
    """into quarter q of the layer"""
    V, u, T = p; return V, .012 + u * .476 + [(q % 2) * .5, .5 - (q // 2) * .5], T


# ---- hair pictures: lightness and cover ----
def strands(S=768, seed=1, wave=0., clump=44, edge=.94, soft=.10, wild=0.):
    r = np.random.default_rng(seed); y, x = np.mgrid[0:S, 0:S].astype(float); warp = wave * np.sin(y / S * 2 * np.pi * 3 + noise(S, S, 60, seed) * 1.2) * 16 + noise(S, S, 40, seed + 5) * 4 * (y / S)
    def col(s, sd): n = cv2.GaussianBlur(np.tile(np.random.default_rng(sd).normal(size=(1, S)), (3, 3)), (0, 0), s)[1, S:2 * S]; return (n / n.std())[np.mod((x + warp).astype(int), S)]
    big, mid, fine = col(S / clump / 4, seed), col(4.2, seed + 1), col(1.0, seed + 2); L = 1 + .11 * big + .11 * mid + .12 * fine; L *= 1 - .22 * smooth(-big, .5, 1.6); L *= 1 + .22 * np.exp(-((y / S - .38) / .10)**2) - .16 * smooth(y / S, .6, 1.)
    e = edge - soft * 1.15 * np.clip(.9 + .55 * mid + .75 * fine + .25 * big, 0, 2.6) * .55; a = smooth(e - y / S, -.012, .012); return np.stack([np.clip(L * .5, .06, 1), a], 2)


def curls(S=768, seed=4, size=15, edge=.93):
    r = np.random.default_rng(seed); im = np.zeros((S, S)); z = np.full((S, S), -9.); y, x = np.mgrid[0:S, 0:S].astype(float); n = int(2.6 * (S / size)**2)
    for k in range(n):
        cx, cy, rr = r.uniform(0, S), r.uniform(0, S), size * r.uniform(.55, 1.25); h = r.uniform(0, 1); x0, x1, y0, y1 = [int(np.clip(v, 0, S)) for v in (cx - rr, cx + rr + 1, cy - rr, cy + rr + 1)]
        if x1 <= x0 or y1 <= y0: continue
        X, Y = x[y0:y1, x0:x1] - cx, y[y0:y1, x0:x1] - cy; d = np.hypot(X, Y) / rr; m = (d < 1) & (h > z[y0:y1, x0:x1]); l = .62 + .5 * np.sqrt(np.clip(1 - d * d, 0, 1)) * (.72 - .4 * Y / rr) + .16 * np.sin(d * 9 + np.arctan2(Y, X) * 1.0) ; im[y0:y1, x0:x1][m] = l[m]; z[y0:y1, x0:x1][m] = h
    e = edge + .018 * noise(S, S, 5, 3); return np.stack([np.clip(im * .56, 0, 1), smooth(e - y / S, -.01, .01)], 2)


def fuzz(S=768, seed=6):
    """clipped short: dots with skin between, thinning out at the edge"""
    y = np.mgrid[0:S, 0:S][0] / S; n = noise(S, S, 1.15, seed); m = noise(S, S, 14, seed + 1); L = .92 + .16 * noise(S, S, 1.6, seed + 2) + .07 * m; a = smooth(n + 1.75 - 3.2 * smooth(y, .72, 1.0) + .25 * m, -.15, .15); return np.stack([np.clip(L * .5, 0, 1), a], 2)


# ---- the hair styles: (piece, layer, both sides) ----
def lump(sc, k=0): return lambda P: n3(P, sc, 70 + k)


def hairs():
    H = {}; az0 = lambda az: np.abs(np.degrees(az)); up = lambda P, a=1.70, b=1.76: smooth(P[..., 1], a, b)
    clumps = lambda ph, v, n, sd=1: np.sin(ph * n + 2.2 * np.sin(ph * 3 + sd) + v * 1.5) * .5 + .5
    H['crew'] = (shell(lambda P, v, ph, az: .006 + .009 * up(P) + .0025 * lump(.02)(P)), 'hair_a')
    H['buzz'] = (shell(lambda P, v, ph, az: .0022, nu=28, nv=8), 'hair_b')
    H['curly'] = (shell(lambda P, v, ph, az: (.022 + .014 * up(P) + .010 * lump(.026, 1)(P) + .005 * lump(.012, 2)(P)), line(front=1.698, temple=1.672), nu=44, nv=13), 'hair_c')
    def ball_(P):
        c = np.array([0, 1.690, -.018]); d = P - C0; r = np.linalg.norm(d, axis=-1); d = d / r[..., None]; s_ = np.array([.130, .118, .134]); o, q = (C0 - c) / s_, d / s_; A, B_, C_ = (q * q).sum(-1), (q * o).sum(-1), (o * o).sum() - 1; return np.maximum((-B_ + np.sqrt(np.maximum(B_ * B_ - A * C_, 0))) / A - r, .004)
    H['afro'] = (shell(lambda P, v, ph, az: (ball_(P) + .005 * lump(.022, 3)(P)) * (1 - .55 * smooth(v, .84, 1.)), line(front=1.700, temple=1.674, ear=1.622), nu=52, nv=18), 'hair_c')
    H['mohawk'] = (mohawk(), 'hair_a')
    H['short'] = (shell(lambda P, v, ph, az: .0025 + .007 * (1 - smooth(v, .72, 1)) + .015 * up(P, 1.68, 1.735) + .007 * np.exp(-((P[..., 2] - .075) / .035)**2) * up(P, 1.685, 1.72) + .005 * clumps(ph, v, 17) + .004 * lump(.028, 5)(P), line(front=1.700, temple=1.672), pole=(.10, 1, -.42), nu=52, nv=15, vmap=(0, .90)), 'hair_a')
    H['sidepart'] = (shell(lambda P, v, ph, az: .010 + .014 * up(P, 1.68, 1.735) + .010 * np.exp(-((P[..., 2] - .07) / .04)**2) * up(P, 1.69, 1.73) + .004 * clumps(ph, v, 21) + .003 * lump(.03, 12)(P), line(front=1.704, temple=1.678), pole=(.62, 1, .35), nu=52, nv=15, vmap=(0, .93)), 'hair_a')
    def lock(s, k): t = np.linspace(0, 1, 9); x = s * (.058 + .030 * np.sin(np.pi * np.clip(t * .72, 0, 1)) + .004 * k); y = 1.722 - .195 * t + .020 * k * t; z = .078 - .030 * t + .012 * np.sin(t * 5 + k) - .012 * k; return tube(np.stack([x, y, z], 1), lambda q: .0105 * (1 - .75 * q**2), n=6, uv=((.1 + .3 * k, .4 + .3 * k), (0, .8)), flat=.55)
    H['locks'] = (join(*[lock(s, k) for s in (1, -1) for k in (0, 1)]), 'hair_a')  # (loose strands framing the face when the rest is tied back)
    H['balding'] = (balding(), 'hair_a')
    H['slick'] = (shell(lambda P, v, ph, az: .010 + .008 * up(P) + .003 * clumps(ph, v, 22), line(front=1.706, temple=1.686), pole=(0, .25, -1), nu=48, nv=14, vmap=(0, .90)), 'hair_a')
    H['pompadour'] = (shell(lambda P, v, ph, az: .008 + .032 * np.exp(-((P[..., 2] - .060) / .036)**2) * up(P, 1.69, 1.735) * np.exp(-(P[..., 0] / .058)**4) + .013 * up(P) + .003 * clumps(ph, v, 24), line(front=1.706, temple=1.686), pole=(0, .25, -1), nu=52, nv=20, vmap=(0, .86)), 'hair_a')
    H['fade'] = (shell(lambda P, v, ph, az: .0015 + .021 * smooth(P[..., 1], 1.69, 1.735) + .003 * lump(.018, 4)(P) * up(P), nu=40, nv=13), 'hair_f')
    def flat(Q, v):
        k = smooth(Q[..., 1], 1.66, 1.70) * smooth(-v, -.95, -.80); Q = Q.copy(); Q[..., 1] = Q[..., 1] * (1 - k) + k * (1.770 + .10 * Q[..., 2] * .35 + .0015 * lump(.01, 5)(Q)); e = np.hypot(Q[..., 0] / .083, (Q[..., 2] + .012) / .103); q = np.maximum(e, 1e-3); f = np.where(k > .02, np.clip(q * 1.12, 0, 1.0) / q, 1); f = 1 + (f - 1) * k; Q[..., 0] *= f; Q[..., 2] = (Q[..., 2] + .012) * f - .012; return Q
    H['flattop'] = (shell(lambda P, v, ph, az: .003 + .010 * up(P, 1.68, 1.72), pole=(0, 1, 0), nu=44, nv=18, post=flat), 'hair_f')
    H['spiky'] = (shell(lambda P, v, ph, az: .008 + .034 * up(P, 1.685, 1.735) * np.maximum(0, lump(.021, 6)(P) + .35)**1.3 + .004 * clumps(ph, v, 26), nu=56, nv=16), 'hair_a')
    H['cornrows'] = (shell(lambda P, v, ph, az: .0035 + .0075 * np.abs(np.sin(P[..., 0] / .0145 * np.pi / 1.0 + .0)), line(front=1.704, temple=1.685), pole=(0, .62, .78), nu=64, nv=12), 'hair_k')
    H['pixie'] = (join(shell(lambda P, v, ph, az: .013 + .013 * up(P, 1.66, 1.74) + .005 * clumps(ph, v, 19) + .004 * lump(.03, 7)(P), line(front=1.700, temple=1.665, burn=1.590, ear=1.625), pole=(.45, 1, .1), nu=48, nv=13), fringe()), 'hair_a')
    tie = shell(lambda P, v, ph, az: .009 + .006 * up(P) + .0025 * clumps(ph, v, 26), line(front=1.705, temple=1.686), pole=(0, .30, -.95), nu=44, nv=13, vmap=(0, .88))
    H['bun'] = (join(tie, ball([0, 1.735, -.125], .042)), 'hair_a')
    H['manbun'] = (join(shell(lambda P, v, ph, az: .009 + .006 * up(P) + .0025 * clumps(ph, v, 26), line(front=1.705, temple=1.686), pole=(0, 1, -.55), nu=44, nv=13, vmap=(0, .88)), ball([0, 1.785, -.072], .034)), 'hair_a')
    H['dreads'] = (locks(45, .0088, .20, 9, 1.60), 'hair_d')
    H['braids'] = (locks(48, .0068, .27, 9, 1.60, braid=True), 'hair_d')
    H['mullet'] = (join(shell(lambda P, v, ph, az: .011 + .014 * up(P) + .005 * lump(.02, 8)(P) + .004 * clumps(ph, v, 22) + .012 * smooth(az0(az), 110, 160) * smooth(v, .3, .8) * (1 - smooth(v, .9, 1)), nu=44, nv=13), curtain(1.42, 1.62, 100)), 'hair_a')
    return H


def ball(c, r, n=14, sq=.85):
    a = np.linspace(0, np.pi, 9); R = [np.array(c) + np.stack([r * np.sin(q) * np.sin(p), r * np.cos(q) * sq * (1 + .06 * np.sin(p * 5 + q * 4)), r * np.sin(q) * np.cos(p)], 1) for q in a for p in [np.linspace(-np.pi, np.pi, n + 1)]]; return loft(R, .1, .7, c=c)


def mohawk():
    n = 17; ps = []; t = np.linspace(.62, 2.75, n); r = cast(np.stack([0 * t, np.sin(t), np.cos(t)], 1)); R = []
    for i in range(n):
        d = np.array([0, np.sin(t[i]), np.cos(t[i])]); b = C0 + d * r[i]; h = .062 * np.sin(np.pi * np.clip(i / (n - 1), .05, .95))**.6 + .012 * ((i % 2) - .5); w = .021; R.append(np.array([b + [w, 0, 0] - d * .006, b + [w * .8, 0, 0] + d * h * .5, b + [.004, 0, 0] + d * h, b + [-.004, 0, 0] + d * h, b + [-w * .8, 0, 0] + d * h * .5, b + [-w, 0, 0] - d * .006]))
    Q = np.array(R); U = np.stack(np.broadcast_arrays(np.linspace(0, .5, n)[:, None], np.array([.15, .5, .85, .85, .5, .15])[None]), -1); return outward(grid(Q, U), C0)


def balding():
    top = lambda az: np.interp(np.degrees(np.abs(az)), [0, 50, 62, 80, 120, 180], [1.5, 1.60, 1.690, 1.700, 1.715, 1.712]); bot = line(); a = np.radians(np.linspace(58, 302, 40)); R = []
    for k, t in enumerate(np.linspace(0, 1, 7)):
        P = []
        for q in a:
            z = q if q <= np.pi else q - 2 * np.pi; y = top(z) * (1 - t) + bot(z) * t; d0 = np.array([np.sin(q), 0, np.cos(q)]); lo, hi = -1.2, 1.4
            for _ in range(18):
                e = (lo + hi) / 2; d = d0 * np.cos(e) + [0, np.sin(e), 0]; r = cast(d[None])[0]; Y = (C0 + d * r)[1]
                if Y < y: lo = e
                else: hi = e
            p = C0 + d * r; r = smooth_ears(np.array([r]), p[None], d[None])[0]; P.append(C0 + d * (r + .002 + .012 * np.sin(np.pi * np.clip(t * .9 + .05, 0, 1))))
        R.append(np.array(P))
    return loft(R, .55, 1., c=C0)


def fringe():
    ph = np.linspace(-1.0, .75, 14); R = []
    for t in np.linspace(0, 1, 6): R.append(np.array([C0 + np.array([np.sin(p + .25 * t), 0, np.cos(p + .25 * t)]) * (.095 + .016 * np.sin(np.pi * min(1, t * .8 + .15))) + [0, .100 - .062 * t - .03 * t * abs(p) * .3, .008] for p in ph]))
    return loft(R, .35, 1., c=C0)


def locks(n, r, ln, seg, y0, braid=False):
    rg = np.random.default_rng(5); base = shell(lambda P, v, ph, az: .008 + .005 * np.abs(np.sin(ph * 14)), line(front=1.704, temple=1.685), pole=(0, 1, -.1), nu=56, nv=9, vmap=(0, .45)); ps = [base]
    for i in range(n):
        lay = i % 3; q = np.radians((72, 46, 24)[lay] + (360 - 2 * (72, 46, 24)[lay]) * (i // 3 + .5) / (n // 3)); el = (.25, .62, 1.0)[lay]; L_ = ln * rg.uniform(.82, 1.1); path = []
        for e in np.linspace(el, -.12, 3 + lay * 2): d = np.array([np.sin(q) * np.cos(e), np.sin(e), np.cos(q) * np.cos(e)]); path.append(C0 + d * (smooth_ears(cast(d[None]), (C0 + d * cast(d[None])[0])[None], d[None])[0] + r * .7 + .006 + .004 * lay))
        out = np.array([np.sin(q), 0, np.cos(q)]); p = path[-1]; w0 = rg.normal(size=2) * .008
        for k in range(1, seg + 1):
            t = k / seg; h = p + out * (.010 * np.sin(t * 2.2)) - [0, L_ * t, 0] + np.array([w0[0], 0, w0[1]]) * t; f = np.hypot(h[0], h[2] + .01); m = .10 + .07 * smooth(1.50 - h[1], 0, .10); h[[0, 2]] *= max(1, (m if h[1] < 1.50 else f) / max(f, .02)); path.append(h)
        ps.append(tube(np.array(path), (lambda t: r * (1 - .25 * t) * min(1, .5 + t * 5)) if not braid else (lambda t: r * (1 + .28 * abs(np.sin(t * 26))) * (1 - .3 * t) * min(1, .5 + t * 5)), 5, ((i % 8 / 8, i % 8 / 8 + .12), (.5, .86))))
    return join(*ps)


def curtain(y1, y0, half, n=20):
    a = np.radians(np.linspace(180 - half * .62, 180 + half * .62, n)); R = []
    for t in np.linspace(0, 1, 7):
        y = y0 + (y1 - y0) * t; R.append(np.array([[np.sin(q) * (.078 - .008 * t + .004 * np.sin(q * 9)), y + .02 * abs(np.sin(q)) * t, -.012 + np.cos(q) * (.092 - .012 * t + .03 * t * t)] for q in a]))
    return loft(R, .35, 1., c=[0, 1.52, 0])


def scalp_ring(y, grow=0., n=28):
    """the head's outline at a height, hair and all"""
    a = np.linspace(-np.pi, np.pi, n + 1); out = []
    for q in a:
        c = C0 * [1, 0, 1] + [0, y, 0]; d = np.array([np.sin(q), 0, np.cos(q)]); r = cast(d[None], c=c)[0]; r = min(r, .079 / max(abs(d[0]), .35)); out.append(c + d * (r + grow))
    P = np.array(out); P[-1] = P[0]; return P


def tilt(P, back=.0, piv=(1.70, -.01)):
    """tips a ring: the front up, the back down"""
    P = P.copy(); z, y = P[:, 2] - piv[1], P[:, 1] - piv[0]; c, s = np.cos(back), np.sin(back); P[:, 1] = piv[0] + y * c + z * s; P[:, 2] = piv[1] + z * c - y * s; return P


def brim(ring, ln, drop=.012, curve=.022, half=1.05, th=.0035, n=17, v=(.72, .99), u=(.02, .60)):
    """a cap's peak, top and underside"""
    a = np.linspace(-np.pi, np.pi, len(ring)); b = np.linspace(-half, half, n); R0 = np.stack([np.interp(b, a, ring[:, k]) for k in range(3)], 1); k = np.cos(b / half * np.pi / 2)**.55; rows = []
    for t in np.linspace(0, 1, 5): P = R0.copy(); P[:, 2] += ln * k * t - .002 * (1 - t); P[:, 0] *= 1 + .06 * t; P[:, 1] -= drop * t + curve * (P[:, 0] / .085)**2 * t; rows.append(P)
    Q = np.array(rows).transpose(1, 0, 2); U = np.stack(np.broadcast_arrays(np.linspace(*u, n)[:, None], np.linspace(1 - v[0], 1 - v[1], 5)[None]), -1); a = outward(grid(Q, U), [0, 1.5, .1]); b = grid(Q - [0, th, 0], U); b = outward(b, [0, 1.9, .1]); return join(a, b)


def dome(ring, h, sq=2.4, rows=7, v=(.0, .7), top=.0, peak=None):
    """a crown rising from a ring to height h"""
    c = ring[:-1].mean(0); R = []
    for t in np.linspace(1, 0, rows):
        k = (1 - t**sq)**(1 / sq); P = c + (ring - c) * [max(t, 1e-3)] * 1.0; P[:, 1] = c[1] + (ring[:, 1] - c[1]) * t + h * k; 
        if peak is not None: P = peak(P, t)
        R.append(P)
    return loft(R[::-1], v[0], v[1], c=c)


def hats():
    """each hat: (piece, name of its picture). Picture rows: 0-.7 crown (top to rim), .72-1 peak or brim"""
    H = {}; r = scalp_ring(1.678, .011)
    capring = tilt(scalp_ring(1.672, .013), .015); H['cap'] = join(dome(capring, .112, 2.5), brim(capring, .096, drop=.020))
    front = lambda P, t: P + np.stack([0 * P[:, 0], .020 * np.exp(-((P[:, 2] - .05) / .035)**2) * (t > .25) * (t < .97), .010 * np.exp(-((P[:, 2] - .08) / .03)**2) * (t < .97)], 1)
    H['trucker'] = join(dome(capring, .122, 3.0, peak=front), brim(capring, .096, drop=.020, curve=.026))
    q = scalp_ring(1.660, .013); q = tilt(q, .16); lump_ = lambda P, t: P + (P - [0, 1.7, -.02]) * (.04 * n3(P, .03, 91))[:, None]; H['beanie'] = join(dome(q, .134, 2.3, 8, (.0, .72), peak=lump_), loft([q * [1.0, 1, 1] + [0, .036, 0], (q - [0, 0, -.012]) * [1.075, 1, 1.06] + [0, .034, -.012], (q - [0, 0, -.012]) * [1.085, 1, 1.07] + [0, .004, -.012], q - [0, .004, 0]], .74, .99, c=[0, 1.68, 0]))
    p = tilt(scalp_ring(1.680, .009), .06); wide = (p - [0, 0, -.012]) * [1.36, 1, 1.30] + [0, .058, -.010]; wide[:, 1] += .016 * np.clip(wide[:, 2] / .12, -.4, 1); topc = wide.mean(0); H['police'] = join(loft([p, p * [1.02, 1, 1.02] + [0, .034, 0]], .52, .70, c=[0, 1.7, 0]), loft([p * [1.02, 1, 1.02] + [0, .034, 0], wide, (wide - topc) * [.94, 1, .94] + topc + [0, .022, 0], (wide - topc) * [.5, 1, .5] + topc + [0, .040, 0], (wide - topc) * [.01, 1, .01] + topc + [0, .046, 0]], .50, .02, c=[0, 1.72, 0]), brim(p, .050, drop=.030, curve=.016, half=.95))
    h = tilt(scalp_ring(1.682, .018), .05); lip = lambda k, y: (h - [0, 0, -.012]) * [k, 1, k * 1.02] + [0, y, -.012]; H['hard'] = join(dome(h, .124, 2.2), loft([h, lip(1.10, -.004), lip(1.11, -.009), lip(1.0, -.006)], .72, .90, c=[0, 1.70, 0]), brim(h, .050, drop=.012, curve=.012, half=1.15, u=(.02, .6), v=(.91, .99)), ridge(h, .124))
    f = tilt(scalp_ring(1.684, .018), .05); a = np.linspace(-np.pi, np.pi, 29); w = .030 + .055 * smooth(np.abs(a), 1.6, 3.0) + .012 * np.exp(-(a / .6)**2); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); o = f + d * w[:, None] - np.stack([0 * a, .012 + .034 * smooth(np.abs(a), 1.8, 3.1), 0 * a], 1); shield = shieldpiece(f)
    H['fire'] = join(dome(f, .130, 2.1), loft([f, o, o - [0, .004, 0], f - [0, .004, 0]], .72, .94, c=[0, 1.72, 0]), ridge(f, .130), shield)
    sr = scalp_ring(1.692, .024); a = np.linspace(-np.pi, np.pi, 29); sr[:, 1] -= .052 * smooth(np.abs(a), .75, 1.25); sr[:, 1] -= .004; H['swat'] = join(dome(sr, .124, 2.3, 8, peak=lambda P, t: P), loft([sr, sr * [1.02, 1, 1.02] - [0, .006, 0], sr * [.97, 1, .97] - [0, .004, 0]], .72, .80, c=[0, 1.7, 0]), goggles(sr))
    c = tilt(scalp_ring(1.678, .011), .05); a = np.linspace(-np.pi, np.pi, 29); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); up = .046 * np.abs(np.sin(a))**2.2; o1 = c + d * .045 + np.stack([0 * a, up * .35 - .004, 0 * a], 1); o2 = c + d * .092 + np.stack([0 * a, up - .012 * np.cos(a)**2, 0 * a], 1); o2[:, 0] *= .90
    pinch = lambda P, t: P * np.array([1 - .30 * smooth(P[:, 2], .0, .08) * (t < .9), 1 + 0 * P[:, 2], 1 + 0 * P[:, 2]]).T - np.stack([0 * a, .030 * np.exp(-(P[:, 0] / .022)**2) * (t < .55), 0 * a], 1)
    H['cowboy'] = join(dome(c, .132, 3.4, 9, peak=pinch), loft([c, o1, o2, o2 - [0, .003, 0], c - [0, .003, 0]], .72, .99, c=[0, 1.70, 0]))
    b = tilt(scalp_ring(1.676, .013), .04); o = b + d * .042 - [0, .034, 0]; H['bucket'] = join(dome(b * [1, 1, 1], .100, 4.5), loft([b, o, o - [0, .003, 0], b - [0, .003, 0]], .72, .99, c=[0, 1.69, 0])); return H


def ridge(ring, h):
    """the raised rib over a helmet"""
    c = ring[:-1].mean(0); t = np.linspace(.08, np.pi - .08, 13); z = np.interp(np.cos(t), [-1, 1], [ring[:, 2].min(), ring[:, 2].max()]); y = c[1] + h * np.sin(t)**.86; w = .012; e = .008; R = [np.stack([np.full(13, x), y + k, z], 1) for x, k in ((w, -.008), (w * .7, e), (-w * .7, e), (-w, -.008))]; return loft(R, .3, .4, c=c)


def shieldpiece(ring):
    z = ring[:, 2].max() - .008; P = np.array([[[x * w, 1.700 + y, z + .012 - .03 * (y / .1)**1.5 - .10 * abs(x * w)] for x in np.linspace(-1, 1, 7)] for y, w in ((0, .020), (.02, .030), (.06, .034), (.085, .030), (.10, .012))]); U = np.stack(np.broadcast_arrays(np.linspace(.05, .30, 7)[None], np.linspace(.0, .055, 5)[:, None]), -1); return outward(grid(P, U), [0, 1.7, 0])


def goggles(ring):
    P = []; n = 11; b = np.linspace(-.95, .95, n); c = np.array([0, 0, -.012])
    for y, k in ((1.742, .000), (1.744, .014), (1.722, .017), (1.704, .014), (1.704, .0)): P.append(np.array([[np.sin(q) * (.094 + k), y, -.012 + np.cos(q) * (.112 + k) - max(0, y - 1.71) * .25] for q in b]))
    return loft(P, .84, .98, .05, .55, c=[0, 1.72, 0])


def glasses(kind):
    """frames that sit on the nose and ears: rims, bridge, arms, lenses (uv: frame in the first half, glass in the second)"""
    ps = []; X = ref(0)[2]; e = [X[np.unique(FV[GROUP == GROUPS.index(f'helper-{s}-eye')])].mean(0) for s in 'lr']; zf = 0.012 + max(e[0][2], e[1][2]) + .012; y0 = e[0][1] - .002; w, h = (.0265, .0195) if kind == 'shades' else (.0245, .0180)
    fr = lambda k0, k1: ((.02, .45), (k0, k1))
    for q in e:
        s = np.sign(q[0]); a = np.linspace(0, 2 * np.pi, 19); sx = np.sign(np.cos(a)) * np.abs(np.cos(a))**.72; sy = np.sign(np.sin(a)) * np.abs(np.sin(a))**.78; cx = s * .0318; bow = lambda x: zf - 2.6 * x**2; x = cx + w * sx; y = y0 + h * sy * (1 + (.12 * s * sx if kind == 'shades' else 0)); P = np.stack([x, y, bow(x)], 1); ps.append(tube(P, .0019 if kind != 'shades' else .0026, 5, fr(.1, .9), cap=False))
        C = np.array([[cx, y0, bow(cx) + .002]]); Q = np.stack([C.repeat(19, 0), P * .5 + C * .5 + [0, 0, .001], P], 1)
        U = np.stack([.75 + (Q[..., 0] - cx) / w * .2, .5 + (Q[..., 1] - y0) / h * .4], -1); ps.append(outward(grid(Q, U), [0, y0, 0]))
        t0 = np.array([s * (abs(cx) + w), y0 + .006, bow(abs(cx) + w)]); side = lambda z, y: s * max(cast(np.array([[s, 0, 0.]]), c=np.array([0, y, z]))[0] + .0035, .06); ps.append(tube([t0, [side(.058, y0 + .005), y0 + .005, .058], [side(.035, y0 + .004), y0 + .004, .035], [side(.018, y0 + .003), y0 + .003, .018], [side(.018, y0) + s * .002, y0 + .001, .0]], .0022, 4, fr(.2, .8)))
    ps.append(tube([[-.0085, y0 + .004, zf - .001], [0, y0 + .007, zf + .001], [.0085, y0 + .004, zf - .001]], .0021, 5, fr(.1, .3), cap=False)); return join(*ps)


def hood():
    """a hood lying down the back of the neck"""
    a = np.radians(np.linspace(28, 332, 30)); R = []
    for r, y, back in ((.072, 1.470, .0), (.092, 1.492, .016), (.112, 1.482, .040), (.118, 1.452, .058), (.104, 1.418, .066), (.082, 1.405, .058)):
        k = smooth(-np.cos(a), -.8, .9); R.append(np.stack([np.sin(a) * (r + .006), 1.430 + (y - 1.430) * (.45 + .55 * k) + .010 * (1 - k), -.018 + np.cos(a) * r - back * k - .002], 1))
    return loft(R, .03, .97, c=[0, 1.45, -.03])


def collar_ring(h=.045, grow=.012, y=1.452, lean=.010, thick=.004):
    a = np.linspace(-np.pi, np.pi, 29); R = []
    for t, g in ((0, 0), (1, lean), (1, lean + thick), (0, thick + .004)): R.append(np.stack([np.sin(a) * (.062 + grow + g), y + h * t + .022 * -np.cos(a) - .006 * np.cos(a)**2, -.016 + np.cos(a) * (.066 + grow + g)], 1))
    return loft(R, .02, .98, c=[0, y, -.016])


def beard(kind):
    """face hair grown off the jaw: the head's own triangles where the face layer has beard, pushed out; v = how far in from
    its edge"""
    X = ref(0)[2]; tr = TRI[isHead[TRI].all(1)]; P = X[VI]; N = normals(X, tris(FVs))[VI]; ax = np.abs(UVN[:, 0] - .5); V_ = 1 - UVN[:, 1]
    jl = .80 - .55 * np.clip(ax - .06, 0, .2) / .2 * .55; lipd = np.hypot(ax / .092, (V_ - .757) / .068); mouth = smooth(lipd, .85, 1.12)
    jaw = lambda w=.05: smooth(V_, jl - w, jl + .03) * smooth(-ax, -.285, -.255); tash = np.exp(-((V_ - .694 - .9 * np.clip(ax - .045, 0, 1)) / .021)**4) * smooth(-ax, -.118, -.088)
    chin = smooth(-ax, -.105, -.07) * smooth(V_, .70, .74); under = smooth(-V_, -.955, -.90)
    m = {'full': np.maximum(jaw(.07) * under, tash), 'goatee': np.maximum(chin * under, tash), 'mustache': tash, 'chinstrap': jaw(-.02) * under * smooth(V_, .80, .835), 'boxed': np.maximum(jaw(.02) * under, tash)}[kind] * mouth
    m = np.clip((m - .45) / .55, 0, 1); th = dict(full=.014, goatee=.008, mustache=.0065, chinstrap=.005, boxed=.005)[kind]; t = tr[(m[tr] > .03).any(1)]; u, inv = np.unique(t.ravel(), return_inverse=True); q = m[u]
    return P[u] + N[u] * (th * q**.7 * (1 + .25 * n3(P[u], .012, 33)) + .0004)[:, None], np.stack([UVN[u, 0], .02 + .96 * q], 1), inv.reshape(-1, 3)


def shoe(kind='sneaker', n=28):
    """a chunky shoe of our own, left foot: rings from the sole up to the collar. Rows of the picture (v): sole .0-.2,
    upper .2-.85, collar and tongue to 1; across (u) .5 is the toe"""
    a = np.linspace(-np.pi, np.pi, n + 1); s, c = np.sin(a), np.cos(a); R = []; X0 = J['an'][0] + .003
    boot = kind == 'boot'; dress = kind == 'dress'; toe = .206 if not dress else .218; w0 = .054 if not dress else .046
    #        height, heel, toe, half width, squareness
    rows = [(.0, -.080, toe - .006, w0 - .003, 2.6), (.004, -.084, toe, w0, 2.6), (.022, -.085, toe + .002, w0 + .001, 2.6), (.030, -.083, toe, w0 - .0005, 2.5), (.031, -.080, toe - .005, w0 - .004, 2.5),
            (.050, -.081, toe - .012, w0 - .004, 2.4), (.066, -.082, toe - .038, w0 - .006, 2.3), (.080, -.082, toe - .078, w0 - .009, 2.2), (.094, -.082, .092, w0 - .012, 2.1), (.108, -.083, .066, w0 - .013, 2.)]
    if dress: rows = [(y * (.72 if y < .035 else .92), h, t - (.0 if y < .04 else .012), w, q) for y, h, t, w, q in rows]
    rows += [(.128, -.083, .057, .045, 2.), (.160, -.080, .052, .046, 2.), (.200, -.078, .050, .049, 2.), (.206, -.074, .046, .045, 2.)] if boot else [(.114, -.082, .060, w0 - .013, 2.), (.112, -.072, .050, w0 - .021, 2.), (.095, -.066, .040, w0 - .024, 2.)]
    for y, h, t, w, q in rows:
        k = (np.abs(s)**q + np.abs(c)**q)**(-1 / q); m, r = (h + t) / 2, (t - h) / 2; z = m + r * c * k; f = np.clip((z - h) / (t - h), 0, 1); wd = w * (.80 + .20 * smooth(f, .30, .68)) * (1 - .10 * smooth(f, .85, 1)); x = X0 + wd * s * k + .012 * f**2 - .006 * np.exp(-((f - .42) / .16)**2) * (s < 0)
        up = .014 * smooth(f, .74, 1)**2 * (1 if y < .06 else .4) + (.016 * smooth(f, .55, 1) + .003 * smooth(-f, -.18, 0) if y > .09 and not boot else 0); R.append(np.stack([x, y - .001 + up, z], 1))
    V, U, T = loft(R, .0, 1., c=[X0, .05, .03]); b = np.array([[X0 + .042 * s[i], .001, .06 + .13 * c[i]] for i in range(n + 1)]); return V, U, T


def shoes_pair(kind):
    V, U, T = shoe(kind); return np.concatenate([V, V * [-1, 1, 1]]), np.concatenate([U, U * [1, 1]]), np.concatenate([T, T[:, ::-1] + len(V)])


def shoe_pic(kind='sneaker', S=SZ):
    """painted by hand from its rows: rubber, foxing line, toe cap, panels, laces. No marks of any real maker."""
    V, U, T = shoe(kind); Q, hit = raster(U, T, np.concatenate([V, normals(V, T)], 1), S); x, y, z = Q[..., 0] - J['an'][0], Q[..., 1], Q[..., 2]; v = 1 - (np.mgrid[0:S, 0:S][0] + .5) / S; v = 1 - v; u = (np.mgrid[0:S, 0:S][1] + .5) / S; L = np.ones((S, S)); M = np.full((S, S), .5)
    P3 = Q[..., :3]; line_ = lambda d, w=.0014, k=.5: np.exp(-(d / w)**2) * k; ed = lambda d, w=.0009: smooth(-d, -w, w); st = lambda d: np.exp(-(d / .0008)**2) * (np.sin((x + z + y) / .0042 * 2 * np.pi) > -.2)
    sole = ed(y - .0305 - .014 * smooth(z, .13, .2)); tnt = lambda a, m, l=1.: (M * (1 - a) + m * a, L * (1 + (l - 1) * a))
    if kind == 'sneaker':
        cap = (z - (.148 - .9 * np.abs(x)**1.5 * 2)); d = -cap; M, L = tnt(ed(d) * (1 - sole), .5, 1.05); L *= 1 - line_(d); L *= 1 + .45 * st(d - .004)  # toe cap
        side = np.maximum(np.abs(z - .045 + .55 * (y - .06)) - .020, .038 - y); f = (np.abs(x) > .026) & (y < .098); side = np.where(f, side, 9.); M, L = tnt(ed(side) * (1 - sole), .30, .92); L *= 1 - line_(np.where(f, side, 9.)); L *= 1 + .4 * st(side + .004)
        heel = z + .048 + .25 * (y - .05); M, L = tnt(ed(heel) * (1 - sole) * (y < .104), 0., .95); L *= 1 - line_(heel) * (y < .11); L *= 1 + .4 * st(heel + .004)
        f = (np.abs(x) < .024) & (y > .055) & (z > .045); tg = np.where((y > .05) & (z > .035), np.abs(x) - .020, 9.); L *= 1 - .22 * ed(tg); L *= 1 - line_(tg, .0018)
        for i in range(6): q = np.abs(z - .056 - i * .0155 + .25 * np.abs(x)) - .0033; q = np.where((np.abs(x) < .026) & (y > .05) & (z > .04), q, 9.); a = ed(q); L *= 1 - .5 * np.exp(-(np.maximum(q, 0) / .003)**2) * (q > 0) * (q < 1); M, L = tnt(a, 1., 1.); L = L * (1 - a) + a * 1.02
        L *= 1 - .35 * smooth(v, .93, .97)
    elif kind == 'boot':
        d = -(z - .125); L *= 1 - line_(d) * (1 - sole); L *= 1 + .4 * st(d - .004); d = np.where(y > .09, np.abs(y - .108), 9.); L *= 1 - line_(d); tg = np.where((y > .06) & (z > .03), np.abs(x) - .017, 9.); L *= 1 - .3 * ed(tg); L *= 1 - line_(tg, .0018)
        for i in range(9): q = np.where((np.abs(x) < .022) & (z > .03) & (y > .06), np.abs(y - .070 - i * .0145) - .0026, 9.); a = ed(q); L *= 1 - .4 * np.exp(-(np.maximum(q, 0) / .003)**2) * (q > 0) * (q < 1); M, L = tnt(a, 0., .8)
        L *= 1 + .10 * n3(P3, .02, 3) + .06 * n3(P3, .006, 4); L *= 1 - .25 * smooth(v, .95, .98)
    else:
        d = -(z - .150); L *= 1 - line_(d) * (1 - sole); L *= 1 + .35 * np.exp(-((z - .185) / .018)**2 - (x / .02)**2) + .25 * np.exp(-((z + .06) / .02)**2); tg = np.where((y > .05) & (z > .035), np.abs(x) - .013, 9.); L *= 1 - line_(tg, .0018)
        for i in range(4): q = np.where((np.abs(x) < .016) & (y > .05), np.abs(z - .058 - i * .013) - .002, 9.); M, L = tnt(ed(q), .5, .5)
    # creases over the toes, dirt low down, the rubber
    L *= 1 - .22 * (np.exp(-((z - .118 - .02 * n3(P3, .02, 5)) / .004)**2) + .7 * np.exp(-((z - .104 - .02 * n3(P3, .02, 6)) / .004)**2)) * (y > .045) * (1 - sole) * (kind != 'boot' or 1); L *= .80 + .20 * smooth(y, .03, .09); L *= 1 + .05 * n3(P3, .03, 7) + .025 * noise(S, S, .8, 5); L *= 1 + .12 * np.clip(Q[..., 4], 0, 1)
    rub = 1. if kind == 'sneaker' else 0.; M, L = tnt(sole, rub, 1.); rr = (.94 if kind == 'sneaker' else .55) * (1 - .10 * (np.sin((np.arctan2(x, z - .06)) * 95) > .3) * (y < .014)); L = L * (1 - sole) + sole * rr * (.88 + .12 * n3(P3, .02, 8)); L *= 1 - .5 * np.exp(-((y - .031 - .014 * smooth(z, .13, .2)) / .0016)**2); L *= 1 - .35 * np.exp(-((y - .020) / .0013)**2) * sole
    return spread(np.stack([np.clip(L * .5, 0, 1), np.clip(M, 0, 1)], 2), hit > 0)


def shoe_weights(V):
    """ankle and up go with the shin a little, the rest is foot"""
    W = np.zeros((len(V), len(BONES))); L_ = V[:, 0] > 0; k = smooth(V[:, 1], .09, .19)
    for sd, m in (('L', L_), ('R', ~L_)): W[m, BI['foot' + sd]] = 1 - k[m]; W[m, BI['shin' + sd]] = k[m]
    return W


def extras(): return dict(shades=glasses('shades'), clear=glasses('clear'), hood=hood(), collar=collar_ring(), **{k: beard(k) for k in ('full', 'goatee', 'mustache', 'chinstrap', 'boxed')})
