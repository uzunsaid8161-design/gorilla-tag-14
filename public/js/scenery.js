// Sichtbare Welt: PBR-Materialien, eigene Geometrie, Wind, LOD, Wasser, Partikel
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { buildLayout, height, SIZE, POND, creekZ } from './world.js';
import { makeTextures, leafTexture, glowTexture, fbm } from './textures.js';

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), dummy = new THREE.Object3D(), Qn = () => new THREE.Quaternion();
let seed = 99; const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);   // nur Deko
export const uniforms = { time: { value: 0 }, night: { value: 0 }, sunDir: { value: V(0, 1, 0) }, sunColor: { value: new THREE.Color() }, skyColor: { value: new THREE.Color() } };
const CHUNK = 30;

// Wind im Vertex-Shader (Instanzposition als Phase)
function wind(mat, strength, byHeight) {
  mat.onBeforeCompile = s => {
    s.uniforms.time = uniforms.time;
    s.vertexShader = 'uniform float time;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      vec3 ip = instanceMatrix[3].xyz;
      float ph = time * 1.6 + ip.x * 0.35 + ip.z * 0.27;
      float w = ${byHeight ? 'max(position.y, 0.0) * max(position.y, 0.0)' : '1.0'} * ${strength.toFixed(3)};
      transformed.x += (sin(ph) + 0.4 * sin(ph * 2.7 + position.y * 5.0)) * w;
      transformed.z += cos(ph * 0.8 + position.x * 4.0) * w * 0.7;`);
  };
  mat.customProgramCacheKey = () => 'wind' + strength + byHeight;
  return mat;
}
// Triplanares PBR-Mapping ohne UV-Verzerrung, Moos auf Oberseiten
export function triplanar(tex, scale, moss = 0, extra = {}) {
  const mat = new THREE.MeshStandardMaterial({ metalness: 0, roughness: 1, ...extra });
  mat.onBeforeCompile = s => {
    Object.assign(s.uniforms, { tMap: { value: tex.map }, tNrm: { value: tex.normalMap } });
    s.vertexShader = 'varying vec3 vW; varying vec3 vWN;\n' + s.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
      vec4 wp = vec4(transformed, 1.0); vec3 wn = objectNormal;
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp; wn = mat3(instanceMatrix) * (wn / vec3(dot(instanceMatrix[0].xyz, instanceMatrix[0].xyz), dot(instanceMatrix[1].xyz, instanceMatrix[1].xyz), dot(instanceMatrix[2].xyz, instanceMatrix[2].xyz)));
      #endif
      vW = (modelMatrix * wp).xyz; vWN = normalize(mat3(modelMatrix) * wn);`);
    s.fragmentShader = `uniform sampler2D tMap; uniform sampler2D tNrm; varying vec3 vW; varying vec3 vWN;
      vec4 tri(sampler2D t, vec3 p, vec3 w) { return texture2D(t, p.zy) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.xy) * w.z; }\n` + s.fragmentShader
      .replace('#include <map_fragment>', `vec3 bw = pow(abs(normalize(vWN)), vec3(4.0)); bw /= bw.x + bw.y + bw.z; vec3 tp = vW * ${scale.toFixed(3)};
        vec3 alb = tri(tMap, tp, bw).rgb;
        float mossAmt = ${moss.toFixed(2)} * smoothstep(0.35, 0.85, normalize(vWN).y + (tri(tMap, tp * 0.37, bw).r - 0.25) * 1.5);
        diffuseColor.rgb *= mix(alb, vec3(0.09, 0.17, 0.025) * (0.5 + alb.g * 3.0), mossAmt);`)
      .replace('#include <normal_fragment_maps>', `vec3 nx = texture2D(tNrm, tp.zy).xyz * 2.0 - 1.0, ny = texture2D(tNrm, tp.xz).xyz * 2.0 - 1.0, nz = texture2D(tNrm, tp.xy).xyz * 2.0 - 1.0;
        vec3 gn = normalize(vWN);
        vec3 pert = vec3(0.0, nx.y, nx.x) * bw.x + vec3(ny.x, 0.0, ny.y) * bw.y + vec3(nz.x, nz.y, 0.0) * bw.z;
        normal = normalize((viewMatrix * vec4(normalize(gn + pert), 0.0)).xyz);`);
  };
  mat.customProgramCacheKey = () => 'tri' + scale + moss;
  return mat;
}
// Gestauchte, unregelmäßige Grundformen
function lumpy(geo, amp, freq) {
  const p = geo.attributes.position, v = V(), col = [];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const n = fbm(v.x * 0.13 + v.y * 0.21 + 0.5, v.z * 0.17 - v.y * 0.11 + 0.5, freq, freq, 3, 41) - 0.5;
    v.multiplyScalar(1 + n * amp); p.setXYZ(i, v.x, v.y, v.z);
    const ao = THREE.MathUtils.clamp(0.8 + n * 0.9 + v.y * 0.18, 0.4, 1.1); col.push(ao, ao, ao);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals(); return geo;
}
// Kantiger Fels: Kugel mit ebenen Bruchflächen beschnitten (Kollision bleibt nahe Radius 1)
export function facetRock(detail, variant = 0) {
  let s = 7 + variant * 131; const r = () => (s = (s * 16807) % 2147483647) / 2147483647;
  const geo = new THREE.IcosahedronGeometry(1, detail), p = geo.attributes.position, v = V(), col = [];
  const cuts = Array.from({ length: 16 }, () => ({ n: V(r() - 0.5, r() - 0.5, r() - 0.5).normalize(), d: 0.68 + r() * 0.22 }));
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    for (const c of cuts) { const over = v.dot(c.n) - c.d; if (over > 0) v.addScaledVector(c.n, -over); }
    v.multiplyScalar(1.17 + 0.09 * Math.sin(v.x * 9 + variant) * Math.sin(v.y * 7) * Math.sin(v.z * 8));
    p.setXYZ(i, v.x, v.y, v.z);
    const strata = 0.9 + 0.16 * Math.sin(v.y * 13 + Math.sin(v.x * 4) * 1.5), ao = strata * THREE.MathUtils.clamp(0.85 + v.y * 0.25, 0.55, 1.1); col.push(ao, ao, ao);
  }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); geo.computeVertexNormals(); return geo;
}
function trunkGeo(radial, rings) {
  const g = new THREE.CylinderGeometry(1, 1, 1, radial, rings, true), p = g.attributes.position, col = [];
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), a = Math.atan2(z, x), t = y + 0.5;
    const k = 1 + 0.07 * Math.sin(a * 5 + t * 3) + 0.045 * Math.sin(a * 9 - t * 17) + 0.3 * Math.max(0, 0.16 - t) * (1 + Math.sin(a * 4));
    p.setXYZ(i, x * k, y, z * k);
    const ao = 0.5 + 0.5 * Math.min(1, t * 4); col.push(ao, ao, ao);
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
// Büschel aus Blattkarten, Normalen zeigen nach außen (weiches Licht)
function crownGeo(cards, size) {
  const pos = [], nor = [], uv = [], col = [], idx = [], q = Qn(), e = new THREE.Euler();
  for (let i = 0; i < cards; i++) {
    const y = 1 - (i + 0.5) / cards * 2, a = i * 2.39996, rr = Math.sqrt(1 - y * y), rad = 0.45 + 0.45 * ((i * 7) % 10) / 10;
    const c = V(Math.cos(a) * rr * rad, y * rad * 0.66, Math.sin(a) * rr * rad);
    q.setFromEuler(e.set(rnd(-1.2, 1.2), rnd(0, 6.3), rnd(-1.2, 1.2)));
    const s = size * rnd(0.8, 1.2), base = pos.length / 3, ao = THREE.MathUtils.clamp(0.62 + y * 0.35 + rad * 0.15, 0.3, 1.1);
    for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 1]]) {
      const p = V((u - 0.5) * s, (v - 0.5) * s, 0).applyQuaternion(q).add(c); pos.push(p.x, p.y, p.z);
      const n = p.clone().setY(p.y * 1.5 + 0.25).normalize(); nor.push(n.x, n.y, n.z); uv.push(u, v); col.push(ao, ao, ao);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3, base, base + 2, base + 1, base, base + 3, base + 2);   // beidseitig ohne Normalen-Flip
  }
  const g = new THREE.BufferGeometry();
  for (const [n, d, k] of [['position', pos, 3], ['normal', nor, 3], ['uv', uv, 2], ['color', col, 3]]) g.setAttribute(n, new THREE.Float32BufferAttribute(d, k));
  g.setIndex(idx); return g;
}
// Büschel aus einzelnen, gebogenen Halmen
function tuftGeo(blades, seg, spread, width) {
  const pos = [], nor = [], col = [], idx = [];
  for (let b = 0; b < blades; b++) {
    const a = rnd(0, 6.3), d = rnd(0, spread), h = rnd(0.55, 1), bend = rnd(0.1, 0.45), face = rnd(0, 6.3), base = pos.length / 3;
    for (let i = 0; i <= seg; i++) {
      const t = i / seg, w = width * (1 - t * 0.9), x = Math.cos(a) * d + Math.cos(a) * bend * t * t, z = Math.sin(a) * d + Math.sin(a) * bend * t * t;
      for (const s of [-1, 1]) { pos.push(x + Math.cos(face) * w * s, h * t, z + Math.sin(face) * w * s); nor.push(0, 1, 0); const l = 0.35 + t * 0.85; col.push(l, l * (1 + t * 0.08), l * 0.8); }
      if (i < seg) { const k = base + i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2, k, k + 2, k + 1, k + 1, k + 2, k + 3); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx); return g;
}
const mtx = (p, s, q) => { dummy.position.copy(p); dummy.scale.copy(s); dummy.quaternion.copy(q || Qn()); dummy.updateMatrix(); return { m: dummy.matrix.clone(), p: p.clone() }; };

export function buildScenery(scene, Q) {
  const L = buildLayout(), T = makeTextures(Q.tex), chunks = [];
  // Instanzen räumlich gruppieren => Frustum Culling und LOD
  function instanced(list, geo, mat, { cast = true, receive = true, near = 0, far = 0 } = {}) {
    const by = new Map();
    for (const o of list) { const k = `${Math.floor(o.p.x / CHUNK)},${Math.floor(o.p.z / CHUNK)}`; (by.get(k) || by.set(k, []).get(k)).push(o); }
    for (const part of by.values()) {
      const m = new THREE.InstancedMesh(geo, mat, part.length);
      part.forEach((o, i) => { m.setMatrixAt(i, o.m); if (o.c) m.setColorAt(i, o.c); });
      m.castShadow = cast; m.receiveShadow = receive; m.computeBoundingSphere(); scene.add(m);
      if (near || far) chunks.push({ mesh: m, near, far });
    }
  }
  const limbs = (list, geo, mat, ends) => {
    const balls = [];
    instanced(list.map(o => {
      const d = o.b.clone().sub(o.a), len = d.length(), q = Qn().setFromUnitVectors(UP, d.normalize()), r = o.r * (1 + o.taper) / 2;
      if (ends) { balls.push(mtx(o.a, V(o.r, o.r, o.r))); balls.push(mtx(o.b, V(o.r, o.r, o.r).multiplyScalar(o.taper))); }
      return { ...mtx(o.a.clone().add(o.b).multiplyScalar(0.5), V(r, len, r), q) };
    }), geo, mat);
    if (ends) instanced(balls, ends, mat);
  };
  const std = (t, rx, ry, extra = {}) => {
    const maps = {}; for (const k of ['map', 'normalMap', 'roughnessMap']) { maps[k] = t[k].clone(); maps[k].repeat.set(rx, ry); maps[k].needsUpdate = true; }
    return new THREE.MeshStandardMaterial({ ...maps, metalness: 0, vertexColors: true, ...extra });
  };
  const ball = lumpy(new THREE.IcosahedronGeometry(1, Q.detail < 0.5 ? 0 : 1), 0.12, 6);
  const bark = std(T.bark, 3, 3), wood = std(T.wood, 1, 1);
  limbs(L.trunks, trunkGeo(Q.detail < 0.5 ? 7 : Q.detail < 1 ? 9 : 14, Q.detail < 0.5 ? 3 : 8), bark, ball);
  limbs(L.roots, trunkGeoTapered(), bark);
  limbs(L.planks, trunkGeo(10, 2), wood, ball);
  limbs(L.vines, trunkGeo(5, 8), new THREE.MeshStandardMaterial({ color: 0x3d6a24, roughness: 0.9 }));
  function trunkGeoTapered() { const g = trunkGeo(7, 3), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1.55 - (p.getY(i) + 0.5) * 1.3; p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); } g.computeVertexNormals(); return g; }

  // Felsen: drei Varianten, Kollisionsradius bleibt
  const rockMat = triplanar(T.rock, 0.42, 1, { vertexColors: true });
  const rockDetail = Q.detail < 0.5 ? 2 : Q.detail < 1 ? 3 : 6;
  for (let v = 0; v < 3; v++) instanced(L.rocks.filter((_, i) => i % 3 === v).map(o => ({ ...mtx(o.p, V(o.r, o.r, o.r).multiplyScalar(1.02), Qn().setFromEuler(new THREE.Euler(...o.rot))), c: new THREE.Color().setScalar(o.tint) })), facetRock(Math.max(2, rockDetail - 1) + 1, v), rockMat);

  // Baumkronen mit LOD
  const leafTex = leafTexture();
  const leafMat = wind(new THREE.MeshStandardMaterial({ map: leafTex, alphaTest: 0.45, roughness: 0.75, metalness: 0, vertexColors: true, emissive: 0x335514, emissiveMap: leafTex, emissiveIntensity: 0.22 }), 0.035, false);
  const tone = h => new THREE.Color().setHSL(0.22 + h * 0.13, 0.45 + h * 0.2, 0.66 + rnd(-0.06, 0.06));
  const crowns = L.crowns.flatMap(o => {
    const c = tone(o.hue), list = [{ ...mtx(o.p, V(o.r, o.r, o.r).multiplyScalar(1.15), Qn().setFromAxisAngle(UP, rnd(0, 6))), c }];
    if (o.r > 1.8) for (let i = 0; i < 2; i++) { const a = rnd(0, 6.3), s = o.r * 0.65; list.push({ ...mtx(o.p.clone().add(V(Math.cos(a) * o.r * 0.75, rnd(-0.3, 0.5), Math.sin(a) * o.r * 0.75)), V(s, s, s), Qn().setFromAxisAngle(UP, a)), c }); }
    return list;
  });
  instanced(crowns, crownGeo(Q.cards, 0.78 * Math.sqrt(34 / Q.cards)), leafMat, { near: Q.lod });
  instanced(crowns, crownGeo(Q.farCards, 1.55 * Math.sqrt(9 / Q.farCards)), leafMat, { far: Q.lod, receive: false });

  // Gelände
  const seg = Q.detail < 0.5 ? 96 : Q.detail < 1 ? 128 : 220;
  const g = new THREE.PlaneGeometry(SIZE * 2, SIZE * 2, seg, seg).rotateX(-Math.PI / 2), pos = g.attributes.position, col = [], blend = [];
  const nearTree = (x, z) => L.trees.reduce((a, t) => Math.min(a, Math.hypot(x - t.x, z - t.z) - t.r), 9);
  const pathAt = (x, z) => THREE.MathUtils.smoothstep(Math.sin(x * 0.23 + Math.sin(z * 0.17) * 2) * Math.cos(z * 0.19) + (fbm(x * 0.031 + 2, z * 0.031 + 2, 16, 16, 3, 51) - 0.5), 0.4, 0.75);
  const wet = (x, z) => Math.hypot(x - POND.x, z - POND.z) < POND.r - 0.3 || (x > 4 && Math.abs(z - creekZ(x)) < 1.6);
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), h = height(x, z); pos.setY(i, h);
    const ao = 0.55 + 0.45 * THREE.MathUtils.smoothstep(nearTree(x, z), 0, 2.2);       // gebackene Umgebungsverdeckung
    const tint = 0.85 + fbm(x * 0.02 + 3, z * 0.02 + 3, 8, 8, 3, 61) * 0.45;
    col.push(ao * tint, ao * tint * 1.04, ao * tint * 0.9);
    blend.push(wet(x, z) ? 1 : pathAt(x, z));
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('blend', new THREE.Float32BufferAttribute(blend, 1)); g.computeVertexNormals();
  const gm = std(T.grass, 40, 40);
  gm.onBeforeCompile = s => {
    s.uniforms.dirtMap = { value: T.dirt.map };
    s.vertexShader = 'attribute float blend; varying float vBlend;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n vBlend = blend;');
    s.fragmentShader = 'uniform sampler2D dirtMap; varying float vBlend;\n' + s.fragmentShader.replace('#include <map_fragment>', `vec4 gr = texture2D(map, vMapUv);
      vec4 gr2 = texture2D(map, vMapUv * 0.13);                       // gegen sichtbare Kachelung
      diffuseColor.rgb *= mix(gr.rgb * (0.6 + gr2.g * 2.6), texture2D(dirtMap, vMapUv).rgb, clamp(vBlend + (gr.g - 0.12) * 0.8 * step(0.02, vBlend), 0.0, 1.0));`);
  };
  const ground = new THREE.Mesh(g, gm); ground.receiveShadow = true; scene.add(ground);

  // Gras, Farne, Büsche, Blumen
  const green = () => new THREE.Color().setHSL(rnd(0.2, 0.3), rnd(0.45, 0.65), rnd(0.3, 0.46));
  const scatter = (n, make, ok = (x, z) => !wet(x, z)) => { n = Math.round(n * 1.8); const out = []; for (let i = 0; i < n * 3 && out.length < n; i++) { const x = rnd(-SIZE + 2, SIZE - 2), z = rnd(-SIZE + 2, SIZE - 2); if (ok(x, z)) out.push(make(x, z)); } return out; };
  const onGround = (x, z, s, y = 0) => mtx(V(x, height(x, z) + y, z), s, Qn().setFromAxisAngle(UP, rnd(0, 6.3)));
  const bladeMat = wind(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }), 0.09, true);
  instanced(scatter(Q.grass, (x, z) => { const h = rnd(0.18, 0.46); return { ...onGround(x, z, V(h, h, h), -0.02), c: green() }; }, (x, z) => !wet(x, z) && pathAt(x, z) < 0.55),
    tuftGeo(9, Q.detail < 1 ? 2 : 3, 0.45, 0.04), bladeMat, { cast: false, far: -Q.grassDist });
  const ferns = scatter(380 * Q.detail | 0, (x, z) => { const s = rnd(0.4, 0.85); return { ...onGround(x, z, V(s, s, s)), c: green() }; });
  instanced(ferns, tuftGeo(11, 4, 0.1, 0.11), bladeMat, { cast: false, far: -Q.grassDist * 1.5 });
  instanced(scatter(170 * Q.detail | 0, (x, z) => { const s = rnd(0.4, 0.95); return { ...onGround(x, z, V(s, s * 0.85, s), s * 0.35), c: tone(rnd()) }; }), crownGeo(14, 0.95), leafMat);
  const flowerCol = [0xff5a9c, 0xffd830, 0xfafafa, 0x8a68ff, 0xff7a30];
  const petals = new THREE.CircleGeometry(1, 10).rotateX(-Math.PI / 2), pp = petals.attributes.position;
  for (let i = 1; i < pp.count; i++) { const k = i % 2 ? 1 : 0.45; pp.setXYZ(i, pp.getX(i) * k, 0.25 * k, pp.getZ(i) * k); }
  const flowers = scatter(900 * Q.detail | 0, (x, z) => ({ x, z, h: rnd(0.14, 0.34) }));
  instanced(flowers.map(f => ({ ...onGround(f.x, f.z, V(0.065, 0.065, 0.065), f.h), c: new THREE.Color(flowerCol[rnd(0, 5) | 0]) })), petals, new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.6 }), { cast: false, far: -Q.grassDist });
  instanced(flowers.map(f => onGround(f.x, f.z, V(0.008, f.h, 0.008), f.h / 2)), new THREE.CylinderGeometry(1, 1, 1, 4), new THREE.MeshStandardMaterial({ color: 0x3a7020 }), { cast: false, far: -Q.grassDist });
  // Kieselsteine und kleine Pilze
  instanced(scatter(650 * Q.detail | 0, (x, z) => { const s = rnd(0.05, 0.16); return onGround(x, z, V(s, s * 0.6, s), 0.01); }), lumpy(new THREE.IcosahedronGeometry(1, 1), 0.4, 6), rockMat, { cast: false, far: -Q.grassDist });
  const cap = new THREE.SphereGeometry(1, 12, 6, 0, 6.283, 0, 1.6), shrooms = scatter(130, (x, z) => ({ x, z, s: rnd(0.05, 0.13) }));
  instanced(shrooms.map(f => ({ ...onGround(f.x, f.z, V(f.s, f.s * 0.8, f.s), f.s), c: new THREE.Color(rnd() < 0.5 ? 0xc8452a : 0xd8b070) })), cap, new THREE.MeshStandardMaterial({ roughness: 0.45, side: THREE.DoubleSide }), { cast: false, far: -Q.grassDist });
  instanced(shrooms.map(f => onGround(f.x, f.z, V(f.s * 0.3, f.s, f.s * 0.3), f.s / 2)), new THREE.CylinderGeometry(1, 1.4, 1, 7), new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.8 }), { cast: false, far: -Q.grassDist });

  // Trampolin-Pilze
  const stemMat = new THREE.MeshStandardMaterial({ color: 0xe8dcc0, roughness: 0.75, normalMap: T.fur.normalMap });
  for (const m of L.mushrooms) {
    const dome = new THREE.Mesh(new THREE.SphereGeometry(m.r, 40, 16, 0, 6.283, 0, 1.6), new THREE.MeshPhysicalMaterial({ color: m.color, roughness: 0.35, clearcoat: 0.6, side: THREE.DoubleSide, emissive: m.color, emissiveIntensity: 0.06 }));
    dome.position.copy(m.p); dome.castShadow = dome.receiveShadow = true;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(m.r * 0.28, m.r * 0.45, 0.8, 20), stemMat); stem.position.copy(m.p).y -= 0.35;
    const gills = new THREE.Mesh(new THREE.ConeGeometry(m.r * 0.97, m.r * 0.22, 40, 1, true), new THREE.MeshStandardMaterial({ color: 0xf0d8b8, flatShading: true, side: THREE.DoubleSide })); gills.position.copy(m.p).y += 0.05;
    scene.add(dome, stem, gills);
    instanced(Array.from({ length: 16 }, (_, k) => { const a = k * 2.4, t = 0.15 + (k % 5) * 0.2, n = V(Math.cos(a) * Math.sin(t), Math.cos(t), Math.sin(a) * Math.sin(t)); return mtx(m.p.clone().addScaledVector(n, m.r), V(0.11, 0.025, 0.11).multiplyScalar(0.7 + (k % 3) * 0.3), Qn().setFromUnitVectors(UP, n)); }), new THREE.SphereGeometry(1, 10, 6), stemMat);
  }

  // Lichtquellen: Laternen und Kristalle (leuchten nachts stärker)
  const glowTex = glowTexture(), glows = [];
  const glow = (p, color, size, base) => { const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.position.copy(p); s.scale.setScalar(size); scene.add(s); glows.push({ s, base }); };
  const lampMat = new THREE.MeshStandardMaterial({ color: 0x402000, emissive: 0xffa030, emissiveIntensity: 3 }), iron = new THREE.MeshStandardMaterial({ color: 0x2a2420, metalness: 0.8, roughness: 0.4 });
  for (const p of L.lanterns) {
    const g1 = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), lampMat); g1.position.copy(p); g1.scale.y = 1.3;
    const top = new THREE.Mesh(new THREE.ConeGeometry(0.17, 0.12, 8), iron); top.position.copy(p).y += 0.21; scene.add(g1, top);
    glow(p, 0xffa040, 1.8, 0.25);
  }
  for (const c of L.crystals) {
    const m = new THREE.MeshStandardMaterial({ color: c.color, emissive: c.color, emissiveIntensity: 2.2, roughness: 0.15, metalness: 0.2, flatShading: true });
    for (let i = 0; i < 3; i++) { const x = new THREE.Mesh(new THREE.OctahedronGeometry(0.1), m); x.position.copy(c.p).add(V(rnd(-0.18, 0.18), 0, rnd(-0.18, 0.18))); x.scale.set(1, rnd(1.6, 3.2), 1); x.rotation.set(rnd(-0.4, 0.4), 0, rnd(-0.4, 0.4)); scene.add(x); }
    glow(c.p, c.color, 1.3, 0.55);
  }
  if (Q.detail >= 1) for (const p of [L.lanterns[0], L.lanterns[1]]) { const l = new THREE.PointLight(0xffa050, 12, 12, 1.8); l.position.copy(p); scene.add(l); }

  // Affen-Camp: eigene Blender-Modelle
  const gltf = new GLTFLoader(), byName = {};
  for (const o of L.props) (byName[o.name] ||= []).push(o);
  for (const [name, list] of Object.entries(byName)) gltf.load(`/models/prop_${name}.glb`, ({ scene: model }) => {
    for (const o of list) {
      const m = model.clone(); m.position.copy(o.p); m.rotation.y = o.rot;
      m.traverse(x => { if (x.isMesh) x.castShadow = x.receiveShadow = true; }); scene.add(m);
    }
  });
  water(scene, T);
  mountains(scene, T, Q);
  const rays = godRays(scene, L);
  const particles = makeParticles(scene, Q, glowTex);

  let frame = 0;
  return (time, cam) => {
    uniforms.time.value = time;
    const day = 1 - uniforms.night.value;
    if (frame++ % 10 === 0) for (const c of chunks) {
      const s = c.mesh.boundingSphere, d = Math.hypot(cam.x - s.center.x, cam.z - s.center.z) - s.radius * 0.5;
      c.mesh.visible = c.near ? d < c.near : c.far < 0 ? d < -c.far : d >= c.far;
    }
    for (const g of glows) g.s.material.opacity = g.base * (0.35 + uniforms.night.value) * (0.9 + 0.1 * Math.sin(time * 7 + g.s.position.x));
    rays.update(day);
    particles.update(time);
  };
}

function water(scene) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, fog: true,
    uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...uniforms },
    vertexShader: `#include <fog_pars_vertex>
      uniform float time; varying vec3 vW; varying vec2 vUv;
      void main() { vUv = uv; vec4 w = modelMatrix * vec4(position, 1.0); w.y += sin(w.x * 2.1 + time * 1.7) * 0.015 + cos(w.z * 2.6 + time * 1.3) * 0.015;
        vW = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: `#include <fog_pars_fragment>
      uniform float time; uniform vec3 sunDir, sunColor, skyColor; uniform float night; varying vec3 vW; varying vec2 vUv;
      void main() {
        vec2 p = vW.xz; vec2 g = vec2(0.0);
        for (int i = 0; i < 4; i++) { float f = 1.3 + float(i) * 1.35; vec2 d = vec2(cos(float(i) * 2.4), sin(float(i) * 2.4));
          g += d * cos(dot(p, d) * f + time * (1.0 + float(i) * 0.45) + sin(p.x * 0.7 + p.y * 0.9)) * 0.055; }
        vec3 n = normalize(vec3(-g.x, 1.0, -g.y)), v = normalize(cameraPosition - vW), r = reflect(-v, n);
        float fres = 0.04 + 0.96 * pow(1.0 - max(dot(n, v), 0.0), 4.0);
        vec3 deep = vec3(0.005, 0.07, 0.09) * (1.0 - night * 0.6), sky = mix(skyColor * 1.4, skyColor * 0.55, clamp(r.y, 0.0, 1.0));
        vec3 c = mix(deep + vec3(0.0, 0.06, 0.05) * (1.0 - night), sky, fres);
        c += sunColor * pow(max(dot(r, sunDir), 0.0), 220.0) * 5.0;
        float edge = vUv.x > 1.5 ? abs(vUv.y - 0.5) * 2.0 : length(vUv - 0.5) * 2.0;
        float foam = smoothstep(0.9, 1.0, edge + sin(p.x * 5.0 + time * 2.0) * sin(p.y * 6.0 - time) * 0.07);
        c = mix(c, vec3(0.75) * (1.0 - night * 0.7), foam * 0.45);
        gl_FragColor = vec4(c, mix(0.72, 0.95, fres) * (1.0 - smoothstep(0.97, 1.08, edge)));
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }`
  });
  const level = height(POND.x, POND.z) + 1.25;
  const pool = new THREE.Mesh(new THREE.CircleGeometry(POND.r - 0.6, 64).rotateX(-Math.PI / 2), mat); pool.position.set(POND.x, level, POND.z); scene.add(pool);
  // Bach: Band entlang des Bachbetts (uv.x = 2 markiert Fluss)
  const p = [], uv = [], idx = [];
  for (let i = 0; i <= 171; i++) {
    const x = 6 + i * 0.48, z = creekZ(x), y = height(x, z) + 0.3;
    p.push(x, y, z - 1.3, x, y, z + 1.3); uv.push(2, 0, 2, 1);
    if (i) { const k = i * 2; idx.push(k - 2, k - 1, k, k - 1, k + 1, k); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
  scene.add(new THREE.Mesh(g, mat));
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(2.6, 5, 12, 24), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms,
    vertexShader: `uniform float time; varying vec2 vUv; void main() { vUv = uv; vec3 p = position; p.z += sin(uv.y * 14.0 + time * 6.0 + uv.x * 9.0) * 0.05 + pow(1.0 - uv.y, 2.0) * 0.6; gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0); }`,
    fragmentShader: `uniform float time, night; varying vec2 vUv;
      float h(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      void main() { float s = n(vec2(vUv.x * 22.0, vUv.y * 5.0 + time * 6.0)) * 0.6 + n(vec2(vUv.x * 48.0, vUv.y * 12.0 + time * 9.0)) * 0.4;
        float foam = smoothstep(0.45, 0.85, s) + smoothstep(0.22, 0.0, vUv.y);
        float a = (0.35 + foam * 0.6) * smoothstep(0.0, 0.15, vUv.x) * smoothstep(1.0, 0.85, vUv.x);
        gl_FragColor = vec4(mix(vec3(0.1, 0.42, 0.55), vec3(0.95), foam) * (1.0 - night * 0.7), a);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  fall.position.set(0, level + 2.5, POND.z - 5.9); scene.add(fall);
  const pad = new THREE.MeshStandardMaterial({ color: 0x2f8a38, roughness: 0.5 });
  for (let i = 0; i < 12; i++) { const a = i * 2.4, d = 1.8 + (i % 4) * 1.1, m = new THREE.Mesh(new THREE.CircleGeometry(0.28 + (i % 3) * 0.1, 20, 0.35, 5.8).rotateX(-Math.PI / 2), pad); m.position.set(POND.x + Math.cos(a) * d, level + 0.035, POND.z + Math.sin(a) * d); scene.add(m); }
}

function mountains(scene, T, Q) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, flatShading: Q.detail < 1 });
  for (const [radius, tall, seedM, n] of [[140, 28, 71, 0], [190, 52, 73, 1]]) {
    const g = new THREE.CylinderGeometry(radius, radius, 1, 160, 16, true), p = g.attributes.position, col = [];
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), t = p.getY(i) + 0.5, a = Math.atan2(z, x) / 6.2832 + 0.5;
      const peak = (fbm(a, 0.3, 9, 4, 5, seedM) - 0.25) * tall * 1.7, detail = fbm(a, t, 48, 8, 4, seedM + 5);
      const y = -4 + t * Math.max(5, peak), k = (radius + (1 - t) * 14 + (detail - 0.5) * 9) / radius; p.setXYZ(i, x * k, y, z * k);
      const c = new THREE.Color(n ? 0x5a6478 : 0x3a5a34).lerp(new THREE.Color(n ? 0x8a8c96 : 0x6a7058), detail);
      if (n && y > tall * 0.62 + detail * 6) c.set(0xf0f4fa);
      col.push(c.r, c.g, c.b);
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.computeVertexNormals();
    mat.side = THREE.BackSide; mat.shadowSide = THREE.BackSide;
    mat.onBeforeCompile = sh => sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', 'gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, 0.42);');   // Luftperspektive statt Volldunst
    const m = new THREE.Mesh(g, mat);
    const nr = g.attributes.normal; for (let i = 0; i < nr.count; i++) nr.setXYZ(i, -nr.getX(i), -nr.getY(i), -nr.getZ(i));
    scene.add(m);
  }
}

// Lichtstrahlen: additive Schäfte, die der Sonnenrichtung folgen (auch in VR günstig)
function godRays(scene, L) {
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { ...uniforms, power: { value: 1 } },
    vertexShader: `varying vec2 vUv; varying float vD; varying float vF; void main() { vUv = uv; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vec3 v = cameraPosition - w.xyz; vD = length(v);
      vec3 n = normalize(mat3(modelMatrix * instanceMatrix) * normal); vF = abs(dot(n, normalize(v))); gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float time, power; uniform vec3 sunColor; varying vec2 vUv; varying float vD; varying float vF;
      void main() { float a = sin(vUv.y * 3.14159) * vF * vF * smoothstep(2.0, 9.0, vD) * (1.0 - smoothstep(30.0, 55.0, vD));
        a *= 0.8 + 0.2 * sin(time * 0.7 + vUv.x * 25.0);
        gl_FragColor = vec4(sunColor * a * power * 0.04, 1.0);
        #include <colorspace_fragment>
      }`
  });
  const spots = [[2, -4], [-10, 8], [12, 14], [-18, -8], [18, -6], [4, 22], [-14, 30], [34, -8], [-40, 8], [10, -30], [28, 36], [-34, -30], [-6, -22], [40, 24]];
  const m = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.5, 1.5, 20, 16, 1, true), mat, spots.length); m.frustumCulled = false; scene.add(m);
  const last = V();
  return {
    update(day) {
      const d = uniforms.sunDir.value; mat.uniforms.power.value = day * (1.4 - Math.min(1, d.y));
      if (last.distanceTo(d) < 0.02) return; last.copy(d);
      const q = Qn().setFromUnitVectors(UP, V(d.x, Math.max(0.35, d.y), d.z).normalize());
      spots.forEach(([x, z], i) => { dummy.position.set(x, height(x, z), z).addScaledVector(V(0, 1, 0).applyQuaternion(q), 8); dummy.quaternion.copy(q); dummy.scale.setScalar(0.7 + (i % 3) * 0.3); dummy.scale.y = 1; dummy.updateMatrix(); m.setMatrixAt(i, dummy.matrix); });
      m.instanceMatrix.needsUpdate = true;
    }
  };
}

// Fallende Blätter, Staub, Glühwürmchen, Gischt
function makeParticles(scene, Q, glowTex) {
  const count = 220 * Q.detail | 0;
  const leaf = new THREE.InstancedMesh(new THREE.CircleGeometry(0.07, 5).scale(1, 0.55, 1), new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.8 }), count);
  const data = Array.from({ length: count }, (_, i) => { leaf.setColorAt(i, new THREE.Color().setHSL(rnd(0.07, 0.27), 0.7, 0.45)); return [rnd(-40, 40), rnd(0, 11), rnd(-40, 40), rnd(0.35, 0.8), rnd(0, 6.3)]; });
  leaf.frustumCulled = false; scene.add(leaf);
  const cloud = (n, size, color, make, additive = true) => {
    const a = new Float32Array(n * 3); for (let i = 0; i < n; i++) a.set(make(), i * 3);
    const p = new THREE.Points(new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(a, 3)), new THREE.PointsMaterial({ map: glowTex, color, size, transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending }));
    p.frustumCulled = false; scene.add(p); return p;
  };
  const spot = y0 => () => { const x = rnd(-45, 45), z = rnd(-45, 45); return [x, height(x, z) + rnd(0.3, y0), z]; };
  const flies = cloud(300 * Q.detail | 0, 0.16, 0xd8ff70, spot(3)), dust = cloud(700 * Q.detail | 0, 0.035, 0xfff0c0, spot(6));
  const level = height(POND.x, POND.z) + 1.25;
  const spray = cloud(90, 0.28, 0xdff4ff, () => [rnd(-1.4, 1.4), level + rnd(0, 0.8), POND.z - 5.2 + rnd(-0.4, 0.5)], false); spray.material.opacity = 0.55;
  const base = spray.geometry.attributes.position.array.slice();
  return {
    update(t) {
      data.forEach(([x, y, z, v, ph], i) => {
        const h = ((y - t * v) % 11 + 11) % 11;
        dummy.position.set(x + Math.sin(t + ph) * 0.8, height(x, z) + h, z + Math.cos(t * 0.8 + ph) * 0.8);
        dummy.rotation.set(t * v * 3 + ph, ph, Math.sin(t * 2 + ph)); dummy.scale.setScalar(1); dummy.updateMatrix(); leaf.setMatrixAt(i, dummy.matrix);
      });
      leaf.instanceMatrix.needsUpdate = true;
      flies.position.set(Math.sin(t * 0.3), Math.sin(t * 0.8) * 0.3, Math.cos(t * 0.23)); flies.material.opacity = 0.15 + uniforms.night.value * 0.85;
      dust.position.set(Math.sin(t * 0.1) * 2, Math.sin(t * 0.23) * 0.4, 0); dust.material.opacity = (1 - uniforms.night.value) * 0.5;
      const a = spray.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) { const k = (t * 1.3 + i * 0.137) % 1; a.setXYZ(i, base[i * 3] * (1 + k * 0.5), level + Math.sin(k * 3.14) * 0.7, base[i * 3 + 2] + k * 0.9); }
      a.needsUpdate = true;
    }
  };
}
