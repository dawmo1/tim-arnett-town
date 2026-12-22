# Fits a MakeHuman person onto the game's own skeleton (assets/src/people.py JOINTS: every pose, hand hold, ragdoll and IK
# in the game is tuned to it), with the game's proportions: a slightly big head, hands and feet, straight bold shoulders.
import numpy as np
from mh import *

BONES = ['hips', 'spine', 'chest', 'neck', 'head'] + [b + s for s in 'LR' for b in ('shoulder', 'upper_arm', 'forearm', 'hand', 'thigh', 'shin', 'foot')]
BI = {b: i for i, b in enumerate(BONES)}
# Y up, facing +Z (left side)
J = dict(sh=(.172, 1.395, 0), el=(.378, 1.205, -.004), wr=(.545, 1.005, .004), ft=(.640, .888, .012), hi=(.098, .90, 0), kn=(.107, .485, .012), an=(.11, .095, -.012), to=(.115, .03, .16))
J = {k: np.array(v, float) for k, v in J.items()}
MAP = {'root': 'hips', 'spine05': 'hips', 'spine04': 'spine', 'spine03': 'spine', 'spine02': 'chest', 'spine01': 'chest', 'neck01': 'neck', 'neck02': 'neck', 'neck03': 'head', 'pelvis': 'hips', 'breast': 'chest',
       'clavicle': 'shoulder', 'shoulder01': 'shoulder', 'upperarm01': 'upper_arm', 'upperarm02': 'upper_arm', 'lowerarm01': 'forearm', 'lowerarm02': 'forearm',
       'upperleg01': 'thigh', 'upperleg02': 'thigh', 'lowerleg01': 'shin', 'lowerleg02': 'shin', 'foot': 'foot'}


def bone_weights():
    W, names = weights(); O = np.zeros((NV, len(BONES)))
    for i, n in enumerate(names):
        b, s = (n[:-2], n[-1]) if n[-2:] in ('.L', '.R') else (n, '')
        t = MAP.get(b) or ('hand' if b.startswith(('finger', 'metacarpal', 'wrist')) else 'foot' if b.startswith('toe') else 'head')
        O[:, BI[t + s if t + s in BI else t]] += W[:, i]
    return O


W0 = bone_weights()


def rot(a, b):
    """shortest rotation a -> b"""
    a = a / np.linalg.norm(a); b = b / np.linalg.norm(b); v = np.cross(a, b); c = a @ b
    K = np.array([[0, -v[2], v[1]], [v[2], 0, -v[0]], [-v[1], v[0], 0]])
    return np.eye(3) + K + K @ K / (1 + c)


def axis(a, t):
    a = a / np.linalg.norm(a); K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]])
    return np.eye(3) + np.sin(t) * K + (1 - np.cos(t)) * K @ K


def smooth_pw(x, xs, ys):
    """monotone cubic through the knots, straight on past the ends"""
    xs, ys = np.array(xs, float), np.array(ys, float); h = np.diff(xs); d = np.diff(ys) / h
    m = np.concatenate([[d[0]], 2 * d[1:] * d[:-1] / np.maximum(d[1:] + d[:-1], 1e-9), [d[-1]]])
    k = np.clip(np.searchsorted(xs, x) - 1, 0, len(h) - 1); t = (x - xs[k]) / h[k]; tc = np.clip(t, 0, 1)
    y = (2 * tc**3 - 3 * tc**2 + 1) * ys[k] + (tc**3 - 2 * tc**2 + tc) * h[k] * m[k] + (-2 * tc**3 + 3 * tc**2) * ys[k + 1] + (tc**3 - tc**2) * h[k] * m[k + 1]
    return y + np.where(t < 0, (x - xs[0]) * m[0], 0) + np.where(t > 1, (x - xs[-1]) * m[-1], 0)


class Fit:
    """x(P, W): any points (base mesh or clothes, MakeHuman decimetres) with game-bone weights -> game space metres"""

    def __init__(s, C, top=1.768, chin=1.497, girth=1.0, sh_in=0.0, head=1.0, hand=1.08, foot=1.08, hip_in=0.0, torso=1.0):
        g = GROUP == 0; body = np.unique(FV[g]); s.C = C
        jt = {k: head_of(C, b + '.L') for k, b in dict(sh='upperarm01', el='lowerarm01', wr='wrist', ft='finger3-1', hi='upperleg01', kn='lowerleg01', an='foot', to='toe1-1').items()}
        jt['to'] = (head_of(C, 'toe1-1.L') + head_of(C, 'toe4-1.L')) / 2
        ymax = C[body, 1].max(); mid = np.abs(C[body, 0]) < .1; front = C[body, 2] > C[body][mid][:, 2].max() - 3
        ch = C[CHIN, 1]; nk = head_of(C, 'neck01')
        hy = jt['hi'][1]; sy = jt['sh'][1]
        k = (J['sh'][1] - J['hi'][1]) / (sy - hy); s.k = k * girth
        hs = (top - chin) / (ymax - ch); s.hs = hs * head
        s.ys = ([hy - 6, hy, sy, ch, ymax], [J['hi'][1] - 6 * k, J['hi'][1], J['sh'][1], chin, top])
        zc = np.interp(jt['hi'][1], [0], [0]); s.z0 = (jt['sh'][2] + jt['hi'][2]) / 2
        s.hz = head_of(C, 'head')[2]; s.neck = nk; s.ch, s.ymax, s.sy = ch, ymax, sy; s.torso = torso
        s.R = {}
        for sx, S in ((1, 'L'), (-1, 'R')):
            m = np.array([sx, 1, 1.]); q = {a: b * m for a, b in jt.items()}; Q = {a: b * m for a, b in J.items()}
            Q['sh'] = Q['sh'] - [sx * sh_in, 0, 0]; Q['hi'] = Q['hi'] - [sx * hip_in, 0, 0]
            for b, a0, a1, w in (('upper_arm', 'sh', 'el', s.k * 1.02), ('forearm', 'el', 'wr', s.k * 1.02), ('thigh', 'hi', 'kn', s.k), ('shin', 'kn', 'an', s.k)):
                d = q[a1] - q[a0]; D = Q[a1] - Q[a0]; L = np.linalg.norm(d); u = d / L
                A = w * np.eye(3) + (np.linalg.norm(D) / L - w) * np.outer(u, u)
                s.R[b + S] = (q[a0], Q[a0], rot(d, D) @ A)
            d = q['ft'] - q['wr']; r = rot(d, Q['ft'] - Q['wr'])
            s.R['hand' + S] = (q['wr'], Q['wr'], r * s.k * hand)
            d = (q['to'] - q['an']) * [1, 0, 1]; D = (Q['to'] - Q['an']) * [1, 0, 1]
            sole = C[body, 1].min()
            A = rot(d, D) * s.k * foot; A[1] *= Q['an'][1] / ((q['an'][1] - sole) * s.k * foot)
            s.R['foot' + S] = (q['an'], Q['an'], A)

    def trunk(s, P):
        o = np.empty_like(P); y = P[:, 1]; o[:, 1] = smooth_pw(y, *s.ys)
        t = np.clip((y - s.sy) / (s.ch - s.sy), 0, 1); t = t * t * (3 - 2 * t)
        g = s.k * s.torso * (1 - t) + s.hs * t
        o[:, 0] = P[:, 0] * g; zc = s.z0 * (1 - t) + (s.hz) * t
        o[:, 2] = (P[:, 2] - zc) * g + .012 * t
        return o

    def x(s, P, W):
        T = s.trunk(P); o = T * W[:, [BI[b] for b in ('hips', 'spine', 'chest', 'neck', 'head', 'shoulderL', 'shoulderR')]].sum(1)[:, None]
        for b, (a, A, M) in s.R.items():
            w = W[:, BI[b]]; i = w > 0
            o[i] += ((P[i] - a) @ M.T + A) * w[i, None]
        return o


def _chin():
    C = COORD; b = np.unique(FV[GROUP == 0]); b = b[(np.abs(C[b, 0]) < .02) & (C[b, 1] > 5.9) & (C[b, 1] < 7) & (C[b, 2] > 1.0)]
    # the lowest point of the chin: the front profile where the underside turns back
    return b[np.argmin(C[b, 1] - 0.6 * C[b, 2])]


CHIN = _chin()
