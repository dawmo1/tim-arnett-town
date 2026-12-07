# The buildings of the "South side and I-80" district (read by south.py; colours and extras come from there).
# k: OSM way id (or (x, z) of a Microsoft footprint's centre); t: shop / strip / office / school / apts / hotel / metal /
# metalflat; h: wall height (m); rt: flat / gable / hip / mansard; front: N/S/E/W (default: the wall facing the nearest
# street); sign / units: the real name (national chains under the game's parody names, src/city/names.js).
# Addresses and sources for each: docs/geneseo-south.md.
W_ = lin
GROUPS = {}

# ---------------------------------------------------------------- Oakwood Ave at US 6 (the north end of the strip)
GROUPS['south-oakwood-n'] = {'anchor': (35260.0, 9280.0), 'views': ((60, 25), (240, 30)), 'b': [
    # Arcadia Family Fun Center, 925 S Oakwood Ave: arcade, bowling and party hall in a big low block
    {'k': 706917239, 't': 'shop', 'h': 6.5, 'wall': W_('#cfc4ad'), 'trim': W_('#7a2f2a'), 'band': W_('#7a2f2a'), 'front': 'E',
     'sign': 'ARCADIA FAMILY FUN CENTER', 'sc': W_('#ffd23a'), 'glass': 0.3, 'roof': W_('#7d7f80')},
    # Lohman's Insurance (next door, small side-hipped office)
    {'k': 706917237, 't': 'office', 'h': 3.2, 'rt': 'hip', 'rise': 2.2, 'wall': W_('#d9d2c2'), 'roof': W_('#5b5b5d'),
     'front': 'E', 'sign': "LOHMAN'S INSURANCE", 'ss': 0.4, 'porch': False, 'sh': 2.5, 'sc': W_('#1f3c6e')},
    # Walgreens, 1009 S Oakwood Ave (parody Walgrove): tan brick box, corner entrance, red script sign
    {'k': 706914601, 't': 'shop', 'h': 6.8, 'wall': W_('#c9a988'), 'trim': W_('#8d6a50'), 'sign': 'Walgrove', 'sc': W_('#d4202a'),
     'front': 'E', 'glass': 0.35, 'gpos': 1.0, 'ss': 1.6, 'extra': [pole_sign('Walgrove', 0.8, W_('#d4202a'), W_('#f4f1ea'), (35290, 9232))]},
    # McDonald's, 1022 S Oakwood Ave (parody McDuffy's): modern brown block with the yellow sign
    {'k': 706912943, 't': 'shop', 'h': 4.6, 'wall': W_('#6f6259'), 'trim': W_('#4a403a'), 'band': W_('#5b4f48'), 'sign': "McDUFFY'S",
     'sc': W_('#ffc72c'), 'glass': 0.6, 'roof': W_('#8c8a85'),
     'extra': [pole_sign("McDUFFY'S", 0.9, W_('#ffc72c'), W_('#c8102e'), (35322, 9262), hgt=9)]},
    # Dairy Queen Grill & Chill, 1023 S Oakwood Ave (parody Dairy Duchess)
    {'k': 1521201669, 't': 'shop', 'h': 4.2, 'wall': W_('#ece8df'), 'trim': W_('#c8102e'), 'band': W_('#c8102e'),
     'sign': 'DAIRY DUCHESS', 'sc': W_('#ffffff'), 'glass': 0.55, 'front': 'E', 'roof': W_('#a7a7a2')},
    # Scooter's Coffee, 1000 S Oakwood Ave: drive-thru kiosk (parody Scootin' Coffee)
    {'k': 1526304986, 't': 'shop', 'h': 3.6, 'wall': W_('#2f3a6b'), 'trim': W_('#c22033'), 'band': W_('#c22033'),
     'sign': "SCOOTIN'", 'sc': W_('#ffffff'), 'glass': 0.5, 'junk': False},
    # Blackhawk Bank & Trust, 225 US 6: brick bank under a big brown hipped roof, drive-thru on the east
    {'k': 1508748151, 't': 'office', 'h': 4.2, 'rt': 'mansard', 'md': 4.5, 'rise': 3.0, 'eave': 0.8, 'wall': W_('#9a5a44'),
     'roof': W_('#5e4434'), 'sign': 'BLACKHAWK BANK & TRUST', 'sc': W_('#f3efe4'), 'porchc': W_('#e9e4d6'), 'front': 'S'},
    # the strip on the State St side of the lot, 1037-1045 S State St: Dollar General, a vacant unit, Miller Farm & Business,
    # Wisdom Financial Service, Fitness Premier (each its own outline, facing east onto the parking lot)
    {'k': 706909952, 't': 'shop', 'h': 5.0, 'wall': W_('#e3ddd0'), 'trim': W_('#ffd400'), 'band': W_('#ffd400'), 'front': 'E',
     'sign': 'DOLLAR GENERIC', 'sc': W_('#111111'), 'glass': 0.4},
    {'k': 706909951, 't': 'shop', 'h': 5.0, 'wall': W_('#e3ddd0'), 'trim': W_('#a49c8c'), 'front': 'E', 'glass': 0.4},
    {'k': 706909950, 't': 'shop', 'h': 5.0, 'wall': W_('#e3ddd0'), 'trim': W_('#a49c8c'), 'front': 'E', 'glass': 0.4,
     'sign': 'MILLER FARM & BUSINESS', 'sc': W_('#2b5f2d')},
    {'k': 706909949, 't': 'shop', 'h': 5.0, 'wall': W_('#e3ddd0'), 'trim': W_('#a49c8c'), 'front': 'E', 'glass': 0.4,
     'sign': 'WISDOM FINANCIAL', 'sc': W_('#1e3a6d')},
    {'k': 706909948, 't': 'shop', 'h': 5.0, 'wall': W_('#e3ddd0'), 'trim': W_('#a49c8c'), 'front': 'E', 'glass': 0.4,
     'sign': 'FITNESS PREMIER', 'sc': W_('#c0272d')},
    # Pizza Hut, 1049 S Oakwood Ave (parody Pizza Hutch): the classic red hat roof
    {'k': 706902793, 't': 'shop', 'h': 3.2, 'rt': 'mansard', 'md': 3.2, 'rise': 2.6, 'eave': 0.6, 'wall': W_('#7b4a39'),
     'roof': W_('#b5302a'), 'sign': None, 'glass': 0.45,
     'extra': [pole_sign('PIZZA HUTCH', 0.7, W_('#ffffff'), W_('#c8102e'), (35232, 9428))]},
    # Moose Lodge (Geneseo Moose Family Center), off S State St
    {'k': 706919309, 't': 'shop', 'h': 5.0, 'wall': W_('#d8d4c8'), 'trim': W_('#5d4b8c'), 'band': W_('#5d4b8c'), 'sign': 'MOOSE LODGE',
     'sc': W_('#f2d34b'), 'glass': 0.25},
]}


def M(k, wall='#d9dbd8', roof='#8f9396', h=6.0, **kw):
    """a plain metal (pole-barn / steel) building: low gable (mansard look on odd outlines), overhead doors on its front"""
    s = {'k': k, 't': 'metal', 'h': h, 'wall': W_(wall), 'roof': W_(roof), 'rise': 1.3, 'md': 1.6, 'eave': 0.3,
         'wainscot': W_('#6d7174')}
    s.update(kw)
    return s


def T(k, n, wall='#e3ddd0', sc='#ffffff', sb=None, **kw):
    """a unit in a strip / a small flat-roofed shop"""
    s = {'k': k, 't': 'shop', 'h': 5.0, 'wall': W_(wall), 'trim': W_('#8a8478'), 'sign': n, 'sc': W_(sc), 'glass': 0.55}
    if sb:
        s['sb'] = W_(sb)
    s.update(kw)
    return s


# ---------------------------------------------------------------- US 6 East: the shops by Congress St, and Fareway
GROUPS['south-us6'] = {'anchor': (35700.0, 9270.0), 'b': [
    # Homecity Express (BP), 365 US 6 East: store and pump canopy (parody B&P Gas)
    T(1515134983, 'HOMECITY EXPRESS', wall='#efe9dc', sc='#0a7a3c', band=W_('#0a7a3c'), trim=W_('#0a7a3c'), h=4.6),
    {'k': 1515134982, 't': 'shop', 'h': 0.01, 'bare': True, 'rt': 'flat', 'par': 0, 'junk': False, 'wall': W_('#0a7a3c'), 'sign': None,
     'label': 'Homecity Express canopy', 'sidewin': False,
     'extra': [canopy(W_('#0f8a3f'), W_('#ffd200'), text='B&P GAS', tc=W_('#ffffff'))]},
    # the car wash beside it (unnamed in the data: no sign)
    T(706924125, None, wall='#f1f1ec', h=4.4, trim=W_('#2f6cb0'), band=W_('#2f6cb0'), label='car wash'),
    # Central Bank Illinois, 425 US 6 East: brick branch under a green-grey roof, drive-thru lanes on the west
    {'k': 1549737217, 't': 'office', 'h': 3.8, 'rt': 'mansard', 'md': 4.0, 'rise': 2.8, 'eave': 0.7, 'wall': W_('#b07a5c'),
     'roof': W_('#5d6d66'), 'sign': 'CENTRAL BANK ILLINOIS', 'sc': W_('#f2efe6'), 'porchc': W_('#2c4a3e')},
    # Nash Bean Ford & Brown, LLP, 445 US 6 East (law office, brown hipped roof)
    {'k': 706934582, 't': 'office', 'h': 3.4, 'rt': 'mansard', 'md': 3.5, 'rise': 2.4, 'wall': W_('#cdbfa6'),
     'roof': W_('#5a4a3c'), 'sign': 'NASH BEAN FORD & BROWN', 'sc': W_('#2c2c2c'), 'ss': 0.3, 'porchc': W_('#ece6d8')},
    # the strip on Congress St: Goodwill, Dollar Tree, an unnamed unit and NAPA Auto Parts, all facing south over the lot
    T(706935292, 'GOODWELL', wall='#d8d2c4', sc='#ffffff', band=W_('#1f5aa8'), trim=W_('#1f5aa8'), h=6.5, front='S', glass=0.35),
    T(1494761985, 'DOLLAR SHRUB', wall='#cfcabd', sc='#2e8b3a', h=6.2, front='S', glass=0.5),
    T(1494761986, None, wall='#b9a78e', h=5.4, front='S', label='unit (unnamed)'),
    T(706935293, 'NAPPA AUTO PARTS', wall='#b39d82', sc='#ffd200', band=W_('#123a8c'), trim=W_('#123a8c'), h=5.4, front='S'),
    # O'Reilly Auto Parts (parody O'Really Auto)
    T(958769289, "O'REALLY AUTO", wall='#efede6', sc='#ffffff', band=W_('#00804a'), trim=W_('#00804a'), h=5.4, front='W', glass=0.45),
    # Geneseo Family Dental, 1090 S Congress St
    {'k': 706935844, 't': 'office', 'h': 3.4, 'rt': 'mansard', 'md': 3.0, 'rise': 2.0, 'wall': W_('#d7cdb8'), 'roof': W_('#62666a'),
     'sign': 'GENESEO FAMILY DENTAL', 'sc': W_('#1c4f7a'), 'ss': 0.3, 'porchc': W_('#efeadf')},
    # Fareway, 540 Pritchard Dr (parody Fairaway): the grocery store, red band, entrance on the lot side
    T(706945692, 'FAIRAWAY', wall='#d9cdb5', sc='#ffffff', band=W_('#c8202f'), trim=W_('#c8202f'), h=7.0, glass=0.3, ss=1.6, front='W'),
]}

# ---------------------------------------------------------------- Oakwood Ave south: the two strips, Culver's, Best Western, Hy-Vee
GROUPS['south-oakwood-s'] = {'anchor': (34950.0, 9800.0), 'b': [
    # the 1225 S Oakwood strip (dark roof, glass fronts on the Oakwood side), north-east to south-west
    T(706900699, 'ROCK VALLEY', wall='#c9b79a', sc='#1d3b6a', h=4.6),
    T(706900698, 'CJ NAILS', wall='#c9b79a', sc='#b0246b', h=4.6),
    T(706900697, None, wall='#c9b79a', h=4.6, label='unit (unnamed)'),
    T(706900696, 'NEW CHINA', wall='#c9b79a', sc='#c0272d', h=4.6),
    T(706900695, 'LOMMELL CHIROPRACTIC', wall='#c9b79a', sc='#1d3b6a', h=4.6),
    T(1494754321, None, wall='#c9b79a', h=4.6, label='unit (unnamed)'),
    T(1494754320, 'CAFFEINE & CARBS', wall='#c9b79a', sc='#5a3825', h=4.6),
    T(1494754319, 'U.S. CELLPHONE', wall='#c9b79a', sc='#1a4ea1', h=4.6),
    T(1494754318, 'ORA ORTHOPEDICS', wall='#c9b79a', sc='#0b5e8e', h=4.6),
    T(706900694, 'HABANEROS', wall='#d39a5b', sc='#7a1f12', h=5.2, awning=W_('#2f7a3a')),
    # Culver's, 1275 S Oakwood Ave (parody Culvert's): the blue roof
    {'k': 706895244, 't': 'shop', 'h': 3.6, 'rt': 'mansard', 'md': 2.6, 'rise': 1.8, 'mwall': 0.6, 'wall': W_('#d8cfbf'),
     'roof': W_('#1f4f9a'), 'sign': None, 'glass': 0.6,
     'extra': [pole_sign("CULVERT'S", 0.8, W_('#ffffff'), W_('#1f4f9a'), (34950, 9790))]},
    # the 1325 S Oakwood strip: Sweet Peas Bar & Grill, Uptown Vapors, Edward Jones, Verizon, Subway
    T(706895240, 'SWEET PEAS BAR & GRILL', wall='#bfae92', sc='#2c6b2f', h=5.0, front='NE'),
    T(706895239, 'UPTOWN VAPORS', wall='#bfae92', sc='#4a2a6b', h=5.0, front='NE'),
    T(706895238, 'EDWARD JONES', wall='#bfae92', sc='#2a5d3b', h=5.0, front='NE'),
    T(706895237, 'VERIZONE', wall='#bfae92', sc='#cd040b', h=5.0, front='NE'),
    T(706895236, 'SUBWAVE', wall='#bfae92', sc='#ffc20e', band=W_('#008938'), trim=W_('#008938'), h=5.0, front='NE'),
    # Best Western, 1375 S Oakwood Ave (parody Best Westward): two-storey motel under a brown hipped roof
    {'k': 706885251, 't': 'hotel', 'h': 6.4, 'nfl': 2, 'rt': 'mansard', 'md': 5.0, 'rise': 3.2, 'eave': 0.7, 'wall': W_('#d9c9a8'),
     'roof': W_('#5a3f30'), 'sign': 'BEST WESTWARD', 'sc': W_('#ffd200'), 'porchc': W_('#1c3f7a'), 'bay': 3.8},
    # Hy-Vee, 2181 S Oakwood Ave (parody Hi-Vue): the grocery store (the old Save A Lot, expanded)
    T(706875960, 'HI-VUE', wall='#e4ddd0', sc='#e2231a', h=6.5, glass=0.35, ss=1.7, front='E'),
    # the long open-sided truck shed west of Hy-Vee (unnamed)
    M((34833.0, 9979.4), h=6.5, label='truck shed (unnamed)'),
]}

# ---------------------------------------------------------------- I-80 exit 19: Bestor Dr, the gas stations, Walmart, south of I-80
GROUPS['south-bestor'] = {'anchor': (35060.0, 10060.0), 'b': [
    # BP (Beck's), 2433 S Oakwood Ave: brick store, car canopy and the truck-diesel canopy (parody B&P Gas)
    {'k': 1510425786, 't': 'shop', 'h': 4.8, 'wall': W_('#8c5442'), 'trim': W_('#0f8a3f'), 'band': W_('#0f8a3f'), 'sign': "BECK'S",
     'sc': W_('#ffffff'), 'glass': 0.45},
    {'k': 1510425784, 't': 'shop', 'h': 0.01, 'bare': True, 'rt': 'flat', 'par': 0, 'junk': False, 'sign': None, 'label': "Beck's canopy",
     'sidewin': False, 'wall': W_('#0f8a3f'), 'extra': [canopy(W_('#0f8a3f'), W_('#ffd200'), text='B&P GAS')]},
    {'k': 1510425785, 't': 'shop', 'h': 0.01, 'bare': True, 'rt': 'flat', 'par': 0, 'junk': False, 'sign': None, 'label': "Beck's diesel canopy",
     'sidewin': False, 'wall': W_('#0f8a3f'), 'extra': [canopy(W_('#0f8a3f'), W_('#ffd200'), h=5.6, text='DIESEL')]},
    # Casey's, 100 E Bestor Dr (parody Cassie's): store and canopy, red and yellow
    {'k': 1510424139, 't': 'shop', 'h': 4.6, 'wall': W_('#ece7dc'), 'trim': W_('#c8102e'), 'band': W_('#c8102e'), 'sign': "CASSIE'S",
     'sc': W_('#ffd100'), 'glass': 0.5},
    {'k': 1510424138, 't': 'shop', 'h': 0.01, 'bare': True, 'rt': 'flat', 'par': 0, 'junk': False, 'sign': None, 'label': "Casey's canopy",
     'sidewin': False, 'wall': W_('#c8102e'), 'extra': [canopy(W_('#c8102e'), W_('#ffd100'), text="CASSIE'S", tc=W_('#ffd100'))]},
    # Walmart, 125 E Bestor Dr (parody ValuMart): grey-blue block, the entrance bump-outs
    {'k': 342875335, 't': 'shop', 'h': 8.0, 'wall': W_('#a9adb0'), 'trim': W_('#2a5ea8'), 'band': W_('#2a5ea8'), 'sign': 'ValuMart',
     'sc': W_('#ffffff'), 'glass': 0.2, 'ss': 2.4, 'front': 'W', 'roof': W_('#cfd0cc'), 'sfh': 4.0},
    # the two buildings north of the gas stations (unnamed in the data)
    T(342875351, None, wall='#d0c8b8', h=4.8, label='store (unnamed)'),
    T(342875353, None, wall='#ece8de', h=4.6, trim=W_('#a8322c'), label='store (unnamed)'),
    # south of I-80: the old station with its canopy, and Los Ranchitos of Geneseo
    T(342875341, None, wall='#d9cfbd', h=4.0, rt='mansard', md=2.4, rise=1.6, roof=W_('#a3392d'), label='old station (unnamed)'),
    {'k': 342875348, 't': 'shop', 'h': 0.01, 'bare': True, 'rt': 'flat', 'par': 0, 'junk': False, 'sign': None, 'label': 'old canopy',
     'sidewin': False, 'wall': W_('#a3392d'), 'extra': [canopy(W_('#a3392d'), W_('#e9e4d8'), h=4.6, pumps=False)]},
    {'k': 342875338, 't': 'shop', 'h': 3.4, 'rt': 'hip', 'rise': 2.0, 'wall': W_('#d9b98a'), 'roof': W_('#8b3a2c'),
     'sign': 'LOS RANCHITOS', 'sc': W_('#2f6b2a'), 'glass': 0.4, 'par': 0},
]}

# ---------------------------------------------------------------- S Chicago St: Liberty Village, the shops, Turpin, Farm & Fleet
GROUPS['south-chicago'] = {'anchor': (36230.0, 9200.0), 'b': [
    # Liberty Village of Geneseo, 920 S Chicago St (senior living): long two-storey wings, brown hipped roofs
    {'k': 'r20600517', 't': 'apts', 'h': 6.2, 'nfl': 2, 'rt': 'mansard', 'md': 5.5, 'rise': 3.0, 'eave': 0.6, 'wall': W_('#d8ccb4'),
     'roof': W_('#5a4a3e'), 'wframe': W_('#f2eee6'), 'bay': 3.6, 'label': 'Liberty Village'},
    {'k': 1508655457, 't': 'office', 'h': 3.6, 'rt': 'mansard', 'md': 4.0, 'rise': 2.4, 'wall': W_('#d8ccb4'), 'roof': W_('#5c5d5f'),
     'sign': 'LIBERTY VILLAGE', 'sc': W_('#24466e'), 'ss': 0.4, 'porchc': W_('#efeadf')},
    {'k': 1508655456, 't': 'apts', 'h': 3.2, 'rt': 'mansard', 'md': 4.0, 'rise': 2.2, 'wall': W_('#d8ccb4'), 'roof': W_('#5c5d5f'),
     'label': 'Liberty Village wing'},
    # the apartment block north of it (grey roofs)
    {'k': 1505316204, 't': 'apts', 'h': 6.0, 'nfl': 2, 'rt': 'mansard', 'md': 5.0, 'rise': 3.0, 'wall': W_('#cfc8b6'),
     'roof': W_('#5e6064'), 'wframe': W_('#f0ede5'), 'label': 'apartments'},
    # Chicago Street Decorating Center (and its back warehouse)
    T(707180832, 'CHICAGO STREET DECORATING CENTER', wall='#d6cdbd', sc='#7a2430', h=5.0, rt='gable', rise=1.4, par=0, glass=0.4),
    M(707180835, h=5.2, label='warehouse'),
    # the coin laundry and car wash on the corner (OSM: laundry / car_wash, no names)
    T(707182211, 'LAUNDROMAT', wall='#e8e4da', sc='#1d4f8a', h=3.6),
    M(707182212, wall='#e8e8e2', h=4.2, label='car wash', doors=1),
    # the steel buildings behind (unnamed)
    M(707180839, h=7.0), M(707180840, h=5.6), M(707180841, h=5.6), M((36267.8, 9085.3), h=3.2, label='garage row'),
    # Jo-Carroll Energy (office), Turpin Motors (car dealer: showroom and service)
    {'k': 707175116, 't': 'office', 'h': 4.2, 'rt': 'flat', 'wall': W_('#c7b8a0'), 'sign': 'JO-CARROLL ENERGY', 'sc': W_('#1f5b2e'),
     'ss': 0.36, 'porchc': W_('#e6e1d4')},
    T(707173038, 'TURPIN MOTORS', wall='#e9e9e6', sc='#ffffff', sb='#1b1b1b', h=6.0, glass=0.6, band=W_('#2a2a2a'), trim=W_('#2a2a2a')),
    M(707173037, wall='#e9e9e6', h=5.8, label='Turpin Motors service', sign='TURPIN SERVICE', sc=W_('#1b1b1b')),
    # Blain's Farm & Fleet (regional chain, parody Blane's Farm & Field): the big store at Chicago St and US 6
    {'k': 706949226, 't': 'shop', 'h': 7.5, 'wall': W_('#d9d4c8'), 'trim': W_('#c8102e'), 'band': W_('#c8102e'),
     'sign': "BLANE'S FARM & FIELD", 'sc': W_('#ffffff'), 'glass': 0.2, 'ss': 2.0, 'front': 'W', 'roof': W_('#d0d0cc'), 'sfh': 4.0},
    M(706954469, wall='#e7e6e0', h=6.5, label='warehouse east of Farm & Fleet'),
    # Farmers National Bank, US 6 at Chicago St
    {'k': 1549737223, 't': 'office', 'h': 4.0, 'rt': 'mansard', 'md': 3.5, 'rise': 2.4, 'wall': W_('#9b5c44'), 'roof': W_('#4f5254'),
     'sign': 'FARMERS NATIONAL BANK', 'sc': W_('#f3efe4'), 'porchc': W_('#e9e4d6')},
]}

# ---------------------------------------------------------------- S Chicago St north: Geneseo Township, the city garage, the steel buildings
GROUPS['south-chicago-n'] = {'anchor': (36230.0, 8830.0), 'b': [
    {'k': 707188427, 't': 'metalflat', 'h': 5.5, 'wall': W_('#efefea'), 'roof': W_('#bdbdb8'), 'sign': 'GENESEO TOWNSHIP',
     'sc': W_('#1f3c6e'), 'doors': 2},
    M(707188429, h=6.5, sign='CITY OF GENESEO PUBLIC SERVICES', sc=W_('#1f3c6e'), label='Public Services garage'),
    M(707186356, h=5.8), M(707186358, h=5.0), M(707186622, h=5.0), M(707186623, h=5.0), M(707186624, h=5.4),
    M(707186625, h=5.4), M(707186626, h=4.6), M(707186360, h=4.6), M(707186362, h=4.4), M(1168297108, h=4.2),
]}

# ---------------------------------------------------------------- US 6 east of town: Heritage Tractor, the vet, Compeer
GROUPS['south-us6-east'] = {'anchor': (36700.0, 9600.0), 'b': [
    # Heritage Tractor (John Deere dealer, was Prairie State Tractor), 939 US 6 East
    {'k': 1503533075, 't': 'shop', 'h': 7.0, 'wall': W_('#e3e1da'), 'trim': W_('#367c2b'), 'band': W_('#367c2b'),
     'sign': 'HERITAGE TRACTOR', 'sc': W_('#ffde00'), 'glass': 0.35, 'front': 'S', 'roof': W_('#6e7275')},
    M(1503533076, wall='#7c8280', roof='#6a6e70', h=7.5, label='Heritage Tractor shop'),
    M(1503165183, wall='#f0f0ec', h=6.0, label='963 US 6'),
    M((36547.8, 9503.2), wall='#f0f0ec', h=5.5),
    {'k': 1503165181, 't': 'office', 'h': 3.6, 'rt': 'gable', 'rise': 2.0, 'wall': W_('#efeee8'), 'roof': W_('#6a6e70'),
     'sign': 'GENESEO VETERINARY SERVICE', 'sc': W_('#2a4f7a'), 'ss': 0.3, 'porchc': W_('#e9e4d6')},
    {'k': 1540895589, 't': 'office', 'h': 4.0, 'rt': 'mansard', 'md': 3.0, 'rise': 2.0, 'wall': W_('#b8a68c'), 'roof': W_('#4c5257'),
     'sign': 'COMPEER FINANCIAL', 'sc': W_('#ffffff'), 'porchc': W_('#2c5a35')},
]}

# ---------------------------------------------------------------- the schools and the south side's other big buildings
GROUPS['south-southwest'] = {'anchor': (34847.0, 8748.0), 'b': [
    # Southwest Elementary School, 715 S Center St (Geneseo CUSD 228): one-storey brown brick
    {'k': 707232535, 't': 'school', 'h': 4.6, 'wall': W_('#8a5a42'), 'trim': W_('#cfc6b4'), 'roof': W_('#6b6d6f'),
     'sign': 'SOUTHWEST ELEMENTARY', 'sc': W_('#f3eee2'), 'porchc': W_('#2c4a7a'), 'bay': 4.0, 'ss': 0.34, 'front': 'E'},
]}
GROUPS['south-millikin'] = {'anchor': (35871.0, 9101.0), 'b': [
    # Millikin Elementary School, 920 S Congress St
    {'k': 1168297106, 't': 'school', 'h': 4.8, 'wall': W_('#a0694e'), 'trim': W_('#d8cfbd'), 'roof': W_('#4e5154'),
     'sign': 'MILLIKIN ELEMENTARY', 'sc': W_('#f3eee2'), 'porchc': W_('#7a1f2a'), 'bay': 4.0, 'front': 'W', 'ss': 0.34},
]}
GROUPS['south-allure'] = {'anchor': (35670.0, 8700.0), 'b': [
    # Allure of Geneseo, 700 S Illinois St (nursing and rehab)
    {'k': 1544601471, 't': 'office', 'h': 3.6, 'rt': 'mansard', 'md': 4.5, 'rise': 2.6, 'wall': W_('#cdb99a'), 'roof': W_('#5b5550'),
     'sign': 'ALLURE OF GENESEO', 'sc': W_('#4a2c5e'), 'ss': 0.36, 'porchc': W_('#efeadf'), 'front': 'W'},
]}
GROUPS['south-richmond'] = {'anchor': (34343.0, 9628.0), 'b': [
    # Richmond Hill Players, 600 H K Robinson Dr: the community theatre in Richmond Hill Park (barn-style)
    {'k': 342875334, 't': 'shop', 'h': 4.5, 'rt': 'mansard', 'md': 4.0, 'rise': 3.5, 'wall': W_('#8e3b2e'), 'roof': W_('#4a4744'),
     'sign': 'RICHMOND HILL PLAYERS', 'sc': W_('#f4eedd'), 'glass': 0.3, 'par': 0},
]}

# ---------------------------------------------------------------- Hanford St: the west-side industrial strip
GROUPS['south-hanford'] = {'anchor': (33870.0, 8680.0), 'b': [
    {'k': 1498612857, 't': 'metalflat', 'h': 8.5, 'wall': W_('#e6e6e0'), 'roof': W_('#b5b7b4'), 'sign': 'TIER ONE GYMNASTICS',
     'sc': W_('#1d3f8a'), 'doors': 1, 'office': 6, 'label': 'Tier One Gymnastics & Activity Center'},
    M(1500970337, wall='#f2f2ee', h=5.6, sign="PINKS' PAINT & BODY", sc=W_('#c2185b')),
    M(1551639534, h=4.6, wall='#dfe3e6', roof='#7f99b3'), M(1551639535, h=3.2, wall='#e4e4df', roof='#9aa0a4', label='storage units', doors=8),
    M(1547005073, h=7.5, wall='#f0f0eb'), M(1579489940, h=6.0, wall='#5f8a62', roof='#4f7a52'),
    M(1579491044, h=4.5, wall='#d8c29a'), M(1579491042, h=6.5, wall='#e2e2dc'), M(1579491043, h=6.0, wall='#e8e8e2'),
    M(1547005072, h=5.5, wall='#c6ccd0', roof='#77818a'), M(1579489939, h=5.5, wall='#e6dcc4'), M(1579491045, h=5.5, wall='#7b4a36', roof='#6b3f2f'),
    M(1526251847, h=3.0, wall='#f0f0ec', label='storage units', doors=10), M(1526251848, h=3.0, wall='#f0f0ec', label='storage units', doors=10),
    M(1526251849, h=3.0, wall='#f0f0ec', label='storage units', doors=10),
    # the four townhouse blocks at Hanford St and Curcurn Dr
    {'k': 1579492083, 't': 'apts', 'h': 3.0, 'rt': 'mansard', 'md': 3.5, 'rise': 2.0, 'wall': W_('#c9c0ac'), 'roof': W_('#57534f'), 'eave': 0.0, 'label': 'townhouses'},
    {'k': 1579492084, 't': 'apts', 'h': 3.0, 'rt': 'mansard', 'md': 3.5, 'rise': 2.0, 'wall': W_('#c9c0ac'), 'roof': W_('#57534f'), 'eave': 0.0, 'label': 'townhouses'},
    {'k': 1579492085, 't': 'apts', 'h': 3.0, 'rt': 'mansard', 'md': 3.5, 'rise': 2.0, 'wall': W_('#c9c0ac'), 'roof': W_('#57534f'), 'eave': 0.0, 'label': 'townhouses'},
    {'k': 1579492086, 'inset': 0.7, 't': 'apts', 'h': 3.0, 'rt': 'mansard', 'md': 3.5, 'rise': 2.0, 'wall': W_('#c9c0ac'), 'roof': W_('#57534f'), 'eave': 0.0, 'label': 'townhouses'},
]}
