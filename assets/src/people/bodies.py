# The eight body types (looks.js BODIES) and fifteen faces (FACES) as slider settings of the MakeHuman base.
from fit import *

M, F = 1, 0
BODIES = [  # name, macro sliders, fit, extra targets
    ('base', dict(gender=M, muscle=.78, weight=.5, race=(2, 1, .3), ideal=.85), dict(girth=.915, sh_in=.014, head=.94), {'torso/torso-vshape-incr': .7, 'neck/neck-scale-horiz-incr': .3}),
    ('heavy', dict(gender=M, muscle=.5, weight=1.0, race=(2, 1, .3), ideal=.35), dict(girth=1.04, sh_in=-.018), {'stomach/stomach-pregnant-incr': .55, 'measure/measure-upperarm-circ-incr': .4, 'measure/measure-thigh-circ-incr': .3, 'neck/neck-double-incr': .5}),
    ('slim', dict(gender=M, muscle=.4, weight=.12, race=(2, 1, .3), ideal=.75), dict(girth=.95, sh_in=.008), {}),
    ('female', dict(gender=F, muscle=.5, weight=.42, race=(2, 1, .4), ideal=.9, cup=.55, firm=.75), dict(girth=.94, sh_in=.036, top=1.756, head=.95), {}),
    ('muscle', dict(gender=M, muscle=1, weight=.66, race=(2, 1.4, .1), ideal=.95), dict(girth=1.02, sh_in=-.026), {'torso/torso-vshape-incr': .7, 'measure/measure-upperarm-circ-incr': .5, 'torso/torso-muscle-pectoral-incr': .5}),
    ('curvy', dict(gender=F, muscle=.45, weight=.86, race=(2, 1.5, .1), ideal=.8, cup=.75, firm=.6), dict(girth=.97, sh_in=.018, top=1.756), {'buttocks/buttocks-volume-incr': .5, 'hip/hip-scale-horiz-incr': .3}),
    ('fit', dict(gender=F, muscle=.78, weight=.36, race=(2, 1, .4), ideal=.95, cup=.45, firm=.9), dict(girth=.96, sh_in=.022, top=1.756), {'stomach/stomach-tone-incr': .4}),
    ('dad', dict(gender=M, muscle=.5, weight=.74, race=(2, 1, .3), ideal=.4), dict(girth=.98, sh_in=-.004), {'stomach/stomach-pregnant-incr': .75, 'neck/neck-double-incr': .25}),
]
REF = {M: 0, F: 3}  # the body a gender's faces and clothes are shaped on

# faces: macro (race = caucasian, african, asian), then detail sliders. '{}' = both sides.
X_ = 'expression/units/caucasian/'; Sm = X_ + 'mouth-corner-puller'
H = 'head/head-'; E_ = 'eyes/{}eye-'; N = 'nose/nose-'; Mo = 'mouth/mouth-'; Ch = 'chin/chin-'; Ck = 'cheek/{}cheek-'; Br = 'eyebrows/eyebrows-'
FACES = [
    # 0 the everyman: square jaw, strong nose, a bit cocky
    (M, dict(race=(3, 0, .3), muscle=.75, old=.12), {H+'square': .45, Ch+'width-incr': .4, Ch+'prominent-incr': .4, N+'hump-incr': .3, N+'scale-vert-incr': .2, Ck+'bones-incr': .5, Mo+'angles-up': .3, Sm: 0.28}),
    # 1 broad: wide nose, full lips, heavy brow, scowl
    (M, dict(race=(.2, 3, 0), muscle=.8, old=.15), {H+'rectangular': .5, Ch+'bones-incr': .5, Br+'trans-down': .3, Br+'angle-down': .15, Ck+'bones-incr': .5, 'neck/neck-scale-horiz-incr': .3, Sm: 0.12}),
    # 2 lean, long: narrow face, sharp cheekbones, light eyes
    (M, dict(race=(3, 0, 0), weight=.25, muscle=.55), {H+'oval': .7, H+'fat-decr': .5, Ck+'bones-incr': .8, Ck+'inner-decr': .5, N+'scale-vert-incr': .5, N+'width1-decr': .4, Ch+'triangle': .35, Mo+'scale-horiz-incr': .3, Sm: 0.22}),
    # 3 heavy-set, gruff: big nose, jowls
    (M, dict(race=(1, 1.6, .4), weight=.75, muscle=.7, old=.3), {H+'round': .35, H+'fat-incr': .35, N+'scale-horiz-incr': .5, N+'volume-incr': .5, Br+'trans-down': .4, Mo+'angles-down': .2, Ch+'width-incr': .5}),
    # 4 weathered older man: long, lined
    (M, dict(race=(3, 0, .1), old=.72, weight=.4), {H+'rectangular': .4, N+'hump-incr': .6, N+'scale-depth-incr': .4, E_+'bag-incr': .6, Ck+'inner-decr': .5, 'ears/{}ear-scale-incr': .5, Sm: 0.15}),
    # 5 middle-aged, East Asian
    (M, dict(race=(.4, 0, 3), old=.35, muscle=.6), {H+'square': .3, Br+'trans-up': .3, E_+'eyefold-down': .3, Ck+'bones-incr': .4, Sm: 0.25}),
    # 6 classic beauty
    (F, dict(race=(3, .2, .4)), {H+'oval': .5, Ck+'bones-incr': .6, Mo+'lowerlip-volume-incr': .4, Mo+'upperlip-volume-incr': .3, E_+'scale-incr': .7, Mo+'angles-up': .6, Br+'trans-up': .35, X_+'eyebrows-left-inner-up': .25, X_+'eyebrows-right-inner-up': .25, N+'point-up': .4, N+'scale-horiz-decr': .5, N+'scale-vert-decr': .3, Ch+'triangle': .5, H+'fat-incr': .15, Sm: 0.38}),
    # 7 full lips, high cheekbones
    (F, dict(race=(.3, 3, 0)), {H+'diamond': .4, Ck+'bones-incr': .7, E_+'scale-incr': .3, Mo+'scale-horiz-incr': .3, E_+'corner2-up': .3, Sm: 0.32}),
    # 8 East Asian, soft
    (F, dict(race=(.6, 0, 3)), {H+'oval': .4, E_+'scale-incr': .35, Mo+'angles-up': .4, Ch+'triangle': .4, N+'point-up': .3, Sm: 0.36}),
    # 9 older woman
    (F, dict(race=(3, .2, .2), old=.68, weight=.6), {H+'round': .3, E_+'bag-incr': .4, Mo+'laugh-lines-in': .5, 'neck/neck-double-incr': .3, Sm: 0.34}),
    # 10 teen boy
    (M, dict(race=(3, .2, .2), child=.32, muscle=.45), {H+'oval': .3, E_+'scale-incr': .2, Mo+'angles-up': .4, 'ears/{}ear-wing-incr': .3, Sm: 0.3}),
    # 11 teen girl
    (F, dict(race=(3, .4, .4), child=.3), {H+'round': .3, E_+'scale-incr': .35, Mo+'angles-up': .3, N+'point-up': .5, N+'scale-vert-decr': .3, Sm: 0.4}),
    # 12 hard old man: heavy brow, broken nose
    (M, dict(race=(2.4, .8, 0), old=.85, muscle=.8, weight=.55), {H+'square': .6, Br+'trans-down': .6, Br+'angle-down': .4, N+'hump-incr': .5, N+'width2-incr': .5, Ch+'width-incr': .5, Mo+'angles-down': .4, E_+'bag-incr': .5, 'ears/{}ear-scale-incr': .4}),
    # 13 the girl next door: wide smile, strong chin
    (F, dict(race=(2.4, .6, .3), weight=.55), {H+'square': .3, H+'round': .2, Mo+'scale-horiz-incr': .5, Mo+'angles-up': .5, Ck+'volume-incr': .3, N+'scale-horiz-incr': .2, Sm: 0.45}),
    # 14 Tim Arnett (Dain's photo: mid-40s, thick dark brows, a straight nose, a big friendly smile)
    (M, dict(race=(3, 0, .1), old=.32, weight=.58, muscle=.6), {H+'square': .25, H+'round': .2, Mo+'scale-horiz-incr': .7, Mo+'angles-up': .8, Ck+'volume-incr': .5, Mo+'laugh-lines-in': .6, N+'greek-incr': .3, N+'scale-horiz-incr': .2, Ch+'width-incr': .3, E_+'height2-decr': .2, Sm: 0.5}),
]
# the San Andreas in all of them: bolder features than life
BOLD = {M: {Ck+'bones-incr': .25, Ch+'prominent-incr': .25, Br+'trans-forward': .5, N+'scale-depth-incr': .15}, F: {E_+'scale-incr': .22, Mo+'lowerlip-volume-incr': .25, Mo+'upperlip-volume-incr': .25, Ck+'bones-incr': .2}}


def sliders(C, d):
    for k, w in d.items():
        for sd in (('l-', 'r-') if '{}' in k else ('',)): add(C, k.replace('{}', sd), w)
    return C


def body(b):
    n, m, f, ex = BODIES[b]; C = sliders(macro(**m), ex); g = m['gender']; sliders(C, BOLD[g]); return C, Fit(C, **f)


def face(f):
    g, m, ex = FACES[f]; base = dict(BODIES[REF[g]][1]); base.update(m)
    C = sliders(sliders(macro(**base), ex), BOLD[g]); fk = dict(BODIES[REF[g]][2])
    return C, Fit(C, **fk), g


# a resting face that's easy to like: eyes a little larger, the inner brows up, the corners of the mouth lifted (Tim keeps his own)
for i_, (g_, a_, t_) in enumerate(FACES[:14]): t_[E_ + 'scale-incr'] = t_.get(E_ + 'scale-incr', 0) + .28; t_[Sm] = t_.get(Sm, 0) + (.10 if i_ else .06); [t_.__setitem__(X_ + f'eyebrows-{q_}-inner-up', t_.get(X_ + f'eyebrows-{q_}-inner-up', 0) + .14) for q_ in ('left', 'right')]
