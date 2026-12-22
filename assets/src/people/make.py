# The whole wardrobe into assets/models/folk.bin and the texture sheets. See build.py for the environment it needs.
#   python3 assets/src/people/make.py
from build import *
from wear import *
import sys, time, pickle, traceback


def faces():
    m, w = 'young_lightskinned_male_diffuse', 'young_lightskinned_female_diffuse'
    A = [dict(skin=m, brow='eyebrow009', stub=.45), dict(skin=m, brow='eyebrow009'), dict(skin=m, brow='eyebrow007'), dict(skin=m, brow='eyebrow009', stub=.6), dict(skin=m, brow='eyebrow008', stub=.3), dict(skin=m, brow='eyebrow005', stub=.12),
        dict(skin=w, brow='eyebrow001', liner=.8, lips=.42), dict(skin=w, brow='eyebrow002', liner=.7, lips=.34), dict(skin=w, brow='eyebrow010', liner=.9, lips=.5), dict(skin=w, brow='eyebrow003', liner=.5, lips=.25),
        dict(skin=m, brow='eyebrow007', freck=.8), dict(skin=w, brow='eyebrow001', liner=.6, lips=.25), dict(skin=m, brow='eyebrow008', stub=.35), dict(skin=w, brow='eyebrow010', liner=.5, lips=.3, freck=1.), dict(skin=m, brow='eyebrow009', stub=.15)]
    for f, a in enumerate(A): layer(f'face{f}', face_layer(f, seed=f + 1, **a))


def hair_mesh(name, h, sk, W_=None, layername=None, fix=None):
    C, Fi, X = ref(0); p = Proxy(h); W = np.zeros((p.n, len(BONES))); W[:, BI['head']] = 1; V = Fi.x(p.fit(C), W); V = fix(V) if fix else V; k = p.fv.astype(np.int64) * 200000 + p.fu; u, inv = np.unique(k.ravel(), return_inverse=True); T = tris(inv.reshape(-1, 4)); vi, ui = u // 200000, u % 200000
    N = normals(V, tris(p.fv)); o = V - [0, 1.62, 0]; o /= np.linalg.norm(o, axis=1, keepdims=True); N = N * np.sign((N * o).sum(1, keepdims=True) + 1e-9); N = N * .5 + o * .5; N /= np.linalg.norm(N, axis=1, keepdims=True)
    # long hair hangs on the chest and back, not on the head bone alone
    lo = smooth(1.50 - V[:, 1], 0, .14)[:, None]; W = W * (1 - lo * .8); W[:, BI['chest']] += lo[:, 0] * .5; W[:, BI['neck']] += lo[:, 0] * .3
    put_part(name, V[vi], W[vi], T, p.uv[ui], sk, N=N[vi], ds=1, cover=False, targets=(3000, 1200, 320))


def hair_pic(name, path, dark=1.):
    t = load(path, 640); L = lum(t); a = t[..., 3] if t.shape[2] > 3 else np.ones(L.shape); L = L / np.median(L[a > .5]); L = 1 + (np.clip(L, 0, 2.2) - 1) * .75; layer(name, np.stack([np.clip(spread(L, a > .5) * .5 * dark, 0, 1), a], 2))


def rigid(name, p, sk, bone='head', targets=(1, .5, .2), ds=0, W=None, N=None):
    V, U, T = p; w = np.zeros((len(V), len(BONES))); w[:, BI[bone]] = 1; put_part(name, V, w if W is None else W, T, U, sk, targets=targets, ds=ds, cover=False, N=N)


def main(only=()):
    t0 = time.time(); say = lambda *a: print(f'[{time.time() - t0:.0f}s]', *a, flush=True); OUT.h['parts'] = {}; sk = build_skin(); eyes(sk); layer('eye', eye_layer(640)); faces(); say('faces')
    layer('skin_m', body_layer(0, 'young_lightskinned_male_diffuse')); layer('skin_f', body_layer(3, 'young_lightskinned_female_diffuse')); masks(); tattoos()
    G = geo(); done = set()
    for R_, slot in ((tops(G), 'top'), (bottoms(G), 'bottom')):
        for n, (g, f) in R_.items():
            try: q = G[g]; q.S = q.V.copy(); p = f(q); layer(n, p.done())
            except Exception: traceback.print_exc(); print('FAILED', n); continue
            if g in done: continue
            done.add(g); p.push(); big = len(q.T); put_part(g, q.S[q.vi], q.W[q.vi], q.T, q.uv[q.ui], sk, q.b, targets=(min(big, 2300), 950, 230))
        say(slot)
    shoes(sk); overs(sk, G)
    for n, (p, l) in hairs().items(): rigid('hair_' + n, p, sk, ds=int(n in ('mullet', 'pixie', 'mohawk', 'afro', 'curly')), targets=(1, .45, .14))
    HR = DATA + 'hair/'; PH = PK + 'hair01/hair/'; pic = lambda d: [q for q in __import__('glob').glob(d + '/*diffuse*.png')][0]
    for n, d in (('short', 'short02'), ('sidepart', 'short03'), ('long', 'long01'), ('pony', 'ponytail01'), ('bob', 'bob02')): hair_mesh('hair_' + n, HR + f'{d}/{d}.mhpxy', sk); hair_pic('hair_' + n, pic(HR + d))
    hair_mesh('hair_wavy', HR + 'bob01/bob01.mhpxy', sk); hair_pic('hair_wavy', pic(HR + 'bob01')); hair_mesh('hair_shoulder', PH + 'toigo_inverted_bob/toigo_inverted_bob.mhclo', sk)
    S_ = 640; layer('hair_a', strands(S_)); layer('hair_b', fuzz(S_)); layer('hair_c', curls(S_, size=13)); f = strands(S_, 7, clump=60, soft=.035, edge=.93); y = np.mgrid[0:S_, 0:S_][0] / S_; f[..., 0] *= 1 - .25 * smooth(y, .45, .9); layer('hair_f', f)
    k = strands(S_, 9, clump=70, edge=.96, soft=.02); x = np.mgrid[0:S_, 0:S_][1]; layer('hair_d', np.stack([np.clip(k[..., 0] * (1 + .25 * np.sin((x + 2 * y * S_) * .32) * (y > .45)), 0, 1), k[..., 1] * 0 + 1], 2))
    c = strands(S_, 11, clump=60, edge=.94, soft=.03); layer('hair_k', np.stack([np.clip(c[..., 0] * (.9 + .16 * np.sin(y * S_ * .55)), 0, 1), c[..., 1]], 2)); say('hair')
    for n, p in hats().items(): rigid('hat_' + n, p, sk, targets=(1, .5, .2))
    hatpics(); E = extras()
    for n in ('shades', 'clear'): rigid('gl_' + n, E[n], sk, targets=(1, .4, .12))
    for n in ('full', 'goatee', 'mustache', 'chinstrap', 'boxed'): V, U, T = E[n]; rigid('beard_' + n, (V, U, T), sk, targets=(1, .45, .15))
    b = strands(S_, 13, clump=70); r = np.mgrid[0:S_, 0:S_][0] / S_; n1 = noise(S_, S_, 2.2, 4, 5); layer('beard', np.stack([np.clip(.5 * (.95 + .16 * n1 + .10 * noise(S_, S_, .9, 5, 3)), 0, 1), smooth(1 - r + .10 * n1 - .16, -.03, .03)], 2)); say('hats')
    write(); say('done')
