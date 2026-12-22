# Hand shapes: relaxed (how everyone's hands hang), a grip, an open palm; finger joints turned with MakeHuman's own weights.
from fit import *
WF, WN = weights()


def curl(C, amt, thumb, spread=1.0):
    """amt: degrees at the three joints for the fingers (index..little scaled), thumb: (in, bend, bend)"""
    C = C.copy()
    for s in 'LR':
        sg = 1 if s == 'L' else -1
        jo = lambda f, k: head_of(C0, f'finger{f}-{k}.{s}'); C0 = C.copy(); wr = head_of(C0, 'wrist.' + s)
        k3 = jo(3, 1); d = k3 - wr; across = jo(2, 1) - jo(5, 1); nrm = -np.cross(d, across) * sg; nrm /= np.linalg.norm(nrm)  # out of the back of the hand
        for f in range(1, 6):
            pts = [jo(f, 1), jo(f, 2), jo(f, 3)]; tip = tail_of(C0, f'finger{f}-3.{s}'); M = np.eye(4); fd = pts[1] - pts[0]; fd /= np.linalg.norm(fd)
            if f == 1:
                ax = [d / np.linalg.norm(d), None, None]; b = np.cross(fd, across / np.linalg.norm(across)); b /= np.linalg.norm(b)
                rots = [axis(np.array(ax[0]), np.radians(thumb[0]) * sg), axis(b, np.radians(thumb[1])), axis(b, np.radians(thumb[2]))]
            else:
                a = np.cross(nrm, fd); a /= np.linalg.norm(a); sc = {2: .9, 3: 1, 4: 1.04, 5: 1.08}[f]
                home = np.arcsin(np.clip((fd - nrm * (fd @ nrm)) @ (across / np.linalg.norm(across)) - (d / np.linalg.norm(d)) @ (across / np.linalg.norm(across)), -1, 1))
                rots = [axis(a, np.radians(amt[0] * sc)) @ axis(nrm, sg * home * (1 - spread)), axis(a, np.radians(amt[1] * sc)), axis(a, np.radians(amt[2] * sc))]
            for k in range(3):
                T = np.eye(4); T[:3, :3] = rots[k]; T[:3, 3] = pts[k] - rots[k] @ pts[k]; M = M @ T
                w = WF[:, WN.index(f'finger{f}-{k + 1}.{s}')]; i = w > 0
                C[i] += ((C0[i] @ M[:3, :3].T + M[:3, 3]) - C0[i]) * w[i, None]
    return C


relax = lambda C: curl(C, (22, 32, 20), (14, 10, 14), .15)
grip = lambda C: curl(C, (58, 82, 40), (62, 26, 44), .1)
flat = lambda C: curl(C, (-4, 4, 3), (-6, 0, 0), .8)
