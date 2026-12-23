// Eigene Zusatz-Maps: Mine, Frostgipfel, Nebelsumpf (Kollision + Darstellung)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { height, addCollider, secrets, bouncers, SIZE } from './world.js';
import { makeTextures, glowTexture } from './textures.js';
import { triplanar, facetRock } from './scenery.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0);
export const MAPS = { forest: 'Wald', mine: 'Mine', frost: 'Frostgipfel', swamp: 'Sumpf', deep: 'Erzmine' };
let T = null, size = 0;

export function buildMap(group, Q, id, onCaught) {
  if (size !== Q.tex) T = makeTextures(size = Q.tex);
  let seed = { mine: 11, frost: 23, swamp: 37 }[id];
  const rnd = (a = 0, b = 1) => a + (b - a) * ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const G = (x, y, z) => V(x, height(x, z) + y, z), lists = {}, dummy = new THREE.Object3D();
  const add = (kind, pos, scale, quat) => { dummy.position.copy(pos); dummy.scale.copy(scale); dummy.quaternion.copy(quat || new THREE.Quaternion()); dummy.updateMatrix(); (lists[kind] ||= []).push(dummy.matrix.clone()); };
  function limb(a, b, r, kind = 'wood', solid = true) {
    const d = b.clone().sub(a), len = d.length();
    add(kind, a.clone().add(b).multiplyScalar(0.5), V(r, len, r), new THREE.Quaternion().setFromUnitVectors(UP, d.normalize()));
    add(kind + 'End', a, V(r, r, r)); add(kind + 'End', b, V(r, r, r));
    if (solid) addCollider(a, b, r);
  }
  const rock = (p, r, kind = 'rock') => { add(kind, p, V(r, r, r), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 6), rnd(0, 6), 0))); addCollider(p, p, r); };
  const free = (x, z) => Math.hypot(x, z) > 12;
  const glowTex = glowTexture();
  function lamp(p, color = 0xffa040, big = 2) {
    add('lamp', p, V(0.14, 0.18, 0.14));
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.7 }));
    s.position.copy(p); s.scale.setScalar(big); group.add(s);
  }
  // Randwand
  for (let i = -SIZE; i <= SIZE; i += 5) for (const [x, z] of [[i, -SIZE], [i, SIZE], [-SIZE, i], [SIZE, i]])
    add('rock', G(x, 1.5, z), V(4, rnd(5, id === 'mine' ? 14 : 9), 4));
  let update = () => {};
  const spots = (n, gap) => { const out = []; for (let i = 0; i < n * 20 && out.length < n; i++) { const x = rnd(-SIZE + 8, SIZE - 8), z = rnd(-SIZE + 8, SIZE - 8); if (free(x, z) && out.every(p => Math.hypot(p[0] - x, p[1] - z) > gap)) out.push([x, z]); } return out; };

  if (id === 'mine') {
    // Felssäulen mit Gerüsten, Stollen, Loren
    for (const [x, z] of spots(70, 10)) {
      let y = 0; const n = 2 + (rnd(0, 4) | 0);
      for (let i = 0; i < n; i++) { const r = 2.1 - i * 0.25; rock(G(x + rnd(-0.4, 0.4), y, z + rnd(-0.4, 0.4)), r); y += r * 1.1; }
      if (rnd() < 0.4) lamp(G(x + 2.4, 2, z));
    }
    for (const [x, z, a] of [[18, 0, 0], [-18, 4, 1.57], [0, 22, 0], [4, -26, 1.57], [-28, -24, 0.6], [30, 28, 2.2]]) {
      const dx = Math.cos(a) * 2, dz = Math.sin(a) * 2;          // Stollen aus Holzrahmen
      for (let i = -3; i <= 3; i++) {
        const cx = x - Math.sin(a) * i * 2, cz = z + Math.cos(a) * i * 2;
        for (const s of [-1, 1]) limb(G(cx + dx * s, -0.3, cz + dz * s), G(cx + dx * s, 3.1, cz + dz * s), 0.2);
        limb(G(cx - dx, 3, cz - dz), G(cx + dx, 3, cz + dz), 0.22);
        add('timber', G(cx, 3.32, cz), V(4.8, 0.22, 0.5), new THREE.Quaternion().setFromAxisAngle(UP, -a));
        if (i % 3 === 0) lamp(G(cx, 2.55, cz));
      }
      for (const s of [-0.9, 0.9]) limb(G(x + dx * s - Math.sin(a) * -6, 3.25, z + dz * s - Math.cos(a) * 6), G(x + dx * s - Math.sin(a) * 6, 3.25, z + dz * s + Math.cos(a) * 6), 0.25);
      secrets.push(G(x, 3.9, z));
    }
    for (const [x, z] of [[10, 9], [-11, -12], [22, -14], [-24, 20]]) {   // Loren
      for (const s of [-0.5, 0.5]) { limb(G(x - 0.8, 0.8, z + s), G(x + 0.8, 0.8, z + s), 0.18, 'iron'); limb(G(x + s * 1.6, 0.8, z - 0.5), G(x + s * 1.6, 0.8, z + 0.5), 0.18, 'iron'); }
      limb(G(x - 0.6, 0.45, z), G(x + 0.6, 0.45, z), 0.4, 'iron');
      for (const s of [-0.55, 0.55]) { limb(G(x - 9, 0.02, z + s), G(x + 9, 0.02, z + s), 0.06, 'iron', false); }
    }
    for (const [x, z] of spots(150, 3)) add('crystal', G(x, 0.25, z), V(0.14, rnd(0.3, 0.8), 0.14), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(-0.4, 0.4), 0, rnd(-0.4, 0.4))));
    // Grubenwächter: läuft eine feste Runde, für alle Spieler an derselben Stelle
    const warden = new THREE.Group(); group.add(warden);
    new GLTFLoader().load('/models/warden.glb', g => { warden.add(g.scene); });
    const eye = new THREE.PointLight(0xffa020, 14, 11, 1.6); eye.position.set(0, 1.7, 0.5); warden.add(eye);
    let grace = 6;
    update = (t, cam, dt) => {
      const a = (Date.now() / 1000 * 0.09) % (Math.PI * 2), x = Math.cos(a) * 17 + Math.cos(a * 3) * 4, z = Math.sin(a) * 17 + Math.sin(a * 2) * 4;
      const moveX = x - warden.position.x, moveZ = z - warden.position.z;
      warden.position.set(x, height(x, z) + Math.abs(Math.sin(t * 4)) * 0.08, z);
      if (moveX || moveZ) warden.rotation.y = Math.atan2(moveX, moveZ);
      warden.rotation.z = Math.sin(t * 4) * 0.05;
      grace -= dt;
      if (grace <= 0 && Math.hypot(cam.x - x, cam.z - z) < 1.2 && cam.y - warden.position.y < 3.2) { grace = 6; onCaught(); }
    };
  }

  if (id === 'frost') {
    // Felsnadeln mit Schneekappen, Hängebrücken, Eisseen, Hütte, Tannen
    const peaks = [[20, 0, 6], [32, 14, 9], [16, 26, 12], [-22, -6, 7], [-34, 10, 10], [-20, 28, 13], [0, -30, 8]];
    const tops = peaks.map(([x, z, h]) => {
      for (let y = 0, i = 0; y < h; i++) { const r = 2.6 - 1.4 * y / h; rock(G(x + Math.sin(i * 2) * 0.5, y, z + Math.cos(i * 2) * 0.5), r); y += r * 0.9; }
      const top = G(x, h + 0.7, z); rock(top, 1.6, 'snow'); secrets.push(top.clone().add(V(0, 2.2, 0))); return top;
    });
    for (const [a, b] of [[0, 1], [1, 2], [3, 4], [4, 5]]) {
      const p = tops[a].clone().add(V(0, 1.3, 0)), q = tops[b].clone().add(V(0, 1.3, 0)), side = q.clone().sub(p).cross(UP).normalize();
      const at = i => p.clone().lerp(q, i / 16).add(V(0, -Math.sin(i / 16 * Math.PI) * 1.4, 0));
      for (let i = 0; i <= 16; i++) limb(at(i).addScaledVector(side, -0.8), at(i).addScaledVector(side, 0.8), 0.2);
      for (let i = 0; i < 16; i++) for (const s of [-0.95, 0.95]) limb(at(i).addScaledVector(side, s).add(V(0, 0.9, 0)), at(i + 1).addScaledVector(side, s).add(V(0, 0.9, 0)), 0.06);
    }
    for (const [x, z] of spots(190, 4.5)) {                      // Tannen
      if (peaks.some(p => Math.hypot(p[0] - x, p[1] - z) < 5)) continue;
      const h = rnd(3.5, 7); limb(G(x, -0.3, z), G(x, h, z), 0.25, 'bark');
      for (let i = 0; i < 4; i++) { const y = 1.4 + i * (h - 1.4) / 4, r = 1.7 - i * 0.3; add('pine', G(x, y + 0.6, z), V(r, 1.6, r)); add('pineSnow', G(x, y + 1.12, z), V(r * 0.45, 0.6, r * 0.45)); }
    }
    for (let i = 0; i < 340; i++) { const x = rnd(-SIZE + 5, SIZE - 5), z = rnd(-SIZE + 5, SIZE - 5); add('drift', G(x, -0.1, z), V(rnd(0.3, 1.2), rnd(0.15, 0.4), rnd(0.3, 1.2))); }
    for (let i = 0; i < 6; i++) { const y = 0.2 + i * 0.36; limb(G(9, y, 13), G(15, y, 13), 0.2); for (const x of [9, 15]) limb(G(x, y, 13), G(x, y, 17), 0.2); }
    for (let i = -3; i <= 3; i++) limb(G(9 + i * 0.05, 2.5, 15 + i * 0.65), G(15, 2.5, 15 + i * 0.65), 0.35);
    lamp(G(12, 0.4, 15), 0xff7a20, 3.5); secrets.push(G(12, 3.6, 15));
  }

  if (id === 'swamp') {
    // Tote Bäume, Stelzenhäuser, Lianen, Seerosen, brusttiefes Wasser
    for (const [x, z] of spots(160, 6)) {
      const h = rnd(4, 9), lean = rnd(-1, 1), r = rnd(0.28, 0.55);
      let from = G(x, -1, z);
      for (let k = 1; k <= 3; k++) { const to = G(x + lean * k / 3 + (k < 3 ? rnd(-0.45, 0.45) : 0), h * k / 3, z + (k < 3 ? rnd(-0.45, 0.45) : 0)); limb(from, to, r * (1.15 - k * 0.2), 'bark'); from = to; }
      for (let k = 0; k < 4; k++) { const a = k * 1.6 + rnd(); limb(G(x, 0.5, z), G(x + Math.cos(a) * 1.6, -0.7, z + Math.sin(a) * 1.6), r * 0.45, 'bark', false); }
      for (let i = 0; i < 3; i++) { const a = rnd(0, 6.3), y = rnd(1.6, h - 0.5), from = G(x + lean * y / h, y, z), to = from.clone().add(V(Math.cos(a) * 2.4, rnd(0.3, 1.2), Math.sin(a) * 2.4)); limb(from, to, 0.13, 'bark'); if (i === 0) limb(to, to.clone().add(V(0, -rnd(1.5, 3), 0)), 0.05, 'vine'); }
    }
    const huts = [[16, 4, 2.8], [28, -8, 4], [-18, 14, 3.2], [-6, 30, 4.5], [-24, -20, 3], [8, -26, 3.6]];
    for (const [x, z, h] of huts) {
      const y = 0.4 + h;
      for (const sx of [-1.8, 1.8]) for (const sz of [-1.8, 1.8]) limb(V(x + sx, -2, z + sz), V(x + sx, y + 2.4, z + sz), 0.18);
      for (let i = -3; i <= 3; i++) limb(V(x - 2, y, z + i * 0.55), V(x + 2, y, z + i * 0.55), 0.3);
      for (let i = -3; i <= 3; i++) limb(V(x - 2.2, y + 2.5 + (3 - Math.abs(i)) * 0.25, z + i * 0.7), V(x + 2.2, y + 2.5 + (3 - Math.abs(i)) * 0.25, z + i * 0.7), 0.36, 'thatch');
      lamp(V(x, y + 1.9, z + 1.9), 0x9aff6a, 2.2); secrets.push(V(x, y + 0.9, z));
    }
    for (let i = 0; i + 1 < huts.length; i += 2) { const [a, b] = [huts[i], huts[i + 1]]; limb(V(a[0], a[2] + 0.4, a[1]), V(b[0], b[2] + 0.4, b[1]), 0.22); }
    const water = new THREE.Mesh(new THREE.PlaneGeometry(SIZE * 2, SIZE * 2).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x1c3a26, roughness: 0.12, metalness: 0.35, transparent: true, opacity: 0.82, normalMap: T.rock.normalMap.clone() }));
    water.material.normalMap.repeat.set(30, 30); water.material.normalMap.needsUpdate = true; water.material.normalScale.set(0.25, 0.25); water.position.y = -0.15; group.add(water);
    for (let i = 0; i < 420; i++) add('pad', V(rnd(-SIZE + 5, SIZE - 5), -0.13, rnd(-SIZE + 5, SIZE - 5)), V(rnd(0.2, 0.55), 0.02, rnd(0.2, 0.55)));
    for (const [x, z] of [[8, 6], [-9, -10], [20, 20]]) { const p = G(x, 1, z); add('cap', p, V(1.3, 1, 1.3)); limb(G(x, -0.5, z), p, 0.4, 'thatch', false); addCollider(p, p, 1.3); bouncers.push({ p, r: 1.3 }); }
    update = t => { water.material.normalMap.offset.set(t * 0.02, t * 0.013); };
  }

  // Geröll und Kleinteile: brechen die glatten Flächen auf
  const any = () => new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(0, 6), rnd(0, 6), rnd(0, 6)));
  const dense = Math.round(500 * Math.min(1.5, Q.detail + 0.3));
  for (let i = 0; i < dense; i++) { const x = rnd(-SIZE + 5, SIZE - 5), z = rnd(-SIZE + 5, SIZE - 5), s = rnd(0.06, 0.3); add(id === 'frost' ? (i % 3 ? 'drift' : 'rubble') : 'rubble', G(x, s * 0.2, z), V(s, s * 0.6, s), any()); }
  if (id === 'swamp') for (let i = 0; i < dense * 2; i++) { const x = rnd(-SIZE + 15, SIZE - 15), z = rnd(-SIZE + 15, SIZE - 15), y = height(x, z); if (y > 0.3 || y < -0.75) continue; add('reed', V(x, y + 0.4, z), V(0.035, rnd(0.6, 1.4), 0.035), new THREE.Quaternion().setFromEuler(new THREE.Euler(rnd(-0.2, 0.2), 0, rnd(-0.2, 0.2)))); }
  // Zerklüftete Steilwände am Rand
  for (let i = -SIZE; i <= SIZE; i += 3.5) for (const [x, z] of [[i, -SIZE + 2], [i, SIZE - 2], [-SIZE + 2, i], [SIZE - 2, i]]) add('rubble', G(x + rnd(-1, 1), rnd(0, 2), z + rnd(-1, 1)), V(rnd(2, 3.5), rnd(2.5, id === 'mine' ? 9 : 5), rnd(2, 3.5)), new THREE.Quaternion().setFromAxisAngle(UP, rnd(0, 6)));
  // Gelände
  const g = new THREE.PlaneGeometry(SIZE * 2, SIZE * 2, 150, 150).rotateX(-Math.PI / 2), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, height(pos.getX(i), pos.getZ(i)));
  g.computeVertexNormals();
  const soft = T.rock.normalMap.clone(); soft.repeat.set(24, 24); soft.needsUpdate = true;
  const ground = new THREE.Mesh(g, id === 'frost' ? new THREE.MeshStandardMaterial({ color: 0xa9bdd8, roughness: 0.85, normalMap: soft, normalScale: new THREE.Vector2(0.35, 0.35) })
    : triplanar(T.dirt, 0.22, id === 'swamp' ? 0.9 : 0, { color: { mine: 0xb0a096, swamp: 0x8a9a70 }[id] }));
  ground.receiveShadow = true; group.add(ground);

  const std = o => new THREE.MeshStandardMaterial({ roughness: 0.85, ...o });
  const woodMat = triplanar(T.wood, 0.6, 0, { vertexColors: false }), barkMat = triplanar(T.bark, 0.5, id === 'swamp' ? 0.6 : 0, id === 'swamp' ? { color: 0x9a9a8a } : {});
  const rockMat = triplanar(T.rock, 0.35, id === 'swamp' ? 0.8 : 0, { vertexColors: true, color: { mine: 0xd0a080, frost: 0xb8c8e0, swamp: 0x8a9080 }[id] });
  const cyl = new THREE.CylinderGeometry(1, 1, 1, 9), ball = new THREE.IcosahedronGeometry(1, 1), stone = facetRock(Q.detail < 1 ? 3 : 5, seed % 7), shard = facetRock(2, 3);
  const snow = std({ color: 0xd4e0f0, roughness: 0.6, flatShading: true }), iron = std({ color: 0x50505a, metalness: 0.75, roughness: 0.45 }), vine = std({ color: 0x3d6a24 });
  const thatch = std({ color: id === 'swamp' ? 0x7a6a30 : 0x8a6a40 });
  const kinds = {
    wood: [cyl, woodMat], woodEnd: [ball, woodMat], bark: [cyl, barkMat], barkEnd: [ball, barkMat], iron: [cyl, iron], ironEnd: [ball, iron], vine: [cyl, vine], vineEnd: [ball, vine], thatch: [cyl, thatch], thatchEnd: [ball, thatch],
    rock: [stone, rockMat], snow: [shard, snow], snowEnd: [ball, snow], drift: [shard, snow], rubble: [shard, rockMat], reed: [new THREE.ConeGeometry(1, 1, 4), std({ color: 0x8a9a40 })], timber: [new THREE.BoxGeometry(1, 1, 1), woodMat], lamp: [ball, std({ color: 0x302010, emissive: 0xffa030, emissiveIntensity: 3 })],
    crystal: [new THREE.OctahedronGeometry(1), std({ color: 0x40d8ff, emissive: 0x2090c0, emissiveIntensity: 2, roughness: 0.2 })],
    pine: [new THREE.ConeGeometry(1, 1, 9), std({ color: 0x1f4a38 })], pineSnow: [new THREE.ConeGeometry(1, 1, 9), snow],
    pad: [new THREE.CylinderGeometry(1, 1, 1, 14), std({ color: 0x3a7a30 })], cap: [new THREE.SphereGeometry(1, 24, 10, 0, 6.3, 0, 1.6), std({ color: 0x6a3a9a, roughness: 0.4, side: THREE.DoubleSide })]
  };
  for (const [kind, list] of Object.entries(lists)) {
    const m = new THREE.InstancedMesh(...kinds[kind], list.length);
    list.forEach((mtx, i) => m.setMatrixAt(i, mtx)); m.castShadow = !/lamp|crystal|pad/.test(kind); m.receiveShadow = true; m.computeBoundingSphere(); group.add(m);
  }
  if (id === 'mine') group.add(new THREE.HemisphereLight(0xffd0a0, 0x403028, 0.7));
  if (id === 'frost') for (const [x, z, r] of [[0, 14, 8], [-12, -18, 9], [26, -22, 10]]) {   // sichtbare Eisflächen
    const ice = new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), std({ color: 0x3f8fc0, roughness: 0.08, metalness: 0.5 })); ice.position.copy(G(x, 0.02, z)); ice.receiveShadow = true; group.add(ice);
  }
  return (t, cam, dt) => update(t, cam, dt);
}
