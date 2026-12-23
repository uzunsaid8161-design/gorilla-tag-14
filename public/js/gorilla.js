import * as THREE from 'three';
import { makeTextures } from './textures.js';
import { attach } from './models.js';

export const COLORS = [['Braun', 0x7a4a28, 0], ['Schwarz', 0x2b2b30, 0], ['Blau', 0x2878e0, 0], ['Grün', 0x35b050, 20], ['Pink', 0xf060b0, 30], ['Gelb', 0xf0c020, 40], ['Lila', 0x8a4ae0, 50], ['Weiß', 0xe8e8f0, 80], ['Türkis', 0x20c8c0, 100]];
export const HATS = [['Ohne', 0], ['Cap', 25], ['Partyhut', 35], ['Kopfhörer', 60], ['Brille', 45], ['Hörner', 90], ['Krone', 150], ['Weihnachtsmütze', 999], ['Rentiergeweih', 999]];

// eigene Farbe vom Computer: drei Ziffern Rot, Grün, Blau (0-9)
const rgbColor = n => [n / 100 | 0, (n / 10 | 0) % 10, n % 10].reduce((hex, v) => hex * 256 + v * 28, 0);
const SILVER = new THREE.Color(0xd0d0d8);
let furMaps = null;
function M(color, extra) {
  furMaps ||= makeTextures(256).fur;
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.78, metalness: 0, normalMap: furMaps.normalMap, map: furMaps.map, ...extra });
  m.normalScale.set(0.55, 0.55);
  m.onBeforeCompile = s => {                       // natürlicher Verlauf + Fell-Randschimmer
    s.fragmentShader = s.fragmentShader.replace('#include <opaque_fragment>', `float rim = pow(1.0 - saturate(dot(normal, normalize(vViewPosition))), 3.0);
      vec3 wN = inverseTransformDirection(normal, viewMatrix);
      outgoingLight *= 0.82 + 0.28 * saturate(wN.y * 0.5 + 0.5);
      outgoingLight += diffuseColor.rgb * rim * 0.9;
      #include <opaque_fragment>`);
  };
  return m;
}
const ball = new THREE.SphereGeometry(1, 24, 16), cyl = new THREE.CylinderGeometry(1, 1, 1, 8), cone = new THREE.ConeGeometry(1, 1, 12), box = new THREE.BoxGeometry(1, 1, 1);
const limbGeo = new THREE.CylinderGeometry(0.85, 1.1, 1, 10), foreGeo = new THREE.CylinderGeometry(0.78, 0.9, 1, 10);

function part(parent, mat, x, y, z, sx, sy = sx, sz = sx, geo = ball) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.scale.set(sx, sy, sz); parent.add(m); return m;
}
function hat(i) {
  const g = new THREE.Group();
  if (i === 1) { const m = M(0xd02020); part(g, m, 0, 0.17, 0, 0.17, 0.09, 0.17); part(g, m, 0, 0.17, -0.2, 0.16, 0.025, 0.16, box); }
  if (i === 2) { part(g, M(0xff40a0), 0, 0.31, 0, 0.1, 0.28, 0.1, cone); part(g, M(0xffff40), 0, 0.46, 0, 0.035); }
  if (i === 3) { const m = M(0x222228, { metalness: 0.6, roughness: 0.3, normalMap: null, map: null }); part(g, m, -0.21, 0, 0, 0.05, 0.09, 0.09); part(g, m, 0.21, 0, 0, 0.05, 0.09, 0.09); part(g, m, 0, 0.21, 0, 0.42, 0.03, 0.05, box); }
  if (i === 4) { const m = M(0x101014, { metalness: 0.9, roughness: 0.08, normalMap: null, map: null }); part(g, m, -0.07, 0.04, -0.235, 0.1, 0.06, 0.02, box); part(g, m, 0.07, 0.04, -0.235, 0.1, 0.06, 0.02, box); part(g, m, 0, 0.055, -0.235, 0.05, 0.015, 0.015, box); }
  if (i === 5) for (const s of [-1, 1]) part(g, M(0xeee8d0), s * 0.13, 0.22, 0, 0.045, 0.18, 0.045, cone).rotation.z = -s * 0.5;
  if (i === 6) { const m = M(0xffc820, { metalness: 1, roughness: 0.2, normalMap: null, map: null }); part(g, m, 0, 0.19, 0, 0.12, 0.05, 0.12, cyl); for (let k = 0; k < 6; k++) part(g, m, Math.cos(k * 1.047) * 0.1, 0.26, Math.sin(k * 1.047) * 0.1, 0.03, 0.09, 0.03, cone); }
  if (i === 7) { const r = M(0xd01828), w = M(0xf8f8ff); part(g, w, 0, 0.17, 0, 0.19, 0.04, 0.19, cyl); part(g, r, 0.02, 0.31, 0, 0.16, 0.25, 0.16, cone).rotation.z = -0.25; part(g, w, 0.055, 0.43, 0, 0.05); }
  if (i === 8) { const b = M(0x8a5a2c); for (const s of [-1, 1]) { part(g, b, s * 0.13, 0.27, 0, 0.022, 0.24, 0.022, cyl).rotation.z = -s * 0.4; part(g, b, s * 0.2, 0.3, 0, 0.018, 0.13, 0.018, cyl).rotation.z = -s * 1.2; } part(g, M(0xe0202a), 0, -0.055, -0.27, 0.035); }
  return g;
}
function label(text) {
  const c = document.createElement('canvas'); c.width = 256; c.height = 64;
  const x = c.getContext('2d'); x.font = 'bold 36px sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.lineWidth = 6; x.strokeText(text, 128, 32); x.fillStyle = '#fff'; x.fillText(text, 128, 32);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t })); s.scale.set(0.9, 0.225, 1); return s;
}

export class Gorilla {
  constructor(scene, name, self = false) {
    this.root = new THREE.Group(); scene.add(this.root);
    queueMicrotask(() => this.root.traverse(o => { if (o.isMesh) o.castShadow = o.receiveShadow = true; }));
    const fx = { map: null, normalMap: null, vertexColors: true };   // Modelle haben Vertexfarben statt UVs
    this.fur = M(0x7a4a28, fx); this.skin = M(0x4a3a36, fx); this.back = M(0xb8b8c0, fx);
    this.eye = new THREE.MeshBasicMaterial({ color: 0x1a0c04, vertexColors: true }); this.white = new THREE.MeshBasicMaterial({ color: 0xf4f0e8, vertexColors: true });
    const dark = this.dark = M(0x140c0a, fx);
    const mats = { fur: this.fur, skin: this.skin, back: this.back, eye: this.eye, white: this.white, dark };
    this.head = new THREE.Group(); this.body = new THREE.Group();
    this.hands = ['l', 'r'].map(s => attach(new THREE.Group(), `gorilla_hand_${s}`, mats));
    const limb = name => { const m = attach(new THREE.Group(), name, mats).children[0]; this.root.add(m); return m; };
    this.arms = [0, 1].map(() => [limb('gorilla_upper'), limb('gorilla_fore'), part(this.root, this.fur, 0, 0, 0, 0.085), part(this.root, this.fur, 0, 0, 0, 0.115)]);
    for (const a of this.arms) for (const j of a.slice(2)) j.material = this.joint ||= M(0x7a4a28);
    this.root.add(this.head, this.body, ...this.hands);
    attach(this.body, 'gorilla_body', mats);
    if (!self) {                                                  // eigener Kopf wird nicht gerendert
      attach(this.head, 'gorilla_head', mats);
      this.tag = label(name); this.root.add(this.tag);
    }
    this.self = self; this.hatGroup = null; this.look = '';
  }
  setLook(color, hatId, infected) {
    const key = `${color},${hatId},${infected}`; if (key === this.look) return; this.look = key;
    this.fur.color.setHex(infected ? 0xff4a10 : color >= 1000 ? rgbColor(color - 1000) : (COLORS[color] || COLORS[0])[1]);
    this.joint.color.copy(this.fur.color).multiplyScalar(0.9);
    this.back.color.copy(this.fur.color).lerp(SILVER, infected ? 0.15 : 0.55);
    this.fur.emissive.setHex(infected ? 0x501000 : 0);
    this.eye.color.setHex(infected ? 0x40ff20 : 0x1a0c04);
    if (this.hatGroup) this.head.remove(this.hatGroup);
    if (!this.self) this.head.add(this.hatGroup = hat(hatId));
    this.hatGroup?.position.set(0, 0.005, 0);
  }
  // Kopf + Hände in Weltkoordinaten; Körper und Arme werden daraus berechnet (IK)
  update(headPos, headQuat, hands) {
    this.head.position.copy(headPos); this.head.quaternion.copy(headQuat);
    const yaw = new THREE.Euler().setFromQuaternion(headQuat, 'YXZ').y;
    this.body.position.copy(headPos); this.body.rotation.y = yaw;
    if (this.tag) this.tag.position.set(headPos.x, headPos.y + 0.62, headPos.z);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1, h = this.hands[i];
      h.position.copy(hands[i].p); h.quaternion.copy(hands[i].q);
      S.set(side * 0.27, -0.21, 0.04).applyAxisAngle(UP, yaw).add(headPos);
      // Zwei-Knochen-IK: Ellbogen nach außen/unten
      D.subVectors(h.position, S);
      const d = D.length() || 0.01, L = Math.max(0.48, d / 2);
      POLE.set(side, -0.6, 0.5).applyAxisAngle(UP, yaw);
      POLE.addScaledVector(D, -POLE.dot(D) / (d * d)).normalize();
      E.copy(S).addScaledVector(D, 0.5).addScaledVector(POLE, Math.sqrt(Math.max(0, L * L - d * d / 4)));
      const [upper, lower, elbow, shoulder] = this.arms[i];
      bone(upper, S, E, 0.1); bone(lower, E, h.position, 0.1); elbow.position.copy(E); shoulder.position.copy(S);
    }
  }
  dispose() { this.root.removeFromParent(); this.tag?.material.map.dispose(); this.tag?.material.dispose(); this.fur.dispose(); this.skin.dispose(); this.eye.dispose(); this.back.dispose(); this.white.dispose(); this.dark.dispose(); this.joint.dispose();
    this.root.traverse(o => o.userData.baked && o.geometry.dispose()); }
}
const S = new THREE.Vector3(), E = new THREE.Vector3(), D = new THREE.Vector3(), POLE = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);
function bone(m, a, b, r) {
  D.subVectors(b, a); const l = D.length();
  m.position.addVectors(a, b).multiplyScalar(0.5); m.scale.set(r, l, r); m.quaternion.setFromUnitVectors(UP, D.normalize());
}
