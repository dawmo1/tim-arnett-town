# The update showcase art (the main menu's "What's new" cards): original vector posters written as SVG
# into assets/showcase/. Run: python3 tools/showcase-art.py
import math, random, os
W, H = 1520, 440
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'assets', 'showcase') + '/'
GOLD = '#f2c14e'

def defs(extra=''):
    return f'''<defs>
<filter id="grain" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency=".9" numOctaves="2" seed="7"/><feColorMatrix values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 .22 0"/><feComposite in2="SourceGraphic" operator="in"/></filter>
<pattern id="dots" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><circle cx="4.5" cy="4.5" r="1.6" fill="#000" opacity=".35"/></pattern>
<radialGradient id="vig" cx="50%" cy="45%" r="75%"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".75"/></radialGradient>
<linearGradient id="foot" x1="0" y1="0" x2="0" y2="1"><stop offset="55%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".8"/></linearGradient>
<linearGradient id="leftfade" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset=".45" stop-color="#000" stop-opacity="0"/></linearGradient>
{extra}</defs>'''

def finish():
    return f'''<rect width="{W}" height="{H}" fill="url(#leftfade)"/><rect width="{W}" height="{H}" fill="url(#foot)"/><rect width="{W}" height="{H}" fill="url(#vig)"/><rect width="{W}" height="{H}" fill="#fff" filter="url(#grain)" opacity=".5"/>'''

def svg(name, body, extra=''):
    s = f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}" width="{W}" height="{H}" preserveAspectRatio="xMidYMid slice">{defs(extra)}{body}{finish()}</svg>'
    open(OUT + name + '.svg', 'w').write(s)

# ---- figures from joints: thick round strokes = a clean silhouette
def fig(j, s=1.0, fill='#07080a', rim=None, rimdx=-4, mask=True, cap=False, bag=None):
    """j: dict of joints (x,y) in a local frame (pelvis at 0,0, up is -y), scaled by s."""
    P = lambda k: (j[k][0]*s, j[k][1]*s)
    def body(col, dx=0, dy=0):
        out = []
        def ln(a, b, w):
            (x1, y1), (x2, y2) = P(a), P(b)
            out.append(f'<line x1="{x1+dx:.1f}" y1="{y1+dy:.1f}" x2="{x2+dx:.1f}" y2="{y2+dy:.1f}" stroke="{col}" stroke-width="{w*s:.1f}" stroke-linecap="round"/>')
        for a, b in (('hip', 'kneeL'), ('kneeL', 'footL'), ('hip', 'kneeR'), ('kneeR', 'footR')): ln(a, b, 21)
        ln('hip', 'chest', 40); ln('chest', 'neck', 30)
        for a, b in (('sh', 'elL'), ('elL', 'haL'), ('sh', 'elR'), ('elR', 'haR')): ln(a, b, 15)
        hx, hy = P('head')
        out.append(f'<ellipse cx="{hx+dx:.1f}" cy="{hy+dy:.1f}" rx="{15*s:.1f}" ry="{17*s:.1f}" fill="{col}"/>')
        if cap: out.append(f'<path d="M{hx-17*s+dx:.1f} {hy-3*s+dy:.1f} q{17*s:.1f} {-24*s:.1f} {34*s:.1f} 0 l{10*s:.1f} {3*s:.1f} z" fill="{col}"/>')
        for k in ('footL', 'footR'):
            fx, fy = P(k); out.append(f'<ellipse cx="{fx+5*s+dx:.1f}" cy="{fy+4*s+dy:.1f}" rx="{14*s:.1f}" ry="{6*s:.1f}" fill="{col}"/>')
        if bag:
            bx, by = bag[0]*s, bag[1]*s
            out.append(f'<rect x="{bx-30*s+dx:.1f}" y="{by-18*s+dy:.1f}" width="{60*s:.1f}" height="{36*s:.1f}" rx="{14*s:.1f}" fill="{col}"/>')
        return ''.join(out)
    g = ''
    if rim: g += body(rim, rimdx, -1)
    g += body(fill)
    if mask:  # eye holes of a ski mask, catching the light
        hx, hy = P('head')
        g += f'<rect x="{hx-9*s:.1f}" y="{hy-5*s:.1f}" width="{18*s:.1f}" height="{5*s:.1f}" rx="{2*s:.1f}" fill="{rim or GOLD}" opacity=".85"/>'
    return g

STAND = dict(hip=(0, 0), chest=(0, -48), neck=(0, -78), head=(0, -102), sh=(0, -70),
             elL=(-24, -40), haL=(-28, -6), elR=(24, -40), haR=(30, -8),
             kneeL=(-12, 46), footL=(-16, 96), kneeR=(12, 46), footR=(16, 96))
def stand_gun(flip=1):
    j = dict(STAND); j['elR'] = (22*flip, -42); j['haR'] = (14*flip, -24); j['elL'] = (-14*flip, -44); j['haL'] = (4*flip, -30)
    return j
RUN = dict(hip=(0, 0), chest=(10, -46), neck=(18, -74), head=(26, -97), sh=(16, -67),
           elL=(-12, -50), haL=(-30, -34), elR=(40, -50), haR=(52, -74),
           kneeL=(32, 30), footL=(22, 80), kneeR=(-26, 34), footR=(-58, 58))
CROUCH = dict(hip=(0, 0), chest=(20, -36), neck=(34, -58), head=(46, -76), sh=(30, -52),
              elL=(40, -24), haL=(60, -30), elR=(52, -30), haR=(70, -36),
              kneeL=(32, 16), footL=(20, 54), kneeR=(-22, 24), footR=(-30, 56))

def at(x, y, inner, sc=1, flip=False):
    return f'<g transform="translate({x} {y}) scale({-sc if flip else sc} {sc})">{inner}</g>'

def bill(x, y, r, s=1, col='#7dbb6e'):
    return (f'<g transform="translate({x} {y}) rotate({r}) scale({s})"><rect x="-26" y="-12" width="52" height="24" rx="2" fill="{col}"/>'
            f'<rect x="-22" y="-8" width="44" height="16" fill="none" stroke="#2c5a26" stroke-width="1.6"/><circle r="5.5" fill="none" stroke="#2c5a26" stroke-width="1.6"/></g>')

def bills(n, box, seed, smin=.6, smax=1.3):
    random.seed(seed); x0, y0, x1, y1 = box
    return ''.join(bill(random.uniform(x0, x1), random.uniform(y0, y1), random.uniform(-70, 70), random.uniform(smin, smax),
                        random.choice(['#86c477', '#73b064', '#9bd28b'])) for _ in range(n))

def cash_stack(x, y, w=70, rows=5):
    o = ''
    for i in range(rows):
        o += f'<rect x="{x}" y="{y-i*11}" width="{w}" height="11" fill="{"#79b86a" if i%2 else "#6aa65c"}" stroke="#244d1f" stroke-width="1.5"/>'
        o += f'<rect x="{x+w/2-7}" y="{y-i*11}" width="14" height="11" fill="#f0ead2"/>'
    return o

# ================= 1. the bank job
def card1():
    random.seed(1)
    ex = '''<linearGradient id="sky1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050b1c"/><stop offset=".6" stop-color="#14274a"/><stop offset="1" stop-color="#3b2a3a"/></linearGradient>
<radialGradient id="moon1" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff3cf"/><stop offset=".25" stop-color="#ffd98a" stop-opacity=".9"/><stop offset="1" stop-color="#ffb347" stop-opacity="0"/></radialGradient>
<linearGradient id="beam" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#fff2c4" stop-opacity=".55"/><stop offset="1" stop-color="#fff2c4" stop-opacity="0"/></linearGradient>
<linearGradient id="tower" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#1a2238"/><stop offset=".55" stop-color="#26304d"/><stop offset="1" stop-color="#0c1020"/></linearGradient>
<linearGradient id="street1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2a1d1a"/><stop offset="1" stop-color="#0a0707"/></linearGradient>'''
    b = f'<rect width="{W}" height="{H}" fill="url(#sky1)"/>'
    b += ''.join(f'<circle cx="{random.uniform(0,W):.0f}" cy="{random.uniform(0,220):.0f}" r="{random.uniform(.6,1.8):.1f}" fill="#fff" opacity="{random.uniform(.3,.9):.2f}"/>' for _ in range(90))
    b += '<circle cx="1180" cy="110" r="190" fill="url(#moon1)"/><circle cx="1180" cy="110" r="46" fill="#fff4d6"/>'
    for ang in (-28, -8, 16, 34):  # searchlights
        b += f'<polygon points="{760-6},{H} {760+6},{H} {760+700*math.sin(math.radians(ang))+60},{H-720*math.cos(math.radians(ang))} {760+700*math.sin(math.radians(ang))-60},{H-720*math.cos(math.radians(ang))}" fill="url(#beam)" opacity=".55"/>'
    # skyline behind
    x = 0
    while x < W:
        w = random.randint(50, 120); h = random.randint(90, 210)
        b += f'<rect x="{x}" y="{H-h-40}" width="{w}" height="{h+40}" fill="#0d1428"/>'
        for wy in range(H-h-30, H-50, 18):
            for wx in range(x+8, x+w-8, 16):
                if random.random() < .28: b += f'<rect x="{wx}" y="{wy}" width="7" height="9" fill="#f6d27a" opacity="{random.uniform(.35,.85):.2f}"/>'
        x += w + random.randint(0, 10)
    # the Davenport Bank tower (stepped neoclassical tower with arched crown)
    tx, tw, top = 640, 210, 40
    b += f'<rect x="{tx-40}" y="250" width="{tw+80}" height="200" fill="#151c31"/>'
    b += f'<rect x="{tx}" y="{top+40}" width="{tw}" height="{H}" fill="url(#tower)"/>'
    b += f'<path d="M{tx+20} {top+40} L{tx+20} {top+10} Q{tx+tw/2} {top-30} {tx+tw-20} {top+10} L{tx+tw-20} {top+40} Z" fill="#202a45"/>'
    b += f'<rect x="{tx-8}" y="{top+34}" width="{tw+16}" height="10" fill="#33406a"/>'
    for c in range(6):
        cx = tx + 18 + c*34
        for r in range(14):
            lit = random.random() < .55
            b += f'<rect x="{cx}" y="{top+58+r*24}" width="16" height="15" fill="{"#ffd77a" if lit else "#0d1222"}" opacity="{.95 if lit else 1}"/>'
        b += f'<path d="M{cx} {top+52} v-8 a8 8 0 0 1 16 0 v8 z" fill="#ffd77a" opacity=".8"/>'
    b += f'<text x="{tx+tw/2}" y="{top+30}" font-family="Georgia,serif" font-size="15" letter-spacing="3" text-anchor="middle" fill="#e9c97a">DAVENPORT BANK</text>'
    # street
    b += f'<rect x="0" y="360" width="{W}" height="80" fill="url(#street1)"/>'
    b += f'<ellipse cx="800" cy="372" rx="520" ry="16" fill="{GOLD}" opacity=".18"/>'
    # cash in the air
    b += bills(16, (980, 70, 1420, 230), 3, .5, 1.0) + bills(8, (520, 160, 660, 320), 8, .5, .9)
    # the crew: four masked figures, rim-lit
    crew = [(900, 1.22, stand_gun(1)), (1030, 1.36, stand_gun(-1)), (1165, 1.28, STAND), (1290, 1.16, stand_gun(1))]
    for i, (cx, sc, j) in enumerate(crew):
        b += f'<ellipse cx="{cx}" cy="{372+2}" rx="{42*sc}" ry="9" fill="#000" opacity=".55"/>'
        b += at(cx, 372 - 102*sc, fig(j, rim=GOLD, rimdx=-5 if i % 2 else 5, bag=(30, 10) if i == 2 else None), sc)
    svg('heist-vault', b, ex)

# ================= 2. set it up first: three slashed panels
def card2():
    ex = '''<linearGradient id="p1" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#2b0f12"/><stop offset="1" stop-color="#7a1a1f"/></linearGradient>
<linearGradient id="p2" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#1b1405"/><stop offset="1" stop-color="#8a6512"/></linearGradient>
<linearGradient id="p3" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#06141f"/><stop offset="1" stop-color="#14506e"/></linearGradient>
<linearGradient id="hl" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff6d0" stop-opacity=".9"/><stop offset="1" stop-color="#fff6d0" stop-opacity="0"/></linearGradient>
<clipPath id="c1"><polygon points="0,0 560,0 440,440 0,440"/></clipPath>
<clipPath id="c2"><polygon points="580,0 1060,0 940,440 460,440"/></clipPath>
<clipPath id="c3"><polygon points="1080,0 1520,0 1520,440 960,440"/></clipPath>'''
    b = f'<rect width="{W}" height="{H}" fill="#050505"/>'
    # panel 1: the getaway car
    p = f'<rect width="{W}" height="{H}" fill="url(#p1)"/><rect width="{W}" height="{H}" fill="url(#dots)"/>'
    p += '<ellipse cx="270" cy="250" rx="260" ry="150" fill="#ff5a4a" opacity=".28"/><rect x="0" y="330" width="600" height="110" fill="#120607"/>'
    for i in range(9): p += f'<rect x="{-40+i*70}" y="372" width="40" height="6" fill="#f2c14e" opacity=".5" transform="skewX(-30)"/>'
    car = ('<path d="M60 330 L90 292 Q150 262 230 258 L330 256 Q380 258 420 286 L470 296 Q510 304 512 330 L512 342 L60 342 Z" fill="none" stroke="#ff9b6a" stroke-width="8" transform="translate(0 -3)"/>'
           '<path d="M60 330 L90 292 Q150 262 230 258 L330 256 Q380 258 420 286 L470 296 Q510 304 512 330 L512 342 L60 342 Z" fill="#050506"/>'
           '<path d="M168 268 L236 262 L318 262 L360 288 L150 292 Z" fill="#2a3346"/><path d="M246 262 L254 290" stroke="#050506" stroke-width="7"/>'
           '<circle cx="150" cy="342" r="34" fill="#050506"/><circle cx="150" cy="342" r="17" fill="#3c3c44"/><circle cx="420" cy="342" r="34" fill="#050506"/><circle cx="420" cy="342" r="17" fill="#3c3c44"/>'
           '<rect x="490" y="306" width="22" height="9" fill="#fff6d0"/><polygon points="512,302 620,262 620,360 512,320" fill="url(#hl)" opacity=".8"/>'
           '<path d="M62 300 L230 296" stroke="#ff3b3b" stroke-width="2" opacity=".0"/>')
    for i in range(6): p += f'<rect x="{-20-i*30}" y="{282+i*12}" width="{120-i*10}" height="3" fill="#fff" opacity="{.35-i*.05}"/>'
    p += f'<g transform="translate(-10 4)">{car}</g>'
    b += f'<g clip-path="url(#c1)">{p}</g>'
    # panel 2: the vault drill
    p = f'<rect width="{W}" height="{H}" fill="url(#p2)"/><rect width="{W}" height="{H}" fill="url(#dots)"/>'
    p += '<circle cx="770" cy="210" r="170" fill="#f2c14e" opacity=".12"/><circle cx="770" cy="210" r="110" fill="#f2c14e" opacity=".14"/>'
    dr = ('<rect x="-150" y="-46" width="190" height="92" rx="16" fill="#0a0806"/><rect x="-130" y="-30" width="60" height="60" rx="8" fill="#f2c14e"/>'
          '<rect x="-122" y="-22" width="44" height="44" rx="4" fill="#0a0806"/><text x="-100" y="7" font-family="Arial Black,Arial" font-weight="900" font-size="16" fill="#f2c14e" text-anchor="middle">90s</text>'
          '<rect x="40" y="-26" width="70" height="52" fill="#16120c"/><rect x="110" y="-14" width="40" height="28" fill="#2a241a"/>'
          '<path d="M150 -10 L300 -4 L310 0 L300 4 L150 10 Z" fill="#cfd3d8"/>' +
          ''.join(f'<path d="M{165+i*22} -10 l12 20" stroke="#6b7078" stroke-width="4"/>' for i in range(6)) +
          '<rect x="-90" y="46" width="22" height="120" fill="#0a0806"/><rect x="-140" y="160" width="120" height="16" rx="4" fill="#0a0806"/>')
    p += f'<g transform="translate(700 200) rotate(-14)">{dr}</g>'
    random.seed(4)
    for i in range(26):  # sparks off the bit
        a = random.uniform(-80, 60); l = random.uniform(20, 90)
        x0, y0 = 1000, 125
        p += f'<line x1="{x0}" y1="{y0}" x2="{x0+l*math.cos(math.radians(a)):.0f}" y2="{y0+l*math.sin(math.radians(a)):.0f}" stroke="{random.choice(["#fff3b0", "#ffb52e", "#ff7a1a"])}" stroke-width="{random.uniform(1.5,3.5):.1f}" stroke-linecap="round"/>'
    b += f'<g clip-path="url(#c2)">{p}</g>'
    # panel 3: scouting the bank: CCTV camera in a viewfinder
    p = f'<rect width="{W}" height="{H}" fill="url(#p3)"/><rect width="{W}" height="{H}" fill="url(#dots)"/>'
    for gx in range(1000, 1520, 40): p += f'<line x1="{gx}" y1="0" x2="{gx}" y2="440" stroke="#5fd3ff" stroke-width="1" opacity=".12"/>'
    for gy in range(0, 440, 40): p += f'<line x1="960" y1="{gy}" x2="1520" y2="{gy}" stroke="#5fd3ff" stroke-width="1" opacity=".12"/>'
    cam = ('<rect x="-20" y="-120" width="40" height="70" fill="#050a10"/><rect x="-100" y="-60" width="200" height="74" rx="10" fill="#050a10" transform="rotate(14)"/>'
           '<circle cx="-86" cy="-46" r="20" fill="#0d2030" transform="rotate(14)"/><circle cx="-86" cy="-46" r="9" fill="#ff2a2a" transform="rotate(14)"/>'
           '<polygon points="-100,-20 -330,120 -150,170" fill="#ff2a2a" opacity=".13"/>')
    p += f'<g transform="translate(1310 170)">{cam}</g>'
    c = '#bff0ff'
    for (x, y, dx, dy) in ((1140, 70, 1, 1), (1450, 70, -1, 1), (1140, 330, 1, -1), (1450, 330, -1, -1)):
        p += f'<path d="M{x} {y+dy*34} V{y} H{x+dx*34}" fill="none" stroke="{c}" stroke-width="5"/>'
    p += f'<circle cx="1295" cy="200" r="16" fill="none" stroke="{c}" stroke-width="3"/><line x1="1295" y1="168" x2="1295" y2="232" stroke="{c}" stroke-width="2"/><line x1="1263" y1="200" x2="1327" y2="200" stroke="{c}" stroke-width="2"/>'
    p += f'<text x="1150" y="58" font-family="Courier New,monospace" font-weight="700" font-size="20" fill="{c}">REC ● 02:14:07</text>'
    b += f'<g clip-path="url(#c3)">{p}</g>'
    # gold slashes between the panels and step numbers
    for pts in ('560,0 580,0 460,440 440,440', '1060,0 1080,0 960,440 940,440'):
        b += f'<polygon points="{pts}" fill="{GOLD}"/>'
    for x, t in ((70, 'CAR'), (620, 'DRILL'), (1150, 'SCOUT')):
        pass
    svg('heist-setup', b, ex)

# ================= 3. quiet or loud: split down a diagonal
def card3():
    ex = '''<linearGradient id="q" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#03101c"/><stop offset="1" stop-color="#0b3346"/></linearGradient>
<linearGradient id="l" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3a0608"/><stop offset="1" stop-color="#b3121a"/></linearGradient>
<radialGradient id="torch" cx="0" cy=".5" r="1"><stop offset="0" stop-color="#e8fbff" stop-opacity=".55"/><stop offset="1" stop-color="#e8fbff" stop-opacity="0"/></radialGradient>
<radialGradient id="flash" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff8c8"/><stop offset=".3" stop-color="#ffc23a"/><stop offset="1" stop-color="#ff5a00" stop-opacity="0"/></radialGradient>
<radialGradient id="redg" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#ff3030" stop-opacity=".8"/><stop offset="1" stop-color="#ff3030" stop-opacity="0"/></radialGradient>
<radialGradient id="blug" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#2f7bff" stop-opacity=".8"/><stop offset="1" stop-color="#2f7bff" stop-opacity="0"/></radialGradient>
<clipPath id="cq"><polygon points="0,0 820,0 700,440 0,440"/></clipPath>
<clipPath id="cl"><polygon points="840,0 1520,0 1520,440 720,440"/></clipPath>'''
    b = ''
    # QUIET: a dark hall, a guard's torch, a crouched figure slipping past
    p = f'<rect width="{W}" height="{H}" fill="url(#q)"/>'
    for i in range(7): p += f'<rect x="{80+i*110}" y="40" width="70" height="300" fill="#0a2333" opacity=".7"/>'
    p += '<rect x="0" y="340" width="900" height="100" fill="#020a12"/>'
    p += '<polygon points="548,236 250,150 330,380" fill="url(#torch)"/>'
    gj = dict(STAND); gj['elL'] = (-22, -46); gj['haL'] = (-40, -30)
    p += at(600, 340 - 102*1.3, fig(gj, rim='#7fe3ff', rimdx=4, mask=False, cap=True), 1.3)
    p += '<circle cx="548" cy="236" r="7" fill="#e8fbff"/>'
    p += at(130, 340 - 56*1.35, fig(CROUCH, rim='#7fe3ff', rimdx=-4), 1.35)
    # the camera, dead
    p += '<g transform="translate(110 70)"><rect x="0" y="-30" width="14" height="30" fill="#02070c"/><rect x="-10" y="0" width="80" height="30" rx="6" fill="#02070c" transform="rotate(16)"/><circle cx="62" cy="34" r="5" fill="#333"/></g>'
    p += '<text x="120" y="400" font-family="Arial Black,Arial" font-weight="900" font-size="30" letter-spacing="8" fill="#7fe3ff" opacity=".55" transform="translate(330 -340)">QUIET</text>'
    b += f'<g clip-path="url(#cq)">{p}</g>'
    # LOUD: alarm red, police lights, muzzle flashes, glass
    p = f'<rect width="{W}" height="{H}" fill="url(#l)"/><rect width="{W}" height="{H}" fill="url(#dots)"/>'
    p += '<circle cx="1420" cy="60" r="160" fill="url(#blug)"/><circle cx="1240" cy="40" r="170" fill="url(#redg)"/>'
    p += '<rect x="700" y="340" width="900" height="100" fill="#1a0204"/>'
    random.seed(9)
    for i in range(22):  # glass shards
        x, y = random.uniform(900, 1500), random.uniform(250, 420); s = random.uniform(6, 20)
        p += f'<polygon points="{x},{y} {x+s},{y+s*.3} {x+s*.4},{y+s}" fill="#ffd0d0" opacity="{random.uniform(.3,.8):.2f}"/>'
    lj = dict(STAND); lj['elR'] = (30, -62); lj['haR'] = (64, -66); lj['elL'] = (18, -58); lj['haL'] = (50, -64)
    lj['kneeL'] = (-20, 44); lj['footL'] = (-30, 96); lj['kneeR'] = (20, 44); lj['footR'] = (34, 96)
    p += at(1050, 360 - 102*1.4, fig(lj, rim='#ffcf4a', rimdx=-5), 1.4)
    p += '<circle cx="1150" cy="262" r="60" fill="url(#flash)"/>'
    for a in range(0, 360, 45): p += f'<polygon points="1150,262 {1150+70*math.cos(math.radians(a))+5},{262+70*math.sin(math.radians(a))} {1150+70*math.cos(math.radians(a))-5},{262+70*math.sin(math.radians(a))}" fill="#fff2a0" opacity=".8"/>'
    p += at(1330, 360 - 102*1.2, fig(lj, rim='#ffcf4a', rimdx=-4), 1.2)
    p += '<circle cx="1416" cy="283" r="40" fill="url(#flash)"/>'
    for i in range(6): p += f'<line x1="{1170+i*12}" y1="{254+i*3}" x2="{1520}" y2="{180+i*14}" stroke="#ffe27a" stroke-width="2" opacity=".5"/>'
    p += '<text x="1300" y="400" font-family="Arial Black,Arial" font-weight="900" font-size="30" letter-spacing="8" fill="#ffe0e0" opacity=".6" transform="translate(-430 -340)">LOUD</text>'
    b += f'<g clip-path="url(#cl)">{p}</g>'
    b += f'<polygon points="820,0 840,0 720,440 700,440" fill="{GOLD}"/>'
    svg('heist-quiet', b, ex)

# ================= 4. bag it and run: the open vault
def card4():
    ex = '''<radialGradient id="vglow" cx="50%" cy="50%" r="50%"><stop offset="0" stop-color="#fff4c2"/><stop offset=".35" stop-color="#ffc94a"/><stop offset="1" stop-color="#ff9a1a" stop-opacity="0"/></radialGradient>
<linearGradient id="room4" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#14110c"/><stop offset="1" stop-color="#050403"/></linearGradient>
<radialGradient id="steel" cx="40%" cy="35%" r="70%"><stop offset="0" stop-color="#b9bec6"/><stop offset=".6" stop-color="#6c727c"/><stop offset="1" stop-color="#2c3038"/></radialGradient>
<linearGradient id="rays" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#ffd76a" stop-opacity=".45"/><stop offset="1" stop-color="#ffd76a" stop-opacity="0"/></linearGradient>'''
    b = f'<rect width="{W}" height="{H}" fill="url(#room4)"/>'
    b += '<rect x="0" y="0" width="1520" height="440" fill="url(#dots)" opacity=".5"/>'
    vx, vy = 1080, 200
    b += f'<circle cx="{vx}" cy="{vy}" r="330" fill="url(#vglow)" opacity=".55"/>'
    for a in range(150, 215, 9):  # light rays pouring left
        r = math.radians(a)
        b += f'<polygon points="{vx},{vy-30} {vx},{vy+30} {vx+1300*math.cos(r)},{vy+1300*math.sin(r)+90} {vx+1300*math.cos(r)},{vy+1300*math.sin(r)-90}" fill="url(#rays)" opacity=".35" transform="rotate(0)"/>'
    # frame + opening
    b += f'<circle cx="{vx}" cy="{vy}" r="190" fill="#24272e"/><circle cx="{vx}" cy="{vy}" r="170" fill="#0f1014"/><circle cx="{vx}" cy="{vy}" r="160" fill="url(#vglow)"/>'
    # cash stacks inside the opening
    for i, (x, y, r) in enumerate(((1000, 300, 6), (1080, 300, 6), (1040, 245, 5), (1150, 300, 5), (1115, 250, 4))):
        b += cash_stack(x - 35, y, 70, r)
    # the swung-open door, seen at an angle (ellipse)
    d = f'<ellipse cx="0" cy="0" rx="70" ry="185" fill="url(#steel)"/><ellipse cx="6" cy="0" rx="52" ry="150" fill="none" stroke="#3a3f48" stroke-width="6"/>'
    for a in range(0, 360, 30):
        r = math.radians(a); d += f'<line x1="6" y1="0" x2="{6+44*math.cos(r):.1f}" y2="{140*math.sin(r):.1f}" stroke="#4a505a" stroke-width="7" stroke-linecap="round"/>'
    d += '<ellipse cx="6" cy="0" rx="16" ry="40" fill="#2a2e36"/>'
    for a in range(0, 360, 40):
        r = math.radians(a); d += f'<ellipse cx="{-58*math.cos(r)+0:.1f}" cy="{172*math.sin(r):.1f}" rx="6" ry="10" fill="#d8dce2"/>'
    b += f'<g transform="translate({vx+250} {vy+10})">{d}</g>'
    b += f'<rect x="{vx+180}" y="{vy-40}" width="30" height="80" fill="#3a3f48"/>'
    # floor and trolleys
    b += '<rect x="0" y="352" width="1520" height="88" fill="#0b0907"/>'
    for tx in (560, 1380):
        b += f'<rect x="{tx}" y="300" width="120" height="8" fill="#9aa0a8"/><rect x="{tx+4}" y="308" width="6" height="44" fill="#6b7078"/><rect x="{tx+110}" y="308" width="6" height="44" fill="#6b7078"/>'
        b += cash_stack(tx + 8, 290, 50, 4) + cash_stack(tx + 62, 290, 50, 3)
    # the runner with a duffel full of cash, rim-lit by the vault
    rj = dict(RUN); rj['elL'] = (-10, -50); rj['haL'] = (-26, -28)
    sc = 1.42
    b += f'<ellipse cx="830" cy="360" rx="64" ry="10" fill="#000" opacity=".6"/>'
    b += at(830, 360 - 98*sc, fig(rj, rim=GOLD, rimdx=6, bag=(-44, -16)), sc)
    for i in range(7): b += f'<rect x="{560-i*40}" y="{170+i*24}" width="{200-i*18}" height="4" fill="{GOLD}" opacity="{.5-i*.06}"/>'
    b += bills(24, (650, 60, 1000, 330), 12, .5, 1.1)
    svg('heist-run', b, ex)

# ================= 5. Instasnap
def card5():
    ex = '''<linearGradient id="ig" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#3b0c5c"/><stop offset=".5" stop-color="#c2185b"/><stop offset="1" stop-color="#ff8a2a"/></linearGradient>
<linearGradient id="dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a4a"/><stop offset=".55" stop-color="#ff5f6d"/><stop offset="1" stop-color="#5b1a6e"/></linearGradient>
<linearGradient id="igl" x1="0" y1="1" x2="1" y2="0"><stop offset="0" stop-color="#feda75"/><stop offset=".35" stop-color="#fa7e1e"/><stop offset=".65" stop-color="#d62976"/><stop offset="1" stop-color="#962fbf"/></linearGradient>
<clipPath id="scr"><rect x="-120" y="-230" width="240" height="460" rx="26"/></clipPath>'''
    b = f'<rect width="{W}" height="{H}" fill="url(#ig)"/><rect width="{W}" height="{H}" fill="url(#dots)" opacity=".6"/>'
    random.seed(5)
    x = 0
    while x < W:  # skyline
        w = random.randint(40, 110); h = random.randint(60, 170)
        b += f'<rect x="{x}" y="{H-h}" width="{w}" height="{h}" fill="#2a0838" opacity=".8"/>'
        x += w
    # I-74 bridge arches across the skyline
    b += '<path d="M0 330 Q190 200 380 330 Q570 200 760 330" fill="none" stroke="#2a0838" stroke-width="10" opacity=".8"/><rect x="0" y="328" width="800" height="10" fill="#2a0838" opacity=".8"/>'
    # the phone, tilted, showing a selfie
    scr = '<rect x="-120" y="-230" width="240" height="460" fill="url(#dusk)"/>'
    scr += '<circle cx="40" cy="-60" r="44" fill="#fff1c8" opacity=".9"/>'
    scr += '<path d="M-120 120 Q-60 60 0 120 Q60 60 120 120 L120 230 L-120 230 Z" fill="#5b1a6e"/>'
    sj = dict(STAND); sj['elR'] = (30, -70); sj['haR'] = (52, -110); sj['elL'] = (-22, -40); sj['haL'] = (-14, -60)
    scr += at(-10, 130, fig(sj, fill='#1a0b22', rim='#ffd0a0', rimdx=4, mask=False), 1.25)
    scr += '<rect x="-120" y="-230" width="240" height="50" fill="#000" opacity=".35"/><circle cx="-92" cy="-205" r="13" fill="url(#igl)"/><rect x="-72" y="-210" width="70" height="9" rx="4" fill="#fff" opacity=".9"/>'
    scr += '<path d="M-96 190 c-8 -10 -22 -2 -14 10 l14 14 l14 -14 c8 -12 -6 -20 -14 -10z" fill="#ff3b6b"/><text x="-72" y="205" font-family="Arial" font-weight="700" font-size="16" fill="#fff">1,204</text>'
    ph = f'<rect x="-132" y="-244" width="264" height="488" rx="36" fill="#0b0b10"/><g clip-path="url(#scr)">{scr}</g><rect x="-34" y="-236" width="68" height="14" rx="7" fill="#0b0b10"/>'
    b += f'<g transform="translate(1110 250) rotate(-10)">{ph}</g>'
    # hearts, likes and comments floating up
    def heart(x, y, s, o=1):
        return f'<path transform="translate({x} {y}) scale({s})" d="M0 -6 c-8 -14 -30 -6 -22 12 l22 22 l22 -22 c8 -18 -14 -26 -22 -12z" fill="#ff3b6b" opacity="{o}"/>'
    for (x, y, s, o) in ((880, 120, 1.6, .95), (930, 260, 1.0, .8), (1330, 90, 1.3, .9), (1400, 300, .9, .7), (820, 330, .8, .6), (1260, 40, .7, .6), (1450, 190, 1.1, .85)):
        b += heart(x, y, s, o)
    def chip(x, y, t, w):
        return (f'<g transform="translate({x} {y})"><rect x="0" y="0" width="{w}" height="40" rx="20" fill="#fff"/>'
                f'<path transform="translate(22 20) scale(.55)" d="M0 -6 c-8 -14 -30 -6 -22 12 l22 22 l22 -22 c8 -18 -14 -26 -22 -12z" fill="#ff3b6b"/>'
                f'<text x="42" y="26" font-family="Arial" font-weight="700" font-size="17" fill="#222">{t}</text></g>')
    b += chip(1260, 150, '+1 follower', 160) + chip(860, 190, 'Great shot!', 150)
    # the camera glyph
    b += '<g transform="translate(660 120) rotate(-8)" opacity=".92"><path d="M-46 -24 h22 l10 -16 h28 l10 16 h22 a8 8 0 0 1 8 8 v50 a8 8 0 0 1 -8 8 h-92 a8 8 0 0 1 -8 -8 v-50 a8 8 0 0 1 8 -8z" fill="#fff"/><circle cy="8" r="21" fill="#c2185b"/><circle cy="8" r="12" fill="#fff" opacity=".85"/><rect x="28" y="-16" width="10" height="6" rx="2" fill="#ff8a2a"/></g>'
    svg('instasnap', b, ex)

for f in (card1, card2, card3, card4, card5): f()
print('ok')
