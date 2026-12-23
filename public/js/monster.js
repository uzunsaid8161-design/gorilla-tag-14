// Blasses, blutiges Monster mit offenem Maul (Modelle aus Blender)
import * as THREE from 'three';
import { KINDS, dress } from './newmonsters.js';
import { attach } from './models.js';

const std = o => new THREE.MeshStandardMaterial({ vertexColors: true, ...o });
const mats = { flesh: std({ roughness: 0.6 }), hole: std({ roughness: 1 }), gum: std({ roughness: 0.3 }), bone: std({ roughness: 0.35 }),
  claw: std({ roughness: 0.25 }), glow: new THREE.MeshBasicMaterial({ color: 0xff2410 }) };
export const slime = new THREE.MeshStandardMaterial({ color: 0x55e622, emissive: 0x1d6a08, roughness: 0.15 });
const ball = new THREE.SphereGeometry(1, 16, 12);

// Zusätze für alle Monsterarten: Hörner, Rückenstacheln, Reißzähne, große rote Augen, lange Krallen
const horn = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.35 });
const fang = new THREE.MeshStandardMaterial({ color: 0xd8cfa8, roughness: 0.3 });
const red = new THREE.MeshBasicMaterial({ color: 0xff1500, toneMapped: false, fog: false });   // leuchtet auch im Nebel
const cone = new THREE.ConeGeometry(1, 1, 7), up = new THREE.Vector3(0, 1, 0);
function spike(parent, mat, from, dir, len, r) {
  const d = new THREE.Vector3(...dir).normalize(), m = new THREE.Mesh(cone, mat);
  m.position.set(...from).addScaledVector(d, len / 2); m.scale.set(r, len, r); m.quaternion.setFromUnitVectors(up, d); parent.add(m);
}
function horrify(g) {
  for (const s of [-1, 1]) {
    spike(g.head, horn, [s * 0.11, 0.14, 0], [s * 0.7, 1, 0.2], 0.3, 0.045);
    spike(g.head, horn, [s * 0.17, 0.05, 0.03], [s, 0.3, 0.5], 0.17, 0.03);
    const eye = new THREE.Mesh(ball, red); eye.position.set(s * 0.06, 0.045, -0.2); eye.scale.set(0.033, 0.017, 0.012); eye.rotation.z = s * 0.45; g.head.add(eye);
  }
  for (let i = 0; i < 6; i++) {
    const x = (i - 2.5) * 0.028, long = i === 1 || i === 4 ? 0.11 : 0.05;
    spike(g.head, fang, [x, -0.055, -0.19], [0, -1, -0.15], long, 0.011);
    spike(g.head, fang, [x, -0.15, -0.18], [0, 1, -0.2], long * 0.6, 0.009);
  }
  for (let i = 0; i < 5; i++) spike(g.body, horn, [0, -0.08 - i * 0.08, 0.2], [0, 0.6, 1], 0.24 - i * 0.025, 0.035);
  for (const s of [-1, 1]) spike(g.body, horn, [s * 0.25, -0.14, 0.05], [s, 1, 0.3], 0.2, 0.04);
  for (const h of g.hands) for (let i = 0; i < 4; i++) spike(h, horn, [(i - 1.5) * 0.045, -0.01, -0.13], [(i - 1.5) * 0.15, -0.45, -1], 0.16, 0.013);
}

export function makeMonster(g, v = 0) {
  g.head.clear(); g.body.clear(); g.hatGroup = null;
  g.custom = v % 5 > 0;                              // 0 = Bleich, 1–4 = neue Arten
  if (g.custom) dress(g, KINDS[v % 5 - 1]);
  else {
  attach(g.head, 'monster_head', mats); attach(g.body, 'monster_body', mats);
  g.hands.forEach((h, i) => { h.clear(); attach(h, `monster_hand_${i ? 'r' : 'l'}`, mats); });
  g.arms.forEach(a => { a[0].geometry = attach(new THREE.Group(), 'monster_upper', mats).children[0].geometry;
    a[1].geometry = attach(new THREE.Group(), 'monster_fore', mats).children[0].geometry;
    a[0].material = a[1].material = mats.flesh; });
  for (const m of [g.fur, g.joint, g.back, g.skin]) m.color.setHex(0x66737c);
  g.fur.emissive.setHex(0);
  }
  horrify(g);
  g.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  // Halsstumpf, erst beim Abreißen sichtbar
  const stump = new THREE.Group(); g.body.add(stump); stump.visible = false;
  for (let i = 0; i < 8; i++) {
    const m = new THREE.Mesh(ball, slime); stump.add(m);
    m.position.set(i ? Math.cos(i) * 0.07 : 0, i ? -0.1 - (i % 3) * 0.02 : -0.08, 0.04 + (i ? Math.sin(i) * 0.07 : 0));
    m.scale.set(i ? 0.018 : 0.09, i ? 0.045 : 0.03, i ? 0.018 : 0.09);
  }
  return stump;
}
