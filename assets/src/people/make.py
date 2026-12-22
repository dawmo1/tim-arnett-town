# The whole wardrobe into assets/models/folk.bin and the texture sheets. See build.py for the environment it needs.
#   python3 assets/src/people/make.py
from build import *
from extra import *
import sys, time, traceback


def faces():
    m, w = 'young_lightskinned_male_diffuse', 'young_lightskinned_female_diffuse'; ma, mb, oa = 'middleage_lightskinned_male_diffuse', 'young_darkskinned_male_diffuse', 'old_lightskinned_male_diffuse'; wa, wo = 'middleage_lightskinned_female_diffuse', 'old_lightskinned_female_diffuse'
    A = [dict(skin=m, brow='eyebrow009', stub=.3, lips=.35), dict(skin=mb, brow='eyebrow009'), dict(skin=m, brow='eyebrow007', stub=.12), dict(skin=ma, brow='eyebrow009', stub=.45, old=.35), dict(skin=oa, brow='eyebrow008', stub=.25, old=.9), dict(skin=ma, brow='eyebrow005', stub=.1, old=.2),
        dict(skin=w, brow='eyebrow001', liner=.6, lips=.8, soft=.5), dict(skin='young_darkskinned_female_diffuse', brow='eyebrow002', liner=.6, lips=.55, soft=.6), dict(skin=w, brow='eyebrow010', liner=.7, lips=.7, soft=.5), dict(skin=wo, brow='eyebrow003', liner=.4, lips=.45, soft=.8, old=.75),
        dict(skin=m, brow='eyebrow007', freck=.8, soft=.7), dict(skin=w, brow='eyebrow001', liner=.4, lips=.45, soft=.5), dict(skin=oa, brow='eyebrow008', stub=.35, old=1.), dict(skin=wa, brow='eyebrow010', liner=.45, lips=.5, freck=.8, soft=.6), dict(skin=ma, brow='eyebrow009', stub=.15, old=.4)]
    for f, a in enumerate(A): put_layer(f'face{f}', lambda: face_layer(f, seed=f + 1, **a))


CACHE = WORK + '/made'; os.makedirs(CACHE, exist_ok=True); ONLY = None  # (names to paint again; None = everything)


def cached(name, make):
    """a finished picture (and pushed mesh) kept between runs, so one change doesn't repaint the whole wardrobe"""
    f = f'{CACHE}/{name}.npz'
    if ONLY is not None and name not in ONLY and os.path.exists(f): z = np.load(f); return z['a'], z['S'] if 'S' in z else None
    r = make(); a, S = r if isinstance(r, tuple) else (r, None); np.savez(f, a=(a * 255).round().astype('u1') / np.float32(255), **({} if S is None else dict(S=S))); return a, S


put_layer = lambda name, make: layer(name, cached(name, make)[0])


def hair_mesh(name, h, sk, W_=None, layername=None, fix=None):
    C, Fi, X = ref(0); p = Proxy(h); W = np.zeros((p.n, len(BONES))); W[:, BI['head']] = 1; V = Fi.x(p.fit(C), W); V0 = V; V = fix(V) if fix else V; q = V0[p.fv]; tear = (q[..., 0].min(1) < 0) & (q[..., 0].max(1) > 0) & (V[p.fv][..., 0].max(1) - V[p.fv][..., 0].min(1) > .035) & (q[..., 2].mean(1) > .02) if fix else np.zeros(len(q), bool); p.fv, p.fu = p.fv[~tear], p.fu[~tear]; k = p.fv.astype(np.int64) * 200000 + p.fu; u, inv = np.unique(k.ravel(), return_inverse=True); T = tris(inv.reshape(-1, 4)); vi, ui = u // 200000, u % 200000
    N = normals(V, tris(p.fv)); o = V - [0, 1.62, 0]; o /= np.linalg.norm(o, axis=1, keepdims=True); N = N * np.sign((N * o).sum(1, keepdims=True) + 1e-9); N = N * .5 + o * .5; N /= np.linalg.norm(N, axis=1, keepdims=True)
    # long hair hangs on the chest and back, not on the head bone alone
    lo = smooth(1.50 - V[:, 1], 0, .14)[:, None]; W = W * (1 - lo * .8); W[:, BI['chest']] += lo[:, 0] * .5; W[:, BI['neck']] += lo[:, 0] * .3
    put_part(name, V[vi], W[vi], T, p.uv[ui], sk, N=N[vi], ds=1, cover=False, targets=(2700, 640, 320), opts=dict(sloppy=1))


def feather(a, lo=-4, hi=11, seed=3):
    """a cut-out edge turned into strands of different lengths, running straight off it"""
    S = len(a); m = (a > .5).astype('u1'); m[int(.93 * S):, int(.8 * S):] = 0; cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE); C = np.concatenate([c[:, 0] for c in cs if len(c) > 60]).astype(float); y, x = np.mgrid[0:S, 0:S]; d, k = cKDTree(C).query(np.stack([x, y], -1).reshape(-1, 2).astype(float)); d = np.where(m > 0, d.reshape(S, S), -d.reshape(S, S)); k = k.reshape(S, S)
    r = np.random.default_rng(seed); q = lambda s_: (lambda n: n / n.std())(np.convolve(r.normal(size=len(C) + 40), np.exp(-(np.arange(-20, 21) / s_)**2), 'valid'))[:len(C)]; e = np.clip(.5 + .10 * q(2.) + .24 * q(4.) + .14 * q(10.), 0, 1)**1.3; return smooth(d + lo + (hi - lo) * e[k], -.8, .8)


def hair_pic(name, path, dark=1.):
    t = load(path, 640); L = lum(t); a = t[..., 3] if t.shape[2] > 3 else np.ones(L.shape); L = L / np.median(L[a > .5]); L = 1 + (np.clip(L, 0, 2.2) - 1) * .75; L = spread(L, a > .5)
    if name == 'hair_short': a = feather(a)
    layer(name, np.stack([np.clip(L * .5 * dark, 0, 1), a], 2))


def rigid(name, p, sk, bone='head', targets=(1, .5, .2), ds=0, W=None, N=None):
    V, U, T = p; w = np.zeros((len(V), len(BONES))); w[:, BI[bone]] = 1; put_part(name, V, w if W is None else W, T, U, sk, targets=targets, ds=ds, cover=False, N=N)


def fix_pony(V):
    """lower at the front, with some body to it"""
    c = np.array([0, 1.63, -.005]); fr = smooth(V[:, 2], .0, .07) * smooth(V[:, 1], 1.60, 1.66); up = smooth(V[:, 1], 1.66, 1.74); V = c + (V - c) * (1 + .07 * up)[:, None]; V[:, 1] -= .018 * fr; V += (V - c) * (.10 * smooth(V[:, 1], 1.64, 1.70) * smooth(-V[:, 2], -.085, -.03))[:, None]; d = (V - c) / np.linalg.norm(V - c, axis=1)[:, None]; return V + d * (.012 * fr * (1 - .4 * smooth(V[:, 2], .07, .1)))[:, None]


def part(V):
    """a long fringe parted in the middle and swept back behind the brows: nothing hangs over the eyes"""
    V = V.copy(); az = np.arctan2(V[:, 0], V[:, 2] + .01); r = np.hypot(V[:, 0], V[:, 2] + .01); need = np.interp(V[:, 1], [1.50, 1.58, 1.62, 1.66, 1.70, 1.735], [.95, .93, .85, .62, .28, 0]); s_ = np.where(az == 0, 1, np.sign(az)); a = np.abs(az); a2 = np.where(a < 2.2, need + (2.2 - need) * a / 2.2, a); V[:, 0], V[:, 2] = np.sin(a2) * r * s_, np.cos(a2) * r - .01; return V


def stretch(k, frm=1.62, wave=0., wide=0.):
    def f(V): V = V.copy(); q = np.maximum(frm - V[:, 1], 0); V[:, 1] -= q * (k - 1); a = np.arctan2(V[:, 0], V[:, 2]); d = np.stack([np.sin(a), 0 * a, np.cos(a)], 1); lo = smooth(q, .0, .06); return V + d * (lo * (wide + wave * np.sin(V[:, 1] * 95 + np.sin(a * 3) * 2)))[:, None]
    return f


def main(only=None):
    global ONLY; ONLY = only; t0 = time.time(); say = lambda *a: print(f'[{time.time() - t0:.0f}s]', *a, flush=True); OUT.h['parts'] = {}; sk = build_skin(); eyes(sk); put_layer('eye', lambda: eye_layer(640)); faces(); say('faces')
    put_layer('skin_m', lambda: body_layer(0, 'young_lightskinned_male_diffuse')); put_layer('skin_f', lambda: body_layer(3, 'young_lightskinned_female_diffuse')); put_layer('scalp', lambda: scalp_layer([line(front=1.694, temple=1.676, burn=1.60, ear=1.64, back=1.585, nape=1.542), line(front=1.688, temple=1.676, burn=1.62, ear=1.64, back=1.58, nape=1.535)]))
    for k in range(3): put_layer(f'beards{k}', lambda: beards()[k])
    for k in range(1, 10): put_layer(f'tat{k}', lambda: tattoo(k))
    OUT.h['tats'] = 9; G = geo(); done = set(); cover = lambda P, W: (P[:, 1] < .84) & (P[:, 1] > .13) & (np.abs(P[:, 0]) < .24)
    for R_, slot in ((tops(G), 'top'), (bottoms(G), 'bottom')):
        for n, (g, f) in R_.items():
            q = G[g]
            def make(): q.S = q.V.copy(); p = f(q); p.push(); return p.done(), q.S
            try: a, S_ = cached(n, make)
            except Exception: traceback.print_exc(); print('FAILED', n); continue
            layer(n, a)
            if g in done: continue
            done.add(g); q.verts(); q.S = S_; big = len(q.T); put_part(g, S_[q.vi], q.W[q.vi], q.T, q.uv[q.ui], sk, q.b, targets=(min(big, 2300), min(big, 640), 270), force=cover if g in ('jeans', 'jeans_f', 'slacks', 'baggy', 'sweats', 'furpants', 'tights') else None, open_=g in ('shorts', 'skirt'), under=q.under[q.vi] if hasattr(q, 'under') else None)
        say(slot)
    for k in ('sneaker', 'dress', 'boot'): V, U, T = shoes_pair(k); put_part(k, V, shoe_weights(V), T, U, sk, cover=False, targets=(1200, 320, 90)); put_layer(k, lambda: shoe_pic(k))
    def piece(name, p, pic, bone=None, W=None, targets=(1, .5, .2), ds=0, N=None): V, U, T = p; small(name, cached(name, pic)[0]); w = W if W is not None else np.eye(len(BONES))[[BI[bone]] * len(V)]; put_part(name, V, w, T, tile(name, U), sk, targets=targets, ds=ds, cover=False, N=N)
    for n, p in hats().items(): piece('hat_' + n, p, lambda: hatpic(n), 'head')
    for k in ('hivis', 'swat'):
        g, a = vest(G, 'vest_' + k, k); small('vest_' + k, a); put_part('vest_' + k, g.S[g.vi], g.W[g.vi], g.T, tile('vest_' + k, g.uv[g.ui]), sk, 0, targets=(900, 420, 120), cover=False)
    p = dutybelt(G); piece('belt', p, beltpic, 'hips'); p = tie(G); piece('tie', p, tiepic, W=skinw(p[0])); p = apron(G); piece('apron', p, apronpic, W=apronweights(p[0]), ds=1); E = extras(); knit = lambda k: (lambda: (lambda q: (q.L.__imul__(1 + k * np.sin(q.u * 2 * np.pi * 70)), q.L.__imul__(.92 + .1 * np.sin(q.v * 9)), q.done())[2])(Pic(seed=7)))
    V = E['hood'][0]; W = np.zeros((len(V), len(BONES))); W[:, BI['chest']] = .8; W[:, BI['neck']] = .2; piece('hood', E['hood'], knit(.0), W=W, ds=1); V = E['collar'][0]; W = np.zeros((len(V), len(BONES))); W[:, BI['chest']] = .55; W[:, BI['neck']] = .45; piece('collar', E['collar'], knit(.08), W=W, ds=1); say('extras')
    p = skimask(); put_part('ski', p[0], skinw(p[0]), p[2], p[1], sk, cover=False, targets=(1, .4, .12), ds=1); put_layer('ski', skipic); p = timmask(); put_part('timmask', p[0], skinw(p[0]), p[2], p[1], sk, cover=False, targets=(1, .4, .15), ds=1); put_layer('timmask', timpic); p = mascothead(); rigid('mascothead', p, sk, targets=(1, .5, .25)); put_layer('mascothead', mascotpic)
    for n, (p, l) in hairs().items(): rigid('hair_' + n, p, sk, ds=int(n in ('mullet', 'pixie', 'mohawk', 'afro', 'curly')), targets=(2400, 520, 260))
    HR = DATA + 'hair/'; pic = lambda d: [q for q in __import__('glob').glob(d + '/*diffuse*.png')][0]
    for n, d, fx in (('short', 'short02', None), ('long', 'long01', None), ('pony', 'ponytail01', fix_pony), ('bob', 'bob02', part), ('wavy', 'bob01', lambda V: stretch(1.35, wave=.006, wide=.006)(part(V))), ('shoulder', 'bob02', lambda V: stretch(1.55, wide=.004)(part(V)))):
        hair_mesh('hair_' + n, HR + f'{d}/{d}.mhpxy', sk, fix=fx)
        if n != 'shoulder': hair_pic('hair_' + n, pic(HR + d))
    S_ = 640; y, x = np.mgrid[0:S_, 0:S_] / S_
    def fade(): f = strands(S_, 7, clump=60, soft=.035, edge=.93); f[..., 0] *= 1 - .25 * smooth(y, .45, .9); return f
    def dread(): k = strands(S_, 9, clump=70, edge=.96, soft=.02); return np.stack([np.clip(k[..., 0] * (1 + .25 * np.sin((x + 2 * y) * S_ * .32) * (y > .45)), 0, 1), k[..., 1] * 0 + 1], 2)
    def rows(): c = strands(S_, 11, clump=60, edge=.94, soft=.03); return np.stack([np.clip(c[..., 0] * (.9 + .16 * np.sin(y * S_ * .55)), 0, 1), c[..., 1]], 2)
    for n, f in (('hair_a', lambda: strands(S_)), ('hair_b', lambda: fuzz(S_)), ('hair_c', lambda: curls(S_, size=13)), ('hair_f', fade), ('hair_d', dread), ('hair_k', rows)): put_layer(n, f)
    say('hair'); gp = Pic(seed=2); gp.tint((gp.u > .5) * 1., 0., 1.); gp.L *= np.where(gp.u > .5, .75 + .7 * smooth(-gp.v, -.7, -.1) + .5 * np.exp(-((gp.u - .70 + gp.v * .1) / .03)**2), 1); ga = gp.done()
    for n in ('shades', 'clear'): V, U, T = E[n]; T = T if n == 'shades' else T[U[T][..., 0].mean(1) < .5]; piece('gl_' + n, (V, U, T), lambda: ga, 'head', targets=(1, .4, .12))
    rigid('beard_full', E['full'], sk, targets=(1, .45, .15))
    def bpic(): b = strands(S_, 13, clump=70); n1 = noise(S_, S_, 2.2, 4, 5); return np.stack([np.clip(.5 * (.95 + .16 * n1 + .10 * noise(S_, S_, .9, 5, 3)), 0, 1), smooth(1 - y + .10 * n1 - .16, -.03, .03)], 2)
    put_layer('beard', bpic); write(); say('done')


if __name__ == '__main__': main(set(sys.argv[1:]) if len(sys.argv) > 1 else None)
