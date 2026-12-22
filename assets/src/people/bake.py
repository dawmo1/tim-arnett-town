# Texture baking helpers: mesh values rasterised into uv space, ambient occlusion, folds. Images are (H, W) float arrays,
# row 0 at the top (v = 1). A finished layer is two planes: L (0.5 = the tint as it is, 1 = twice as bright) and
# M (0.5 = main tint, 0 = second tint, 1 = third: white, the skin's red, a print).
import numpy as np, cv2, numba as nb
from embreex import rtcore_scene as rs
from embreex.mesh_construction import TriangleMesh

rng = np.random.default_rng(7)


@nb.njit(cache=True)
def _raster(px, tri, A, out, hit):
    H, W = hit.shape; K = A.shape[1]
    for t in range(len(tri)):
        a, b, c = tri[t]; ax, ay = px[a]; bx, by = px[b]; cx, cy = px[c]
        d = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax)
        if abs(d) < 1e-9: continue
        x0 = max(0, int(np.floor(min(ax, bx, cx) - .5))); x1 = min(W - 1, int(np.ceil(max(ax, bx, cx) + .5)))
        y0 = max(0, int(np.floor(min(ay, by, cy) - .5))); y1 = min(H - 1, int(np.ceil(max(ay, by, cy) + .5)))
        for y in range(y0, y1 + 1):
            for x in range(x0, x1 + 1):
                X = x + .5; Y = y + .5
                u = ((bx - X) * (cy - Y) - (by - Y) * (cx - X)) / d; v = ((cx - X) * (ay - Y) - (cy - Y) * (ax - X)) / d; w = 1 - u - v
                if u < -.001 or v < -.001 or w < -.001: continue
                hit[y, x] = t + 1
                for k in range(K): out[y, x, k] = u * A[a, k] + v * A[b, k] + w * A[c, k]


def raster(uv, tri, A, H, W=None):
    """per-uv-vertex values A (n, k) as an image, spread out past the island edges; and the triangle-id mask (0 = empty)"""
    W = W or H; A = np.atleast_2d(np.asarray(A, float)); A = A if len(A) == len(uv) else A.T
    px = np.stack([uv[:, 0] * W, (1 - uv[:, 1]) * H], 1).astype(float)
    out = np.zeros((H, W, A.shape[1])); hit = np.zeros((H, W), np.int64); _raster(px, tri.astype(np.int64), A.astype(float), out, hit)
    return spread(out, hit > 0), hit


def spread(img, ok):
    """fills everything outside `ok` with the nearest pixel inside"""
    if ok.all() or not ok.any(): return img
    _, lab = cv2.distanceTransformWithLabels((~ok).astype(np.uint8), cv2.DIST_L2, 5, labelType=cv2.DIST_LABEL_PIXEL)
    ys, xs = np.nonzero(ok); idx = np.zeros(lab.max() + 1, int); idx[lab[ys, xs]] = np.arange(len(ys)); k = idx[lab]
    return img[ys[k], xs[k]]


def ao(P, N, meshes, n=96, dist=.25, bias=.002):
    """open sky (0..1) at each point, cosine weighted, against [(verts, tris), ...]"""
    sc = rs.EmbreeScene()
    for V, T in meshes: TriangleMesh(sc, V[T].astype(np.float32))
    u, v = rng.random((2, len(P), n)); r = np.sqrt(u); t = 2 * np.pi * v
    a = np.where(np.abs(N[:, :1]) > .7, [[0, 1, 0]], [[1, 0, 0]]); T = np.cross(N, a); T /= np.linalg.norm(T, axis=1, keepdims=True) + 1e-9; B = np.cross(N, T)
    D = (r * np.cos(t))[..., None] * T[:, None] + (r * np.sin(t))[..., None] * B[:, None] + np.sqrt(1 - u)[..., None] * N[:, None]
    O = (P + N * bias)[:, None] + 0 * D
    d = sc.run(O.reshape(-1, 3).astype(np.float32), D.reshape(-1, 3).astype(np.float32), query='DISTANCE').reshape(len(P), n)
    return np.clip(np.where(d < dist, d / dist, 1), 0, 1).mean(1)


def nb_mean(V, tri, n=None):
    """neighbour average of per-vertex values"""
    n = n or len(V); s = np.zeros_like(V, float); c = np.zeros(n)
    for a, b in ((0, 1), (1, 2), (2, 0)):
        np.add.at(s, tri[:, a], V[tri[:, b]]); np.add.at(s, tri[:, b], V[tri[:, a]]); np.add.at(c, tri[:, a], 1); np.add.at(c, tri[:, b], 1)
    return s / np.maximum(c, 1).reshape((-1,) + (1,) * (V.ndim - 1))


def bulge(P, N, tri, it=1):
    """how far a point stands out from its surroundings, along the normal (metres)"""
    Q = P.copy()
    for _ in range(it): Q = nb_mean(Q, tri)
    return ((P - Q) * N).sum(1)


blur = lambda a, s: cv2.GaussianBlur(a, (0, 0), s) if s > 0 else a


def noise(H, W, s, seed=0, sy=None):
    a = np.random.default_rng(seed).normal(size=(H, W)); a = cv2.GaussianBlur(a, (0, 0), s, sigmaY=sy or s); return a / (a.std() + 1e-9)


smooth = lambda x, a, b: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))


def load(path, H=None, W=None):
    a = cv2.imread(path, cv2.IMREAD_UNCHANGED)
    if a.ndim == 2: a = cv2.cvtColor(a, cv2.COLOR_GRAY2BGR)
    if a.dtype == np.uint16: a = (a / 257).astype(np.uint8)
    a = a.astype(np.float64) / 255; a[..., :3] = a[..., 2::-1]
    return cv2.resize(a, (W or H, H), interpolation=cv2.INTER_AREA) if H else a


def sample(img, u, v):
    """bilinear lookup of an image at uv points (v up)"""
    H, W = img.shape[:2]; return cv2.remap(img.astype(np.float32), (u * W - .5).astype(np.float32), ((1 - v) * H - .5).astype(np.float32), cv2.INTER_LINEAR, borderMode=cv2.BORDER_REPLICATE).astype(float)


lum = lambda c: c[..., 0] * .3 + c[..., 1] * .59 + c[..., 2] * .11
