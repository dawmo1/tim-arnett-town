# The 3D logo of the boot intro (Dain, 2026-12-23): a solid gold V flies in past the camera and slams down, sparks spray,
# the three black and gold plates slam on, a light sweeps over it all. Rendered with a clear background; tools/intro
# (make.sh) lays it over the game footage.  blender -b -P logo.py -- <ultra.ttf> <pricedown.woff> <out dir> <first> <last> <samples> <width>
import bpy, sys, math, random
from mathutils import Vector
A = sys.argv[sys.argv.index('--') + 1:]
ULTRA, PRICE, OUT, F0, F1, SPP, W = A[0], A[1], A[2], int(A[3]), int(A[4]), int(A[5]), int(A[6])
HIT, TAGS = 12, (24, 30, 36)   # the frames of the V's impact and the plates'
bpy.ops.wm.read_factory_settings(use_empty=True)
S = bpy.context.scene; S.render.fps = 30; S.frame_start, S.frame_end = 0, 150
S.render.engine = 'CYCLES'; C = S.cycles; C.device = 'CPU'; C.samples = SPP; C.use_denoising = True; C.denoiser = 'OPENIMAGEDENOISE'
C.max_bounces = 5; C.glossy_bounces = 4; C.diffuse_bounces = 2; C.sample_clamp_indirect = 6; C.use_adaptive_sampling = True; C.adaptive_threshold = 0.03
S.render.film_transparent = True; S.render.use_motion_blur = True; S.render.motion_blur_shutter = 0.5; S.render.use_persistent_data = True
S.render.resolution_x, S.render.resolution_y = W, W * 9 // 16
S.render.image_settings.file_format = 'PNG'; S.render.image_settings.color_mode = 'RGBA'
S.view_settings.view_transform = 'Filmic'; S.view_settings.look = 'High Contrast'; S.view_settings.exposure = -0.1

def mat(name, col, metal, rough, emit=None, scratch=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; N, L = m.node_tree.nodes, m.node_tree.links; b = N['Principled BSDF']
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Metallic'].default_value = metal; b.inputs['Roughness'].default_value = rough
    if emit: b.inputs['Emission Color'].default_value = (*emit[0], 1); b.inputs['Emission Strength'].default_value = emit[1]
    if scratch:  # worn metal: fine brushed lines and cloudy patches in the shine, a hammered ripple in the surface
        tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1.2, 26, 26); L.new(tc.outputs['Object'], mp.inputs[0])
        n1 = N.new('ShaderNodeTexNoise'); n1.inputs['Scale'].default_value = 5; n1.inputs['Detail'].default_value = 6; L.new(mp.outputs[0], n1.inputs['Vector'])
        n2 = N.new('ShaderNodeTexNoise'); n2.inputs['Scale'].default_value = 1.6; n2.inputs['Detail'].default_value = 5; L.new(tc.outputs['Object'], n2.inputs['Vector'])
        mx = N.new('ShaderNodeMath'); mx.operation = 'MULTIPLY'; L.new(n1.outputs[0], mx.inputs[0]); L.new(n2.outputs[0], mx.inputs[1])
        r = N.new('ShaderNodeMapRange'); r.inputs['From Min'].default_value = .1; r.inputs['From Max'].default_value = .45; r.inputs['To Min'].default_value = rough * .6; r.inputs['To Max'].default_value = rough * 2.1
        L.new(mx.outputs[0], r.inputs[0]); L.new(r.outputs[0], b.inputs['Roughness'])
        bp = N.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = scratch; bp.inputs['Distance'].default_value = .02; L.new(n2.outputs[0], bp.inputs['Height']); L.new(bp.outputs[0], b.inputs['Normal'])
    return m
GOLD = mat('gold', (1.0, .64, .17), 1, .17, scratch=.22); EDGE = mat('edge', (.55, .29, .05), 1, .28, scratch=.2)
BLACK = mat('black', (.006, .006, .007), .2, .22); TRIM = mat('trim', (1.0, .66, .2), 1, .2); SPARK = mat('spark', (1, .5, .1), 0, 1, ((1, .42, .08), 45))

def text(s, font, size, depth, bevel, m, res=3):
    c = bpy.data.curves.new(s, 'FONT'); c.body = s; c.font = bpy.data.fonts.load(font, check_existing=True); c.size = size; c.align_x = 'CENTER'
    c.extrude = depth; c.bevel_depth = bevel; c.bevel_resolution = res; c.resolution_u = 24
    o = bpy.data.objects.new(s, c); S.collection.objects.link(o); o.data.materials.append(m)
    bpy.context.view_layer.objects.active = o; o.select_set(True); bpy.ops.object.convert(target='MESH'); o.select_set(False)
    return o
def box(w, h, d, m, bev=.02):
    bpy.ops.mesh.primitive_cube_add(size=1); o = bpy.context.object; o.scale = (w, h, d); bpy.ops.object.transform_apply(scale=True); o.data.materials.append(m)
    b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 3; return o
def empty(n): o = bpy.data.objects.new(n, None); S.collection.objects.link(o); return o
def key(o, path, f, v, ip='LINEAR'):
    setattr(o, path, v); o.keyframe_insert(path, frame=f)

# --- the V (x right, y up, z to the camera), centred on the origin; its sides a darker gold
V = text('V', ULTRA, 4.7, .42, .055, GOLD, 5)
xs = [v.co.x for v in V.data.vertices]; ys = [v.co.y for v in V.data.vertices]; cx, cy = (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2
for v in V.data.vertices: v.co.x -= cx; v.co.y -= cy
VW, VH = max(xs) - min(xs), max(ys) - min(ys); print('V', VW, VH)
V.data.materials.append(EDGE)
for p in V.data.polygons:
    if abs(p.normal.z) < .05: p.material_index = 1
root = empty('root'); vp = empty('vp'); V.parent = vp; vp.parent = root
# --- the plates, stacked on the V's left arm
tg = empty('tags'); tg.parent = root; tg.rotation_euler = (0, 0, math.radians(3)); plates = []
RIGHT = -VW * .19
for i, w in enumerate(['tim', 'arnett', 'town']):
    g = empty('t%d' % i); g.parent = tg; t = text(w, PRICE, .86, .035, .012, TRIM, 2)
    x = [v.co.x for v in t.data.vertices]; tw = max(x) - min(x); mid = (max(x) + min(x)) / 2; pw, ph = tw + .42, .80
    t.location = (-mid, -.27, .15); t.parent = g
    a = box(pw + .09, ph + .09, .16, TRIM, .025); a.parent = g; b = box(pw, ph, .2, BLACK, .02); b.parent = g
    plates.append((g, Vector((RIGHT - pw / 2 + [.12, -.05, .16][i], .32 - i * .86, .66))))
# --- moves
key(vp, 'location', 0, (1.6, 2.2, 13)); key(vp, 'location', HIT - 4, (.5, .7, 6)); key(vp, 'location', HIT, (0, 0, -.35)); key(vp, 'location', HIT + 3, (0, 0, .1)); key(vp, 'location', HIT + 7, (0, 0, 0))
key(vp, 'rotation_euler', 0, (-.9, 2.6, .9)); key(vp, 'rotation_euler', HIT, (0, 0, 0)); key(vp, 'rotation_euler', HIT + 3, (.05, -.04, 0)); key(vp, 'rotation_euler', HIT + 8, (0, 0, 0))
for (g, at), f in zip(plates, TAGS):
    key(g, 'scale', f - 6, (.001,) * 3); key(g, 'scale', f - 5, (1, 1, 1))
    key(g, 'location', f - 5, at + Vector((-3.4, .5, 6.5))); key(g, 'location', f, at + Vector((0, 0, -.12))); key(g, 'location', f + 3, at + Vector((0, 0, .05))); key(g, 'location', f + 6, at)
    key(g, 'rotation_euler', f - 5, (.5, -1.1, .5)); key(g, 'rotation_euler', f, (0, 0, 0))
key(root, 'rotation_euler', HIT, (0, -.30, 0)); key(root, 'rotation_euler', 40, (0, -.199, 0)); key(root, 'rotation_euler', 150, (0, -.13, 0))
# --- sparks: thrown from each hit; only their light on the gold and their mirror image show (join.py draws the streaks)
random.seed(5); ico = None
def burst(f, at, n, sp, back):
    global ico
    for _ in range(n):
        if not ico: bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=1); ico = bpy.context.object.data; bpy.context.object.hide_render = True; ico.materials.append(SPARK)
        o = bpy.data.objects.new('s', ico); S.collection.objects.link(o); o.visible_camera = False; a = random.uniform(0, math.tau); v = sp * random.uniform(.25, 1) ; d = Vector((math.cos(a) * v, math.sin(a) * v * .8 + 1.5, random.uniform(-.2, 1) * v * back))
        life = random.randint(9, 34); r = random.uniform(.008, .022); p0 = Vector(at) + Vector((math.cos(a), math.sin(a), 0)) * random.uniform(.2, 1.6)
        key(o, 'scale', f - 1, (.0001,) * 3); key(o, 'scale', f, (r,) * 3); key(o, 'scale', f + life, (.0001,) * 3)
        for k in range(0, life + 1, 3):
            t = k / 30; drag = (1 - math.exp(-2.2 * t)) / 2.2; key(o, 'location', f + k, p0 + d * drag + Vector((0, -4.9 * t * t, 0)))
burst(HIT, (0, 0, .3), 230, 15, .5)
for (g, at), f in zip(plates, TAGS): burst(f, at + Vector((0, 0, .2)), 45, 8, .5)
# --- light: a warm key, a cold rim, soft boxes for the gold to mirror, and a bar of light that sweeps across
W_ = bpy.data.worlds.new('w'); S.world = W_; W_.use_nodes = True; N, L = W_.node_tree.nodes, W_.node_tree.links
import os
e = N.new('ShaderNodeTexEnvironment'); e.image = bpy.data.images.load(os.path.join(bpy.utils.resource_path('LOCAL'), 'datafiles', 'studiolights', 'world', 'sunset.exr')); mp = N.new('ShaderNodeMapping'); tc = N.new('ShaderNodeTexCoord')
L.new(tc.outputs['Generated'], mp.inputs[0]); mp.inputs['Rotation'].default_value = (math.radians(-90), 0, math.radians(140)); L.new(mp.outputs[0], e.inputs[0]); L.new(e.outputs[0], N['Background'].inputs[0]); N['Background'].inputs[1].default_value = .55
def area(at, size, power, col, sy=None):
    l = bpy.data.lights.new('a', 'AREA'); l.energy = power; l.color = col; l.shape = 'RECTANGLE'; l.size = size; l.size_y = sy or size; o = bpy.data.objects.new('a', l); S.collection.objects.link(o); o.location = at
    o.rotation_euler = (-Vector(at)).to_track_quat('-Z', 'Y').to_euler(); o.visible_camera = False; return o
area((-5, 6, 7), 4, 620, (1, .82, .55)); area((7, 2, -3), 3, 1400, (.35, .55, 1), 6); area((-7, -1, -3), 2, 900, (1, .35, .12), 6); area((0, -7, 5), 6, 260, (1, .5, .25), 2)
sw = area((-9, 1, 7), .7, 0, (1, .95, .85), 9); key(sw, 'location', 44, (-9, 1, 7)); key(sw, 'location', 74, (4.5, 1, 7)); key(sw, 'location', 92, (2.6, 2.6, 8))
for f, p in ((40, 0), (48, 620), (74, 620), (92, 420)): sw.data.energy = p; sw.data.keyframe_insert('energy', frame=f)
# --- the camera: knocked back by the hit, then a slow push in
cam = bpy.data.cameras.new('c'); co = bpy.data.objects.new('c', cam); S.collection.objects.link(co); S.camera = co; cam.lens = 42; cam.sensor_width = 36
CX = -1.12
key(co, 'location', 0, (CX, -.1, 11.4)); key(co, 'location', HIT, (CX, -.1, 11.0)); key(co, 'location', HIT + 2, (CX + .1, -.2, 11.7)); key(co, 'location', HIT + 8, (CX, -.1, 11.2)); key(co, 'location', 150, (CX, -.1, 9.6))
def shake(f, a):
    for k in range(8): key(co, 'rotation_euler', f + k, (random.uniform(-a, a) * (1 - k / 8), random.uniform(-a, a) * (1 - k / 8), random.uniform(-a, a) * .8 * (1 - k / 8)))
    key(co, 'rotation_euler', f + 8, (0, 0, 0))
key(co, 'rotation_euler', HIT - 1, (0, 0, 0)); shake(HIT, .018)
for f in TAGS: shake(f, .006) if f == TAGS[-1] else [key(co, 'rotation_euler', f + k, (random.uniform(-.006, .006), random.uniform(-.006, .006), 0)) for k in range(4)]
# straight lines between the slams' keys, smooth for the slow drift
for o in bpy.data.objects:
    ad = o.animation_data
    if not ad or not ad.action: continue
    for ly in ad.action.layers:
        for st in ly.strips:
            for bag in st.channelbags:
                for fc in bag.fcurves:
                    for kp in fc.keyframe_points: kp.interpolation = 'LINEAR'
for f in range(F0, F1 + 1):
    S.frame_set(f); S.render.filepath = f'{OUT}/l{f:04d}.png'
    if os.path.exists(S.render.filepath): continue
    bpy.ops.render.render(write_still=True)
