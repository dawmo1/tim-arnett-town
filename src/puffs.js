// Every particle in the game in one draw (Phase 11.g): smoke, fire, sparks, dust, water, blood, embers and flashes. Soft
// pictures on squares that face the camera, moved here and drawn as one instanced mesh, furthest first. Smoke pictures
// carry a baked surface direction, so a cloud is bright on the sun's side and dark underneath; fire is heat (0-1) that
// cools into the smoke's own colour, so a fireball burns out into black smoke by itself.
// The colours are mixed premultiplied, so glowing and solid puffs share the draw and nothing compiles in play.
import * as THREE from 'three';

export const CAP = 1500;
// pictures in the atlas (4 x 4)
export const PIC = { smoke: 0, smoke2: 1, smoke3: 2, wisp: 3, flame: 4, flame2: 5, fire: 6, fire2: 7, glow: 8, streak: 9, drop: 10, ring: 11, flash: 12, chip: 13, star: 14, mist: 15 };
export const AIR = { sky: new THREE.Color(0.5, 0.55, 0.62), sun: new THREE.Color(0.8, 0.76, 0.7), dir: new THREE.Vector3(0.4, 0.8, 0.3), wind: { x: 0.5, z: 0.3 } }; // (daynight.js keeps the light up to date)
let scene = null, mesh = null, max = CAP, uni = null, aPos, aCol, aMis, aVel, smokeRoom = 1;
const list = [], free = [];

// ---------- the pictures ----------
function atlas() {
  const S = 128, W = S * 4, data = new Uint8Array(W * W * 4); let seed = 7;
  const r = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const lat = new Float32Array(64 * 64); for (let i = 0; i < lat.length; i++) lat[i] = r();
  const noise = (x, y) => { const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi, u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy), L = (a, b) => lat[((b & 63) << 6) + (a & 63)]; return (L(xi, yi) * (1 - u) + L(xi + 1, yi) * u) * (1 - v) + (L(xi, yi + 1) * (1 - u) + L(xi + 1, yi + 1) * u) * v; };
  const fbm = (x, y) => noise(x, y) * 0.5 + noise(x * 2.1 + 9, y * 2.1 + 3) * 0.27 + noise(x * 4.3 + 5, y * 4.3 + 7) * 0.15 + noise(x * 8.7, y * 8.7 + 2) * 0.08;
  const cl = (v) => Math.max(0, Math.min(1, v)), ss = (a, b, v) => { const t = cl((v - a) / (b - a)); return t * t * (3 - 2 * t); };
  // each picture: density 0-1 at (x, y) in -1..1 (y up); thick ones also get a surface direction from their heights
  const puffs = (n, spread, big) => { const b = []; for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.sqrt(r()) * spread; b.push([Math.cos(a) * d, Math.sin(a) * d, big * (0.55 + r() * 0.6)]); } return b; };
  const cloud = (blobs, k, edge) => (x, y) => { let h = 0; for (const [bx, by, br] of blobs) { const d2 = ((x - bx) ** 2 + (y - by) ** 2) / (br * br); if (d2 < 1) h = Math.max(h, Math.sqrt(1 - d2) * br * 1.5) + 0.25 * (1 - d2) * br; } const n = fbm(x * 3.2 + k * 13, y * 3.2 + k * 7) - 0.5; return cl((h + n * 0.75 - edge) * 1.5) * ss(1, 0.72, Math.hypot(x, y)); };
  const tongue = (k) => (x, y) => { const t = (y + 1) / 2, wob = (noise(k * 9 + t * 3.2, 3.3) - 0.5) * 0.9 * t, w = 0.52 * Math.sqrt(cl(t * 5)) * Math.pow(cl(1 - t), 0.7) + 0.02, n = fbm(x * 3 + k * 5, y * 2.2 - k * 3) - 0.5; return cl((1 - Math.abs(x - wob) / w + n * 1.6) * 1.1) * ss(0, 0.12, t) * ss(1, 0.8, t); };
  const P = [
    cloud(puffs(12, 0.5, 0.42), 1, 0.12), cloud(puffs(14, 0.52, 0.38), 2, 0.14), cloud(puffs(11, 0.45, 0.46), 3, 0.1),
    (x, y) => cl((fbm(x * 2.4 + 31, y * 2.4) - 0.3) * 1.9) * ss(1, 0.1, Math.hypot(x, y)),
    tongue(1), tongue(2), cloud(puffs(13, 0.46, 0.4), 6, 0.1), cloud(puffs(15, 0.5, 0.36), 7, 0.12),
    (x, y) => Math.pow(cl(1 - Math.hypot(x, y)), 2.2),
    (x, y) => Math.pow(cl(1 - Math.abs(x)), 1.6) * ss(1, 0.5, y) * Math.pow(cl((y + 1) / 1.5), 1.4),
    (x, y) => ss(0.62, 0.4, Math.hypot(x * 1.25, y) + (noise(x * 3 + 40, y * 3) - 0.5) * 0.3),
    (x, y) => { const d = Math.hypot(x, y); return ss(0.72, 0.88, d) * ss(0.98, 0.9, d) * (0.7 + 0.6 * noise(Math.atan2(y, x) * 4 + 30, 5)); },
    (x, y) => { const d = Math.hypot(x, y), a = Math.atan2(y, x), n = noise(Math.cos(a) * 4 + 20, Math.sin(a) * 4 + 20); return cl(1.25 - d / (0.3 + 0.75 * n * n * 1.5)) * ss(1, 0.7, d); },
    (x, y) => (Math.abs(x + y * 0.3) < 0.5 + noise(y * 3, 8) * 0.25 && Math.abs(y) < 0.45 + noise(x * 3, 18) * 0.25 ? 1 : 0),
    (x, y) => { const d = Math.hypot(x, y), a = Math.atan2(y, x), s = Math.pow(Math.abs(Math.cos(a * 2)), 14) * 0.95 + 0.16; return cl(1.1 - d / s) * ss(1, 0.6, d) + Math.pow(cl(1 - d * 2.2), 2); },
    (x, y) => { const q = fbm(x * 9 + 3, y * 9 + 50); return ss(0.5, 0.72, q + 0.1) * ss(0.95, 0.1, Math.hypot(x, y)); },
  ];
  const D = new Float32Array(S * S);
  P.forEach((f, c) => {
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) D[j * S + i] = f((i + 0.5) / S * 2 - 1, (j + 0.5) / S * 2 - 1);
    const X = (c % 4) * S, Y = (c >> 2) * S, at = (i, j) => D[Math.max(0, Math.min(S - 1, j)) * S + Math.max(0, Math.min(S - 1, i))];
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      let gx = 0, gy = 0; for (const q of [1, 3, 6]) { gx += (at(i - q, j) - at(i + q, j)) / q; gy += (at(i, j - q) - at(i, j + q)) / q; }
      const nx = gx * 2.2 + ((i + 0.5) / S * 2 - 1) * 0.55, ny = gy * 2.2 + ((j + 0.5) / S * 2 - 1) * 0.55, L = Math.hypot(nx, ny, 0.8), o = ((Y + j) * W + X + i) * 4, d = D[j * S + i], rim = Math.min(i, j, S - 1 - i, S - 1 - j) < 2 ? 0 : 1;
      data[o] = 127.5 + nx / L * 127; data[o + 1] = 127.5 + ny / L * 127; data[o + 2] = cl(d) * 255; data[o + 3] = cl(d) * 255 * rim;
    }
  });
  const t = new THREE.DataTexture(data, W, W); t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}

export function initPuffs(s) {
  if (mesh) return; scene = s;
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-0.5, -0.5, 0, 0.5, -0.5, 0, -0.5, 0.5, 0, 0.5, 0.5, 0], 3)); g.setIndex([0, 1, 2, 2, 1, 3]);
  const at = (n) => { const a = new THREE.InstancedBufferAttribute(new Float32Array(CAP * 4), 4).setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a); return a; };
  aPos = at('aPos'); aCol = at('aCol'); aMis = at('aMis'); aVel = at('aVel');
  uni = THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSky: { value: new THREE.Color() }, uSun: { value: new THREE.Color() }, uDir: { value: new THREE.Vector3(0, 1, 0) }, uMap: { value: null } }]); uni.uMap.value = atlas();
  const m = new THREE.ShaderMaterial({
    uniforms: uni, transparent: true, depthWrite: false, fog: true, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
    vertexShader: `attribute vec4 aPos; attribute vec4 aCol; attribute vec4 aMis; attribute vec4 aVel; varying vec4 vCol; varying vec3 vUvH; varying vec2 vRot; varying float vLit;
      #include <common>
      #include <fog_pars_vertex>
      void main() { vCol = aCol; vLit = aVel.w; float c = cos(aMis.y), s = sin(aMis.y); vRot = vec2(c, s); vec2 q = position.xy;
        vec4 mvPosition = viewMatrix * vec4(aPos.xyz, 1.0);
        if (aMis.w > 0.0) { // a streak: as long as it's fast, lying along the way it goes
          vec3 a = (viewMatrix * vec4(aVel.xyz, 0.0)).xyz; float L = max(length(a), 1e-4); a /= L; vec3 b = cross(a, normalize(mvPosition.xyz)); float bl = length(b); b = bl > 0.02 ? b / bl : vec3(1.0, 0.0, 0.0);
          mvPosition.xyz += b * q.x * max(aPos.w, -mvPosition.z * 0.0016) + a * q.y * aMis.w; vRot = vec2(1.0, 0.0);
        } else if (aMis.w < 0.0) mvPosition = viewMatrix * vec4(aPos.x + (q.x * c - q.y * s) * aPos.w, aPos.y, aPos.z + (q.x * s + q.y * c) * aPos.w, 1.0); // lying flat
        else mvPosition.xy += vec2(q.x * c - q.y * s, q.x * s + q.y * c) * aPos.w;
        float k = floor(aMis.x + 0.5); vUvH = vec3((vec2(mod(k, 4.0), floor(k / 4.0)) + q + 0.5) * 0.25, aMis.z); vCol.a *= aMis.w > 0.0 ? 1.0 : smoothstep(0.25, 1.3, -mvPosition.z); // (never a wall of smoke in your face)
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uSky, uSun, uDir; varying vec4 vCol; varying vec3 vUvH; varying vec2 vRot; varying float vLit;
      #include <common>
      #include <fog_pars_fragment>
      vec3 burn(float h) { return vec3(2.6, 0.62, 0.1) * smoothstep(0.08, 0.55, h) + vec3(1.3, 1.5, 0.35) * smoothstep(0.45, 0.95, h) + vec3(0.6, 0.9, 1.2) * smoothstep(0.95, 1.35, h); }
      void main() {
        vec4 t = texture2D(uMap, vUvH.xy); float d = t.a, a = d * vCol.a; if (a < 0.004 && vUvH.z * d < 0.02) discard;
        vec2 n2 = (t.rg - 0.5) * 2.0; vec3 n = vec3(n2.x * vRot.x - n2.y * vRot.y, n2.x * vRot.y + n2.y * vRot.x, 0.55); // (turned with the picture)
        vec3 sunV = (viewMatrix * vec4(uDir, 0.0)).xyz, upV = (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz; n = normalize(n);
        vec3 light = uSky * (0.72 + 0.4 * dot(n, upV)) + uSun * (0.28 + 0.72 * max(dot(n, sunV), 0.0) + 0.35 * pow(max(-sunV.z, 0.0), 6.0) * (1.0 - d));
        gl_FragColor = vec4(mix(vCol.rgb, vCol.rgb * light, vLit), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
        float h = vUvH.z * (0.3 + 0.95 * d); vec3 f = burn(h) * smoothstep(0.02, 0.3, d);
        if (vCol.a < 0.001) gl_FragColor = vec4(f * min(1.0, vUvH.z * 2.0) * 0.7, 0.0); // (a flash or a glow: light only, laid over what's there)
        else { float b = smoothstep(0.1, 0.5, h) * smoothstep(0.04, 0.4, d); gl_FragColor = vec4(gl_FragColor.rgb * a * (1.0 - b) + f * 0.42 * b, max(a * (1.0 - b), b * 0.88)); } // (burning gas hides what's behind it, so a pile of it never bleaches out)
      }`,
  });
  mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 5; mesh.name = 'puffs'; g.instanceCount = 0; scene.add(mesh);
}
export function setPuffQuality(q) { max = { low: 420, medium: 850, high: 1250, ultra: CAP }[q] || 850; smokeRoom = q === 'low' ? 0.5 : 1; }
export const puffRoom = () => Math.max(0, max - list.length);
export const puffCount = () => list.length;
export const amount = (n) => Math.max(1, Math.round(n * smokeRoom)); // fewer on low
export const puffMesh = () => mesh;

// one particle. o: x y z, vx vy vz, size (m), grow (m a second, dying down), life (s), col [r, g, b], a (how solid), pic,
// heat (0 = none; it cools over `cool` seconds), drag, g (fall, m/s²), up (rise, m/s²), spin, lit (0 = its own light),
// len (a streak: metres long per m/s, or `ln` a set length), flat (lies on the ground), land (called when it hits the ground: gy)
export function emit(o, must = false) {
  if (!mesh || (list.length >= max && !must) || list.length >= CAP) return null;
  const p = free.pop() || {};
  p.x = o.x; p.y = o.y; p.z = o.z; p.vx = o.vx || 0; p.vy = o.vy || 0; p.vz = o.vz || 0; p.s = o.size || 0.3; p.grow = o.grow || 0; p.life = o.life || 1; p.age = -(o.wait || 0);
  const c = o.col; p.r = c ? c[0] : 1; p.gr = c ? c[1] : 1; p.b = c ? c[2] : 1; p.a = o.a ?? 1; p.pic = o.pic || 0; p.heat = o.heat || 0; p.cool = o.cool || p.life; p.drag = o.drag || 0; p.g = o.g || 0; p.up = o.up || 0;
  p.rot = o.rot ?? Math.random() * 6.283; p.spin = o.spin || 0; p.lit = o.lit ?? 1; p.len = o.len || 0; p.ln = o.ln || 0; p.flat = !!o.flat; p.gy = o.gy; p.land = o.land || null; p.in = o.in ?? 10; p.d = 0; p.windy = o.windy ?? 0; p.bounce = o.bounce || 0;
  list.push(p); return p;
}
export function updatePuffs(dt, cam) {
  if (!mesh) return; const e = cam.position;
  for (let i = list.length - 1; i >= 0; i--) {
    const p = list[i]; p.age += dt; if (p.age < 0) continue;
    let dead = p.age >= p.life;
    if (!dead) {
      const f = p.drag ? Math.exp(-p.drag * dt) : 1, wx = AIR.wind.x * p.windy, wz = AIR.wind.z * p.windy; p.vx = (p.vx - wx) * f + wx; p.vz = (p.vz - wz) * f + wz; p.vy = p.vy * f + (p.up - p.g) * dt;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.s += p.grow * dt * (1 - p.age / p.life * 0.6); p.rot += p.spin * dt;
      if (p.gy !== undefined && p.y < p.gy && p.vy < 0) { if (p.bounce) { p.y = p.gy; p.vy *= -p.bounce; p.vx *= 0.6; p.vz *= 0.6; if (p.vy < 0.4) p.vy = 0; } else { if (p.land) p.land(p); dead = true; } }
    }
    if (dead) { p.land = null; free.push(p); list[i] = list[list.length - 1]; list.pop(); continue; }
    p.d = (p.x - e.x) ** 2 + (p.y - e.y) ** 2 + (p.z - e.z) ** 2;
  }
  list.sort(far); let n = 0; const P = aPos.array, C = aCol.array, M = aMis.array, V = aVel.array;
  for (const p of list) {
    if (p.age < 0) continue; const o = n * 4, k = p.age / p.life, heat = p.heat ? p.heat * Math.max(0, 1 - p.age / p.cool) : 0;
    P[o] = p.x; P[o + 1] = p.y; P[o + 2] = p.z; P[o + 3] = Math.max(0.001, p.s); C[o] = p.r; C[o + 1] = p.gr; C[o + 2] = p.b; C[o + 3] = p.a && Math.max(0.002, p.a * Math.min(1, p.age * p.in + 0.15) * (1 - k * k) * (p.len || p.ln ? 1 : 1 - k * 0.5));
    M[o] = p.pic; M[o + 1] = p.rot; M[o + 2] = heat; M[o + 3] = p.flat ? -1 : p.ln || (p.len ? Math.max(p.s * 1.2, p.len * Math.sqrt(p.vx * p.vx + p.vy * p.vy + p.vz * p.vz)) : 0); V[o] = p.vx; V[o + 1] = p.vy; V[o + 2] = p.vz; V[o + 3] = p.lit; n++;
  }
  mesh.geometry.instanceCount = n; mesh.visible = n > 0; if (!n) return;
  for (const a of [aPos, aCol, aMis, aVel]) { a.clearUpdateRanges?.(); a.addUpdateRange?.(0, n * 4); a.needsUpdate = true; }
  uni.uSky.value.copy(AIR.sky); uni.uSun.value.copy(AIR.sun); uni.uDir.value.copy(AIR.dir);
}
const far = (a, b) => b.d - a.d;
