# The file the game reads (src/people/folk.js): a JSON header and raw arrays, gzipped by tools/gz-glb.mjs.
import json, os, subprocess, tempfile
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))


class Pack:
    def __init__(s): s.h, s.b, s.n, s.late = {}, [], 0, None  # (late: a second file for what only the finest level needs)

    def put(s, a):
        a = np.ascontiguousarray(a); t = {'int8': 'i1', 'uint8': 'u1', 'int16': 'i2', 'uint16': 'u2', 'uint32': 'u4', 'float32': 'f4'}[a.dtype.name]
        pad = -s.n % 4; s.b.append(b'\0' * pad); s.n += pad
        r = [s.n, t, a.size]; s.b.append(a.tobytes()); s.n += a.nbytes; return r

    def cut(s, a, k):
        """the first k numbers here, the rest in the late file: [at, type, count, at in the late file, count there]"""
        a = np.ascontiguousarray(a).ravel(); s.late = s.late or Pack(); return s.put(a[:k]) + s.late.put(a[k:])[::2]

    def write(s, path):
        h = json.dumps(s.h, separators=(',', ':')).encode(); h += b' ' * (-len(h) % 4)
        open(path, 'wb').write(np.uint32(len(h)).tobytes() + h + b''.join(s.b))


def simplify(jobs):
    """jobs: [(space positions, attributes, weights, triangles, [targets], opts)] -> per job the list of triangle arrays"""
    with tempfile.TemporaryDirectory() as d:
        L = []
        for i, (P, A, w, T, tg, o) in enumerate(jobs):
            for n, a, t in (('p', P, 'f4'), ('a', A, 'f4'), ('i', T, 'u4')): np.ascontiguousarray(a, t).tofile(f'{d}/{i}{n}')
            L.append(dict(pos=f'{d}/{i}p', attr=f'{d}/{i}a', idx=f'{d}/{i}i', k=A.shape[1], w=list(w), targets=list(tg), **o))
        subprocess.run(['node', '--max-old-space-size=1536', HERE + '/simplify.mjs'], input=json.dumps(L).encode(), check=True)
        return [[np.fromfile(f'{d}/{i}i.{k}', 'u4').reshape(-1, 3).astype(int) for k in range(len(j[4]))] for i, j in enumerate(jobs)]


def weld(P, extra=None):
    """vertex -> the first vertex at the same place (uv seams share a normal)"""
    _, i, inv = np.unique(np.round(P * 2e4).astype(int), axis=0, return_index=True, return_inverse=True); return i[inv.ravel()]


def topw(W, k=4):
    """the k strongest bones as uint8 indices / weights that add up to 255"""
    i = np.argsort(-W, 1)[:, :k]; w = np.take_along_axis(W, i, 1); w /= w.sum(1, keepdims=True); q = np.floor(w * 255 + .5).astype(int); q[:, 0] += 255 - q.sum(1)
    return np.where(q > 0, i, 0).astype('u1'), q.astype('u1')
