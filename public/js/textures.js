// Prozedurale, nahtlose PBR-Texturen (Albedo, Normal, Roughness)
import * as THREE from 'three';

const hash = (x, y, s) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(s, 2246822519); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; };
function noise(u, v, px, py, s) {
  const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy), h = (i, j) => hash(((xi + i) % px + px) % px, ((yi + j) % py + py) % py, s);
  return (h(0, 0) * (1 - sx) + h(1, 0) * sx) * (1 - sy) + (h(0, 1) * (1 - sx) + h(1, 1) * sx) * sy;
}
export function fbm(u, v, px, py, oct, s = 1) { let a = 0.5, sum = 0, n = 0; for (let i = 0; i < oct; i++) { sum += noise(u, v, px << i, py << i, s + i) * a; n += a; a *= 0.5; } return sum / n; }

const mix = (a, b, t) => a + (b - a) * t, clamp = t => Math.max(0, Math.min(1, t));
// fn(u,v) -> [höhe 0..1, farbverlauf 0..1, roughness]
function make(size, c1, c2, bump, fn) {
  const H = new Float32Array(size * size), col = new Uint8Array(size * size * 4), nrm = col.slice(), rgh = col.slice();
  const A = [c1 >> 16, c1 >> 8 & 255, c1 & 255], B = [c2 >> 16, c2 >> 8 & 255, c2 & 255];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = y * size + x, [h, t, r] = fn(x / size, y / size); H[i] = h;
    for (let k = 0; k < 3; k++) col[i * 4 + k] = mix(A[k], B[k], clamp(t)) * (0.72 + 0.28 * h);   // Vertiefungen dunkler (AO)
    col[i * 4 + 3] = 255; rgh.fill(r * 255, i * 4, i * 4 + 4);
  }
  const at = (x, y) => H[((y + size) % size) * size + (x + size) % size];
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const i = (y * size + x) * 4, dx = (at(x - 1, y) - at(x + 1, y)) * bump * size / 256, dy = (at(x, y - 1) - at(x, y + 1)) * bump * size / 256, l = Math.hypot(dx, dy, 1);
    nrm[i] = (dx / l * 0.5 + 0.5) * 255; nrm[i + 1] = (dy / l * 0.5 + 0.5) * 255; nrm[i + 2] = (1 / l * 0.5 + 0.5) * 255; nrm[i + 3] = 255;
  }
  const tex = (data, srgb) => {
    const t = new THREE.DataTexture(data, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter;
    t.anisotropy = 8; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  };
  return { map: tex(col, true), normalMap: tex(nrm), roughnessMap: tex(rgh) };
}

export function makeTextures(size) {
  return {
    bark: make(size, 0x2e1c10, 0x8a6444, 5, (u, v) => { const w = u + fbm(u, v, 4, 4, 3, 9) * 0.12, r = 1 - Math.abs(fbm(w, v, 14, 3, 4, 2) * 2 - 1); const h = clamp(r * r * 0.85 + fbm(u, v, 48, 48, 2, 5) * 0.2); return [h, h * 0.9 + fbm(u, v, 3, 3, 3, 7) * 0.3 - 0.1, 0.92]; }),
    rock: make(size, 0x4a4c50, 0xaaa69c, 5, (u, v) => { const a = fbm(u, v, 4, 4, 6, 11), c = Math.abs(fbm(u, v, 6, 6, 4, 13) - 0.5); const h = clamp(a - (c < 0.012 ? 0.16 : 0)); return [h, a * 1.6 - 0.3 + (fbm(u, v, 64, 64, 1, 3) - 0.5) * 0.4, 0.82]; }),
    grass: make(size, 0x2c4a14, 0x7ea03a, 3, (u, v) => { const h = fbm(u, v, 64, 64, 3, 17), m = fbm(u, v, 5, 5, 4, 19); return [h, m * 1.8 - 0.4 + (h - 0.5) * 0.8, 0.95]; }),
    dirt: make(size, 0x4a3420, 0x9a7a50, 5, (u, v) => { const p = fbm(u, v, 24, 24, 3, 23), h = clamp(fbm(u, v, 8, 8, 5, 21) + (p > 0.68 ? 0.3 : 0)); return [h, h * 1.4 - 0.2, 0.9]; }),
    wood: make(size, 0x5a3a1e, 0xb88a54, 2.5, (u, v) => { const g = fbm(u, v, 2, 24, 4, 29), gap = (v * 4) % 1 < 0.05; return [gap ? 0 : 0.6 + g * 0.4, g * 1.8 - 0.4, 0.7]; }),
    fur: make(size / 2, 0xb8b8b8, 0xffffff, 2, (u, v) => { const h = fbm(u + fbm(u, v, 6, 6, 2, 31) * 0.1, v, 48, 10, 3, 33); return [h, h * 2 - 0.5, 0.85]; })
  };
}

// Blatt- bzw. Grasbüschel als Alpha-Textur
export function leafTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const g = c.getContext('2d');
  let s = 7; const r = (a, b) => a + (b - a) * ((s = (s * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 75; i++) {
    const a = r(0, 6.28), d = Math.sqrt(r(0, 1)) * 96, len = r(20, 34);
    g.save(); g.translate(128 + Math.cos(a) * d, 128 + Math.sin(a) * d); g.rotate(a + r(-0.8, 0.8));
    const l = r(52, 88), grd = g.createLinearGradient(-len, 0, len, 0); grd.addColorStop(0, `hsl(${r(85, 125)},55%,${l * 0.6}%)`); grd.addColorStop(1, `hsl(${r(70, 110)},65%,${l}%)`);
    g.fillStyle = grd; g.beginPath(); g.moveTo(-len, 0); g.quadraticCurveTo(0, -len * 0.62, len, 0); g.quadraticCurveTo(0, len * 0.62, -len, 0); g.fill();
    g.strokeStyle = 'rgba(30,60,10,.45)'; g.lineWidth = 1.5; g.beginPath(); g.moveTo(-len, 0); g.lineTo(len * 0.8, 0); g.stroke(); g.restore();
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
export function glowTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const g = c.getContext('2d'), r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, '#fff'); r.addColorStop(0.3, 'rgba(255,255,255,.5)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  return new THREE.CanvasTexture(c);
}
