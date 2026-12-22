# What goes on top: hat pictures, vests, belts, ties, aprons, hoods and collars, masks, tattoos.
from wear import *
from build import TRI, isHead, UVN, VI

GRID = lambda S: ((np.mgrid[0:S, 0:S][1] + .5) / S, (np.mgrid[0:S, 0:S][0] + .5) / S)


class Pic:
    """a picture painted straight in uv: u across, v down"""
    def __init__(s, S=320, seed=1): s.S = S; s.u, s.v = GRID(S); s.L = np.ones((S, S)) * (1 + .03 * noise(S, S, .8, seed) + .03 * noise(S, S, 14, seed + 1)); s.M = np.full((S, S), .5)
    def tint(s, a, m, l=None):
        a = np.clip(a, 0, 1); s.M = s.M * (1 - a) + m * a
        if l is not None: s.L = s.L * (1 - a) + a * l * (1 + .03 * noise(s.S, s.S, .8, 9))
        return s
    def line(s, d, w=.004, k=.45): s.L *= 1 - k * np.exp(-(d / w)**2) - .0; return s
    def stitch(s, d, t, w=.0022, k=.5, step=.018): s.L *= 1 + k * np.exp(-(d / w)**2) * (np.sin(t / step * 2 * np.pi) > -.3); return s
    def band(s, a, b, m, l=None, e=.004): return s.tint(smooth(s.v, a - e, a + e) * smooth(-s.v, -b - e, -b + e), m, l)
    def put(s, img, u, v, w, h, m, l=None):
        x, y = (s.u - u) / w + .5, (s.v - v) / h + .5; ok = (x > 0) & (x < 1) & (y > 0) & (y < 1); return s.tint(np.where(ok, sample(img[..., 0], np.clip(x, 0, 1), 1 - np.clip(y, 0, 1)), 0), m, l)
    def done(s): return np.stack([np.clip(s.L * .5, 0, 1), np.clip(s.M, 0, 1)], 2)


def hatpic(k):
    p = Pic(seed=len(k)); u, v = p.u, p.v; crown = v < .705; az = np.abs(((u * 6 + .5) % 1) - .5) / 6
    if k in ('cap', 'trucker', 'police'):
        p.L *= np.where(crown, .86 + .22 * smooth(-v, -.7, -.05), 1)
    if k == 'cap':
        p.line(np.where(crown, az, 9), .003, .5); p.stitch(np.where(crown, az - .009, 9), v); p.tint(smooth(-v, -.035, -.025), .5); p.put(words('QC'), .5, .45, .15, .20, 0.); p.line(v - .69, .006, .3)
        for i in range(6): p.stitch(np.where(crown, 9, v - .75 - .04 * i), u, k=.3)
    if k == 'trucker':
        fr = smooth(-np.abs(u - .5), -.215, -.205) * crown; p.tint(fr, 1., .98); mesh = (np.sin(u * 2 * np.pi * 95) * np.sin(v * 2 * np.pi * 34) > .1) & crown & (fr < .5); p.L *= np.where(mesh, .60, 1); p.line(np.where(crown, np.abs(u - .5) - .21, 9), .003, .5)
        p.tint(smooth(np.hypot((u - .5) / .115, (v - .43) / .15) * -1, -1.02, -.98), .5, .9); p.put(words('QC'), .5, .385, .12, .10, 1.); p.put(words('SEED', 'Inter Display ExtraBold', 90), .5, .49, .12, .065, 1.); p.line(v - .69, .006, .3)
        for i in range(6): p.stitch(np.where(crown, 9, v - .75 - .04 * i), u, k=.3)
    if k == 'beanie': p.L *= 1 + .16 * np.sin(u * 2 * np.pi * np.where(v < .73, 62, 74)) * smooth(v, .02, .2); p.L *= 1 + .05 * noise(320, 320, 1.2, 3); p.L *= np.where(v < .73, .9 + .12 * smooth(-v, -.7, 0), 1.08); p.line(v - .735, .012, .5)
    if k == 'police':
        p.band(.55, .69, 1., .16); p.tint(((np.sin(u * 200) * np.sin(v * 160) > .2) & (v > .55) & (v < .69)) * .0, 1.); p.band(.655, .69, 0., 1.0); p.tint((v > .705) * 1., 1., .10); p.L *= np.where(v > .705, 1 + 1.4 * np.exp(-((v - .86) / .04)**2 - ((u - .31) / .16)**2), 1); p.put(star(k=7, r=.62), .5, .50, .105, .19, 0., 1.05); p.put(star(k=5, r=.4), .5, .50, .05, .09, 1., .35); p.line(v - .5, .006, .4)
    if k == 'hard': p.L *= .98 + .12 * smooth(-v, -.5, 0); p.put(disc(r=(.95,))[0], .5, .50, .09, .15, 1., .95); p.put(words('QC'), .5, .50, .06, .055, .0, .4); p.line(v - .70, .008, .35)
    if k == 'fire': p.L *= .9 + .2 * smooth(-v, -.6, 0); p.tint((v < .06) * (u < .33) * (u > .04) * 1., 0., 1.05); p.tint(((u > .29) & (u < .41) & (v < .5)) * 0., .5); p.L *= 1 - .25 * smooth(noise(320, 320, 10, 5), .6, 1.8); p.line(v - .715, .008, .4)
    if k == 'swat': p.tint(smooth(v, .80, .82), 1., .13); g = (v > .86) & (v < .97) & (u > .12) & (u < .48); p.L *= np.where(g, 1.7 + .9 * np.sin(u * 14 + v * 20), 1); p.line(v - .70, .008, .4); p.L *= 1 + .06 * noise(320, 320, 1.0, 8); [p.L.__imul__(1 - .4 * np.exp(-(np.hypot((u - c) * 2, v - .5) / .02)**2)) for c in (.25, .4, .6, .75)]
    if k == 'cowboy': p.band(.575, .70, 0., .95); p.line(v - .575, .005, .5); p.L *= np.where(v > .71, .95 + .10 * np.sin(v * 160) * .3, .88 + .2 * smooth(-v, -.55, 0)); p.L *= 1 + .05 * noise(320, 320, 3, 4); p.stitch(np.where(v > .7, v - .965, 9), u)
    if k == 'bucket': p.line(np.where(crown, az, 9), .003, .4); p.line(v - .70, .008, .5); [p.stitch(v - .75 - .045 * i, u, k=.35) for i in range(5)]; p.L *= .92 + .14 * smooth(-v, -.6, 0); p.put(words('QC'), .5, .50, .10, .11, 0.)
    return p.done()


def skinw(V):
    X = ref(0)[2]; d, i = cKDTree(X).query(V, k=6); w = 1 / (d + .01); return (W0[i] * w[..., None]).sum(1) / w.sum(1, keepdims=True)


def shell_of(*gs):
    """how far out the clothes reach round a point: distance from an axis, over the garments given"""
    sc = rs.EmbreeScene()
    for g in gs: TriangleMesh(sc, g.S[tris(g.F)].astype('f4'))
    TriangleMesh(sc, ref(0)[2][tris(FVs)].astype('f4'))
    def out(c, d): c, d = np.broadcast_arrays(np.atleast_2d(c), np.atleast_2d(d)); return .45 - sc.run((c + d * .45).astype('f4'), (-d).astype('f4'), query='DISTANCE')
    return out


def cuboid(c, d, w, h, t, u=((.52, .98), (.02, .48))):
    """a pouch: centre c, facing d, rounded towards its front"""
    d = np.array(d, float); d /= np.linalg.norm(d); x = np.cross([0, 1., 0], d); R = [[c + x * a * w / 2 * k + np.array([0, b * h / 2 * k, 0]) + d * z for a, b in ((-1, 1), (1, 1), (1, -1), (-1, -1), (-1, 1))] for k, z in ((1, 0), (1, t * .75), (.86, t), (.01, t))]; return loft([np.array(r) for r in R], u[1][0], u[1][1], u[0][0], u[0][1], c=np.array(c))


def dutybelt(G):
    out = shell_of(G['uniform'], G['slacks']); a = np.linspace(-np.pi, np.pi, 33); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); ring = lambda y, k: np.array([0, y, 0]) + d * (np.convolve(np.pad(out([0, .955, 0], d), 2, 'wrap'), [.2, .2, .2, .2, .2], 'valid') + k)[:, None]
    b = loft([ring(.935, .001), ring(.933, .009), ring(.977, .009), ring(.975, .001)], .55, .98, c=[0, .955, 0]); ps = [b]; at = lambda q, y=.955: ring(y, .008)[int(round((q / np.pi + 1) * 16)) % 33]
    for q, w, h, t in ((1.0, .034, .075, .024), (.62, .030, .06, .022), (-.75, .032, .07, .026), (-2.3, .05, .06, .024), (2.2, .045, .07, .026)): ps.append(cuboid(at(q, .945), [np.sin(q), 0, np.cos(q)], w, h, t))
    ps += [cuboid(at(-1.5, .885) + [.004, 0, .005], [-1, 0, .1], .062, .165, .030), cuboid(at(-1.5, .985) + [0, -.012, .012], [-1, 0, .1], .030, .055, .024, ((.52, .98), (.02, .2)))]; ps.append(cuboid(at(0.), [0, 0, 1], .045, .046, .005, ((.02, .20), (.02, .2)))); return join(*ps)


def beltpic():
    p = Pic(seed=4); p.L = p.L * .42; b = (p.v > .53); wv = np.sin(p.u * 2 * np.pi * 110) * np.sin(p.v * 2 * np.pi * 50); p.L *= np.where(b, 1 + .18 * (wv > 0), 1); q = (p.v < .5) & (p.u > .5); X, Y = np.abs((p.u - .75) / .23), np.abs((p.v - .25) / .23); p.L *= np.where(q, 1.1 + .35 * np.exp(-((np.maximum(X, Y) - .72) / .05)**2) - .35 * np.exp(-((Y - .25) / .05)**2), 1); p.tint(((p.v < .25) & (p.u < .25)) * 1., 0., 1.); return p.done()


def tie(G):
    out = shell_of(G['uniform']); ys = np.linspace(1.432, 1.02, 14); R = []
    for i, y in enumerate(ys):
        w = np.interp(i, [0, 1, 2, 12, 13], [.017, .019, .014, .030, .003]); z = np.array([out([x, y, 0], [0, 0, 1.])[0] for x in np.linspace(-1, 1, 5) * w]); R.append(np.stack([np.linspace(-1, 1, 5) * w, np.full(5, y), np.full(5, z.max()) + .004 - .002 * np.linspace(-1, 1, 5)**2 + (.006 if i < 2 else 0)], 1))
    return loft(R, .02, .98, c=[0, 1.2, 0])


def tiepic(): p = Pic(seed=6); p.L *= 1 + .10 * np.sin((p.u * .6 + p.v * 5) * 2 * np.pi * 5); p.L *= 1 - .5 * np.exp(-((p.v - .10) / .012)**2); p.L *= 1 - .2 * smooth(np.abs(p.u - .5), .3, .5); return p.done()


def apron(G):
    out = shell_of(G['tee'], G['jeans']); R = []; xs = np.linspace(-1, 1, 13); ys = np.linspace(1.37, .56, 17)
    for y in ys:
        w = np.interp(y, [.56, .98, 1.12, 1.24, 1.37], [.20, .185, .175, .115, .10]); yy = max(y, .90); q = xs * w / .20 * 1.25 if y < 1.14 else xs * w / .17 * .95; r = np.array([out([0, k, .0], [np.sin(a), 0, np.cos(a)])[0] for a in q for k in (min(yy + .02, 1.37), yy)]).reshape(-1, 2).max(1); R.append(np.stack([np.sin(q) * r, 0 * q + y, np.cos(q) * r], 1) + np.stack([np.sin(q), 0 * q, np.cos(q)], 1) * (.009 + .02 * max(0, .9 - y)))
    R = np.array(R)
    for _ in range(4): R[1:-1] = .5 * R[1:-1] + .25 * (R[2:] + R[:-2])
    strap = [tube([[s * .092, 1.365, R[0][0 if s < 0 else -1][2] + .001], [s * .085, 1.42, .085], [s * .066, 1.462, .035], [s * .055, 1.478, -.03], [0, 1.480, -.082]], .007, 5, ((.90, .98), (.05, .3)), flat=.4) for s in (1, -1)]
    b = loft(list(R), .02, .98, .02, .86, c=[0, 1., -.3]); belt = []
    for y in (.985,): a = np.linspace(1.22, 2 * np.pi - 1.22, 17); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); r = out([0, y, 0], d) + .004; P = np.array([0, y, 0]) + d * r[:, None]; belt.append(loft([P + [0, .011, 0], P - [0, .011, 0]], .4, .6, .90, .98, c=[0, y, 0]))
    return join(b, *strap, *belt)


def apronweights(V):
    W = skinw(V); lo = V[:, 1] < .93; k = smooth(.93 - V[:, 1], 0, .3); W[lo] = 0; W[lo, BI['hips']] = 1 - .42 * k[lo]; s = np.clip(V[:, 0] / .12 * .5 + .5, 0, 1); W[lo, BI['thighL']] = (.42 * k * s)[lo]; W[lo, BI['thighR']] = (.42 * k * (1 - s))[lo]; return W


def apronpic():
    p = Pic(640, 5); u, v = p.u, p.v; p.L *= 1 + .06 * noise(640, 640, 26, 3, 80) + .02 * np.sin((u + v) * 640 * 1.5); e = np.minimum(np.minimum(u - .02, .86 - u), np.minimum(v - .02, .98 - v)); p.stitch(e - .018, u + v, .0016, .4, .010); p.put(words('HY-WAY'), .44, .24, .30, .055, 1., 1.05); p.put(words('CORNER STORE', 'Inter Display ExtraBold', 90), .44, .285, .24, .022, 1., 1.0)
    d = np.maximum(np.abs(u - .44) - .24, np.abs(v - .64) - .10); p.line(d, .0035, .45); p.stitch(d + .012, u + v, .0016, .35, .010); p.line(np.where(d < 0, u - .44, 9), .003, .4); p.L *= 1 - .12 * smooth(v, .7, 1.); return p.done()


def vest(G, name, k):
    g = tee(name, sleeve=0, low=.02 if k == 'hivis' else -.02, thick=.012 if k == 'hivis' else .016); w0 = .150 if k == 'hivis' else .148; keep = (lambda P, W: ((np.abs(P[:, 0]) < w0) | (P[:, 1] < 1.25)) & (P[:, 1] < 1.452) & ~((P[:, 2] > 0) & (np.abs(P[:, 0]) < .03 + .09 * smooth(P[:, 1], 1.24, 1.42)) & (P[:, 1] > 1.27))) if k == 'hivis' else (lambda P, W: ((np.abs(P[:, 0]) < w0) | (P[:, 1] < 1.24)) & (P[:, 1] > 1.0) & (P[:, 1] < 1.43)); g = cutdown(g, keep); swell(g, .004 if k == 'hivis' else .010); p = Paint(g, seed=9)
    if k == 'hivis':
        p.top_folds(.5, False); p.light(.8); p.L *= 1 - .05 * (np.sin(p.x * 900) * np.sin(p.y * 900) > .3)
        for y in (1.07, 1.19): p.tint(smooth(-np.abs(p.y - y), -.027, -.0255), 1., .90); p.L *= 1 - .3 * np.exp(-((np.abs(p.y - y) - .027) / .002)**2)
        for s in (1, -1): p.tint(smooth(-np.abs(p.x - s * .098), -.024, -.0225) * (p.y > 1.21), 1., .90)
        p.zipper(p.y[p.hit].min(), 1.30, m=1., l=.4); p.hem(.012, .4)
    else:
        p.top_folds(.3, False); p.light(.6); p.twill(1.4); p.hem(.014, .5); f = p.N[..., 2] > 0
        for y in np.arange(1.03, 1.40, .028): p.L *= 1 - .22 * np.exp(-((p.y - y) / .0022)**2) * (p.arm < .5)
        for fc, y, w in ((1, 1.335, .17), (-1, 1.32, .24)): d = p.box(0, y, w + .02, .052 if fc > 0 else .07, .004, face=fc); p.tint(p.edge(d), .5, .75); p.print(words('POLICE'), 0, y, w, fc, m=1.)
        for x in (-.085, -.028, .028, .085): p.pocket(x, 1.09, .050, .095, .03, l=1.18)
        p.pocket(.085, 1.225, .06, .075, .025, l=1.15); p.pocket(-.085, 1.225, .06, .075, .025, l=1.15)
    p.push(); return g, p.done()


def headpart(sel, push):
    """a piece of the head's own skin lifted off it (so it follows every face)"""
    X = ref(0)[2]; tr = TRI[isHead[TRI].all(1)]; N = normals(X, tris(FVs))[VI]; P = X[VI]; m = sel(P, UVN); t = tr[m[tr].all(1)]; u, inv = np.unique(t.ravel(), return_inverse=True); q = P[u].copy(); ear = (np.abs(q[:, 0]) > .070) & (np.abs(q[:, 2]) < .045); q = q + N[u] * (push(P[u], UVN[u]) if callable(push) else push)[..., None] if callable(push) else q + N[u] * push; return q, UVN[u], inv.reshape(-1, 3)


def skimask():
    def sel(P, U): ax, v = np.abs(U[:, 0] - .5), 1 - U[:, 1]; eye = np.hypot((ax - .066) / .052, (v - .552) / .034) < 1; mo = np.hypot(ax / .070, (v - .757) / .036) < 1; return ~eye & ~mo & (P[:, 1] > 1.44)
    return headpart(sel, lambda P, U: .0035 + .003 * smooth(P[:, 1], 1.70, 1.76))


def skipic():
    p = Pic(640, 3); ax = np.abs(p.u - .5); p.L *= 1 + .16 * np.sin(p.u * 2 * np.pi * 105) + .05 * noise(640, 640, 1.2, 4); p.L *= .95 - .28 * np.exp(-((np.hypot((ax - .066) / .052, (p.v - .552) / .034) - 1.0) / .25)**2) - .28 * np.exp(-((np.hypot(ax / .070, (p.v - .757) / .036) - 1.0) / .25)**2); p.L *= 1 + .25 * np.exp(-(ax / .03)**2 - ((p.v - .65) / .05)**2) - .2 * smooth(p.v, .82, .95); return p.done()


def timmask(): return headpart(lambda P, U: (np.abs(U[:, 0] - .5) < .245) & (1 - U[:, 1] > .40) & (1 - U[:, 1] < .90) & ~(np.hypot((np.abs(U[:, 0] - .5) - .066) / .018, (1 - U[:, 1] - .555) / .012) < 1), lambda P, U: .007 + .004 * np.exp(-((1 - U[:, 1] - .66) / .05)**2 - ((U[:, 0] - .5) / .05)**2))


def timpic():
    """a cheap plastic campaign mask: slick hair, a huge grin. A = the plastic skin, B = the dark hair, white = teeth"""
    p = Pic(640, 5); u, v = p.u, p.v; ax = np.abs(u - .5); p.L *= 1.05; p.L *= 1 - .18 * smooth(ax, .15, .25); h = smooth(-(v - .475 - .05 * np.cos(ax * 12) * -1 + .10 * smooth(u, .42, .62) * (ax < .2) * .35 + .22 * smooth(ax, .14, .22) * -1), -.004, .004); p.tint(h, 0., 1.1 + .25 * np.sin(u * 160))
    for s in (1, -1):
        x = (u - .5) * s; p.tint(smooth(-np.hypot((x - .066) / .036, (v - .553) / .022), -1.05, -.95), 1., 1.); p.tint(smooth(-np.hypot((x - .066) / .017, (v - .553) / .018), -1.05, -.95), 0., .7); b = np.abs(v - .505 + .25 * (x - .066)**2 * 10) - .010 * (1 - np.abs(x - .066) / .06); p.tint(smooth(-b, -.003, .003) * (np.abs(x - .066) < .055), 0., .8); p.L *= 1 - .22 * np.exp(-((x - .118) / .02)**2 - ((v - .67) / .03)**2) * 0
    m = np.hypot(ax / .105, (v - .728) / .062); mo = (v > .728) * smooth(-m, -1.03, -.97); p.tint(mo, 0., .25); t = mo * smooth(-(v - .757), -.002, .002); p.tint(t, 1., 1.05); p.L *= 1 - .3 * t * (np.abs(np.sin(u * 2 * np.pi * 22)) < .12); p.L *= 1 - .35 * np.exp(-((np.hypot(ax / .125, (v - .728) / .085) - 1) / .05)**2) * (v > .69); p.L *= 1 + .3 * np.exp(-(ax / .018)**2 - ((v - .63) / .06)**2) - .25 * np.exp(-((ax - .032) / .010)**2 - ((v - .672) / .012)**2); return p.done()


def mascothead():
    """the river possum: a big foam head with a snout, round ears and buck teeth (A grey fur, B cream, third = eyes, nose)"""
    c = np.array([0, 1.70, .0]); a = np.linspace(-np.pi, np.pi, 29); R = []
    for t in np.linspace(.02, np.pi - .35, 14):
        r = .215 * np.sin(t)**.85; y = c[1] + .205 * np.cos(t); R.append(np.stack([np.sin(a) * r * 1.02, 0 * a + y, np.cos(a) * r + .01], 1))
    ps = [loft(R, .02, .62, c=c)]; sn = []
    for t, r, dy in ((0, .105, -.045), (.35, .092, -.052), (.7, .066, -.060), (.93, .042, -.064), (1., .004, -.064)): b = np.linspace(-np.pi, np.pi, 17); sn.append(np.stack([np.sin(b) * r, c[1] + dy + np.cos(b) * r * .82, 0 * b + .165 + .155 * t], 1))
    ps.append(loft(sn, .64, .84, .02, .48, c=[0, c[1] - .05, .2])); b = np.linspace(0, np.pi, 7)
    def ball_(p, r, uv, sq=(1, 1, 1)): Q = [np.array(p) + np.stack([np.sin(q) * np.sin(b2 := np.linspace(-np.pi, np.pi, 11)) * r * sq[0], 0 * b2 + np.cos(q) * r * sq[1], np.sin(q) * np.cos(b2) * r * sq[2]], 1) for q in b]; return loft(Q, uv[2], uv[3], uv[0], uv[1], c=p)
    ps.append(ball_([0, c[1] - .052, .322], .024, (.52, .60, .66, .74)))
    for s in (1, -1): ps += [ball_([s * .15, c[1] + .175, -.01], .075, (.02, .48, .86, .98), (1, 1, .35)), ball_([s * .078, c[1] + .045, .185], .044, (.62, .78, .66, .82), (1, 1.15, .6)), ball_([s * .070, c[1] + .043, .206], .020, (.52, .60, .66, .74), (1, 1.2, .7)), cuboid([s * .013, c[1] - .118, .262], [0, -.15, 1], .024, .040, .008, ((.80, .97), (.66, .82)))]
    return join(*ps)


def mascotpic():
    p = Pic(640, 6); u, v = p.u, p.v; f = noise(640, 640, 1.2, 3, 6); fur = v < .63; p.L *= np.where(fur | (v > .855), 1 + .15 * np.clip(f, -2, 2), 1); p.tint(fur * smooth(-np.hypot((u - .5) / .17, (v - .40) / .20), -1.1, -.9), 0., 1.0); p.L *= np.where(fur, 1 + .10 * np.clip(f, -2, 2), 1); p.tint(((v > .635) & (v < .85) & (u < .50)) * 1., 0., .97); p.tint(((v > .64) & (v < .76) & (u > .51) & (u < .61)) * 1., 1., .05); p.tint(((v > .64) & (v < .84) & (u > .61)) * 1., 1., 1.05); p.tint(((v > .855) & (np.abs(u - .25) < .10)) * 1., 0., .8); p.L *= np.where(fur, 1 - .3 * smooth(v, .45, .63), 1); return p.done()


# ---- tattoos: ink on the arms. u: round the arm (0-.5 left, .5-1 right; .25 / .75 its outside), v: shoulder to wrist ----
def tattoo(k, S=640):
    im = Image.new('L', (S * 2, S * 2), 0); d = ImageDraw.Draw(im); q = S * 2; r = np.random.default_rng(k); X = lambda c, x: (c + x) * q; Y = lambda y: y * q
    W = lambda p, w, f=255: d.line([(a * q, b * q) for a, b in p], f, max(1, int(w * q)), joint='curve'); G_ = lambda p, f=255: d.polygon([(a * q, b * q) for a, b in p], f); O = lambda x, y, a, b=None, f=255, w=0: d.ellipse([(x - a) * q, (y - (b or a)) * q, (x + a) * q, (y + (b or a)) * q], None if w else f, f if w else None, max(1, int(w * q)) if w else 1)
    arc = lambda x, y, a, b, t0, t1, n=24: [(x + a * np.cos(t), y + b * np.sin(t)) for t in np.linspace(t0, t1, n)]
    def rose(x, y, s): O(x, y, s); [W(arc(x, y, s * m, s * m, o, o + 4.4), s * .10, 0) for m, o in ((.80, .3), (.60, 1.9), (.40, 3.7), (.2, 5.2))]; [G_([(x + s * 1.0 * np.cos(a), y + s * np.sin(a)), (x + s * 1.75 * np.cos(a - .14), y + s * 1.75 * np.sin(a - .14)), (x + s * 2.0 * np.cos(a + .1), y + s * 2.0 * np.sin(a + .1)), (x + s * 1.0 * np.cos(a + .5), y + s * np.sin(a + .5))]) for a in (.5, 2.5, 4.4)]
    def anchor(x, y, s): W([(x, y - s), (x, y + s)], s * .22); O(x, y - s * 1.2, s * .24, w=s * .14); W([(x - s * .55, y - s * .65), (x + s * .55, y - s * .65)], s * .20); W(arc(x, y + s * .25, s * .85, s * .8, .15, np.pi - .15), s * .22); [G_([(x + g * s * .85 - g * s * .25, y + s * .45), (x + g * s * 1.12, y + s * .55), (x + g * s * .92, y + s * .02)]) for g in (1, -1)]; W(arc(x + s * .1, y, s * .5, s * 1.0, -1.2, 2.0), s * .10)
    def skull(x, y, s): O(x, y, s, s * .92); G_([(x - s * .55, y + s * .5), (x + s * .55, y + s * .5), (x + s * .48, y + s * 1.35), (x - s * .48, y + s * 1.35)]); [O(x + g * s * .40, y + s * .08, s * .27, s * .30, 0) for g in (1, -1)]; G_([(x, y + s * .35), (x - s * .14, y + s * .66), (x + s * .14, y + s * .66)], 0); [W([(x + g * s, y + s * .95), (x + g * s, y + s * 1.35)], .05 * s, 0) for g in (-.24, 0, .24)]
    def bird(x, y, s, g): G_([(x, y), (x + g * s * .9, y - s * .75), (x + g * s * 2.1, y - s * .9), (x + g * s * 1.2, y - s * .15), (x + g * s * .55, y + s * .35), (x + g * s * .1, y + s * 1.4), (x - g * s * .12, y + s * .6), (x - g * s * .55, y + s * 1.2), (x - g * s * .35, y + s * .3), (x - g * s * 1.5, y - s * .1), (x - g * s * .75, y - s * .45)]); O(x - g * s * .15, y - s * .25, s * .3)
    def star5(x, y, s): G_([(x + s * (1 if i % 2 == 0 else .42) * np.sin(i * np.pi / 5), y - s * (1 if i % 2 == 0 else .42) * np.cos(i * np.pi / 5)) for i in range(10)])
    def leaf(x, y, s, a): c, z = np.cos(a), np.sin(a); G_([(x, y), (x + s * (.5 * c - .2 * z), y + s * (.5 * z + .2 * c)), (x + s * 1.1 * c, y + s * 1.1 * z), (x + s * (.5 * c + .2 * z), y + s * (.5 * z - .2 * c))]); W([(x, y), (x + s * c, y + s * z)], s * .05, 0)
    for c in (.25, .75):
        if k == 1:  # full sleeves
            [rose(c + x, y, s) for x, y, s in ((0, .16, .050), (.13, .27, .038), (-.13, .30, .040), (.03, .42, .040), (-.10, .56, .034), (.12, .60, .036))]; skull(c, .72, .040); [leaf(c + r.uniform(-.22, .22), r.uniform(.10, .92), .055, r.uniform(0, 6.3)) for _ in range(26)]; [star5(c + r.uniform(-.23, .23), r.uniform(.08, .95), .013) for _ in range(16)]; [W([(c - .25 + i * .01, .955 + .006 * (i % 2)) for i in range(51)], .008)]
        elif k == 2: anchor(c, .26, .062); anchor(c - .02, .70, .040); W([(c - .09, .37), (c, .385), (c + .09, .37)], .018); star5(c - .10, .20, .016); star5(c + .10, .20, .016)
        elif k == 3: g = 1 if c < .5 else -1; O(c, .22, .022); G_([(c - .02, .235), (c + .02, .235), (c + .028, .33), (c, .37), (c - .028, .33)]); [G_([(c + s * .02, .245), (c + s * .07, .185), (c + s * .15, .17), (c + s * .14, .21), (c + s * .155, .235), (c + s * .12, .25), (c + s * .125, .28), (c + s * .085, .275), (c + s * .08, .31), (c + s * .03, .30)]) for s in (1, -1)]; W([(c - .11, .40), (c, .415), (c + .11, .40)], .026); star5(c, .62, .03); star5(c - .06, .66, .016); star5(c + .06, .66, .016)
        elif k == 4: rose(c, .22, .055); rose(c + .02, .66, .042); W([(c, .28), (c - .03, .36), (c + .01, .46), (c - .02, .56), (c + .02, .62)], .009); [leaf(c - .01, y, .06, a) for y, a in ((.34, 2.7), (.40, .3), (.47, 2.9), (.54, .2))]
        elif k == 5:
            for y in (.20, .30, .62): [G_([(c - .25 + i * .0625, y + .016), (c - .25 + (i + .5) * .0625, y - .028), (c - .25 + (i + 1) * .0625, y + .016), (c - .25 + (i + .5) * .0625, y + .002)]) for i in range(8)]; W([(c - .25, y + .032), (c + .25, y + .032)], .011)
        elif k == 6: f = ImageFont.truetype(fontfile('Inter Display Black'), int(.13 * q)); d.text((X(c, 0), Y(.24)), 'QC', 255, f, anchor='mm'); W([(c - .10, .315), (c + .10, .315)], .010); W([(c - .10, .165), (c + .10, .165)], .010); f = ImageFont.truetype(fontfile('Inter Display Black'), int(.07 * q)); d.text((X(c, 0), Y(.66)), '563' if c < .5 else '309', 255, f, anchor='mm')
        elif k == 7: bird(c - .02, .20, .045, 1); bird(c + .03, .34, .034, -1); bird(c, .66, .034, 1)
        elif k == 8: W([(c + .05 * np.sin(y * 16), y) for y in np.linspace(.08, .95, 60)], .010); [leaf(c + .05 * np.sin(y * 16), y, .085, (.5 if i % 2 else 2.6)) for i, y in enumerate(np.linspace(.13, .88, 11))]; [(O(c + .05 * np.sin(y * 16) + s * .055, y, .020, .038), [W([(c + .05 * np.sin(y * 16) + s * .055 - .02, y + j * .012), (c + .05 * np.sin(y * 16) + s * .055 + .02, y + j * .012)], .003, 0) for j in range(-3, 4)]) for y, s in ((.24, 1), (.48, -1), (.72, 1))]
        elif k == 9: skull(c, .20, .055); skull(c + .01, .66, .042); W([(c - .10, .30), (c + .10, .38)], .014); W([(c + .10, .30), (c - .10, .38)], .014)
    a = np.asarray(im.resize((S, S), Image.LANCZOS)) / 255.; n = noise(S, S, 1.0, k); sh = .5 + .5 * smooth(noise(S, S, 9, k + 20), -.8, 1.2); return np.stack([np.clip(.35 + .5 * (1 - sh), 0, 1), np.clip(blur(a, .7) * (.80 + .20 * sh + .05 * n), 0, 1)], 2)
