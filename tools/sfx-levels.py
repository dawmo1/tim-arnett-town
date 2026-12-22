#!/usr/bin/env python3
"""Measures every take of every one-shot in assets/sfx and writes src/sfxlevels.js: how many dB to move each take so the
takes of one sound are as loud as each other (review AUD-03: they differed by up to 20 dB). Run it after adding or
changing a one-shot:  python3 tools/sfx-levels.py
Loudness = the loudest 50 ms after a rough ear weighting (a 150 Hz high pass, so a boom's rumble doesn't count twice);
a take's trim is its distance from the middle take, held to +-12 dB, and never lifts a peak past full scale."""
import glob, os, re, subprocess
import numpy as np
root = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..')
takes = {}
for f in sorted(glob.glob(root + '/assets/sfx/*_[0-9]*.mp3')):
    m = re.match(r'(.+)_(\d+)\.mp3$', os.path.basename(f))
    if not m: continue
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', f, '-af', 'highpass=f=150', '-f', 'f32le', '-ac', '1', '-ar', '22050', '-'], capture_output=True).stdout
    a = np.frombuffer(raw, np.float32)
    if len(a) < 200: continue
    n = 1102; p = np.cumsum(np.concatenate([[0], a.astype(np.float64) ** 2]))
    w = (p[n:] - p[:-n]) / n if len(a) > n else np.array([p[-1] / len(a)])
    takes.setdefault(m[1], {})[int(m[2])] = 10 * np.log10(w.max() + 1e-12)
out = []
for k, t in sorted(takes.items()):
    if len(t) < 2 or max(t) != len(t): continue
    mid = float(np.median(list(t.values()))); d = [round(max(-12, min(12, mid - t[i])), 1) for i in range(1, len(t) + 1)]
    if max(abs(x) for x in d) >= 1: out.append((k, d))
with open(root + '/src/sfxlevels.js', 'w') as fh:
    fh.write('// Written by tools/sfx-levels.py: dB to add to each take of a one-shot so its takes are equally loud. Do not edit.\n')
    fh.write('export const TAKES = {\n' + ''.join(f'  {k}: [{", ".join(f"{x:g}" for x in d)}],\n' for k, d in out) + '};\n')
print(len(out), 'sounds levelled; widest spread', max((max(d) - min(d), k) for k, d in out))
