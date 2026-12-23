// Menü und HUD als Texturflächen in VR, Bedienung per Laserpointer
import * as THREE from 'three';
const W = 1024, H = 800;
function panel(w, h, pw, ph) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthTest: false, toneMapped: false }));
  mesh.renderOrder = 10; mesh.visible = false;
  return { mesh, tex, g: c.getContext('2d') };
}
export class VRMenu {
  constructor(scene) {
    this.menu = panel(W, H, 1.1, 0.86); this.hud = panel(512, 256, 0.44, 0.22);
    scene.add(this.menu.mesh, this.hud.mesh);
    this.buttons = []; this.hover = -1; this.ray = new THREE.Raycaster();
    this.laser = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, -1)]), new THREE.LineBasicMaterial({ color: 0xffff66 }));
    this.laser.visible = false; scene.add(this.laser);
  }
  get open() { return this.menu.mesh.visible; }
  show(on, head, quat) {
    this.menu.mesh.visible = on; this.laser.visible = on;
    if (on && head) {
      const f = new THREE.Vector3(0, 0, -1).applyQuaternion(quat).setY(0).normalize();
      this.menu.mesh.position.copy(head).addScaledVector(f, 0.9);
      this.menu.mesh.lookAt(head);
    }
  }
  // items: [{label, action, on}]
  draw(title, items) {
    this.items = items; this.title = title; this.buttons = [];
    const g = this.menu.g; g.clearRect(0, 0, W, H);
    const box = (x, y, w, h, r, fill) => { g.fillStyle = fill; g.beginPath(); g.roundRect(x, y, w, h, r); g.fill(); };
    box(0, 0, W, H, 36, '#0d1830f4'); box(0, 0, W, 144, [36, 36, 0, 0], '#08101f');
    g.textAlign = 'center'; g.textBaseline = 'middle';
    title.split('\n').forEach((l, i) => { g.fillStyle = i ? '#b9c8e6' : '#ffd35a'; g.font = i ? '26px sans-serif' : '900 54px sans-serif'; g.fillText(l, W / 2, [46, 96, 128][i], W - 40); });
    const tiles = items.filter(it => it.img).length, cols = items.length > 6 ? 3 : 2, bw = (W - 36) / cols - 12;
    let cell = 0, top = 164 + (tiles ? 186 : 0), tile = 0;
    items.forEach((it, i) => {
      let b;
      if (it.img) { const w = (W - 36) / tiles - 12; b = { x: 24 + tile++ * (w + 12), y: 164, w, h: 170, it }; }
      else {
        if (it.primary && cell % cols) cell += cols - cell % cols;
        b = { x: 24 + (cell % cols) * (bw + 12), y: top + Math.floor(cell / cols) * 92, w: it.primary ? W - 48 : bw, h: 78, it };
        cell += it.primary ? cols : 1;
      }
      this.buttons.push(b);
      const hov = i === this.hover;
      if (it.img) {
        g.save(); g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 18); g.clip(); g.fillStyle = '#213558'; g.fillRect(b.x, b.y, b.w, b.h);
        if (it.img.complete && it.img.naturalWidth) g.drawImage(it.img, b.x, b.y, b.w, b.h);
        g.fillStyle = '#08101fcc'; g.fillRect(b.x, b.y + b.h - 46, b.w, 46); g.restore();
        if (hov || it.on) { g.strokeStyle = hov ? '#fff' : '#ffd35a'; g.lineWidth = 7; g.beginPath(); g.roundRect(b.x, b.y, b.w, b.h, 18); g.stroke(); }
        g.fillStyle = it.on ? '#ffd35a' : '#fff'; g.font = 'bold 27px sans-serif'; g.fillText(it.label, b.x + b.w / 2, b.y + b.h - 22, b.w - 12);
      } else {
        box(b.x, b.y, b.w, b.h, 22, hov ? '#ffd35a' : it.primary ? '#d8364a' : it.on ? '#2f7ad0' : '#1e3256');
        g.fillStyle = hov ? '#08101f' : '#fff'; g.font = `bold ${it.primary ? 38 : 29}px sans-serif`; g.fillText(it.label, b.x + b.w / 2, b.y + b.h / 2, b.w - 20);
      }
    });
    this.menu.tex.needsUpdate = true;
  }
  point(origin, dir, click) {
    this.ray.set(origin, dir);
    const hit = this.ray.intersectObject(this.menu.mesh)[0];
    this.laser.position.copy(origin); this.laser.lookAt(origin.clone().sub(dir)); this.laser.scale.z = hit ? hit.distance : 1.5;
    let h = -1;
    if (hit) { const x = hit.uv.x * W, y = (1 - hit.uv.y) * H; h = this.buttons.findIndex(b => x > b.x && x < b.x + b.w && y > b.y && y < b.y + b.h); }
    if (h !== this.hover) { this.hover = h; this.draw(this.title, this.items); }
    if (click && h >= 0) this.buttons[h].it.action();
  }
  drawHud(lines) {
    const g = this.hud.g; g.clearRect(0, 0, 512, 256);
    g.font = 'bold 30px sans-serif'; g.textAlign = 'center'; g.lineWidth = 5;
    lines.forEach((l, i) => { g.strokeText(l, 256, 40 + i * 38, 500); g.fillStyle = '#fff'; g.fillText(l, 256, 40 + i * 38, 500); });
    this.hud.tex.needsUpdate = true;
  }
}
