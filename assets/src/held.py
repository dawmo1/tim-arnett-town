# Things people carry and use -> assets/models/held.glb: phone, coffee, bags, cash, cards, a cue, the story's duffel and so
# on. One object h_<name> each, its origin where the hand (or back, hip, head) takes it, front towards -Y, one material
# (`gun`, src/partmat.js), so one draw each. src/character.js PROP_AT says which bone it hangs from. Kit: hard.py.
#   TAT_ROOT=$PWD/ blender -b -P assets/src/held.py      then trim-glb, pack-glb (no
# fix-zfight: it takes the thin layers of cards and notes for one surface and shuffles them)
import os, random
exec(open(os.environ.get('TAT_ROOT', '/Users/dainmoens/Documents/Tim Arnett Town/') + 'assets/src/tat.py').read(), globals())
reset()
exec(open(ROOT + 'assets/src/hard.py').read(), globals())

paint('dark', (0.03, 0.031, 0.034), 0.5, 0.1, 'powder', 0)
paint('black', (0.018, 0.018, 0.02), 0.7, 0.0, 'fabric', 0)
paint('strap', (0.03, 0.03, 0.033), 0.8, 0.0, 'fabric', 0)
paint('rub', (0.02, 0.02, 0.021), 0.8, 0.0, 'rubber', 0)
paint('steel', (0.55, 0.56, 0.58), 0.3, 1.0, 'steel', 0)
paint('brass', (0.62, 0.42, 0.13), 0.3, 1.0, 'steel', 0)
paint('gold', (0.70, 0.45, 0.12), 0.26, 1.0, 'steel', 0)
paint('glassd', (0.01, 0.012, 0.016), 0.08, 0.0, 'powder', 0)
paint('scr', (0.05, 0.16, 0.42), 0.12, 0.0, 'powder', 0)
paint('scr2', (0.45, 0.55, 0.75), 0.12, 0.0, 'powder', 0)
paint('white', (0.76, 0.76, 0.73), 0.5, 0.0, 'powder', 0)
paint('ink', (0.03, 0.03, 0.035), 0.7, 0.0, 'powder', 0)
paint('red', (0.46, 0.018, 0.012), 0.45, 0.0, 'powder', 0)
paint('redc', (0.40, 0.02, 0.018), 0.8, 0.0, 'fabric', 0)
paint('green', (0.02, 0.16, 0.06), 0.45, 0.0, 'powder', 0)
paint('blue', (0.014, 0.07, 0.26), 0.45, 0.0, 'powder', 0)
paint('yellow', (0.78, 0.46, 0.02), 0.5, 0.0, 'powder', 0)
paint('kraft', (0.36, 0.22, 0.11), 0.85, 0.0, 'plaster', 0)
paint('wood', (0.34, 0.16, 0.06), 0.35, 0.0, 'wood', 0.25)
paint('spruce', (0.62, 0.38, 0.16), 0.3, 0.0, 'wood', 0.25)
paint('rose', (0.10, 0.04, 0.022), 0.4, 0.0, 'wood', 0.25)
paint('ash', (0.55, 0.36, 0.17), 0.4, 0.0, 'wood', 0.25)
paint('pine', (0.45, 0.30, 0.16), 0.7, 0.0, 'planks', 0.25)
paint('leather', (0.19, 0.085, 0.035), 0.6, 0.0, 'leather', 0)
paint('mail', (0.03, 0.06, 0.14), 0.75, 0.0, 'fabric', 0)
paint('sack', (0.40, 0.33, 0.21), 0.9, 0.0, 'fabric', 0)
paint('bill', (0.30, 0.39, 0.25), 0.85, 0.0, 'plaster', 0)
paint('billd', (0.09, 0.17, 0.08), 0.85, 0.0, 'plaster', 0)
paint('billw', (0.55, 0.58, 0.46), 0.9, 0.0, 'plaster', 0)
paint('band', (0.62, 0.40, 0.08), 0.8, 0.0, 'plaster', 0)
paint('bun', (0.50, 0.26, 0.09), 0.7, 0.0, 'plaster', 0)
paint('bunin', (0.66, 0.50, 0.28), 0.85, 0.0, 'plaster', 0)
paint('dog', (0.34, 0.07, 0.03), 0.35, 0.0, 'powder', 0)
paint('must', (0.76, 0.46, 0.02), 0.35, 0.0, 'powder', 0)
paint('beer', (0.16, 0.055, 0.012), 0.08, 0.0, 'powder', 0)
paint('foil', (0.62, 0.64, 0.66), 0.24, 1.0, 'steel', 0)
paint('ember', (0.8, 0.13, 0.02), 0.6, 0.0, 'powder', 0)
for n_, a_, b_ in (('0', (0.045, 0.085, 0.17), (0.02, 0.03, 0.055)), ('1', (0.17, 0.04, 0.035), (0.035, 0.03, 0.03)), ('2', (0.085, 0.10, 0.055), (0.035, 0.04, 0.025))):
    paint('cloth' + n_, a_, 0.75, 0.0, 'fabric', 0)
    paint('clothd' + n_, b_, 0.75, 0.0, 'fabric', 0)
out = []


def box(w, d, h, x, y, z, m, bev=0.003, r=0.0, **k):
    return block(w, d, h, (x, y, z), m, bev, r=r, **k)


def words(t, size, x, y, z, m='white', sx=1.0, res=2):
    o = label(t, size, (0, 0, 0), m, 1, depth=0.0008, sx=sx, res=res)
    o.data.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(-H, 4, 'Z'))
    return o


def held(name, parts, ao=0.05, angle=40, wear=0.25, thin=0.002):
    o = join(parts, 'h_' + name)
    finish(o, 'gun', ao=ao, angle=angle, wear=wear, thin=thin, low=0.45, samples=20)
    out.append(o)
    print('built', name, tris(o), 'tris', flush=True)


def puff(o, k, at, r):
    """push the skin out round a point: stuffed cloth"""
    for v in o.data.vertices:
        d = (v.co - Vector(at)).length
        v.co += (v.co - Vector(at)).normalized() * k * max(0, 1 - d / r)
    return o


# ---- packs and bags ----
def backpack(i):
    c, d = 'cloth' + i, 'clothd' + i
    body = loft([(0.075, 0.0, 0.25, 0.36, 0.05), (0.06, 0.0, 0.29, 0.40, 0.07), (-0.03, 0.0, 0.29, 0.41, 0.08), (-0.075, 0.0, 0.24, 0.36, 0.09), (-0.085, 0.0, 0.18, 0.30, 0.08)], c, n=5, sub=2, cap=0.01)
    p = [body, loft([(-0.07, -0.085, 0.22, 0.17, 0.04), (-0.115, -0.085, 0.215, 0.165, 0.045), (-0.13, -0.085, 0.18, 0.13, 0.05)], d, n=5, sub=2, cap=0.006), loft([(-0.07, 0.09, 0.2, 0.11, 0.035), (-0.105, 0.09, 0.19, 0.10, 0.035), (-0.113, 0.09, 0.16, 0.07, 0.03)], c, n=4, sub=2, cap=0.005),
         tube([(-0.143, 0.02, -0.12), (-0.146, 0.015, 0.1), (-0.09, 0.01, 0.197), (0, 0.005, 0.206), (0.09, 0.01, 0.197), (0.146, 0.015, 0.1), (0.143, 0.02, -0.12)], 0.0045, d, 5), tube([(-0.035, 0.05, 0.19), (-0.03, 0.055, 0.225), (0.03, 0.055, 0.225), (0.035, 0.05, 0.19)], 0, 'strap', 4, flat=(0.012, 0.022)), tube([(-0.09, -0.12, -0.015), (0.09, -0.12, -0.015)], 0.0035, 'strap', 4), box(0.012, 0.006, 0.03, 0.085, -0.124, -0.03, 'steel', 0.002), box(0.05, 0.004, 0.022, 0, -0.1155, 0.105, 'white', 0.001)]
    for s in (-1, 1):  # the shoulder straps, round to the front
        p += [tube([(s * 0.08, 0.075, 0.17), (s * 0.09, 0.02 + 0.09, 0.2), (s * 0.1, 0.11, 0.05), (s * 0.12, 0.09, -0.13)], 0, 'strap', 4, flat=(0.045, 0.014)), box(0.03, 0.09, 0.17, s * 0.153, 0.0, -0.1, d, 0.012)]
    held('backpack' + i, p, ao=0.08, angle=60)


def bag(i):
    c = 'cloth' + i  # a shoulder tote on its two handles
    p = [puff(box(0.08, 0.25, 0.235, 0, 0, -0.165, c, 0.024), 0.012, (0, 0, -0.18), 0.14), box(0.05, 0.215, 0.012, 0, 0, -0.045, 'clothd' + i, 0.004), box(0.006, 0.07, 0.05, 0.041, 0, -0.12, 'leather', 0.002), box(0.081, 0.2, 0.03, 0, 0, -0.262, 'clothd' + i, 0.006)]
    for s in (-1, 1):
        p.append(tube([(s * 0.03, -0.06, -0.1), (s * 0.026, -0.055, -0.03), (s * 0.012, -0.03, 0.008), (s * 0.012, 0.03, 0.008), (s * 0.026, 0.055, -0.03), (s * 0.03, 0.06, -0.1)], 0, 'leather', 4, flat=(0.007, 0.02)))
    held('bag' + i, p, angle=60)


for i in '012':
    backpack(i)
    bag(i)
p = [loft([(-0.17, 0, 0.09, 0.22, 0.03), (-0.16, 0, 0.12, 0.25, 0.04), (0.16, 0, 0.12, 0.25, 0.04), (0.17, 0, 0.09, 0.22, 0.03)], 'mail', n=4, sub=2, cap=0.006), plate([(-0.165, 0.128, 0.01), (0.165, 0.128, 0.01), (0.165, -0.03, 0.05), (-0.165, -0.03, 0.05)], 0.008, 'mail', bev=0.003, x=-0.068), box(0.13, 0.33, 0.012, -0.005, 0, 0.13, 'mail', 0.005), box(0.008, 0.035, 0.05, -0.074, 0, -0.025, 'steel', 0.003)]
for y, z, m in ((-0.09, 0.165, 'white'), (-0.03, 0.155, 'white'), (0.05, 0.17, 'kraft'), (0.1, 0.15, 'white')):
    p.append(box(0.014 + abs(y) * 0.1, 0.11, 0.11, 0.022, y, z - 0.03, m, 0.001, rx=y))
p += [tube([(0, -0.165, 0.11), (0.0, -0.17, 0.2), (0.09, -0.13, 0.46)], 0, 'strap', 4, flat=(0.008, 0.035)), tube([(0, 0.165, 0.11), (0.0, 0.17, 0.2), (0.09, 0.13, 0.46)], 0, 'strap', 4, flat=(0.008, 0.035)), label('MAIL', 0.07, (-0.0735, 0, 0.055), 'white', -1, depth=0.001, res=2)]
held('mailbag', p, angle=50)

# a money sack: burlap, bunched at the tie, a dollar sign on each side
from mathutils import noise
s_ = lathe([(-0.295, 0.0), (-0.29, 0.07), (-0.26, 0.115), (-0.2, 0.135), (-0.13, 0.128), (-0.07, 0.09), (-0.03, 0.045), (-0.012, 0.026), (0.0, 0.026), (0.02, 0.045), (0.045, 0.062), (0.047, 0.05), (0.02, 0.0)], 'sack', x=0, y=0, n=20, axis='z')
for v in s_.data.vertices:
    a = math.atan2(v.co.y, v.co.x)
    f = 1 + (0.1 * math.sin(a * 9) if v.co.z > -0.1 else 0.03 * math.sin(a * 5 + v.co.z * 20)) + 0.12 * noise.noise(v.co * 9)
    v.co.x *= f
    v.co.y *= f * 0.84
p = [s_, tube([(math.cos(a) * 0.029, math.sin(a) * 0.025, -0.006) for a in [i * math.pi / 5 for i in range(10)]], 0.0055, 'leather', 5, closed=True), tube([(0.0, -0.028, -0.006), (0.015, -0.055, -0.03), (0.01, -0.07, -0.07)], 0.004, 'leather', 4), tube([(0.0, -0.028, -0.006), (-0.02, -0.052, -0.025), (-0.025, -0.075, -0.055)], 0.004, 'leather', 4)]
p += [words('$', 0.13, 0, -0.121, -0.17, 'billd', res=3), move(words('$', 0.13, 0, -0.121, -0.17, 'billd', res=3), rz=math.pi)]
held('moneybag', p, angle=60)

# the story's gym duffel: a soft barrel with piping, end pockets, a zip, two carry handles meeting at the grip
b = lathe([(-0.285, 0), (-0.283, 0.1), (-0.27, 0.125), (-0.2, 0.134), (0, 0.137), (0.2, 0.134), (0.27, 0.125), (0.283, 0.1), (0.285, 0)], 'black', z=-0.24, x=0, n=24, axis='y')
for v in b.data.vertices:  # it sags a little and lies flat underneath
    v.co.z = max(-0.24 - 0.118, v.co.z - 0.008 * math.cos(v.co.y * 5.5))
p = [b]
for s in (-1, 1):
    p += [lathe([(s * 0.2875, 0), (s * 0.287, 0.085), (s * 0.28, 0.1)], 'redc', z=-0.24, x=0, n=20, axis='y'), lathe([(s * 0.258, 0.129), (s * 0.262, 0.1355), (s * 0.27, 0.1355), (s * 0.274, 0.124)], 'redc', z=-0.245, x=0, n=24, axis='y', caps=False), box(0.02, 0.004, 0.012, 0, s * 0.2, -0.105, 'steel', 0.002),
          label('MIDWESTERN IRON', 0.044, (s * 0.1385, 0, -0.232), 'white', s, depth=0.001, sx=0.88, res=2), box(0.004, 0.3, 0.009, s * 0.132, 0, -0.278, 'redc', 0)]
    p.append(tube([(s * 0.128, -0.18, -0.3), (s * 0.1415, -0.18, -0.24), (s * 0.115, -0.17, -0.155), (s * 0.06, -0.12, -0.075), (s * 0.014, -0.04, 0.0), (s * 0.014, 0.04, 0.0), (s * 0.06, 0.12, -0.075), (s * 0.115, 0.17, -0.155), (s * 0.1415, 0.18, -0.24), (s * 0.128, 0.18, -0.3)], 0, 'strap', 4, flat=(0.006, 0.03)))
p += [box(0.022, 0.44, 0.005, 0, 0, -0.1035, 'strap', 0.001), box(0.006, 0.44, 0.004, 0, 0, -0.1, 'steel', 0.001), box(0.036, 0.085, 0.03, 0, 0, 0.002, 'redc', 0.01)]
for o in p:  # nothing hangs below where it lies flat
    for v in o.data.vertices:
        v.co.z = max(v.co.z, -0.359)
held('duffel', p, angle=50, ao=0.07)

# ---- in the hand ----
p = [box(0.068, 0.0085, 0.142, 0, 0, 0, 'dark', 0.0025, r=0.0), box(0.064, 0.001, 0.137, 0, -0.0046, 0, 'glassd', 0), box(0.06, 0.001, 0.128, 0, -0.0054, 0, 'scr', 0), box(0.044, 0.001, 0.02, 0, -0.0062, 0.036, 'scr2', 0), box(0.016, 0.001, 0.003, 0, -0.0062, 0.0585, 'glassd', 0), box(0.026, 0.002, 0.028, 0.017, 0.005, 0.052, 'dark', 0.001), box(0.002, 0.004, 0.018, 0.0347, 0, 0.03, 'steel', 0)]
for r in range(3):
    for c in range(4):
        p.append(box(0.0095, 0.001, 0.0095, -0.0195 + c * 0.013, -0.0062, 0.006 - r * 0.015, ('green', 'white', 'yellow', 'red', 'scr2')[(r * 4 + c) % 5], 0))
for z in (0.045, 0.058):
    p.append(lathe([(0.0055, 0.0048), (0.0075, 0.0048), (0.0077, 0)], 'glassd', x=0.012, z=z, n=10))
held('phone', p, ao=0.02)

p = [lathe([(-0.052, 0.0), (-0.052, 0.0285), (-0.049, 0.0295), (0.05, 0.0385), (0.054, 0.0385)], 'white', x=0, y=0, n=20, axis='z'), lathe([(-0.028, 0.0322), (-0.027, 0.0333), (0.02, 0.0377), (0.021, 0.0365)], 'kraft', x=0, y=0, n=20, axis='z', caps=False), lathe([(0.05, 0.0385), (0.05, 0.041), (0.056, 0.0412), (0.058, 0.0385), (0.066, 0.036), (0.067, 0.033), (0.063, 0.032), (0.063, 0)], 'ink', x=0, y=0, n=20, axis='z'), box(0.012, 0.004, 0.002, 0, -0.026, 0.0645, 'glassd', 0), words('COFFEE', 0.0125, 0, -0.0362, -0.002, 'ink', res=1)]
held('coffee', p, ao=0.03, angle=50)
p = [lathe([(-0.07, 0.0), (-0.07, 0.027), (-0.066, 0.0305), (0.03, 0.0305), (0.045, 0.028), (0.062, 0.018), (0.08, 0.0132), (0.108, 0.0122), (0.109, 0.0142), (0.115, 0.0142), (0.116, 0.011)], 'beer', x=0, y=0, n=20, axis='z'), lathe([(-0.038, 0.0304), (-0.037, 0.0312), (0.019, 0.0312), (0.02, 0.0304)], 'red', x=0, y=0, n=20, axis='z', caps=False), lathe([(0.085, 0.0131), (0.086, 0.0139), (0.1, 0.0133), (0.101, 0.0124)], 'gold', x=0, y=0, n=16, axis='z', caps=False), lathe([(0.112, 0.0146), (0.119, 0.0146), (0.121, 0.012), (0.122, 0)], 'gold', x=0, y=0, n=14, axis='z')]
for s in (0, math.pi):
    p.append(move(words('TIM', 0.02, 0, -0.0315, -0.009, 'white', res=1), rz=s))
held('beer', p, ao=0.02, angle=50)
p = [tube([(0, 0, 0), (0, -0.05, 0)], 0.0042, 'white', 8), tube([(0, 0.022, 0), (0, 0, 0)], 0.0043, 'band', 8), tube([(0, -0.05, 0), (0, -0.056, 0)], 0.0043, 'ember', 8), tube([(0, -0.056, 0), (0, -0.064, 0.0005)], 0.0037, 'sack', 6)]
held('cig', p, ao=0)
p = [tube([(0, 0.045, 0.0), (0, 0.02, 0.012), (0, -0.02, 0.012), (0, -0.045, 0)], 0, 'wood', 4, flat=(0.02, 0.02))]
[bpy.data.objects.remove(o, do_unlink=True) for o in p]
p = [lathe([(-0.86, 0), (-0.86, 0.0165), (-0.835, 0.0165), (-0.832, 0.0115), (-0.05, 0.0125)], 'wood', x=0, y=0, n=12, axis='z'), lathe([(-0.862, 0.0), (-0.861, 0.0175), (-0.825, 0.0172), (-0.823, 0.012)], 'rub', x=0, y=0, n=12, axis='z'), lathe([(-0.055, 0.0128), (-0.053, 0.0148), (-0.03, 0.0148), (-0.028, 0.0128)], 'brass', x=0, y=0, n=12, axis='z'),
     tube([(0, 0, -0.03), (0, 0.0, 0.03), (0, -0.018, 0.062), (0, -0.055, 0.074), (0, -0.09, 0.06), (0, -0.1, 0.035)], 0.0125, 'wood', 10)]
held('cane', p, ao=0)
# a hand-lettered placard on a stake
p = [box(0.022, 0.016, 0.98, 0, 0.0125, 0.24, 'pine', 0.002), box(0.5, 0.005, 0.36, 0, 0, 0.75, 'kraft', 0.001), box(0.49, 0.002, 0.35, 0, -0.0037, 0.75, 'white', 0)]
for i, (t, m, sz) in enumerate((('HONK', 'red', 0.13), ('IF YOU LOVE', 'ink', 0.062), ('THE QC', 'blue', 0.105))):
    p.append(move(words(t, sz, 0, -0.0055, 0.868 - i * 0.113, m), (0, 0, 0), ry=0.012 * (i - 1)))
for z in (0.62, 0.86):
    p.append(box(0.05, 0.002, 0.025, 0, 0.0215, z, 'band', 0))
held('sign', p, ao=0.03, wear=0.1)
# pool cue: tip, ferrule, maple shaft, joint, forearm with points, linen wrap, butt cap
p = [lathe([(0.445, 0.0062), (0.45, 0.0052), (0.452, 0)], 'blue', x=0, y=0, n=10, axis='z'), lathe([(0.425, 0.0063), (0.445, 0.0063)], 'white', x=0, y=0, n=10, axis='z'), lathe([(-0.27, 0.0102), (0.425, 0.0063)], 'ash', x=0, y=0, n=10, axis='z'), lathe([(-0.3, 0.0107), (-0.27, 0.0106)], 'brass', x=0, y=0, n=12, axis='z'), lathe([(-0.56, 0.0127), (-0.3, 0.0108)], 'rose', x=0, y=0, n=12, axis='z'), lathe([(-0.8, 0.0142), (-0.798, 0.0146), (-0.562, 0.0131), (-0.56, 0.0127)], 'white', x=0, y=0, n=12, axis='z'), lathe([(-0.925, 0.015), (-0.8, 0.0142)], 'rose', x=0, y=0, n=12, axis='z'), lathe([(-0.95, 0), (-0.95, 0.0125), (-0.945, 0.0155), (-0.925, 0.0155)], 'rub', x=0, y=0, n=12, axis='z')]
for k in range(4):
    a = k * H
    p.append(move(plate([(-0.0045, -0.555), (0.0045, -0.555), (0, -0.36)], 0.001, 'ash', bev=0, axis='y', x=-0.0124), rz=a, rx=0.0))
held('cue', p, ao=0, wear=0.1)
p = [lathe([(0.0, 0), (-0.002, 0.0035), (-0.02, 0.0038), (-0.045, 0.0034), (-0.052, 0.0015)], 'brass', z=0, n=8), lathe([(-0.05, 0.0011), (-0.085, 0.0008), (-0.09, 0)], 'steel', z=0, n=6), tube([(0, 0, 0), (0, 0.035, 0)], 0.002, 'red', 6)]
for k in range(4):
    p.append(move(plate([(0.03, 0.001), (0.036, 0.017, 0.003), (0.056, 0.017, 0.003), (0.064, 0.001)], 0.0006, 'red' if k % 2 else 'white', bev=0, x=0), ry=k * H))
held('dart', p, ao=0)


def bill(x, y, z, rz=0.0, rx=0.0, L=0.105, W=0.045, m='bill'):
    """one note, lying in the x-z plane"""
    o = [box(L, 0.0009, W, 0, 0, 0, m, 0), box(L * 0.9, 0.0006, W * 0.78, 0, -0.0011, 0, 'billw', 0), lathe([(-0.0021, W * 0.3), (-0.0022, 0)], 'billd', z=0, n=12)]
    return [move(q, (x, y, z), rx=rx, ry=rz) for q in o]


p = []
for i in range(6):  # a fan of notes
    p += bill(0.004 * i, -0.0042 * i, 0.004 * i, rz=-0.32 + i * 0.13)
held('cash', p, ao=0.01, wear=0)
p = [box(0.068, 0.027, 0.156, 0, 0, -0.075, 'bill', 0.001)]
for s in (-1, 1):
    y = -s * 0.0139
    q = [box(0.06, 0.0006, 0.146, 0, y, -0.075, 'billw', 0), box(0.055, 0.0007, 0.14, 0, y - s * 0.0009, -0.075, 'bill', 0), lathe([(y - s * 0.0019, 0.021), (y - s * 0.002, 0)], 'billw', z=-0.075, n=16), lathe([(y - s * 0.0027, 0.0165), (y - s * 0.0028, 0)], 'billd', z=-0.075, n=14)]
    for z in (-0.016, -0.134):
        w = words('100', 0.019, 0, 0, 0, 'billd', res=1)
        q.append(move(w, (0, -0.0158, z), ry=math.pi if z < -0.1 else 0) if s > 0 else move(w, (0, 0.0158, z), rz=math.pi, ry=math.pi if z < -0.1 else 0))
    p += q
for i in range(5):
    p.append(box(0.0692, 0.0008, 0.1572, 0, -0.0095 + i * 0.0048, -0.075, 'billw', 0))
p += [box(0.0712, 0.036, 0.026, 0, 0, -0.075, 'band', 0.001)]
for s in (0, math.pi):
    p.append(move(words('$10,000', 0.0125, 0, -0.0186, -0.075, 'ink', res=1), rz=s))
held('bills', p, ao=0.01, wear=0)
p = []
for i, (t, m) in enumerate((('A', 'ink'), ('K', 'red'), ('7', 'ink'), ('Q', 'red'))):  # a small fan, faces to the holder
    a = -0.36 + i * 0.24
    c = [box(0.062, 0.001, 0.088, 0, 0, 0.03, 'white', 0), box(0.054, 0.0006, 0.08, 0, 0.0012, 0.03, 'red', 0), words(t, 0.017, -0.021, -0.0011, 0.061, m, res=1), words(t, 0.04, 0, -0.0011, 0.03, m, res=1)]
    p += [move(q, (0, -0.0036 * i, -0.012), ry=a) for q in c]
held('cards', p, ao=0.01, wear=0)
# a hot dog across the hand: split bun, a grilled dog, a zigzag of mustard, a paper boat
B = [move(lathe([(-0.078, 0), (-0.076, 0.01), (-0.066, 0.0165), (0, 0.018), (0.066, 0.0165), (0.076, 0.01), (0.078, 0)], 'bun', x=0, z=0, n=12), (q * 0.0135, 0, 0.001), ry=q * 0.35, s=(0.82, 1, 1.12)) for q in (-1, 1)] + [box(0.012, 0.13, 0.008, 0, 0, -0.012, 'bunin', 0.002),
     lathe([(-0.098, 0), (-0.096, 0.007), (-0.088, 0.0115), (0, 0.0122), (0.088, 0.0115), (0.096, 0.007), (0.098, 0)], 'dog', z=0.0165, n=12)]
B.append(tube([(0.006 * (1 if i % 2 else -1), -0.08 + i * 0.0135, 0.0292) for i in range(13)], 0.0022, 'must', 5))
B.append(plate([(-0.028, 0.004), (-0.022, -0.021), (0.022, -0.021), (0.028, 0.004), (0.0265, 0.004), (0.021, -0.0197), (-0.021, -0.0197), (-0.0265, 0.004)], 0.16, 'white', bev=0, axis='y', x=0))
held('hotdog', B, ao=0.015)
# the game controller: shell with two horns, sticks, d-pad, four buttons, triggers
sh = arcs([(-0.074, 0.03, 0.02), (0.074, 0.03, 0.02), (0.084, -0.03, 0.02), (0.079, -0.068, 0.016), (0.052, -0.066, 0.016), (0.036, -0.026, 0.012), (-0.036, -0.026, 0.012), (-0.052, -0.066, 0.016), (-0.079, -0.068, 0.016), (-0.084, -0.03, 0.02)])
p = [plate(sh, 0.028, 'dark', bev=0.009, seg=3, axis='z', x=0)]
for x, y in ((-0.045, 0.008), (0.022, -0.012)):
    p += [lathe([(0.012, 0.015), (0.0145, 0.0135), (0.0147, 0)], 'glassd', x=x, y=y, n=14, axis='z'), lathe([(0.014, 0.005), (0.02, 0.005), (0.021, 0.0095), (0.0245, 0.0095), (0.0235, 0.006), (0.023, 0)], 'rub', x=x, y=y, n=14, axis='z')]
p += [box(0.024, 0.008, 0.005, -0.024, -0.013, 0.0155, 'rub', 0.001), box(0.008, 0.024, 0.005, -0.024, -0.013, 0.0156, 'rub', 0.001), box(0.012, 0.006, 0.003, 0, 0.014, 0.0148, 'white', 0.001)]
for m, x, y in (('green', 0.048, -0.003), ('red', 0.059, 0.008), ('scr2', 0.037, 0.008), ('yellow', 0.048, 0.019)):
    p.append(lathe([(0.0135, 0.0052), (0.0175, 0.0048), (0.0182, 0)], m, x=x, y=y, n=12, axis='z'))
for s in (-1, 1):
    p += [box(0.032, 0.012, 0.008, s * 0.05, 0.03, 0.006, 'glassd', 0.003), box(0.024, 0.014, 0.012, s * 0.05, 0.03, -0.006, 'rub', 0.004)]
held('pad', p, ao=0.02)
# Uncle Dale's hat: crumpled foil sheets rolled to a point
f_ = lathe([(-0.022, 0.131), (-0.012, 0.139), (0.0, 0.134), (0.03, 0.118), (0.06, 0.098), (0.09, 0.076), (0.12, 0.053), (0.15, 0.032), (0.175, 0.016), (0.195, 0.007), (0.2, 0)], 'foil', x=0, y=0, n=20, axis='z', caps=False)
random.seed(3)
for v in f_.data.vertices:
    k = noise.noise(v.co * 34) * 0.02 + random.uniform(-0.005, 0.005)
    r = Vector((v.co.x, v.co.y, 0))
    if r.length > 0.001:
        v.co += r.normalized() * k
    v.co.z += random.uniform(-0.003, 0.003)
    v.co.x += max(0, v.co.z - 0.12) * 0.35
held('foil', [f_], angle=8, ao=0.03, wear=0)
# a dreadnought guitar slung across the chest: spruce top, rosewood sides, sound hole, bridge, frets, tuners
def bout(k):
    P = []
    for i in range(36):
        a = 2 * math.pi * i / 36
        z = math.cos(a)
        w = 0.165 - 0.028 * (z > 0) * z - 0.036 * math.exp(-((z - 0.18) / 0.26) ** 2) if z > -2 else 0
        P.append((math.sin(a) * w * k, -0.1 + z * 0.21 * k))
    return P
p = [plate(bout(1), 0.085, 'rose', bev=0.004, axis='y', x=0), plate(bout(0.985), 0.004, 'spruce', bev=0.001, axis='y', x=-0.0435), box(0.046, 0.02, 0.35, 0, -0.052, 0.27, 'rose', 0.004), box(0.044, 0.014, 0.33, 0, -0.036, 0.28, 'wood', 0.006), box(0.07, 0.016, 0.14, 0, -0.038, 0.5, 'wood', 0.004, rx=0.12),
     lathe([(-0.0458, 0.05), (-0.0464, 0.05), (-0.0466, 0.044), (-0.0462, 0.043)], 'rose', z=-0.01, n=24, caps=False), lathe([(-0.0461, 0.043), (-0.0462, 0)], 'glassd', z=-0.01, n=24), box(0.13, 0.008, 0.022, 0, -0.05, -0.19, 'rose', 0.003), box(0.075, 0.004, 0.004, 0, -0.056, -0.187, 'white', 0)]
p.append(plate([(0.03, -0.005), (0.055, -0.03, 0.01), (0.1, -0.075, 0.02), (0.075, -0.12, 0.02), (0.035, -0.075, 0.01)], 0.001, 'ink', bev=0, axis='y', x=-0.0463))
for i in range(12):
    p.append(box(0.044, 0.002, 0.0018, 0, -0.0625, 0.42 - 0.33 * (1 - 2 ** (-(i + 1) / 9)), 'steel', 0))
for i in range(6):
    x = -0.0165 + i * 0.0066
    p.append(tube([(x * 1.35, -0.0585, -0.186), (x, -0.066, 0.44), (x * 1.6, -0.05, 0.47 + (i % 3) * 0.035)], 0.0005, 'steel', 3))
for s in (-1, 1):
    for i in range(3):
        p += [box(0.018, 0.008, 0.011, s * 0.045, -0.036, 0.465 + i * 0.035, 'steel', 0.003)]
p.append(tube([(0.0, 0.045, -0.3), (0.1, 0.1, -0.32), (0.24, 0.17, -0.1), (0.2, 0.17, 0.2), (0.04, 0.0, 0.44)], 0, 'leather', 4, flat=(0.03, 0.006)))
bpy.data.objects.remove(p.pop(), do_unlink=True)
held('guitar', p, ao=0.05, wear=0.15)

if os.environ.get('TAT_OUT'):
    OUT = os.environ['TAT_OUT']
print('kb', export_glb('held', out))
