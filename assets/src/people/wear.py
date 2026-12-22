# Every top, pair of trousers, shoe and hat: which mesh it starts from, how it's cut, how it's painted. GEO makes the
# meshes (one mesh can carry several pictures), then each recipe paints one layer. Tints: M .5 = main colour, 0 = second
# colour, 1 = the third (white unless src/people/wardrobe.js says otherwise).
from forms import *

torso = lambda P, W: armw(W) < .5


# ---- the cuts ----
def tee(name='tee', b=0, body=1., low=.07, sleeve=.24, grow=.016, thick=0.):
    """a T-shirt that hangs: b 0 = the men's cut, 3 = the women's"""
    m = b == 0; g = Garment(name, CL('male_casualsuit04'), b, [0]); hang(g, .10 if m else .28, thick - (0 if m else .001), flare=(.006 if m else .003) * body, k=1 if m else .85)
    if not m: g.V = shift(g.V, g.V * 0, tris(g.F), 1)
    lower(g, low, 1.15); swell(g, lambda V, W: .0045 * smooth(V[:, 1], 1.36, 1.42) * (1 - smooth(armw(W), .5, .9))); limb(g, [SH, EL, WR], smooth(armw(g.W), .3, .75), decay=0, grow=lambda t: grow * smooth(t, .1, .8), start=0)
    if sleeve: sleeve_out(g, sleeve)
    return g


def sleeve_out(g, k):
    """longer short sleeves"""
    V = g.V; t, _, _, _ = along(V, [SH, EL, WR]); s = np.where(V[:, 0] >= 0, 1, -1); d = (EL - SH) * 1.0; w = smooth(armw(g.W), .4, .9) * np.clip(t / .5, 0, 1); g.V = V + (d[None] * np.stack([s, s * 0 + 1, s * 0 + 1], 1)) * (k * w)[:, None]


def cutsleeve(at): return lambda P, W: (armw(W) < .5) | (along(P, [SH, EL, WR])[0] < at)


def geo():
    G = {}; J05 = CL('male_casualsuit05')
    G['tee'] = tee(); G['jersey'] = tee('jersey', body=2.2, low=.09, sleeve=.34, grow=.022, thick=.004); G['tee_f'] = tee('tee_f', 3, low=.02, sleeve=0, grow=.007)
    G['tank'] = cutdown(tee('tank'), lambda P, W: (np.abs(P[:, 0]) < .142 - .02 * smooth(P[:, 1], 1.30, 1.42)) | (P[:, 1] < 1.27)); G['tank_f'] = cutdown(tee('tank_f', 3, low=.02, sleeve=0), lambda P, W: (np.abs(P[:, 0]) < .118 - .03 * smooth(P[:, 1], 1.28, 1.40)) | (P[:, 1] < 1.25))
    q = Garment('shirt', CL('male_casualsuit03'), 0, [0]); hang(q, .1, .004, flare=.006); sleeves(q, decay=.02, grow=.007, cuff=(1.80, .002)); lower(q, .05, 1.1); G['shirt'] = q
    q = Garment('shirt_s', CL('male_casualsuit03'), 0, [0], cut=cutsleeve(.78)); hang(q, .1, .004, flare=.006); limb(q, [SH, EL, WR], smooth(armw(q.W), .3, .75), decay=0, grow=lambda t: .004 + .012 * smooth(t, .1, .8), start=0); lower(q, .04, 1.1); G['shirt_s'] = q
    q = Garment('uniform', CL('male_casualsuit03'), 0, [0], cut=lambda P, W: cutsleeve(.78)(P, W) & (P[:, 1] > .935)); hang(q, .22, .003, k=.75); limb(q, [SH, EL, WR], smooth(armw(q.W), .3, .75), decay=0, grow=lambda t: .003 + .009 * smooth(t, .1, .8), start=0); G['uniform'] = q
    q = Garment('blouse', CL('female_elegantsuit01'), 3, [1]); hang(q, .5, .002, k=.7); lower(q, .02, 1.05); sleeves(q, decay=.05, grow=.004, cuff=(1.75, .0)); G['blouse'] = q
    L_ = lambda n, **k: Garment(n, CL('male_casualsuit02'), 0, [1], **k)
    q = L_('sweater'); hang(q, .08, .008); sleeves(q, decay=.02, grow=.009, cuff=(1.82, .0)); swell(q, .003); G['sweater'] = q
    q = L_('hoodie'); hang(q, .05, .014, flare=.004); sleeves(q, decay=.015, grow=.015, cuff=(1.84, .0)); swell(q, .004); lower(q, .03, 1.1); pull(q, .045, .010); G['hoodie'] = q
    q = L_('bulky'); hang(q, .04, .024); sleeves(q, decay=.01, grow=.022, cuff=(1.86, .002)); swell(q, .006); lower(q, .02, 1.1); pull(q, .03, .012); G['bulky'] = q
    q = L_('fur'); hang(q, .02, .045); sleeves(q, decay=.0, grow=.035); swell(q, .012); lower(q, .05, 1.1); G['fur'] = q
    q = Garment('jacket', J05, 0, [0, 1, 2]); front_only(q); hang(q, .08, .003, flare=.004); G['jacket'] = q
    q = Garment('coat', J05, 0, [0, 1, 2]); front_only(q); hang(q, .05, .008, flare=.02); keep = q.V.copy(); lower(q, .26, 1.08); q.V[q.under] = keep[q.under] - [0, 0, .008]; sleeves(q, decay=.02, grow=.006); G['coat'] = q
    q = Garment('suit', CL('male_elegantsuit01'), 0, [1]); hang(q, .12, .003, flare=.006, k=.8); sleeves(q, decay=.03, grow=.004); G['suit'] = q
    # trousers
    B = lambda n, b=0, **k: Garment(n, CL('male_casualsuit04'), b, [1], **k)
    q = B('jeans'); legs(q, decay=.012, grow=lambda t: .012 + .012 * smooth(t, 1.2, 1.9), start=.1); drop_hem(q, .03); G['jeans'] = q
    q = B('jeans_f', 3); legs(q, decay=.06, grow=lambda t: .002 + .012 * smooth(t, 1.2, 1.9), start=.1); drop_hem(q, .02); G['jeans_f'] = q
    q = B('tights', 3); swell(q, -.002); G['tights'] = q
    q = Garment('slacks', CL('male_elegantsuit01'), 0, [0]); legs(q, decay=.02, grow=.006, start=.2); drop_hem(q, .02); G['slacks'] = q
    q = B('baggy'); legs(q, decay=.012, grow=.019, start=.1); swell(q, .004); drop_hem(q, .035); G['baggy'] = q
    q = B('sweats'); legs(q, decay=.012, grow=.019, start=.1, cuff=(1.80, .002)); swell(q, .004); G['sweats'] = q
    q = B('shorts', cut=lambda P, W: along(P, [HI, KN, AN])[0] < 1.0); legs(q, decay=.0, grow=.018, start=.1); swell(q, .003); G['shorts'] = q
    q = B('furpants'); legs(q, decay=0, grow=.035, start=0); swell(q, .012); drop_hem(q, .03); G['furpants'] = q
    q = Garment('skirt', CL('female_elegantsuit01'), 3, [0]); flare(q, .045, .85); lower(q, .03, .8); G['skirt'] = q
    return G


def cutdown(g, keep):
    f = keep(g.V[g.F].mean(1), g.W[g.F].mean(1)); F, FU = g.F[f], g.FU[f]; u, i = np.unique(F, return_inverse=True); g.V, g.W, g.comp, g.F = g.V[u], g.W[u], g.comp[u], i.reshape(-1, 4); u, i = np.unique(FU, return_inverse=True); g.uv0, g.FU = g.uv0[u], i.reshape(-1, 4); g.uv = pack_uv(g.uv0, g.FU)
    T = tris(g.F); e = np.sort(np.concatenate([T[:, [0, 1]], T[:, [1, 2]], T[:, [2, 0]]]), 1); q, n = np.unique(e, axis=0, return_counts=True); b = q[n == 1]  # the cut edge, smoothed
    for _ in range(14): m = nb_mean(g.V, np.column_stack([b, b[:, :1]])); r = np.unique(b); r = r[g.V[r, 1] > 1.05]; g.V[r] = .5 * g.V[r] + .5 * m[r]
    g.S = g.V.copy(); return g


def front_only(g):
    """the shirt under a jacket: only the strip that shows, set back a little, so it never comes through"""
    ids = sorted(np.unique(g.comp), key=lambda i: (g.comp == i).sum()); sh = g.comp == ids[1]; m = g.V[g.F].mean(1); f = ~sh[g.F].all(1) | ((np.abs(m[:, 0]) < .066 + .06 * (m[:, 1] > 1.42)) & (m[:, 2] > .0)) | (m[:, 1] > 1.44); F, FU = g.F[f], g.FU[f]; g.V[sh & (g.V[:, 1] < 1.43)] -= [0, 0, .008]
    u, i = np.unique(F, return_inverse=True); g.under = sh[u]; g.V, g.W, g.comp, g.F = g.V[u], g.W[u], g.comp[u], i.reshape(-1, 4); u, i = np.unique(FU, return_inverse=True); g.uv0, g.FU = g.uv0[u], i.reshape(-1, 4); g.uv = pack_uv(g.uv0, g.FU); g.S = g.V.copy()


def pull(g, h, k):
    """a ribbed waistband drawn in, the cloth above blousing over it"""
    V = g.V; y0 = V[:, 1].min(); c = np.array([0, 0, -.012]); d = (V - c) * [1, 0, 1]; r = np.linalg.norm(d, axis=1, keepdims=True); w = (1 - smooth(armw(g.W), .2, .5)); q = smooth(-(V[:, 1] - y0), -h, -h * .5); p = np.exp(-((V[:, 1] - y0 - h * 1.6) / .03)**2); g.V = V + d / r * ((p * .6 - q) * k * w)[:, None]; return g


def drop_hem(g, dy):
    """trouser legs long enough to break on the shoe"""
    V = g.V.copy(); y0 = V[:, 1].min(); V[:, 1] -= dy * smooth(.42 - V[:, 1], 0, .42 - y0); g.V = V; return g


def flare(g, k, frm):
    V = g.V; y0 = V[:, 1].min(); d = V * [1, 0, 1]; r = np.linalg.norm(d, axis=1, keepdims=True); t = smooth(frm - V[:, 1], 0, frm - y0); g.V = V + d / r * (t * k)[:, None] - np.array([0, 1, 0]) * (t * .05)[:, None]; return g


# ---- pictures ----
def shirtish(p, m=1., l=.85, n=7, pk_=True, collar=None, y1=1.455):
    p.placket(p.y[p.hit].min(), y1, n=n, m=m, l=l)
    if collar is not None: a = neck(p, 1.445); p.tint(a, collar)
    return p


def neck(p, y=1.44):
    """the collar: what stands round the neck"""
    r = np.hypot(p.x, p.z + .02); return smooth(p.y + .30 * np.clip(-p.z, -.05, .08), y, y + .004) * smooth(-r, -.112, -.104) * (p.arm < .3)


def crew(p, w=.017, l=.92, m=None):
    """a ribbed neckband"""
    d = p.m['hem']; a = smooth(-d, -w - .001, -w + .001) * (p.y > 1.36) * (p.arm < .4); p.groove(np.where((p.y > 1.36) & (p.arm < .4), d - w, 9.), .0014, .45)
    if m is not None: p.tint(a, m)
    p.L *= 1 - a * (1 - l) + a * .05 * np.sin(p.th * 170); return p


def vneck(p, depth=.10, w=.045, m=None, l=1.):
    """a V cut painted in: what's inside takes the third colour"""
    y0 = 1.445 - depth; d = np.where((p.N[..., 2] > 0) & (p.arm < .3), np.abs(p.x) - w * np.clip((p.y - y0) / depth, -.2, 1.4), 9.); return d


def cuffs(p, at=1.86, m=None, l=.92, rib=True):
    a = smooth(p.ta, at, at + .012) * p.arm; p.groove(np.where(p.arm > .5, (p.ta - at) * .27, 9.), .0018, .45)
    if m is not None: p.tint(a, m)
    p.L *= 1 - a * (1 - l) + (a * .09 * np.sin(p.pa * 38) if rib else 0); return p


def waistband(p, h=.045, m=None, l=.94, rib=True):
    y0 = p.y[p.hit].min(); a = smooth(-(p.y - y0), -h - .002, -h + .002) * p.body; p.groove(np.where(p.body > .5, p.y - y0 - h, 9.), .002, .5)
    if m is not None: p.tint(a, m)
    p.L *= 1 - a * (1 - l) + (a * .09 * np.sin(p.th * 120) if rib else 0); return p


def fixed(p, m, l=1.): return p.tint(p.hit * 1., m, l)


def bridge():
    """the Centennial Bridge's five arches"""
    a = np.zeros((330, 1000)); x = np.arange(1000)
    for k in range(5):
        c, w = 100 + 200 * k, 96; q = np.abs(x - c) < w; y = (210 - 170 * np.sqrt(np.clip(1 - ((x - c) / w)**2, 0, 1))).astype(int)
        for i in np.nonzero(q)[0]: a[y[i]:y[i] + 12, i] = 1; a[y[i]:210, i] = np.maximum(a[y[i]:210, i], 1. if (i - c) % 24 < 3 else 0)
    a[206:222] = 1
    for k in range(6): a[222:300, max(0, 200 * k - 8):200 * k + 8] = 1
    a[300:306, ::1] = (np.sin(x / 14) > -.3); a[318:324] = (np.sin(x / 14 + 1.5) > -.3); return a[..., None]


def disc(n=400, r=(1.,)):
    y, x = np.mgrid[0:n, 0:n]; d = np.hypot(x - n / 2, y - n / 2) / (n / 2); return [smooth(-d, -q, -q + .02)[..., None] for q in r]


def star(n=200, k=5, r=.45):
    y, x = np.mgrid[0:n, 0:n] / (n / 2) - 1; a = np.arctan2(x, -y); d = np.hypot(x, y); t = np.abs(np.mod(a / (2 * np.pi) * k, 1) - .5) * 2; return smooth(-(d - (r + (1 - r) * t**1.4)), -.02, .02)[..., None]


def tops(G):
    """name -> (mesh, painter)"""
    T = {}
    def base(g, long, k=1., seed=0, body=1., lk=1.): p = Paint(g); p.top_folds(k, long, seed, body); p.light(lk); return p
    def t_tee(g): p = base(g, 0); p.jersey(); p.armholes(); p.hem(.022); crew(p); return p
    def t_graphic(g): p = t_tee(g); y = 1.27; p.print(bridge(), 0, y + .045, .25, m=0.); p.print(words('QUAD CITIES'), 0, y - .025, .25, m=0.); p.print(words('IOWA  •  ILLINOIS', 'Inter Display Bold', 90), 0, y - .068, .17, m=1.); return p
    def t_torn(g):
        p = base(g, 0, 1.15, 5); p.jersey(1.6); p.hem(.014); crew(p, .014); r = np.random.default_rng(4); p.L *= 1 - .22 * smooth(n3(p.P, .07, 61), .1, .7)
        for _ in range(9): c = p.P[p.hit][r.integers(p.hit.sum())]; d = np.linalg.norm((p.P - c) * [1, .8, 1], axis=-1) / r.uniform(.014, .034) + .45 * n3(p.P, .012, 62); a = smooth(-d, -1.05, -.95); p.L *= 1 - .35 * np.exp(-((d - 1.1) / .12)**2); p.tint(a, 1.)
        d = p.m['hem'] + .012 * n3(p.P, .018, 63) - .007; a = smooth(-d, -.002, .001) * (p.y < 1.36); p.tint(a, 1.); return p
    def t_trap(g):
        p = base(g, 0); a = smooth(n3(p.P, .014, 64), .22, .34) + smooth(n3(p.P, .025, 65), .35, .45); p.tint(a, 0.); p.jersey(); p.armholes(); p.hem(.022); crew(p); y = 1.27; o, i, q = disc(r=(.98, .90, .84)); p.print(o, 0, y, .22, m=1., t=0); p.print(i, 0, y, .22, m=.0); p.print(q, 0, y, .20, m=1.); p.print(disc(r=(.96,))[0], 0, y, .185, m=0.)
        p.print(words('GENESEO'), 0, y + .018, .15, m=1.); p.print(words('TRAP TEAM', 'Inter Display ExtraBold', 90), 0, y - .022, .13, m=1.); p.print(disc(r=(.95,))[0], 0, y + .062, .026, m=1.); return p
    def t_jersey(g):
        p = base(g, 0, 1.1, 3); p.jersey(); y, x = np.mgrid[0:p.S, 0:p.S]; p.L *= 1 - .10 * (np.sin(x * 1.4) * np.sin(y * 1.4) > .2); p.armholes(); p.hem(.022); crew(p, .018, 1., 0.)
        for a, b in ((.86, .93), (.96, 1.0)): p.tint(smooth(p.ta, a - .012, a) * smooth(-p.ta, -b - .012, -b) * p.arm, 0.)
        for f, w, h in ((1, .17, 1.22), (-1, .20, 1.22)):
            n = words('23', 'Inter Display Black', 220, .92); k = cv2.dilate(np.pad(n[..., 0], 14), np.ones((13, 13)))[..., None]; p.print(k, 0, h, w * 1.1, f, m=1.); p.print(np.pad(n[..., 0], 14)[..., None], 0, h, w * 1.1, f, m=0.)
        p.print(words('QC'), .0, 1.345, .05, m=0.); return p
    def t_scrubs(g):
        p = base(g, 0, 1.05, 7); p.twill(.8); p.seams(.25); p.hem(.03); d = vneck(p, .12, .05); a = p.edge(d); p.tint(a, 1.); p.groove(np.abs(np.where(d > 0, d, 9.)) - .016, .0014, .4); p.pocket(.075, 1.29, .085, .10); p.pocket(.09, 1.06, .12, .13); p.pocket(-.09, 1.06, .12, .13); return p
    def t_apron(g): p = base(g, 0); p.tint(p.hit * 1., 0.); p.jersey(); p.hem(.02); crew(p); return p
    def t_hivis(g): p = base(g, 0); p.tint(p.hit * 1., 0.); p.jersey(); p.hem(.02); crew(p); return p
    def t_tank(g): p = base(g, 0, .9); p.jersey(); p.L *= 1 + .05 * np.sin(p.th * 150); p.hem(.012, .4); return p
    def t_polo(g):
        p = base(g, 0); p.twill(.8); p.seams(.22); p.hem(.022); p.tint(neck(p, 1.445), 0.); p.placket(1.28, 1.42, n=3); p.groove(np.where((p.y > 1.27) & (p.N[..., 2] > 0) & (np.abs(p.x) < .017), p.y - 1.285, 9.), .0014, .4); a = smooth(p.ta, .60, .612) * p.arm; p.tint(a, 0.); p.print(disc(r=(.95,))[0], .075, 1.31, .018, m=0.); return p
    def t_shirt_s(g): p = base(g, 0, .95); p.twill(.6); p.seams(.25); p.hem(.022); shirtish(p); p.pocket(.078, 1.29, .095, .115); return p
    def t_shirt_l(g): p = base(g, 1, .95); p.twill(.5); p.seams(.25); p.hem(.018); shirtish(p); cuffs(p, 1.80, rib=False); p.pocket(.078, 1.29, .095, .115); return p
    def t_flannel(g):
        p = base(g, 1, 1.05, 2); lim = p.arm > .5; u = np.where(lim, p.pa * .055, p.th * .165) / .088; v = np.where(lim, -p.ta * .27, p.y) / .088; fu, fv = u - np.floor(u), v - np.floor(v); band = lambda f, a, b: smooth(f, a, a + .03) * smooth(-f, -b - .03, -b); A, B_ = band(fu, .08, .50), band(fv, .08, .50); tw = .5 + .5 * np.sin(np.add(*np.mgrid[0:p.S, 0:p.S]) * 1.4)
        p.M = .5 - .5 * np.clip(.52 * A + .52 * B_, 0, 1) * (.75 + .25 * tw); p.L *= 1 - .34 * A * B_; w = np.maximum(band(fu, .72, .75), band(fv, .72, .75)); p.L *= 1 + .5 * w * (.6 + .4 * tw); d = np.maximum(band(fu, .27, .30), band(fv, .27, .30)); p.L *= 1 - .3 * d; p.twill(1.2); p.seams(.25); p.hem(.018); shirtish(p); cuffs(p, 1.80, rib=False); p.pocket(.078, 1.29, .10, .12, .035); p.pocket(-.078, 1.29, .10, .12, .035); return p
    def t_denim(g):
        p = base(g, 1, 1.25, 4); p.denim(1.2, 1.3); p.seams(.5); p.hem(.035, .5); shirtish(p, 1., .55, 6); cuffs(p, 1.80, rib=False)
        for s in (1, -1):
            p.pocket(s * .078, 1.285, .105, .11, .045); f = (p.N[..., 2] > 0) & (p.y < 1.225) & (p.arm < .5); d = np.where(f, (p.x * s - .045 - .025 * (p.y - 1.0) / .2), 9.); p.groove(d, .0016, .5); p.stitch(np.abs(d) - .004, p.y, k=.6); d = np.where(f, (p.x * s - .112 - .02 * (p.y - 1.0) / .2), 9.); p.groove(d, .0016, .5); p.stitch(np.abs(d) - .004, p.y, k=.6)
        p.groove(np.where(p.arm < .5, p.y - 1.345, 9.), .0018, .5); p.stitch(np.where(p.arm < .5, p.y - 1.350, 9.), p.th * .16, k=.6); return p
    def t_camo(g):
        p = base(g, 1, 1.1, 6)
        for sd, m, l in ((71, 0., .95), (72, 1., .10), (73, .5, .55)): a = smooth(n3(p.P * [1, 1.35, 1], .055, sd) + .5 * n3(p.P, .02, sd + 9), .26, .32); p.tint(a, m, l)
        p.twill(1.2); p.seams(.3); p.hem(.02); shirtish(p, 0., .8, 6); cuffs(p, 1.82, rib=False)
        for s in (1, -1): p.pocket(s * .08, 1.285, .115, .125, .045); p.pocket(s * .09, 1.07, .135, .15, .045)
        return p
    def t_police(g):
        p = base(g, 0, .85, 8); p.twill(.7); p.seams(.3); p.hem(.02); shirtish(p, 0., .8, 7); p.tint(neck(p, 1.42), .5, .8)
        for s in (1, -1): p.pocket(s * .078, 1.285, .105, .12, .042); a = np.exp(-((p.arm > .3) * ((p.ta - .32) / .11)**2 + ((np.arctan2(np.sin(p.pa - 1.57), np.cos(p.pa - 1.57))) * .05 / .03)**2)**2) * (p.arm > .3)
        b = p.box(.078, 1.355, .05, .05); p.print(star(k=7, r=.62), .078, 1.342, .052, m=0.); p.print(star(k=5, r=.4), .078, 1.342, .024, m=0., ink=.0); a = p.box(-.078, 1.350, .06, .013, .002); p.tint(p.edge(a), 0., 1.1); s = disc(r=(.95, .80)); p.print(s[0], 0, 0, .070, m=0., arm=1.57, t=.36); p.print(s[1], 0, 0, .070, m=.5, arm=1.57, t=.36); p.print(star(k=5), 0, 0, .040, m=0., arm=1.57, t=.36)
        for q in (1, -1): d = np.where((p.y > 1.40) & (p.arm < .8), np.hypot((p.z + .015) / .022, (np.abs(p.x) - .115) / .045), 9.); p.groove((d - 1) * .02, .002, .3)
        return p
    def t_medic(g):
        p = base(g, 0, .9, 8); p.twill(.6); p.seams(.3); p.hem(.02); shirtish(p, 1., .7, 7); a = smooth(-np.abs(p.y - 1.17), -.019, -.017) * p.body; p.tint(a, 0.); s = disc(r=(.95,))[0]; cr = np.zeros((200, 200)); cr[75:125, 30:170] = cr[30:170, 75:125] = 1; p.print(s, 0, 0, .070, m=0., arm=1.57, t=.36); p.print(cr[..., None], 0, 0, .05, m=.5, arm=1.57, t=.36); p.pocket(.078, 1.285, .10, .115, .04); p.pocket(-.078, 1.285, .10, .115, .04); p.print(words('PARAMEDIC'), 0, 1.30, .27, -1, m=0.); p.print(words('PARAMEDIC', 'Inter Display ExtraBold', 90), -.078, 1.357, .085, m=0.); return p
    def t_blouse(g):
        p = base(g, 1, .8, 9, .8); p.jersey(.6); p.seams(.15); p.hem(.012); d = np.where((p.N[..., 2] > 0) & (p.arm < .3), np.abs(p.x) - .004, 9.); p.groove(np.where((p.N[..., 2] > 0) & (p.arm < .5), p.x - .012, 9.), .0016, .35)
        for y in np.linspace(1.04, 1.33, 6): p.button(0, y, .0045)
        cuffs(p, 1.75, rib=False); return p
    def t_sweater(g):
        p = base(g, 1, .8, 1); p.knit(190, .9); a = smooth(-np.abs(p.y - 1.27), -.037, -.035) * p.body; p.tint(a, 0.); q = p.th / (2 * np.pi) * 26; z = np.abs(np.mod(q, 1) - .5) * 2; d = np.abs(p.y - 1.27 - (z - .5) * .034); b = smooth(-d, -.009, -.007) * p.body; p.tint(b, .5); c = np.maximum(smooth(-np.abs(p.y - 1.319), -.005, -.003), smooth(-np.abs(p.y - 1.221), -.005, -.003)) * p.body; p.tint(c, 0.); waistband(p, .05); cuffs(p, 1.82); crew(p, .022); return p
    def t_cardigan(g):
        p = base(g, 1, .85, 1); p.knit(150, 1.2); d = vneck(p, .42, .075); d = np.where((p.N[..., 2] > 0) & (p.arm < .3), np.where(p.y > 1.03, np.abs(p.x) - .010 - .062 * smooth(p.y, 1.10, 1.44), np.abs(p.x) - .010), 9.); a = p.edge(d); p.tint(a, 0., 1.05); p.L *= 1 - .45 * np.exp(-(np.maximum(-d, 0) / .008)**2) * (d < 0); p.groove(np.where(d > 0, d - .022, 9.), .0016, .4)
        for y in np.linspace(1.03, 1.20, 4): p.button(-.021 - .062 * smooth(y, 1.10, 1.44), y, .0075, m=.5, l=.45)
        waistband(p, .05); cuffs(p, 1.82); p.pocket(.10, 1.08, .10, .11); p.pocket(-.10, 1.08, .10, .11); return p
    def t_hoodie(g):
        p = base(g, 1, 1.15, 3); p.jersey(1.3); p.seams(.25); y = p.y; f = (p.N[..., 2] > 0) & (p.arm < .5); w = .085 + .055 * np.clip((1.18 - y) / .13, 0, 1); d = np.where(f & (y > .98), np.maximum(np.abs(p.x) - w, y - 1.185), 9.); a = p.edge(d); p.L *= 1 + a * .04; p.groove(d, .002, .5); p.L *= 1 - .3 * np.exp(-(np.maximum(d, 0) / .006)**2) * (d > 0) * (d < 1); p.stitch(d + .005, p.x + y, k=.3); waistband(p, .055); cuffs(p, 1.84)
        for s in (1, -1): q = np.where(f & (y < 1.44) & (y > 1.27), np.abs(p.x - s * (.036 + .004 * np.sin(y * 60))), 9.); p.L *= 1 - .4 * np.exp(-((q - .003) / .004)**2); p.tint(smooth(-q, -.0032, -.0022), 1., .95)
        return p
    def zipped(p, m=0.): p.zipper(p.y[p.hit].min() + .01, 1.45, m=1., l=.75); return p
    def t_zip(g): p = base(g, 1, 1.0, 5); p.jersey(); p.seams(.3); a = smooth(-np.abs(p.x), -.024, -.022) * (p.N[..., 2] > 0) * p.body; p.tint(a, 0.); zipped(p); waistband(p, .05); cuffs(p, 1.84); [slit(p, s) for s in (1, -1)]; return p
    def slit(p, s): d = p.box(s * .115, 1.10, .010, .13, .004, skew=-s * .25); p.groove(np.abs(d), .0022, .5); return p
    def t_track(g):
        p = base(g, 1, .95, 6); p.L *= 1 + .06 * smooth(p.N[..., 1], 0, 1); p.seams(.25)
        for c in (-.32, 0., .32): a = smooth(-np.abs(np.arctan2(np.sin(p.pa - 1.57), np.cos(p.pa - 1.57)) - c), -.10, -.085) * p.arm; p.tint(a, 0.)
        a = smooth(p.y, 1.33, 1.332) * p.body; p.tint(a, 0.); zipped(p); waistband(p, .045); cuffs(p, 1.86); [slit(p, s) for s in (1, -1)]; p.print(words('QC'), .075, 1.29, .035, m=1.); return p
    def t_varsity(g):
        p = base(g, 1, 1.0, 7); p.jersey(1.2); p.tint(smooth(p.ta, .02, .035) * p.arm, 0.); p.L *= 1 + .05 * p.arm * n3(p.P, .02, 70); p.seams(.45); p.placket(1.0, 1.44, n=6, m=1., l=.9)
        for f in (lambda: waistband(p, .055, l=.95), lambda: cuffs(p, 1.84, l=.95)): f()
        y0 = p.y[p.hit].min()
        for k in (.012, .036): p.tint(smooth(-np.abs(p.y - y0 - k), -.0065, -.005) * p.body, 0.); p.tint(smooth(-np.abs((p.ta - 1.885 - k * 3) * .27), -.006, -.0045) * p.arm, 0.)
        n = np.pad(words('D', 'Inter Display Black', 220)[..., 0], 16); p.print(cv2.dilate(n, np.ones((19, 19)))[..., None], .078, 1.30, .088, m=1.); p.print(n[..., None], .078, 1.30, .088, m=0.); crew(p, .024, 1., 0.); [slit(p, s) for s in (1, -1)]; return p
    def t_puffer(g):
        p = Paint(g); lim = p.arm > .5; v = np.where(lim, p.ta * .27, 1.46 - p.y) / .072; f = v - np.floor(v); p.H += .016 * np.sin(np.pi * f)**.6; p.wob = n3(p.P, .05, 3); u = np.where(lim, p.pa * .06, p.th * .17); r = np.random.default_rng(8)
        pinch = np.exp(-(np.minimum(f, 1 - f) / .16)**2) * ridges(u / .022 + 1.6 * n3(p.P, .03, 4) + 40, 4); p.H -= .0035 * pinch; p.light(.8, .7); p.L *= 1 - .4 * np.exp(-(np.minimum(f, 1 - f) / .025)**2); p.L *= 1 + .14 * smooth(p.N[..., 1] + .5 * np.cos(np.pi * f), .1, 1); zipped(p); waistband(p, .035, rib=False); cuffs(p, 1.90, rib=False); d = p.box(.078, 1.325, .062, .026, .003); p.tint(p.edge(d), 1., .10); p.print(words('RIVER', 'Inter Display ExtraBold', 90), .078, 1.325, .048, m=1., ink=1.); a = p.box(.078, 1.325, .062, .026, .003); q = words('RIVER', 'Inter Display ExtraBold', 90); return p
    def t_fire(g):
        p = base(g, 1, 1.35, 3); p.twill(1.6); p.L *= 1 - .12 * smooth(n3(p.P, .10, 5), 0, .7); p.seams(.45)
        def tape(d): p.tint(smooth(-np.abs(d), -.026, -.0245), 0., 1.15); p.tint(smooth(-np.abs(d), -.011, -.010), 1., 1.0); p.L *= 1 - .35 * np.exp(-((np.abs(d) - .026) / .003)**2)
        for y in (1.05, 1.20): tape(np.where(p.arm < .5, p.y - y, 9.))
        for t in (.55, 1.72): tape(np.where(p.arm > .5, (p.ta - t) * .27, 9.))
        zipped(p); a = p.edge(np.where((p.N[..., 2] > 0) & (p.arm < .5), np.abs(p.x) - .03, 9.)); p.groove(np.where((p.N[..., 2] > 0) & (p.arm < .5), np.abs(p.x) - .032, 9.), .002, .5)
        for y in (1.10, 1.25, 1.36): d = p.box(0, y, .075, .018, .003); p.tint(p.edge(d), 1., .3); p.groove(d, .0015, .4)
        p.print(words('FIRE'), 0, 1.31, .20, -1, m=0.); p.print(words('GENESEO DEPT', 'Inter Display ExtraBold', 90), 0, 1.255, .22, -1, m=0.); cuffs(p, 1.90, 1., .15, False); return p
    def t_swat(g): p = base(g, 1, 1.2, 2); p.twill(1.3); p.seams(.4); cuffs(p, 1.84, rib=False); p.pocket; a = disc(r=(.95,))[0]; return p
    def t_chore(g):
        p = Paint(g); p.top_folds(.8, True, 4, .6); p.light(1.); p.twill(1.6); shirt = (p.cid == cs['shirt']); p.L *= np.where(shirt, 1, 1 - .10 * smooth(n3(p.P, .06, 9), .0, .6)); p.seams(.5); p.stitch(p.m['seam'] - .005, p.x + p.y + p.z, k=.45); p.hem(.02); p.tint((p.cid == cs['collar']) * 1., 0., .9); p.L *= 1 + .10 * (p.cid == cs['collar']) * np.sin(p.th * 150); p.tint(shirt * 1., 1., .95); return p
    def t_coat(g):
        p = Paint(g); p.top_folds(.8, True, 6, .7); p.light(1.); p.twill(1.0); p.seams(.4); p.hem(.022); shirt = p.cid == cs['shirt']; p.tint(shirt * 1., 0., .95); p.L *= 1 + .05 * shirt * np.sin(p.th * 150); return p
    cs = {}
    j = G['jacket']; ids = np.unique(j.comp); size = sorted(ids, key=lambda i: (j.comp == i).sum()); cs.update(collar=size[0], shirt=size[1], jacket=size[2])
    def t_suit(g):
        p = Paint(g, seed=3); u, v = p.m['u0'][..., 0], 1 - p.m['u0'][..., 1]; t = load(DATA + 'clothes/male_elegantsuit01/male_elegantsuit01_diffuse.png')[..., :3]; l = lum(sample(t, u, 1 - v)); isl = (u > .335) & (u < .50) & (v < .19); ok = ((np.abs(p.x) < .10) & (p.y > 1.12) & (p.body > .5)) | (p.y > 1.42) | (p.arm > .93); shirt = cv2.morphologyEx(((l > .42) & (v < .46) & (u > .3) & ok).astype('u1'), cv2.MORPH_OPEN, np.ones((5, 5), 'u1')).astype(np.float32); shirt = blur(shirt, .8); front = isl & (u > .355) & (u < .425) & (v > .065); tie = front & (l < .42) | (front & (np.abs(p.x) < .024) & (p.N[..., 2] > 0))
        p.top_folds(.5, True, 3, .6); p.light(.85); p.twill(.6); p.L *= .90; p.hem(.012, .25); p.tint(shirt, 0., 1.2); tie = blur(tie.astype(float), .7); p.tint(tie, 1., .95); s = np.sin((p.x + p.y) * 2 * np.pi / .018); p.L *= 1 + .16 * tie * (s > .55)
        f = (p.N[..., 2] > 0) & (p.arm < .5) & ~isl
        lp = np.array([[.050, 1.47], [.098, 1.375], [.080, 1.362], [.092, 1.345], [.016, 1.165]]); q = np.stack([np.abs(p.x), p.y], -1); d = np.full(p.x.shape, 9.)
        for a, b in zip(lp[:-1], lp[1:]): t = np.clip(((q - a) @ (b - a)) / ((b - a) @ (b - a)), 0, 1); d = np.minimum(d, np.linalg.norm(q - a - t[..., None] * (b - a), axis=-1))
        p.groove(np.where(f, d, 9.), .0022, .55, .16); [p.button(.004, y, .0075, .5, .35) for y in (1.06, 1.16)]; d = p.box(.085, 1.31, .085, .014, .003, skew=.12); p.groove(np.where(f, d, 9.), .0016, .45)
        for s_ in (1, -1): d = p.box(s_ * .105, 1.04, .13, .05, .006); p.groove(np.where(f, d, 9.), .0018, .45)
        return p
    def t_fur(g):
        p = Paint(g); p.top_folds(.5, True); p.light(.6); y, x = np.mgrid[0:p.S, 0:p.S]; h = noise(p.S, p.S, 1.1, 3, 5); p.L *= 1 + .17 * np.clip(h, -1.8, 1.8) + .10 * n3(p.P, .05, 3); b = smooth(-np.hypot(p.x / .115, (p.y - 1.16) / .20), -1.05, -.93) * (p.N[..., 2] > 0) * p.body; p.tint(b, 0.); return p
    return dict(tee=('tee', t_tee), tank=('tank', t_tank), polo=('shirt_s', t_polo), shirt_s=('shirt_s', t_shirt_s), shirt_l=('shirt', t_shirt_l), hoodie=('hoodie', t_hoodie), zip=('hoodie', t_zip), suit=('suit', t_suit), sweater=('sweater', t_sweater), flannel=('shirt', t_flannel), track=('sweater', t_track), blouse=('blouse', t_blouse),
        police=('uniform', t_police), medic=('uniform', t_medic), fire=('bulky', t_fire), swat=('sweater', t_swat), hivis=('tee', t_hivis), varsity=('hoodie', t_varsity), coat=('coat', t_coat), mascot=('fur', t_fur), puffer=('bulky', t_puffer), denim=('shirt', t_denim), jersey=('jersey', t_jersey), scrubs=('jersey', t_scrubs), chore=('jacket', t_chore),
        graphic=('tee', t_graphic), camo=('shirt', t_camo), cardigan=('sweater', t_cardigan), torn=('tee', t_torn), trap=('tee', t_trap), tee_f=('tee_f', t_tee), graphic_f=('tee_f', t_graphic), tank_f=('tank_f', t_tank))


def bottoms(G):
    def base(g, k=1., ankle=1., long=True, seed=0, lk=1.05): p = Paint(g); p.leg_folds(k, ankle, long, seed); p.light(lk); return p
    def top_(p, h=.034, m=None, l=.97, loops=True):
        y1 = p.y[p.hit].max(); d = y1 - p.y; p.groove(np.where(p.y > .85, d - h, 9.), .0018, .5)
        if m is not None: p.tint(smooth(-d, -h - .001, -h + .001) * (p.y > .85), m, l)
        if loops:
            for a in (.45, -.45, 1.5, -1.5, 3.14): q = np.abs(np.arctan2(np.sin(p.th - a), np.cos(p.th - a))) * .13; e = np.where((d < h + .008) & (p.y > .85), q - .005, 9.); p.groove(e, .0018, .5); p.L *= 1 + .1 * smooth(-e, -.001, .001)
        return p
    def fly(p, k=1.):
        f = (p.N[..., 2] > 0) & (p.y > .845); y1 = p.y[p.hit].max(); p.groove(np.where(f & (p.y < y1), p.x, 9.), .0016, .5 * k); d = np.where(f, np.hypot(np.maximum(0, p.x - .012) * 1.0, 0) + np.abs(p.x - .022 - np.minimum(0, p.y - .885) * .8), 9.); p.stitch(np.where(f & (p.y < y1 - .034), p.x - .024 - np.minimum(0, p.y - .89) * 1., 9.), p.y, k=.5 * k); return p
    def slant(p, k=1.):
        for s in (1, -1): f = (p.N[..., 2] > -.2) & (p.y > .87) & (p.x * s > .05); c = np.where(f, np.hypot((p.x * s - .150) / .066, (p.y - .962) / .072) - 1, 9.) * .066; p.groove(c, .0018, .5 * k); p.stitch(np.where(c < 9, c - .004, 9.), p.x + p.y, k=.5 * k); p.stitch(np.where(c < 9, c - .008, 9.), p.x + p.y, k=.4 * k)
        return p
    def backpk(p, tack=0.):
        for s in (1, -1): p.pocket(s * .072, .870, .105, .120, face=-1); d = p.box(s * .072, .870, .105, .120, .008, face=-1); q = np.abs(p.y - .885 - np.abs(p.x - s * .072) * .25); p.stitch(np.where(d < -.005, q, 9.), p.x, k=.5)
        return p
    def jeans(g, fade=1.):
        p = base(g); p.denim(1.2, 1.2); wash = np.exp(-((p.pl) / .75)**2) * (np.exp(-((p.tl - .42) / .32)**2) + .55 * np.exp(-((p.tl - 1.02) / .16)**2)) + .5 * np.exp(-((np.abs(p.pl) - 3.14) / .8)**2) * np.exp(-((p.tl - .05) / .3)**2); p.L *= 1 + .20 * fade * wash * (.7 + .3 * n3(p.P, .02, 3)); p.L *= 1 - .10 * smooth(p.tl, 1.6, 2.)
        p.seams(.4); p.stitch(p.m['seam'] - .005, p.y, k=.35, m=None); top_(p); fly(p); slant(p); backpk(p); p.hem(.022, .4); y1 = p.y[p.hit].max(); p.button(0.004, y1 - .016, .008, 0., 1.); return p
    def slacks(g): p = base(g, .6, .7, seed=1); p.twill(.5); y1 = p.y[p.hit].max(); d = np.where((p.leg > .3) & (np.abs(p.pl) < .5), p.pl * .07, 9.); p.L *= (1 + .22 * np.exp(-((d + .0025) / .003)**2)) * (1 - .22 * np.exp(-((d - .003) / .003)**2)); p.seams(.25); top_(p, .036, 1., .10); fly(p, .4); b = p.box(0, y1 - .018, .046, .034, .004); p.tint(p.edge(b), 1., 1.15); p.tint(p.edge(b + .007), 1., .2); slant(p, .6); return p
    def police(g): p = slacks(g); a = np.exp(-((np.abs(p.pl) - 1.57) * .07 / .009)**8) * p.leg * smooth(p.tl, .02, .06); p.L *= 1 - .45 * a; return p
    def shorts(g): p = base(g, 1., 1, False, 2); p.twill(1.); p.seams(.35); top_(p); fly(p); slant(p); backpk(p); p.hem(.026, .4); return p
    def cargo(g):
        p = base(g, 1.15, 1.2, seed=3); p.twill(1.5); p.seams(.4); top_(p, .034, None); fly(p); slant(p)
        for s in (1, -1):
            u = np.arctan2(np.sin(np.abs(p.pl) - 1.45), np.cos(np.abs(p.pl) - 1.45)) * .082; v = -(p.tl - .82) * .42; m = (p.side == s) & (p.leg > .5); q = np.where(m, np.maximum(np.abs(u) - .062, np.abs(v) - .075), 9.); p.L *= 1 - .4 * np.exp(-(np.maximum(q, 0) / .007)**2) * (q > 0) * (q < 1); p.groove(q, .0018, .4); p.L *= 1 + .05 * smooth(-q, 0, .01); p.stitch(q + .005, u + v, k=.4); f = np.where(m, np.maximum(np.abs(u) - .066, np.abs(v - .060) - .022), 9.); p.L *= 1 - .4 * np.exp(-(np.maximum(f, 0) / .006)**2) * (f > 0) * (f < 1); p.L *= 1 + .08 * smooth(-f, 0, .003); p.stitch(f + .004, u + v, k=.4)
        p.hem(.022); return p
    def sweats(g):
        p = base(g, 1.15, 1.3, seed=4); p.jersey(1.4); p.seams(.25); top_(p, .040, None, loops=False); y1 = p.y[p.hit].max(); w = smooth(p.y, y1 - .041, y1 - .039); p.L *= 1 + .1 * w * np.sin(p.th * 110); a = np.exp(-((np.abs(p.pl) - 1.57) * .08 / .010)**8) * p.leg; p.tint(a, 0.); a = smooth(p.tl, 1.86, 1.87) * p.leg; p.L *= 1 - .06 * a + .1 * a * np.sin(p.pl * 40); p.groove(np.where(p.leg > .5, (p.tl - 1.865) * .42, 9.), .002, .5)
        for s in (1, -1): q = np.where((p.N[..., 2] > 0) & (p.y > y1 - .13) & (p.y < y1 - .02), np.abs(p.x - s * (.010 + .05 * (y1 - p.y))), 9.); p.tint(smooth(-q, -.0035, -.0025), 1., .95); p.L *= 1 - .3 * np.exp(-((q - .005) / .003)**2)
        slant(p, .5); return p
    def work(g):
        p = cargo(g); d = np.where(p.leg > .5, (p.tl - 1.70) * .42, 9.); p.tint(smooth(-np.abs(d), -.024, -.0225), 1., .95); k = np.where((p.leg > .5) & (np.abs(p.pl) < 1.1), np.maximum(np.abs(p.pl) * .08 - .07, np.abs(p.tl - 1.0) * .42 - .085), 9.); p.groove(k, .002, .45); p.L *= 1 - .08 * smooth(-k, 0, .01); return p
    def fire(g):
        p = base(g, 1.4, 1.3, seed=5); p.twill(1.6); p.seams(.45); p.L *= 1 - .12 * smooth(n3(p.P, .10, 5), 0, .7)
        d = np.where(p.leg > .5, (p.tl - 1.55) * .42, 9.); p.tint(smooth(-np.abs(d), -.030, -.028), 0., 1.15); p.tint(smooth(-np.abs(d), -.012, -.011), 1., 1.); k = np.where((p.leg > .5) & (np.abs(p.pl) < 1.1), np.maximum(np.abs(p.pl) * .09 - .08, np.abs(p.tl - 1.0) * .42 - .09), 9.); p.tint(p.edge(k), 1., .25); p.groove(k, .002, .4); top_(p, .04, 1., .15, False); return p
    def skirt(g): p = Paint(g); p.wob = n3(p.P, .05, 1); r = np.random.default_rng(5); [p.fold((p.th * .17, p.y), p.hit * 1., u, .90, -90 + r.uniform(-7, 7), r.uniform(.22, .36), r.uniform(.013, .02), r.uniform(.005, .009)) for u in np.linspace(-.5, .5, 17)]; p.light(1.); p.twill(.5); p.seams(.25); p.hem(.018); y1 = p.y[p.hit].max(); p.groove(y1 - p.y - .03, .0018, .45); return p
    def leggings(g): p = base(g, .4, .7, seed=6); p.jersey(.5); p.L *= .94 + .10 * np.exp(-(p.pl / .8)**2) * p.leg; p.seams(.2); y1 = p.y[p.hit].max(); p.groove(y1 - p.y - .055, .002, .35); return p
    def scrubs(g): p = base(g, 1.1, 1.2, seed=7); p.twill(.7); p.seams(.25); top_(p, .035, loops=False); p.hem(.028); y1 = p.y[p.hit].max(); [p.tint(smooth(-np.where((p.N[..., 2] > 0) & (p.y > y1 - .12), np.abs(p.x - s * (.008 + .06 * (y1 - p.y))), 9.), -.0035, -.0025), 1., .95) for s in (1, -1)]; return p
    def fur(g): p = base(g, .5); h = noise(p.S, p.S, 1.1, 3, 5); p.L *= 1 + .17 * np.clip(h, -1.8, 1.8) + .1 * n3(p.P, .05, 3); p.tint(smooth(p.tl, 1.80, 1.84) * p.leg, 1.); return p
    return dict(jeans=('jeans', jeans), slacks=('slacks', slacks), shorts=('shorts', shorts), cargo=('baggy', cargo), sweats=('sweats', sweats), b_police=('slacks', police), work=('baggy', work), b_fire=('baggy', fire), skirt=('skirt', skirt), b_mascot=('furpants', fur), leggings=('tights', leggings), b_scrubs=('baggy', scrubs), jeans_f=('jeans_f', jeans))
