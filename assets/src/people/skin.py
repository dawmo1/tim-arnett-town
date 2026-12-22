# The skin: one mesh (all of the body; the game leaves out what clothes cover), its face / body layers and the eyes.
from bodies import *
from bake import *

HEADU, HEADV, HEADW = .6365, .4835, .3375


def head_uv(uv):
    """MakeHuman's head island turned upright, with more room for the face than for the back of the head"""
    t = np.clip((uv[:, 1] - HEADV) / HEADW, -1.02, 1.02); x = np.sign(t) * (1.4 * np.abs(t) - .4 * np.abs(t)**3)
    return np.stack([.5 + .492 * x, 1 - (uv[:, 0] - HEADU) / (1.0 - HEADU)], 1)


def head_uv_inv(x, y):
    t = np.linspace(-1.02, 1.02, 4001); f = np.sign(t) * (1.4 * np.abs(t) - .4 * np.abs(t)**3)
    return HEADU + (1 - y) * (1 - HEADU), HEADV + HEADW * np.interp((x - .5) / .492, f, t)


body_uv = lambda uv: np.stack([uv[:, 0] / .775, uv[:, 1]], 1)

g0 = GROUP == 0
# inside of the mouth and the eye sockets, genital detail and so on aren't kept: faces are filled in / hidden by the eyes
HF = np.array([(GROUPS[g] == 'body') for g in GROUP])
UVF = UV[FU]; MID = UVF.mean(1)
inHead = MID[:, 0] > HEADU - .0005
mouth_in = ((MID[:, 0] > .75) & (MID[:, 1] < .14)) | ((MID[:, 0] < .16) & (MID[:, 1] > .54) & (MID[:, 1] < .645)) | ((MID[:, 0] > .25) & (MID[:, 0] < .435) & (MID[:, 1] > .165) & (MID[:, 1] < .36))
mouth_in &= sum(W0[FV][..., BI[k + s]] for k in ('shin', 'thigh', 'forearm', 'upper_arm') for s in 'LR').max(1) < .75  # (a bit of one calf shares those squares)
KEEP = HF & ~mouth_in
FVs, FUs, HEADF = FV[KEEP], FU[KEEP], inHead[KEEP] & (MID[KEEP][:, 0] < 1.0) & (MID[KEEP][:, 1] > .14) & (sum(W0[FV[KEEP]][..., BI[k + s]] for k in ('upper_arm', 'forearm', 'hand') for s in 'LR').max(1) < .3)
# a vertex per (position, uv), head faces in the face layer
key = FVs.astype(np.int64) * 200000 + FUs; UQ, inv = np.unique(key.ravel(), return_inverse=True)
VI, UI = UQ // 200000, UQ % 200000; TRI = tris(inv.reshape(-1, 4))
isHead = np.zeros(len(VI), bool); isHead[inv.reshape(-1, 4)[HEADF].ravel()] = True
UVN = np.where(isHead[:, None], head_uv(UV[UI]), body_uv(UV[UI]))
S = 640
_b = np.intersect1d(FVs[HEADF].ravel(), FVs[~HEADF].ravel()); _b = _b[(COORD[_b, 0]**2 + COORD[_b, 2]**2) > .05]


def seam(X, P):
    """1 where the head's picture meets the body's: both go to the same plain tone there"""
    from scipy.spatial import cKDTree
    d = cKDTree(X[_b]).query(P.reshape(-1, 3))[0].reshape(P.shape[:2]); return smooth(-d, -.055, -.004)


def level(L, hit, s, k=.9):
    """evens out what differs from one patch of the scan to the next"""
    L = spread(L, hit); return L / (blur(L, s) / np.median(L[hit]))**k


def eye_open(C):
    """the ring of skin right round each eyeball (for lashes)"""
    r = []
    for s in 'lr':
        e = C[np.unique(FV[GROUP == GROUPS.index(f'helper-{s}-eye')])]; r.append((e.mean(0), (e[:, 1].max() - e[:, 1].min()) / 2))
    return r


def tone(img, ref):
    """a skin picture as lightness and redness round its own middle tone"""
    m = np.median(img[ref], 0); L = lum(img) / lum(m[None])[0]; red = np.log((img[..., 0] + .02) / (img[..., 1] + .02)) - np.log((m[0] + .02) / (m[1] + .02))
    return L, red


def face_layer(f, skin, brow, browk=1.0, stub=0.0, lips=.6, liner=.3, freck=0.0, old=0.0, seed=1, soft=1.):
    C, Fi, g = face(f); X = Fi.x(C, W0); T = tris(FVs); N = normals(X, T)
    A = ao(X, N, [(X, T)], dist=.07, n=128); b = bulge(X, N, T, 6)
    y, x = np.mgrid[0:S, 0:S]; u, v = head_uv_inv((x + .5) / S, 1 - (y + .5) / S)
    img = sample(load(DATA + f'skins/textures/{skin}.png')[..., :3], u, v)
    tri = TRI[isHead[TRI].all(1)]
    at = np.concatenate([X[VI], N[VI], A[VI, None], b[VI, None], C[VI]], 1); I, hit = raster(UVN, tri, at, S)
    P, Nr, Ao, Bu, Q = I[..., :3], I[..., 3:6], I[..., 6], I[..., 7], I[..., 8:]
    U_, V_ = (x + .5) / S, (y + .5) / S; ax = np.abs(U_ - .5)  # the face's places are the same spots of the layer for everyone
    cheek = (ax > .09) & (ax < .17) & (V_ > .62) & (V_ < .72) & (hit > 0)
    L, red = tone(img, cheek)
    # the scalp, behind the ears and the neck: smooth skin (hair is its own mesh)
    hairline = .435 + .5 * np.clip(ax - .17, 0, .08); ear = smooth(-ax, -.36, -.335)
    sc = np.clip(smooth(-V_, -hairline - .03, -hairline + .04) + (1 - ear), 0, 1)
    L = L * (1 - sc) + sc * 1.0; red *= 1 - sc
    Lb = blur(L, 14); L = Lb + (L - Lb) * (.9 if 'dark' in skin else 1.35)  # crisper than the scan
    L = np.clip(L, 0, 1.6)**1.12
    # brush work: shade in the hollows, light on the bones
    k = np.clip(Ao, 0, 1); k = np.maximum(k, .8 * smooth(ax, .10, .13) * smooth(-ax, -.24, -.20) * smooth(V_, .60, .63) * smooth(-V_, -.80, -.76)); L *= 1 - .58 * soft * (1 - smooth(k, .05, .8)); L *= 1 + np.clip(Bu * 125 * soft, -.30 + .20 * smooth(ax, .09, .15) * (V_ > .56), .2); L *= 1 + .10 * np.clip(Nr[..., 1], -1, 1)
    L *= 1 + .018 * noise(S, S, 22, seed)
    ck = np.exp(-(((ax - .165) / .06)**4) - ((V_ - .71) / .075)**4); L *= 1 + ck * (np.clip(blur(L, 34) / blur(L, 7), 1, 1.5) - 1)  # (no smudge in a hollow cheek)
    # painted planes: the sides of the face and under the cheekbone turn away, colour in cheeks, nose, ears and chin
    L *= 1 - soft * .20 * smooth(ax, .17, .27) * (V_ > .42) * smooth(-ax, -.36, -.30) - soft * .13 * np.exp(-((ax - .135) / .04)**2 - ((V_ - .735 + .25 * (ax - .135)) / .05)**2); nk = smooth(-P[..., 1], -1.545, -1.49); L *= 1 + (.92 / np.median(L[(nk > .8) & (hit > 0)]) - 1) * nk; sm = seam(X, P); L = L * (1 - sm) + .92 * sm
    warm = .24 * np.exp(-((ax - .115) / .05)**2 - ((V_ - .655) / .05)**2) + .30 * np.exp(-(ax / .035)**2 - ((V_ - .645) / .035)**2) + .22 * smooth(ax, .30, .335) * (V_ > .5) + .10 * np.exp(-(ax / .05)**2 - ((V_ - .86) / .035)**2) + .06
    M = .5 + .5 * np.clip(np.clip(red * 1.5, 0, .75) * (1 - nk) + warm * (1 - nk) + .07 * nk, 0, .85) * (1 - sm) + .5 * .08 * sm
    ex = eye_open(C); lash = np.zeros((S, S)); shadow = np.zeros((S, S))
    for (c, r) in ex:
        d = np.linalg.norm((Q - c) * [.62, 1, .5], axis=2) / r; up = np.clip((Q[..., 1] - c[1]) / r, -1, 1)
        shadow += smooth(-d, -1.75, -1.0) * (.45 + .55 * np.clip(up, 0, 1))
    # lids: right next to the eye opening, where the skin turns in towards the ball
    from_eye = np.full(NV, 9.); rim = np.unique(FV[KEEP][(np.isin(FV[KEEP], np.unique(FV[(MID[:, 0] < .16) & (MID[:, 1] > .54) & (MID[:, 1] < .645) & HF]))).any(1)])
    rimset = np.intersect1d(rim, np.unique(FV[(MID[:, 0] < .16) & (MID[:, 1] > .54) & (MID[:, 1] < .645) & HF])); D = np.min(np.linalg.norm(C[:, None] - C[rimset][None], axis=2), 1) if len(rimset) else from_eye
    Dr, _ = raster(UVN, tri, D[VI], S); lid = smooth(-Dr[..., 0], -.075, -.012); upper = np.zeros((S, S))
    for (c, r) in ex: upper = np.maximum(upper, smooth(Q[..., 1] - c[1], -.02, .12) * (np.linalg.norm(Q - c, axis=2) < 2.2 * r))
    L *= 1 - lid * (.24 + .5 * liner) * (.18 + .82 * upper); L *= 1 - .06 * np.clip(shadow, 0, 1)
    L *= 1 - .30 * smooth(-(V_ - .60 * smooth(ax, .10, .24) * .35), -.45, -.36)  # under the hair
    if old:
        w = noise(S, S, 14, seed + 4) * .006; ln = lambda d, k: np.exp(-(d / k)**2) - .5 * np.exp(-((d - 2.2 * k) / k)**2); a = sum(ln(V_ - c - w - .012 * np.cos(ax * 16), .0032) for c in (.448, .468, .487)) * smooth(-ax, -.15, -.07)
        for c, t in ((.545, -.35), (.560, 0), (.576, .4)): a = a + .8 * ln(V_ - c - t * (ax - .11) - w * .5, .0028) * smooth(ax, .112, .125) * smooth(-ax, -.165, -.135)
        a = a + 1.3 * ln(ax - .034 - .42 * np.clip(V_ - .655, 0, 1) - w, .005) * smooth(V_, .655, .69) * smooth(-V_, -.80, -.75) + .7 * ln(V_ - .598 - .5 * (ax - .065)**2 * 20, .004) * np.exp(-((ax - .065) / .035)**4); L *= 1 - old * .34 * np.clip(a, -.3, 1)
    # lips
    lip = smooth(red, .08, .2) * (ax < .085) * (V_ > .69) * (V_ < .825)
    if 'dark' in skin and 'female' not in skin: lip = np.maximum(lip, .45 * smooth(-np.hypot(ax / .058, (V_ - .748) / .027), -1.1, -.7))  # (that photo's lips are no redder than the skin)
    lip = blur(lip, 1.6)
    M = np.maximum(M, .5 + .5 * lip * (.35 + .65 * lips)); L = L * (1 - lip) + lip * np.clip(L, .5, .92) * (.76 - .04 * lips); L = L * (1 - .10 * smooth(-np.abs(V_ - .70), -.03, -.01) * (ax < .06))
    # brows from MakeHuman's brow cards, dropped onto the skin
    B = np.zeros((S, S)); pr = Proxy(DATA + f'eyebrows/{brow}/{brow}.mhpxy'); bt = load([p for p in __import__('glob').glob(pr.dir + '*.png')][0]); V = pr.fit(C)
    tb = tris(pr.fv); tu = tris(pr.fu); r = np.random.default_rng(3); n = 260000; ar = np.linalg.norm(np.cross(V[tb[:, 1]] - V[tb[:, 0]], V[tb[:, 2]] - V[tb[:, 0]]), axis=1); k = r.choice(len(tb), n, p=ar / ar.sum())
    q = r.random((n, 2)); q[q.sum(1) > 1] = 1 - q[q.sum(1) > 1]; w = np.column_stack([1 - q.sum(1), q]); pp = (V[tb[k]] * w[..., None]).sum(1); uu = (pr.uv[tu[k]] * w[..., None]).sum(1)
    al = sample(bt[..., 3], uu[:, 0].reshape(-1, 500) % 1, uu[:, 1].reshape(-1, 500) % 1).ravel() if bt.shape[2] > 3 else np.ones(n)
    from scipy.spatial import cKDTree
    ok = (V_ > .44) & (V_ < .6) & (ax < .2) & (hit > 0); ys, xs = np.nonzero(ok); kd = cKDTree(Q[ys, xs]); d, j = kd.query(pp); cnt = np.zeros((S, S))
    np.add.at(B, (ys[j], xs[j]), al); np.add.at(cnt, (ys[j], xs[j]), 1); B = blur(B, 1.1) / (blur(cnt, 1.1) + .15); B = np.clip(B * 1.25 * browk, 0, .85)
    # stubble
    jl = .80 - .55 * np.clip(ax - .06, 0, .2) / .2 * .55; jaw = smooth(V_, jl - .02, jl + .04) * smooth(-V_, -.93, -.86) * smooth(-ax, -.27, -.235) * (1 - lip)
    tash = smooth(-np.abs(V_ - .703 - 1.2 * np.clip(ax - .05, 0, 1)), -.03, -.012) * smooth(-ax, -.115, -.08) * (1 - lip); side = smooth(-np.abs(ax - .1), -.03, -.01) * (V_ > .7) * (V_ < .84)
    beard = blur(np.clip(jaw + tash + side, 0, 1), 4); dots = smooth(noise(S, S, .8, 5), .2, 1.4)
    B = np.maximum(B, stub * beard * (.35 + .5 * dots))
    if freck: L *= 1 - freck * .3 * smooth(noise(S, S, 1.6, 9), 1.5, 2.2) * smooth(-np.abs(V_ - .63), -.09, -.03) * (ax < .22)
    M = M * (1 - B) + 0 * B; L = L * (1 - B) + B * np.clip(.42 + .1 * noise(S, S, 1.0, 8), .2, .8)
    return spread(np.stack([np.clip(L * .5, 0, 1), M], 2), hit > 0)


def body_layer(b, skin, seed=3):
    C, Fi = body(b); X = Fi.x(C, W0); T = tris(FVs); N = normals(X, T); A = ao(X, N, [(X, T)], dist=.12); bu = bulge(X, N, T, 8)
    y, x = np.mgrid[0:S, 0:S]; u, v = (x + .5) / S * .775, 1 - (y + .5) / S
    img = sample(load(DATA + f'skins/textures/{skin}.png')[..., :3], u, v); tri = TRI[~isHead[TRI].any(1)]
    I, hit = raster(UVN, tri, np.concatenate([X[VI], N[VI], A[VI, None], bu[VI, None]], 1), S); P, Nr, Ao, Bu = I[..., :3], I[..., 3:6], I[..., 6], I[..., 7]
    L, red = tone(img, hit > 0); red = spread(red, hit > 0); red -= blur(red, 60) * .8; L = level(L, hit > 0, 34)
    L = 1 + (L - 1) * .8; Lb = blur(L, 10); L = Lb + (L - Lb) * 1.4
    L *= .5 + .5 * smooth(Ao, .1, .8); L *= 1 + np.clip(Bu * 45, -.2, .18); L *= 1 + .08 * Nr[..., 1]; L *= 1 + .04 * noise(S, S, 18, seed)
    top = (P[..., 1] > 1.40) & (hit > 0) & (np.abs(P[..., 0]) < .1); L *= .92 / np.median(L[top]); ax = np.abs(P[..., 0]); Pa = np.stack([ax, P[..., 1], P[..., 2]], -1); hj = J['ft']; ha = (hj - J['wr']) / np.linalg.norm(hj - J['wr']); t = (Pa - hj) @ ha; q = smooth((Pa - J['wr']) @ ha, .0, .05) * (ax > .4)
    warm = .07 + q * (.10 + .24 * sum(np.exp(-((t - k) / .009)**2) for k in (.0, .034, .06)) + .15 * smooth(t, .07, .09)) + .12 * np.exp(-(np.linalg.norm(Pa - J['el'], axis=-1) / .05)**2) * smooth(-Nr[..., 2], 0, .6); L *= 1 - .14 * q * sum(np.exp(-((t - k) / .004)**2) for k in (.0, .034, .06))
    am = smooth(ax, .19, .27); L *= 1 - am * (.13 + .12 * smooth(Nr[..., 2] * -1, -.2, .8)); warm = warm + .10 * am
    sm = seam(X, P); L = L * (1 - sm) + .92 * sm; M = .5 + .5 * np.clip(red * .8 + warm, 0, .7) * (1 - sm) + .5 * .08 * sm
    return spread(np.stack([np.clip(L * .5, 0, 1), M], 2), cv2.erode((hit > 0).astype('u1'), np.ones((3, 3), 'u1')) > 0)


def scalp_layer(lines, S=640):
    """painted roots: where the hair starts on the skin (men, women), broken up into strands, so no style has a cut-out edge"""
    C, Fi, X = __import__('garment').ref(0); tri = TRI[isHead[TRI].all(1)]; I, hit = raster(UVN, tri, X[VI], S); P = I[..., :3]; az = np.arctan2(P[..., 0], P[..., 2] + .012); x = np.mgrid[0:S, 0:S][1]; out = []
    for k, ln in enumerate(lines):
        r = np.random.default_rng(k); col = lambda s: (lambda n: n / n.std())(cv2.GaussianBlur(np.tile(r.normal(size=(1, S)), (3, 3)), (0, 0), s)[1, S:2 * S]); warp = x + 5 * noise(S, S, 12, k + 3) + 14 * np.sign(x - S / 2) * smooth(P[..., 1], 1.72, 1.66)
        q = lambda c: c[np.mod(warp.astype(int), S)]; d = P[..., 1] - ln(az) + .0035 * q(col(1.1)) + .003 * q(col(4)); a = smooth(d, -.007, .010) * (.86 + .16 * np.clip(q(col(.9)), -1.5, 1.2)); out.append(np.clip(a, 0, 1))
    return spread(np.stack(out, 2), hit > 0)


def beards(S=640):
    """painted beards: how much of the hair colour covers the skin, five styles, two to a layer. Soft at the edge, broken into hairs"""
    y, x = np.mgrid[0:S, 0:S]; V_, ax = (y + .5) / S, np.abs((x + .5) / S - .5); n = noise(S, S, 1.1, 3, 4); q = noise(S, S, 3.5, 5, 9); V_ = V_ + .004 * q
    jl = .80 - .55 * np.clip(ax - .06, 0, .2) / .2 * .55; mouth = smooth(np.hypot(ax / .092, (V_ - .757) / .062), .88, 1.06); jaw = lambda w: smooth(V_, jl - w, jl - w + .045) * smooth(-ax, -.285, -.265); tash = smooth(-np.abs(V_ - .700 - 1.0 * np.clip(ax - .05, 0, 1)), -.027, -.012) * smooth(-ax, -.120, -.092); chin = smooth(-ax, -.105, -.08) * smooth(V_, .705, .73); under = smooth(-V_, -.955, -.90)
    soul = smooth(-np.hypot(ax / .016, (V_ - .815) / .022), -1.2, -.8); st = [np.maximum(jaw(.07) * under, tash), np.maximum(chin * under, tash), tash, jaw(-.015) * under * smooth(V_, .79, .82), np.maximum(jaw(.025) * under, tash)]
    st = [np.maximum(np.clip(m * mouth, 0, 1), soul * (i in (0, 1, 4))) for i, m in enumerate(st)]; cut = lambda m: np.clip(smooth(m + .10 * n * (m > .02), .22, .72) * (.90 + .10 * n), 0, 1); a = [cut(m) for m in st]; return [np.stack([a[0], a[1]], 2), np.stack([a[2], a[3]], 2), np.stack([a[4], a[4]], 2)]
