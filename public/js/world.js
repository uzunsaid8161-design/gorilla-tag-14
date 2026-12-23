// Deterministische Wald-Map: alle Kollider sind Kapseln (Kugel = Kapsel der Länge 0)
import * as THREE from 'three';

export const SIZE = 90;                     // halbe Kantenlänge
export const colliders = [];
export const secrets = [];                  // goldene Bananen
export const bouncers = [];                 // Trampolin-Pilze {p, r}
export const POND = { x: 0, z: -34, r: 8 };
// Bach vom Teich Richtung Osten
export const creekZ = x => -34 + Math.sin((x - 6) * 0.16) * 3.5;
const CELL = 4, grid = new Map();
let seed = 1337;
const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);

export let MAP = 'forest';
export function setMap(id) { MAP = id; colliders.length = secrets.length = bouncers.length = 0; grid.clear(); seed = 1337; }
export const iceAt = p => MAP === 'frost' && [[0, 14, 8], [-12, -18, 9], [26, -22, 10]].some(c => Math.hypot(p.x - c[0], p.z - c[1]) < c[2]) && p.y < height(p.x, p.z) + 0.3;
export const inWater = p => MAP === 'swamp' && height(p.x, p.z) < -0.3 && p.y < 0.8;
export function height(x, z) {
  if (MAP === 'deep') { const step = v => Math.max(0, Math.min(1, v / 8)); return -4 * step(-z - 30) - 4 * step(-z - 60); }
  if (MAP !== 'forest') {
    const d = Math.hypot(x, z), a = Math.atan2(z, x), shore = d + Math.sin(a * 5) * 1.7 + Math.sin(a * 11 + 2) * 0.9, flat = Math.min(1, d / 14), n = Math.sin(x * 0.13) * Math.cos(z * 0.11);
    if (MAP === 'mine') return n * 0.35 * flat;
    if (MAP === 'swamp') return shore < 11 ? 0.15 : 0.15 - 0.85 * Math.min(1, (shore - 11) / 3) + Math.max(0, n - 0.45) * 2.5;
    const ice = [[0, 14, 8], [-12, -18, 9], [26, -22, 10]].reduce((a, c) => Math.min(a, Math.max(0, Math.min(1, (Math.hypot(x - c[0], z - c[1]) - c[2]) / 4))), 1);
    return (n * 1.4 + Math.sin(x * 0.05 + z * 0.06)) * flat * ice;
  }
  const flat = Math.min(1, Math.hypot(x, z) / 14);
  const d = Math.hypot(x - POND.x, z - POND.z) / POND.r, dip = d < 1 ? (1 - d * d) ** 2 * 1.8 : 0;
  return (Math.sin(x * 0.11) * Math.cos(z * 0.09) * 1.6 + Math.sin(x * 0.05 + z * 0.07) * 1.2) * flat - dip - creek(x, z);
}
function creek(x, z) {
  if (x < 4 || x > 88) return 0;
  const d = Math.abs(z - creekZ(x)) / 2;
  return d < 1 ? (1 - d * d) ** 2 * 0.55 * Math.min(1, (x - 4) / 3) : 0;
}
export function addCollider(a, b, r) {
  const c = { a, b, r }; colliders.push(c);
  for (let i = Math.floor((Math.min(a.x, b.x) - r - 1) / CELL); i <= Math.floor((Math.max(a.x, b.x) + r + 1) / CELL); i++)
    for (let j = Math.floor((Math.min(a.z, b.z) - r - 1) / CELL); j <= Math.floor((Math.max(a.z, b.z) + r + 1) / CELL); j++) {
      const k = i * 1000 + j; (grid.get(k) || grid.set(k, []).get(k)).push(c);
    }
}
const _ab = new THREE.Vector3(), _q = new THREE.Vector3(), _n = new THREE.Vector3();
// Schiebt Kugel (p, radius) aus der Welt heraus. Gibt Kontaktnormale zurück oder null.
export function collide(p, radius, out) {
  let hit = false; out.set(0, 0, 0);
  for (let it = 0; it < 2; it++) {
    const list = grid.get(Math.floor(p.x / CELL) * 1000 + Math.floor(p.z / CELL));
    if (list) for (const c of list) {
      _ab.subVectors(c.b, c.a);
      const l = _ab.lengthSq(), t = l ? THREE.MathUtils.clamp(_q.subVectors(p, c.a).dot(_ab) / l, 0, 1) : 0;
      _q.copy(c.a).addScaledVector(_ab, t);
      _n.subVectors(p, _q);
      const d = _n.length(), min = c.r + radius;
      if (d < min && d > 1e-6) { _n.divideScalar(d); p.addScaledVector(_n, min - d); out.add(_n); hit = true; }
    }
    const h = height(p.x, p.z) + radius;
    if (p.y < h) {
      p.y = h; hit = true;
      const e = 0.2;
      out.add(_n.set(height(p.x - e, p.z) - height(p.x + e, p.z), 2 * e, height(p.x, p.z - e) - height(p.x, p.z + e)).normalize());
    }
  }
  const lim = SIZE - 1 - radius;
  if (Math.abs(p.x) > lim) { out.x -= Math.sign(p.x); p.x = THREE.MathUtils.clamp(p.x, -lim, lim); hit = true; }
  if (Math.abs(p.z) > lim) { out.z -= Math.sign(p.z); p.z = THREE.MathUtils.clamp(p.z, -lim, lim); hit = true; }
  return hit ? out.normalize() : null;
}

// Erzeugt Layout + Kollision. Alle Spieler erhalten unabhängig von der Grafikstufe dieselbe Map.
export function buildLayout() {
  const V = (x, y, z) => new THREE.Vector3(x, y, z);
  const L = { trunks: [], vines: [], planks: [], rocks: [], crowns: [], roots: [], mushrooms: [], lanterns: [], crystals: [], trees: [] };
  const G = (x, y, z) => V(x, height(x, z) + y, z);
  function limb(a, b, r, kind = 'trunks', solid = true, taper = 1) { L[kind].push({ a, b, r, taper }); if (solid) addCollider(a, b, r); }
  const rock = (p, r, tint = 1) => { L.rocks.push({ p, r, tint, rot: [rnd(0, 6), rnd(0, 6), rnd(0, 6)] }); addCollider(p, p, r); };
  const leaves = (p, r, hue = rnd()) => L.crowns.push({ p, r, hue });

  function tree(x, z, h, r) {
    L.trees.push({ x, z, r });
    limb(G(x, -0.5, z), G(x, h, z), r, 'trunks', true, 0.72);
    const hue = rnd();
    for (let i = 0; i < 5; i++) { const a = i * 1.26 + rnd(); limb(G(x, r * 1.4, z), G(x + Math.cos(a) * r * 3, -0.15, z + Math.sin(a) * r * 3), r * 0.42, 'roots', false, 0.2); }
    for (let i = 0, n = rnd(2, 5) | 0; i < n; i++) {
      const y = 1.6 + (h - 2.4) * (i + rnd()) / n, ang = i * 2.4 + rnd(), len = rnd(1.6, 3.4);
      const end = G(x + Math.cos(ang) * len, y + rnd(0.1, 0.9), z + Math.sin(ang) * len);
      limb(G(x, y, z), end, r * 0.35, 'trunks', true, 0.75);
      leaves(end.clone().add(V(0, 0.7, 0)), rnd(0.9, 1.4), hue);
    }
    leaves(G(x, h + 0.8, z), rnd(2.2, 3.2), hue);
  }
  const zones = [[0, 0, 7], [22, -20, 9], [-28, 18, 9], [-20, -24, 6], [25, 25, 9], [0, 30, 8], [-32, -6, 10], [POND.x, POND.z, 10], [13, 16, 10]];
  const free = (x, z) => !zones.some(q => Math.hypot(x - q[0], z - q[1]) < q[2]) && !(x > 4 && Math.abs(z - creekZ(x)) < 2.5);
  const spots = [];
  for (let i = 0; i < 2200 && spots.length < 250; i++) {
    const x = rnd(-SIZE + 4, SIZE - 4), z = rnd(-SIZE + 4, SIZE - 4);
    if (!free(x, z) || spots.some(t => Math.hypot(x - t[0], z - t[1]) < 5)) continue;
    spots.push([x, z]); tree(x, z, rnd(5, 11), rnd(0.28, 0.6));
  }
  [[6, 4], [-6, 5], [5, -7]].forEach(([x, z]) => tree(x, z, 8, 0.45));
  for (let i = 0; i < 70; i++) { const x = rnd(-55, 55), z = rnd(-55, 55), r = rnd(0.4, 1.7); if (free(x, z)) rock(G(x, r * 0.3, z), r); }

  function cave(cx, cz, R, door) {
    const y = height(cx, cz);
    for (let ring = 0; ring < 5; ring++) {
      const el = ring * 0.31, n = Math.max(1, Math.round(R * Math.cos(el) * 6.28 / 1.2));
      for (let i = 0; i < n; i++) {
        const a = i / n * 6.283 + ring * 0.2;
        if (ring < 2 && Math.abs(Math.atan2(Math.sin(a - door), Math.cos(a - door))) < 0.42) continue;
        rock(V(cx + Math.cos(a) * R * Math.cos(el), y + R * Math.sin(el), cz + Math.sin(a) * R * Math.cos(el)), 0.95, 0.75);
      }
    }
    rock(V(cx, y + R + 0.1, cz), 1.3, 0.75);
    secrets.push(V(cx - Math.cos(door) * (R - 1.7), y + 0.6, cz - Math.sin(door) * (R - 1.7)));
    for (let i = 0; i < 9; i++) { const a = door + 1 + i * 0.53; L.crystals.push({ p: G(cx + Math.cos(a) * (R - 1.15), 0.15 + (i % 3) * 0.1, cz + Math.sin(a) * (R - 1.15)), color: i % 2 ? 0x40e8ff : 0xb060ff }); }
    L.lanterns.push(V(cx + Math.cos(door) * (R + 1.15), y + 2.3, cz + Math.sin(door) * (R + 1.15)));
  }
  cave(22, -20, 5, 2.4);
  cave(-28, 18, 4.5, -0.6);
  for (let i = 1; i < 14; i++) { const a = i / 14 * 6.283, x = -20 + Math.cos(a) * 1.8, z = -24 + Math.sin(a) * 1.8; limb(G(x, -0.5, z), G(x, 6 + (i % 3) * 0.4, z), 0.42); }
  secrets.push(G(-20, 0.6, -24));
  L.crystals.push({ p: G(-20, 0.1, -23.2), color: 0xffc040 });

  const decks = [[25, 25, 3.5], [32, 20, 5.5], [20, 33, 7.5]];
  for (const [x, z, h] of decks) {
    const y = height(x, z) + h;
    limb(G(x, -0.5, z), V(x, y + 3, z), 0.55);
    for (let i = -2; i <= 2; i++) limb(V(x - 1.8, y, z + i * 0.6), V(x + 1.8, y, z + i * 0.6), 0.32, 'planks');
    leaves(V(x, y + 4, z), 2.8);
    limb(V(x + 2, y + 2.6, z), V(x + 2, y - h + 1, z), 0.07, 'vines');
    limb(V(x, y + 2.6, z), V(x + 2, y + 2.6, z), 0.18);
    L.lanterns.push(V(x + 1.2, y + 2.1, z));
  }
  for (let i = 0; i < 2; i++) { const [a, b] = [decks[i], decks[i + 1]]; limb(G(a[0], a[2], a[1]), G(b[0], b[2], b[1]), 0.25, 'planks'); }
  secrets.push(G(20, 8.4, 33.9));
  let y = 0;
  for (let i = 0; i < 9; i++) { const r = 2.4 - i * 0.2; rock(G(Math.sin(i * 1.7) * 0.6, y, 30 + Math.cos(i * 1.7) * 0.6), r, 1.1); y += r * 0.95; }
  secrets.push(G(0, y + 0.6, 30));
  limb(G(-5, -0.5, -14), G(-5, 6, -14), 0.35); limb(G(7, -0.5, -14), G(7, 6, -14), 0.35);
  limb(G(-5, 5.6, -14), G(7, 5.6, -14), 0.14);
  for (let x = -2.5; x <= 5; x += 2.5) limb(G(x, 5.6, -14), G(x, 1.4, -14), 0.06, 'vines');
  L.lanterns.push(G(-5, 4, -13.5), G(7, 4, -13.5));
  limb(G(-10, 0.5, 8), G(-15, 1.8, 14), 0.5); limb(G(12, 0.4, 10), G(17, 0.4, 7), 0.6);
  {                                                             // Weltenbaum
    const x = -32, z = -6, base = height(x, z);
    limb(G(x, -1, z), V(x, base + 15, z), 1.6, 'trunks', true, 0.85);
    for (let i = 0; i < 8; i++) { const a = i * 0.785; limb(G(x, 2.6, z), G(x + Math.cos(a) * 4.5, -0.3, z + Math.sin(a) * 4.5), 0.75, 'roots', false, 0.2); }
    for (let i = 0; i < 17; i++) {
      const a = i * 0.8, y = base + 0.9 + i * 0.75, end = V(x + Math.cos(a) * 3.6, y, z + Math.sin(a) * 3.6);
      limb(V(x + Math.cos(a) * 1.2, y, z + Math.sin(a) * 1.2), end, 0.3);
      if (i % 4 === 3) leaves(end.clone().add(V(0, -0.8, 0)), 1, 0.5);
    }
    for (let i = 0; i < 10; i++) { const a = i * 0.628; limb(V(x, base + 14, z), V(x + Math.cos(a) * 3.4, base + 14, z + Math.sin(a) * 3.4), 0.42, 'planks'); }
    for (let i = 0; i < 6; i++) leaves(V(x + Math.cos(i) * 3.5, base + 17.5 + (i % 2), z + Math.sin(i) * 3.5), 2.8, 0.45);
    leaves(V(x, base + 19, z), 3.8, 0.45);
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.4; limb(V(x + Math.cos(a) * 3.4, base + 13.8, z + Math.sin(a) * 3.4), V(x + Math.cos(a) * 3.4, base + 6, z + Math.sin(a) * 3.4), 0.07, 'vines'); }
    secrets.push(V(x + 2.4, base + 15, z));
    L.lanterns.push(V(x + 1.9, base + 2.2, z), V(x - 2, base + 15.6, z));
  }
  [[-9, -5], [14, -4], [-12, 26], [30, 4], [8, -24], [-38, -30]].forEach(([x, z], i) => {
    const r = 1.1 + (i % 3) * 0.25, y = height(x, z) + 0.5, c = V(x, y, z);
    addCollider(c, c, r); bouncers.push({ p: c, r }); L.mushrooms.push({ p: c, r, color: i % 2 ? 0x8a30c8 : 0xc8201c });
  });
  for (let i = -3; i <= 3; i++) for (let k = 0; k < 4 - Math.abs(i) * 0.6; k++) rock(V(i * 1.6, height(POND.x, POND.z) + 1.25 + k * 1.4, POND.z - 7.2 - k * 0.15), 1.15, 0.85);
  secrets.push(V(0, height(POND.x, POND.z) + 1.95, POND.z - 4.6));
  // Affen-Camp (Blender-Modelle aus blender/props.py) mit passender Kollision
  L.props = [];
  const prop = (name, x, z, rot, caps = []) => {
    const o = G(x, 0, z), c = Math.cos(rot), s = Math.sin(rot), at = (px, py, pz) => V(o.x + px * c + pz * s, o.y + py, o.z - px * s + pz * c);
    L.props.push({ name, p: o, rot });
    for (const [a, b, r] of caps) addCollider(at(...a), at(...b), r);
  };
  const hut = [];
  for (let i = 0; i < 7; i++) { const y = 0.18 + i * 0.34; hut.push([[-2.3, y, -1.6], [2.3, y, -1.6], 0.2]);
    for (const x of [-2, 2]) { if (i < 2 || i > 4) hut.push([[x, y, -1.85], [x, y, 1.7], 0.2]); else hut.push([[x, y, -1.85], [x, y, -0.5], 0.2], [[x, y, 0.7], [x, y, 1.7], 0.2]); } }
  for (const s of [-1, 1]) for (let row = 0; row < 6; row++) { const x = s * (2.45 - row * 0.43), y = 2.45 + row * 0.25; hut.push([[x, y, -2], [x, y, 1.9], 0.18]); }
  hut.push([[0, 3.9, -2.2], [0, 3.9, 2.2], 0.16]);
  prop('hut', 13, 11, 0, hut);
  const tw = [];
  for (const x of [-1.3, 1.3]) for (const z of [-1.3, 1.3]) tw.push([[x, -0.3, z], [x, 5.6, z], 0.18]);
  for (const y of [1.7, 3.4, 4.9]) tw.push([[-1.3, y, -1.3], [1.3, y, -1.3], 0.1], [[-1.3, y, 1.3], [1.3, y, 1.3], 0.1], [[-1.3, y, -1.3], [-1.3, y, 1.3], 0.1]);
  for (let i = 0; i < 6; i++) tw.push([[-1.3 + i * 0.52, 3.95, -1.35], [-1.3 + i * 0.52, 3.95, 1.35], 0.22]);
  prop('tower', 19, 16, 0, tw);
  prop('campfire', 12, 17, 0, [0, 1, 2].map(i => { const a = i * 2.1 + 0.5, c = Math.cos(a), s = Math.sin(a); return [[c * 1.7 - s * 0.6, 0.22, s * 1.7 + c * 0.6], [c * 1.7 + s * 0.6, 0.22, s * 1.7 - c * 0.6], 0.23]; }));
  L.lanterns.push(G(12, 0.45, 17));
  for (const [x, z] of [[9.8, 11], [9.4, 12], [16.2, 10.4]]) prop('barrel', x, z, x, [[[0, 0.3, 0], [0, 0.6, 0], 0.43]]);
  for (const [x, z, r] of [[16.3, 11.6, 0.3], [16.6, 12.5, 1.1], [13.2, 10.1, 0]]) prop('crate', x, z, r, [[[0, 0.4, 0], [0, 0.4, 0], 0.48]]);
  prop('sign', 6.5, 9, 0.6, [[[0, 0, 0], [0, 2, 0], 0.12]]);
  for (const [x, z] of [[8, 19], [16, 21], [7, 15]]) prop('stump', x, z, x, [[[0, -0.2, 0], [0, 0.15, 0], 0.52]]);
  // Galgen mit Reifenschaukel zum Schwingen
  limb(G(8.6, -0.3, 22), G(8.6, 3.8, 22), 0.22); limb(G(8.6, 3.6, 22), V(11, height(8.6, 22) + 3.6, 22), 0.15);
  const top = V(10.7, height(8.6, 22) + 3.55, 22); L.props.push({ name: 'swing', p: top, rot: 0 });
  addCollider(top, V(top.x, top.y - 2.2, top.z), 0.06); addCollider(V(top.x - 0.45, top.y - 3.05, top.z), V(top.x + 0.45, top.y - 3.05, top.z), 0.16);
  return L;
}
