// Vier eigene Monsterarten, beschrieben in models/monsters.json
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
const data = await (await fetch('/models/monsters.json')).json();
export const KINDS = Object.values(data);
const sphere = new THREE.SphereGeometry(1, 40, 28), box = new RoundedBoxGeometry(1, 1, 1, 4, 0.09), tube = new THREE.CylinderGeometry(1, 1, 1, 24);
const mats = {}, V = a => new THREE.Vector3(...a);

// gemalte Texturen: Farbe + Relief
function paint(draw) {
  const c = document.createElement('canvas'); c.width = c.height = 256; draw(c.getContext('2d'));
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
const rnd = (n, f) => { for (let i = 0; i < n; i++) f(Math.random() * 256, Math.random() * 256, Math.random()); };
const grey = (x, v) => x.fillStyle = x.strokeStyle = `rgb(${v},${v},${v})`;
const base = (x, v) => { grey(x, v); x.fillRect(0, 0, 256, 256); };
let T;
const textures = () => T ||= {
  paper: paint(x => { base(x, 220); grey(x, 255); for (let i = 0; i < 64; i++) { const px = (i % 8) * 32 + (i >> 3 & 1) * 16, py = (i >> 3) * 32; for (let k = 0; k < 3; k++) { x.save(); x.translate(px, py); x.rotate(k * Math.PI / 3); x.fillRect(-8, -1, 16, 2); x.restore(); } } }),
  scales: paint(x => { base(x, 200); x.lineWidth = 3; for (let j = 0; j < 17; j++) for (let i = 0; i < 17; i++) { grey(x, 120 + Math.random() * 60); x.beginPath(); x.arc(i * 16 + (j % 2) * 8, j * 16, 9, 0, Math.PI); x.stroke(); } }),
  hair: paint(x => { base(x, 140); rnd(3500, (px, py, r) => { grey(x, 90 + r * 165); x.beginPath(); x.moveTo(px, py); x.lineTo(px + r * 4 - 2, py + 6 + r * 9); x.stroke(); }); }),
  stone: paint(x => { base(x, 175); rnd(1400, (px, py, r) => { grey(x, 110 + r * 140); x.beginPath(); x.arc(px, py, 1 + r * r * 7, 0, 7); x.fill(); }); grey(x, 60); x.lineWidth = 2; rnd(22, (px, py, r) => { x.beginPath(); x.moveTo(px, py); for (let i = 0; i < 5; i++) x.lineTo(px += Math.random() * 30 - 10, py += Math.random() * 24 - 12); x.stroke(); }); })
};
const skinOf = { 0xb3121f: 'paper', 0x1d6b35: 'hair', 0x123c46: 'scales', 0x0a222a: 'scales', 0x17111c: 'hair', 0x2d2236: 'hair', 0x4a5a6e: 'stone' };
function mat(c, glow) {
  return mats[c + '_' + glow] ||= (() => {
    let m;
    if (glow && c === 0x9fe4ff) m = new THREE.MeshPhysicalMaterial({ color: c, emissive: 0x1a6a90, roughness: 0.05, clearcoat: 1, transparent: true, opacity: 0.82, flatShading: true });
    else if (glow) m = new THREE.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: 2.2 });
    else {
      const t = textures()[skinOf[c]] || null;
      const shiny = c === 0xf2b824 ? 0.85 : 0;                  // goldenes Band
      m = new THREE.MeshPhysicalMaterial({ color: c, map: t, bumpMap: t, bumpScale: 2.5, metalness: shiny, roughness: shiny ? 0.25 : 0.5, clearcoat: c === 0xf4ecd8 || c === 0xd8416a ? 1 : 0.25, sheen: skinOf[c] === 'hair' ? 1 : 0, sheenColor: new THREE.Color(c).multiplyScalar(2) });
    }
    m.userData.detail = true;                                   // keine zusätzlichen Shader-Risse
    return m;
  })();
}
// weicher Lichtschein um Augen und Kristallkern
const halos = {};
function halo(c) {
  return halos[c] ||= new THREE.SpriteMaterial({ color: c, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0.55,
    map: paint(x => { const g = x.createRadialGradient(128, 128, 0, 128, 128, 128); g.addColorStop(0, '#fff'); g.addColorStop(0.25, '#888'); g.addColorStop(1, '#000'); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }) });
}
function build(parent, list) {
  for (const p of list) {
    if (p[0] === 's') {
      const [, c, a, b, r0, r1, glow] = p, d = V(b).sub(V(a));
      const m = new THREE.Mesh(new THREE.CylinderGeometry(Math.max(r1, 0.001), r0, d.length(), 24), mat(c, glow));
      m.position.copy(V(a)).addScaledVector(d, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()); parent.add(m);
    } else {
      const [kind, c, pos, size, glow] = p, m = new THREE.Mesh(kind === 'o' ? sphere : box, mat(c, glow));
      m.position.copy(V(pos)); m.scale.copy(V(size)); parent.add(m);
      if (glow) { const h = new THREE.Sprite(halo(c)); h.position.copy(m.position); h.position.z -= size[2]; h.scale.setScalar(Math.max(size[0], size[1]) * 5); parent.add(h); }
    }
  }
}
export function dress(g, kind) {
  build(g.head, kind.head); build(g.body, kind.body);
  for (const h of g.hands) { h.clear(); build(h, kind.hand); }
  for (const a of g.arms) for (const part of a.slice(0, 2)) { part.geometry = tube; part.material = mat(kind.arm, 0); }
  for (const m of [g.fur, g.joint, g.back, g.skin]) m.color.setHex(kind.arm);
  g.fur.emissive.setHex(0);
}
