# Re-encodes the opaque PNG textures inside GLBs as JPEG (download size, 2026-12-19). Photo-like PNGs barely shrink
# under gzip; JPEG at quality 90 is a fraction of the size and looks the same on a building. Textures with any
# transparency stay PNG, normal maps keep full colour resolution (no chroma subsampling), a texture must come out
# at 34 dB PSNR or better (else quality 95 at 36 dB, else it stays PNG), and it's only swapped when the JPEG is under
# 75% of the PNG. Everything else in the file (meshopt data, COLOR_1, nodes,
# materials) is copied byte for byte; only the binary chunk is re-laid out around the new images.
#   python3 tools/jpeg-glb.py assets/models/regions/geneseo/*.glb      (then node tools/gz-glb.mjs)
# Run it again after re-exporting a textured model (a file whose textures are all JPEG already is left alone).
import io, json, struct, sys
from PIL import Image, ImageChops, ImageStat
import math

def psnr(a, b):
    mse = sum(x * x for x in ImageStat.Stat(ImageChops.difference(a, b)).rms) / 3
    return 99 if mse == 0 else 10 * math.log10(255 * 255 / mse)

Q = 90

def read(path):
    b = open(path, 'rb').read()
    assert struct.unpack('<I', b[0:4])[0] == 0x46546C67, 'not a GLB'
    o, js, bn = 12, None, None
    while o < len(b):
        ln, ty = struct.unpack('<II', b[o:o + 8]); d = b[o + 8:o + 8 + ln]
        if ty == 0x4E4F534A: js = json.loads(d)
        elif ty == 0x004E4942: bn = d
        o += 8 + ln
    return js, bn

def write(path, js, bn):
    j = json.dumps(js, separators=(',', ':')).encode()
    j += b' ' * ((4 - len(j) % 4) % 4); bn += b'\0' * ((4 - len(bn) % 4) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(j) + 8 + len(bn)) + struct.pack('<II', len(j), 0x4E4F534A) + j + struct.pack('<II', len(bn), 0x004E4942) + bn
    open(path, 'wb').write(out)

def main(path):
    js, bn = read(path)
    imgs, views = js.get('images', []), js['bufferViews']
    normals = set()
    for m in js.get('materials', []):
        t = m.get('normalTexture')
        if t is not None: normals.add(js['textures'][t['index']].get('source'))
    swap = {}
    for k, im in enumerate(imgs):
        if im.get('mimeType') != 'image/png' or 'bufferView' not in im: continue
        v = views[im['bufferView']]; data = bn[v.get('byteOffset', 0):v.get('byteOffset', 0) + v['byteLength']]
        p = Image.open(io.BytesIO(data))
        if p.mode in ('RGBA', 'LA', 'P', 'PA') and p.convert('RGBA').getchannel('A').getextrema()[0] < 255: continue
        rgb = p.convert('RGB')
        for q, need in ((Q, 34), (95, 36)): # (sharp-edged art, a TV screen's grid say, gets 95 or stays PNG)
            o = io.BytesIO(); rgb.save(o, 'JPEG', quality=q, optimize=True, progressive=False, subsampling=0 if k in normals else 2)
            if psnr(rgb, Image.open(io.BytesIO(o.getvalue())).convert('RGB')) >= need: break
        else: continue
        if o.tell() < len(data) * 0.75: swap[im['bufferView']] = (k, o.getvalue())
    if not swap: print(path, 'nothing to do'); return
    # every range of the binary chunk: plain buffer views on buffer 0 and meshopt's compressed ranges
    ranges = []
    for i, v in enumerate(views):
        mo = (v.get('extensions') or {}).get('EXT_meshopt_compression')
        if mo and mo.get('buffer', 0) == 0: ranges.append((mo.get('byteOffset', 0), mo['byteLength'], mo))
        if v.get('buffer', 0) == 0 and not (js['buffers'][v.get('buffer', 0)].get('extensions') or {}).get('EXT_meshopt_compression', {}).get('fallback'):
            ranges.append((v.get('byteOffset', 0), v['byteLength'], v))
    ranges.sort(key=lambda r: r[0])
    out = bytearray(); done = {}
    for off, ln, obj in ranges:
        key = (off, ln)
        if key in done: obj['byteOffset'] = done[key]; continue
        while len(out) % 16: out.append(0)
        new = None
        for bvi, (k, jpg) in swap.items():
            if views[bvi] is obj: new = jpg; imgs[k]['mimeType'] = 'image/jpeg'
        obj['byteOffset'] = len(out); done[key] = len(out)
        if new is not None: obj['byteLength'] = len(new); out += new
        else: out += bn[off:off + ln]
    js['buffers'][0]['byteLength'] = len(out)
    before = len(bn); write(path, js, bytes(out))
    print(f'{path}: {len(swap)} textures to JPEG, binary {before / 1e6:.2f} -> {len(out) / 1e6:.2f} MB')

for p in sys.argv[1:]: main(p)
