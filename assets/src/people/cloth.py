# How clothes hang and how they're painted. Shapes: garments let go of the body and fall (hang), sleeves and trouser legs
# loosen. Folds: a height field drawn along the lines cloth really pulls (out of the armpits, the crotch, behind elbows and
# knees, stacked on shoes and cuffs), used both to push the mesh and to paint light and shade. Then weave, seams, hems,
# buttons, pockets and prints.
from garment import *
from PIL import Image, ImageDraw, ImageFont

FONT = '/usr/share/fonts/truetype/'
SH, EL, WR, HI, KN, AN = J['sh'], J['el'], J['wr'], J['hi'], J['kn'], J['an']


@nb.njit(cache=True)
def _n3(P, seed):
    n = len(P); o = np.empty(n)
    for i in range(n):
        x, y, z = P[i]; a, b, c = int(np.floor(x)), int(np.floor(y)), int(np.floor(z)); fx, fy, fz = x - a, y - b, z - c
        fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy); fz = fz * fz * (3 - 2 * fz); s = 0.
        for k in range(8):
            i0, i1, i2 = k & 1, (k >> 1) & 1, k >> 2; h = ((a + i0) * 374761393 + (b + i1) * 668265263 + (c + i2) * 2147483647 + seed * 1274126177) & 0xffffffff
            h = ((h ^ (h >> 13)) * 1274126177) & 0xffffffff; h = (h ^ (h >> 16)) & 0xffff
            s += h / 65535. * (fx if i0 else 1 - fx) * (fy if i1 else 1 - fy) * (fz if i2 else 1 - fz)
        o[i] = s * 2 - 1
    return o


def n3(P, s, seed=0):
    """smooth noise over space, -1..1, features of s metres"""
    sh = P.shape[:-1]; return _n3(np.ascontiguousarray(P.reshape(-1, 3) / s + 100.), seed).reshape(sh)


def hsh(k, seed): return np.modf(np.abs(np.sin(k * 127.1 + seed * 311.7) * 43758.5453))[0]


def ridges(ph, seed=0, sharp=.5):
    """a run of folds along ph: each one a soft rise and a quicker drop, no two the same"""
    k = np.floor(ph); f = ph - k; c = .35 + .4 * hsh(k, seed); a = .35 + .65 * hsh(k, seed + 7); up = smooth(f / c, 0, 1); dn = smooth((1 - f) / (1 - c), 0, 1); return a * np.where(f < c, up, dn)**(1 + sharp)


def along(P, pts):
    """place on a limb: t (0 at the first joint, 1 the second...), distance out, angle (0 = front) for the side of P"""
    s = np.where(P[..., 0] >= 0, 1, -1); Q = P * np.stack([s, s * 0 + 1, s * 0 + 1], -1); best = None
    for i in range(len(pts) - 1):
        a, b = pts[i], pts[i + 1]; d = b - a; L = np.linalg.norm(d); d = d / L; t = (Q - a) @ d / L; tc = np.clip(t, -.6 if i == 0 else 0, 1 if i < len(pts) - 2 else 1.6); C = a + tc[..., None] * d * L; r = Q - C; rr = np.linalg.norm(r, axis=-1)
        e2 = np.cross(d, [0, 0, 1.]); e2 /= np.linalg.norm(e2); e1 = np.cross(e2, d); an = np.arctan2(r @ e2, r @ e1); v = (i + tc, rr, an, r)
        best = v if best is None else tuple(np.where((rr < best[1])[..., None] if q.ndim > rr.ndim else rr < best[1], q, p) for p, q in zip(best, v))
    t, rr, an, r = best; r = r * np.stack([s, s * 0 + 1, s * 0 + 1], -1); return t, rr, an, r / (rr[..., None] + 1e-9)


wsum = lambda W, *n: sum(W[..., BI[b + s]] for b in n for s in 'LR')
armw = lambda W: wsum(W, 'upper_arm', 'forearm', 'hand')
legw = lambda W: wsum(W, 'thigh', 'shin', 'foot')


# ---- shapes ----
def fall(key, ang, r, w, decay, reach, grow, it=2):
    """each point stands out at least as far as what the cloth hangs from above it (key falls along the limb)"""
    out = r.copy(); I = np.nonzero(w > .3)[0]
    for i in I:
        d = key[I] - key[i]; m = (d >= 0) & (d < reach) & (np.abs((ang[I] - ang[i] + np.pi) % (2 * np.pi) - np.pi) < .28)
        out[i] = max(r[i], (r[I][m] - d[m] * decay).max())
    return out + grow


def shift(V, D, T, it=3):
    for _ in range(it): D = .5 * D + .5 * nb_mean(D, T)
    return V + D


def hang(g, decay=.12, grow=.0, top=1.36, flare=0., k=1., low=.2):
    """the body of a top falls from the chest and shoulder blades instead of hugging the waist"""
    V, W = g.V, g.W; c = np.array([0, 0, -.012]); d = (V - c) * [1, 0, 1]; r = np.linalg.norm(d, axis=1); w = 1 - smooth(armw(W), .25, .7); w *= smooth(top - V[:, 1], -.03, .12)
    R = fall(V[:, 1], np.arctan2(d[:, 0], d[:, 2]), r, w, decay, .5, 0); y0 = V[:, 1].min(); D = d / r[:, None] * ((R - r) * k + grow + flare * smooth(1.2 - V[:, 1], 0, 1.2 - y0))[:, None] * w[:, None]
    g.V = shift(V, D, tris(g.F)); return g


def limb(g, pts, w, decay=.02, grow=.006, start=.15, cuff=None, k=1.):
    """sleeves and trouser legs: straight-cut, falling from the thickest part above; cuff = (from, how far it's drawn in)"""
    V = g.V; t, rr, an, out = along(V, pts); s = np.where(V[:, 0] >= 0, 0, 10.); R = fall(-t, an + 0, rr + 0 * s, w, decay, .9, 0); w2 = w * smooth(t, start, start + .25); D = (R - rr) * k + (grow(t) if callable(grow) else grow)
    if cuff: q = smooth(t, cuff[0], cuff[0] + .06); D = D * (1 - q) - q * cuff[1]
    g.V = shift(V, out * (D * w2)[:, None], tris(g.F), 2); return g


sleeves = lambda g, **k: limb(g, [SH, EL, WR], smooth(armw(g.W), .3, .75), **k)
legs = lambda g, **k: limb(g, [HI, KN, AN], smooth(legw(g.W), .3, .8), **k)


def swell(g, d, it=1):
    """stands off evenly (thick cloth)"""
    N = normals(g.V, tris(g.F)); g.V = shift(g.V, N * (d(g.V, g.W) if callable(d) else np.full(len(N), d))[:, None], tris(g.F), it); return g


def lower(g, dy, frm):
    """a longer hem: everything under `frm` stretches down"""
    w = (1 - smooth(armw(g.W), .2, .5)); y0 = g.V[:, 1].min(); g.V = g.V.copy(); g.V[:, 1] -= dy * np.clip((frm - g.V[:, 1]) / (frm - y0), 0, 1) * w; return g


# ---- painting ----
class Paint:
    def __init__(s, g, S=SZ, seed=1):
        s.g, s.S, s.seed = g, S, seed; s.rs = np.random.default_rng(seed + 77); g.S = g.V.copy(); m = s.m = g.maps(S); s.P, s.N, s.hit = m['P'], m['N'], m['hit']; W = np.stack([armw(g.W), legw(g.W), g.comp], 1); I, _ = raster(g.uv[g.ui], g.T, W[g.vi], S); s.aw, s.lw, s.cid = I[..., 0], I[..., 1], np.round(I[..., 2])
        s.L = np.ones((S, S)); s.M = np.full((S, S), .5); s.H = np.zeros((S, S)); s.x, s.y, s.z = s.P[..., 0], s.P[..., 1], s.P[..., 2]; s.th = np.arctan2(s.x, s.z + .012)
        s.ta, _, s.pa, _ = along(s.P, [SH, EL, WR]); s.tl, _, s.pl, _ = along(s.P, [HI, KN, AN]); s.arm = smooth(s.aw, .35, .75); s.leg = smooth(s.lw, .3, .8); s.body = (1 - s.arm); s.side = np.sign(s.x); s.sx = s.side * 3.1; s.front = smooth(s.N[..., 2], -.15, .25)
        s.nz = lambda sc, k=0: n3(s.P, sc, s.seed * 13 + k)

    # one fold: a tapered ridge from (u0, v0) heading `ang` degrees (0 = +u, 90 = up) on an unrolled part of the body, a
    # soft rise on one side and a quick drop on the other, bending a little
    def fold(s, uv, m, u0, v0, ang, ln, w, amp, bend=0.):
        if s.rs.random() < .34: return  # (a few broad folds, not many thin ones: heavy cotton, not foil)
        ln, w, amp = ln * 1.25, w * 1.85, amp * 1.25; a = np.radians(ang); d = (np.cos(a), np.sin(a)); u, v = uv; R = ln * 1.15 + 4 * w; I = np.nonzero((np.abs(u - u0) < R) & (np.abs(v - v0) < R) & (m > .01))
        if not len(I[0]): return
        x, y = u[I] - u0, v[I] - v0; t = (x * d[0] + y * d[1]) / ln; q = -x * d[1] + y * d[0]; q = q - bend * ln * t * t * .8 + s.wob[I] * w * .5; ww = w * (.55 + .45 * np.clip(t, 0, 1)); q = q / ww
        s.H[I] += amp * m[I] * smooth(t, -.05, .16) * (1 - smooth(t, .45, 1.05)) * np.where(q > 0, np.exp(-(q * 1.5)**2), np.exp(-(q * .62)**2)) - amp * .35 * m[I] * smooth(t, -.05, .16) * (1 - smooth(t, .45, 1.05)) * np.exp(-((q - 1.7) / .8)**2)

    def top_folds(s, k=1., long=True, seed=0, body=1.):
        r = np.random.default_rng(100 + seed); J_ = lambda a, b: r.uniform(a, b); s.wob = n3(s.P, .05, 40 + seed); B = (s.th * .17, s.y); m = s.body
        for q in (1, -1):
            for f in (0, 1):  # f 1 = the back
                U = lambda u: q * u if not f else q * (.534 - u); D = lambda a: (180 - a if q > 0 else a) if not f else (a if q > 0 else 180 - a)
                for i, a in enumerate((-4, -24, -47, -70)): s.fold(B, m, U(.235 - .01 * i + J_(-.006, .006)), 1.305 - .022 * i + J_(-.008, .008), D(a + J_(-8, 8)), J_(.10, .19), J_(.008, .014), .0062 * k * J_(.7, 1.15) * body, J_(-.12, .02) * (1 if q > 0 else -1))
                for i in range(3): s.fold(B, m, U(J_(.03, .2)), J_(1.12, 1.22), -90 + J_(-14, 14), J_(.12, .24), J_(.012, .02), .0068 * k * J_(.6, 1.1) * body, J_(-.15, .15))
                for i in range(2): s.fold(B, m, U(J_(.05, .27)), J_(.99, 1.13), D(J_(-35, 20)), J_(.05, .12), J_(.007, .012), .005 * k * J_(.6, 1.1) * body, J_(-.3, .3))
        A = (np.where(np.abs(s.pa) > 2.6, 9, s.pa) * .052 * s.side, -s.ta * .27); A2 = (np.where(np.abs(s.pa) < .5, 9, (s.pa - np.pi * np.sign(s.pa))) * .052 * s.side, A[1]); m = s.arm
        for q in (1, -1):
            mq = m * (s.side == q)
            for C in (A, A2):
                for i in range(2): s.fold(C, mq, J_(-.06, .06), J_(-.10, -.03), J_(-120, -60), J_(.05, .1), J_(.007, .012), .0045 * k * J_(.7, 1.1), J_(-.2, .2))
                if long:
                    for i in range(4): u = J_(-.09, -.03) * (1 if r.random() < .5 else -1); s.fold(C, mq, u, -.27 + J_(-.055, .05), (0 if u < 0 else 180) + J_(-38, 38), J_(.05, .1), J_(.006, .010), .0062 * k * J_(.7, 1.2), J_(-.4, .4))
                    for i in range(2): s.fold(C, mq, J_(-.07, .07), J_(-.42, -.33), J_(-130, -50), J_(.06, .1), J_(.007, .011), .004 * k * J_(.6, 1.1), J_(-.2, .2))
                    for i in range(4): u = J_(-.1, -.02) * (1 if r.random() < .5 else -1); s.fold(C, mq, u, -.47 - i * .016 + J_(-.005, .005), (0 if u < 0 else 180) + J_(-22, 22), J_(.06, .11), J_(.005, .008), .005 * k * J_(.6, 1.2), J_(-.3, .3))
        s.H += .0012 * k * s.nz(.06, 2) + .0006 * k * s.nz(.022, 3); return s

    def leg_folds(s, k=1., ankle=1., long=True, seed=0):
        r = np.random.default_rng(200 + seed); J_ = lambda a, b: r.uniform(a, b); s.wob = n3(s.P, .05, 50 + seed)
        for f, m in ((0, smooth(s.N[..., 2], .05, .4)), (1, smooth(-s.N[..., 2], .05, .4))):
            for q in (1, -1):
                C = (s.x * q, s.y)
                for i, a in enumerate((14, -4, -24, -48, -72) if not f else (4, -16, -38, -62)): s.fold(C, m, .022 + J_(0, .012), (.862 if not f else .84) - i * .010, a + J_(-6, 6), J_(.07, .15), J_(.006, .011), .0062 * k * J_(.6, 1.15), J_(-.2, .15))
        if long:
            back = lambda c: np.where(np.abs(s.pl) < .45, 9, s.pl - np.pi * np.sign(s.pl)) if c else np.where(np.abs(s.pl) > 2.7, 9, s.pl)
            for q in (1, -1):
                mq = s.leg * (s.side == q)
                for c in (0, 1):
                    C = (back(c) * .078 * s.side, -s.tl * .42)
                    for i in range(5 if c else 3): u = J_(-.12, -.04) * (1 if r.random() < .5 else -1); s.fold(C, mq, u, -.42 + J_(-.06, .055), (0 if u < 0 else 180) + J_(-32, 32), J_(.07, .14), J_(.008, .013), .0068 * k * J_(.7, 1.2), J_(-.3, .3))
                    for i in range(3): s.fold(C, mq, J_(-.09, .09), J_(-.62, -.48), J_(-115, -65), J_(.12, .22), J_(.011, .017), .005 * k * J_(.6, 1.1), J_(-.2, .2))
                    s.fold(C, mq, J_(-.07, .07), J_(-.3, -.12), J_(-110, -70), J_(.14, .24), J_(.012, .018), .004 * k, J_(-.15, .15))
                    for i in range(6): u = J_(-.14, -.03) * (1 if r.random() < .5 else -1); s.fold(C, mq, u, -.72 - i * .020 + J_(-.007, .007), (0 if u < 0 else 180) + J_(-24, 24), J_(.09, .17), J_(.007, .011), .0085 * k * ankle * J_(.6, 1.2), J_(-.35, .35))
        s.H += .001 * k * s.nz(.05, 4) + .0006 * k * s.nz(.02, 5); return s

    def light(s, k=1., cav=1.):
        """the folds, painted: light from above and a little from the front, dark in the bottoms"""
        P, H = s.P, blur(s.H, 3.2); s.Hs = H; du = lambda a: np.gradient(a, axis=1); dv = lambda a: np.gradient(a, axis=0); Pu, Pv = np.stack([du(P[..., i]) for i in range(3)], -1), np.stack([dv(P[..., i]) for i in range(3)], -1); Hu, Hv = du(H), dv(H)
        a, b, c = (Pu * Pu).sum(-1), (Pu * Pv).sum(-1), (Pv * Pv).sum(-1); d = a * c - b * b; ok = (d > 1e-14) & s.hit & cv2.erode(s.hit.astype('u1'), np.ones((3, 3), 'u1')).astype(bool) & (a < 3e-4) & (c < 3e-4); d = np.where(ok, d, 1); x, y = (c * Hu - b * Hv) / d, (a * Hv - b * Hu) / d
        G = Pu * x[..., None] + Pv * y[..., None]; n = np.linalg.norm(G, axis=-1); G *= (np.minimum(n, 1.6) / (n + 1e-9))[..., None] * ok[..., None]; l = np.array([.0, .86, 0]); sh = -(G @ l) - .28 * G[..., 0] * np.sign(s.N[..., 2] + .01)
        sh = spread(np.where(ok, sh, 0), ok); C = H - blur(H, 9); C2 = H - blur(H, 26); s.L *= np.clip(1 + k * .85 * np.where(sh > 0, .15 * np.tanh(sh * 1.1), .54 * np.tanh(sh * 1.35)), .3, 1.4) * (1 + cav * np.clip(C * 60, -.2, .06)) * (1 + cav * np.clip(C2 * 34, -.24, .08)); s.L *= .38 + .62 * smooth(s.m['ao'], .08, .85); s.L *= 1 + .07 * s.N[..., 1]; return s

    # cloth kinds
    def jersey(s, k=1): s.L *= 1 + k * (.022 * noise(s.S, s.S, .8, 2) + .025 * s.nz(.03, 8) + .03 * s.nz(.12, 9)); return s

    def denim(s, k=1., fade=1.):
        y, x = np.mgrid[0:s.S, 0:s.S]; tw = np.sin((x + y) * 1.55) * .5; n = noise(s.S, s.S, .55, 3, 1.6); s.L *= 1 + k * (.05 * tw + .035 * n + .05 * s.nz(.025, 8)); f = np.clip(s.Hs - blur(s.Hs, 5), 0, 1) * 260; s.L *= 1 + fade * .10 * np.clip(f, 0, 1); return s

    def knit(s, rib=230, k=1.):
        u = np.where(s.arm > .5, s.pa * .06, s.th * .16) * rib; s.L *= 1 + k * .10 * np.sin(u * 2 * np.pi) + .04 * k * noise(s.S, s.S, .9, 5); return s

    def twill(s, k=1.): y, x = np.mgrid[0:s.S, 0:s.S]; s.L *= 1 + k * (.028 * np.sin((x + y) * 1.9) + .03 * noise(s.S, s.S, .7, 4) + .035 * s.nz(.03, 8)); return s

    # marks. A `d` is a distance field (metres), negative inside
    def tint(s, a, m, l=1.): a = np.clip(a, 0, 1); s.M = s.M * (1 - a) + m * a; s.L *= 1 + (l - 1) * a; return s

    def groove(s, d, w=.0016, k=.45, puff=.12, pw=.006): s.L *= (1 - k * np.exp(-(d / w)**2)) * (1 + puff * np.exp(-((np.abs(d) - pw) / (pw * .5))**2)); return s

    def stitch(s, d, along_, w=.0009, k=.5, m=None, step=.0045):
        a = np.exp(-(d / w)**2) * smooth(np.sin(along_ / step * 2 * np.pi), -.5, .3)
        if m is None: s.L *= 1 + k * a
        else: s.tint(a, m, 1.25)
        return s

    def seams(s, k=.4): s.groove(s.m['seam'], .0018, k); return s

    def armholes(s, k=.22):
        """where the sleeve is set in: over the shoulder and under the arm"""
        x = np.abs(s.x); d = np.where((s.y > 1.285) & (x > .1), x - .176 + .22 * (s.y - 1.36)**2 / .1, 9.); s.groove(d, .0018, k); return s

    def hem(s, w=.022, k=.32, m=None, rib=0, band=None):
        d = s.m['hem']; s.groove(d - w, .0014, k); s.L *= 1 - .3 * np.exp(-(d / .003)**2)
        if band is not None: s.tint(smooth(-d, -w - .0008, -w + .0008), band)
        if rib: s.L *= 1 + .14 * np.sin(np.where(s.arm > .5, s.pa * 9, np.where(s.leg > .6, s.pl * 12, s.th * 30)) * rib / 4) * smooth(-d, -w, -w + .002)
        return s

    def edge(s, d, w=.0012): return smooth(-d, -w, w)

    def box(s, cx, cy, w, h, r=.006, face=1, skew=0.):
        """a rounded rectangle on the front (face 1) or back (-1), seen square on: (distance, along)"""
        X = (s.x - cx) - skew * (s.y - cy); qx, qy = np.abs(X) - w / 2 + r, np.abs(s.y - cy) - h / 2 + r; d = np.hypot(np.maximum(qx, 0), np.maximum(qy, 0)) + np.minimum(np.maximum(qx, qy), 0) - r; return np.where((s.N[..., 2] * face > .05) & (s.arm < .5), d, 9.)

    def pocket(s, cx, cy, w=.105, h=.12, flap=0, m=None, l=.97, point=.012, **k):
        d = s.box(cx, cy, w, h, .008, **k); s.L *= 1 - .3 * np.exp(-(np.maximum(d, 0) / .005)**2) * (d > 0); s.tint(s.edge(d), .5 if m is None else m, l) if m is not None else s.tint(s.edge(d), .5, l); s.stitch(d + .004, s.x + s.y, k=.35)
        if flap: f = s.box(cx, cy + h / 2 - flap / 2 + .004, w + .008, flap, .006, **k); s.L *= 1 - .38 * np.exp(-(np.maximum(f, 0) / .005)**2) * (f > 0); s.tint(s.edge(f), .5, 1.06); s.stitch(f + .004, s.x + s.y, k=.35); s.button(cx, cy + h / 2 - flap + .014, .0055)
        else: s.groove(np.where(d < 0, np.abs(s.y - (cy + h / 2 - .014)), 9.), .0012, .3)
        return s

    def button(s, cx, cy, r=.0058, m=1., l=.85):
        d = np.where((s.N[..., 2] > 0) & (s.arm < .5), np.hypot(s.x - cx, s.y - cy), 9.); s.L *= 1 - .4 * smooth(-np.hypot(s.x - cx, s.y - cy + .002), -r * 1.7, -r * .8) * (s.N[..., 2] > 0); a = smooth(-d, -r - .0006, -r + .0006); s.tint(a, m, 1.); s.L = s.L * (1 - a) + a * l * (1 - .35 * smooth(-d, -r * .45, -r * .3) + .25 * smooth((s.y - cy) / r, 0, .8)); return s

    def placket(s, y0, y1, w=.032, n=6, cx=0., m=1., l=.85, line=True):
        f = (s.N[..., 2] > 0) & (s.y < y1) & (s.arm < .5)
        if line: d = np.where(f, np.abs(s.x - cx) - w / 2, 9.); s.groove(np.where(f, s.x - cx - w / 2, 9.), .0016, .5); s.groove(np.where(f, s.x - cx + w / 2, 9.), .001, .18); s.stitch(np.abs(d) - .004, s.y, k=.25)
        for y in np.linspace(y1 - .02, y0 + .05, n): s.button(cx, y, m=m, l=l)
        return s

    def zipper(s, y0, y1, cx=0., w=.009, m=1., l=.6):
        f = (s.N[..., 2] > 0) & (s.y < y1) & (s.y > y0) & (s.arm < .5); d = np.where(f, np.abs(s.x - cx), 9.); s.groove(np.where(f, np.abs(s.x - cx) - .016, 9.), .0016, .4); a = smooth(-d, -w / 2 - .0007, -w / 2 + .0007); s.tint(a, m); s.L = s.L * (1 - a) + a * l * (1 + .3 * np.sign(np.sin(s.y / .0032 * np.pi))); p = np.where(f, np.hypot((s.x - cx) / .6, s.y - y1 + .03), 9.); a = smooth(-p, -.011, -.009); s.tint(a, m); s.L = s.L * (1 - a) + a * 1.1; return s

    def print(s, img, cx, cy, w, face=1, m=None, ink=1., arm=None, t=.35):
        """a picture (h, w, 1..2 planes: how much ink, lightness) printed on the front, back, or a sleeve"""
        h = w * img.shape[0] / img.shape[1]; X, Y = (s.x - cx) * face, s.y - cy; ok = (s.N[..., 2] * face > .05) & (s.arm < .5)
        if arm is not None: X, Y = np.arctan2(np.sin(s.pa - arm), np.cos(s.pa - arm)) * .055 * -s.side, (t - s.ta) * .28; ok = (s.arm > .3) & (np.abs(X) < .08)
        u, v = X / w + .5, Y / h + .5; ok &= (u > 0) & (u < 1) & (v > 0) & (v < 1); a = np.where(ok, sample(img[..., 0], np.clip(u, 0, 1), np.clip(v, 0, 1)), 0) * ink; l = np.where(ok, sample(img[..., 1], np.clip(u, 0, 1), np.clip(v, 0, 1)), 1) if img.shape[2] > 1 else 1; a = a * (1 - .08 * np.clip(noise(s.S, s.S, .8, 6), 0, 2)); s.tint(a, m if m is not None else 1.); s.L *= 1 + (l - 1) * a; return s

    def done(s): return finish(s.L, s.M, s.m)

    def push(s, k=1.):
        """the big folds go into the mesh too"""
        g = s.g; H = blur(s.H, 3.5); u = g.uv[g.ui]; h = sample(H, u[:, 0].reshape(1, -1).repeat(2, 0), u[:, 1].reshape(1, -1).repeat(2, 0))[0]; a = np.zeros(len(g.V)); c = np.zeros(len(g.V)); np.add.at(a, g.vi, h); np.add.at(c, g.vi, 1); N = normals(g.S, tris(g.F)); g.S = g.S + N * (a / np.maximum(c, 1) * k)[:, None]; return s


def words(txt, font='Inter Display Black', size=160, squash=1., arc=0.):
    f = ImageFont.truetype(fontfile(font), size); b = f.getbbox(txt); im = Image.new('L', (b[2] - b[0] + 16, b[3] - b[1] + 16)); ImageDraw.Draw(im).text((8 - b[0], 8 - b[1]), txt, 255, f); a = np.asarray(im.resize((max(1, int(im.width * squash)), im.height))) / 255.
    if arc: h, w = a.shape; q = int(arc * h); o = np.zeros((h + q, w)); 
    if arc:
        for i in range(w): k = int(q * (2 * i / w - 1)**2); o[k:k + h, i] = a[:, i]
        a = o
    return a[..., None]


def fontfile(name):
    r = subprocess.run(['fc-match', '-f', '%{file}', name], capture_output=True, text=True).stdout; return r


def over(*lay):
    """pictures one on another: (plane, x, y, w) in shares of a 1000-wide sheet, as (ink, light)"""
    W, H = 1000, max(int(l[4]) for l in lay if len(l) > 4) if any(len(l) > 4 for l in lay) else 1000; A = np.zeros((H, W)); 
    for l in lay:
        a = l[0][..., 0]; w = int(l[3]); h = max(1, int(a.shape[0] * w / a.shape[1])); q = cv2.resize(a, (w, h), interpolation=cv2.INTER_AREA); x, y = int(l[1] - w / 2), int(l[2]); y1 = min(H, y + h); A[y:y1, x:x + w] = np.maximum(A[y:y1, x:x + w], q[:y1 - y])
    return A[..., None]
