// Der Computer: Tasten mit der Hand drücken (VR) oder anklicken (PC)
import * as THREE from 'three';
import { height } from './world.js';

const TABS = ['NAME', 'FARBE', 'RAUM', 'DREHEN'];
const ROWS = [TABS, [...'1234567890'], [...'QWERTZUIOP'], [...'ASDFGHJKL'], [...'YXCVBNM', '⌫'], ['ENTER']];
const W = 1000, H = 600, PW = 0.9, PH = 0.54;

function panel(w, h, pw, ph) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(pw, ph), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, fog: false }));
  return { mesh, tex, g: c.getContext('2d') };
}

// api: get() liefert {name,color,turn,room}; setName, setColor([r,g,b]), join(code), setTurn(art), press()
export function buildComputer(scene, api) {
  const root = new THREE.Group(); scene.add(root);
  const screen = panel(800, 500, 0.8, 0.5), board = panel(W, H, PW, PH);
  screen.mesh.position.set(0, 1.18, -0.3);
  board.mesh.position.set(0, 0.68, 0.05); board.mesh.rotation.x = -1;
  const casing = new THREE.MeshStandardMaterial({ color: 0x5a4632, roughness: 0.8 });
  for (const [w, h, d, y, z] of [[0.9, 0.6, 0.12, 1.18, -0.37], [0.14, 0.9, 0.14, 0.45, -0.37]]) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), casing); m.position.set(0, y, z); root.add(m);
  }
  root.add(screen.mesh, board.mesh);

  const keys = ROWS.flatMap((row, r) => {
    const w = (W - 20) / (r === 0 ? 4 : r === 5 ? 1 : 10);
    const x0 = 10 + (r > 0 && r < 5 ? (10 - row.length) * w / 2 : 0);
    return row.map((k, i) => ({ k, x: x0 + i * w, y: 10 + r * 97, w: w - 8, h: 88 }));
  });
  let tab = 'NAME', text = '', channel = 0, rgb = [5, 3, 2], info = '', flash = null;

  function draw() {
    const b = board.g; b.fillStyle = '#1b1b20'; b.fillRect(0, 0, W, H);
    b.textAlign = 'center'; b.textBaseline = 'middle'; b.font = 'bold 40px monospace';
    for (const key of keys) {
      b.fillStyle = key === flash ? '#ffd35a' : key.k === tab ? '#2f7ad0' : '#44444e'; b.fillRect(key.x, key.y, key.w, key.h);
      b.fillStyle = '#fff'; b.fillText(key.k, key.x + key.w / 2, key.y + key.h / 2);
    }
    board.tex.needsUpdate = true;
    const me = api.get(), g = screen.g; g.fillStyle = '#031a08'; g.fillRect(0, 0, 800, 500);
    g.fillStyle = '#4dff7a'; g.font = 'bold 38px monospace';
    const lines = {
      NAME: ['NAME', `Jetzt: ${me.name || '-'}`, `Neu: ${text}_`, 'Tippen, dann ENTER'],
      FARBE: ['FARBE', ...['R = Rot', 'G = Grün', 'B = Blau'].map((n, i) => `${i === channel ? '>' : ' '} ${n}: ${rgb[i]}`), 'Buchstabe, dann Zahl 0-9'],
      RAUM: ['RAUM', `Jetzt: ${me.room || 'keiner'}`, `Code: ${text}_`, 'Code tippen, dann ENTER'],
      DREHEN: ['DREHEN', `Jetzt: ${me.turn}`, '1 = in Schritten', '2 = fließend', '3 = aus']
    }[tab];
    [...lines, info].forEach((l, i) => g.fillText(l, 30, 60 + i * 70, 640));
    if (tab === 'FARBE') { g.fillStyle = `rgb(${rgb.map(v => v * 28)})`; g.fillRect(660, 40, 110, 110); }
    screen.tex.needsUpdate = true;
  }
  function press(key) {
    const k = key.k; info = ''; flash = key;
    if (TABS.includes(k)) { tab = k; text = ''; }
    else if (tab === 'FARBE') {
      if ('RGB'.includes(k) && k.length === 1) channel = 'RGB'.indexOf(k);
      else if (/^\d$/.test(k)) { rgb[channel] = +k; api.setColor(rgb); info = 'Gespeichert'; }
    } else if (tab === 'DREHEN') {
      const t = { 1: 'snap', 2: 'smooth', 3: 'off' }[k]; if (t) api.setTurn(t);
    } else if (k === '⌫') text = text.slice(0, -1);
    else if (k === 'ENTER') {
      if (text) { tab === 'NAME' ? api.setName(text) : api.join(text); info = tab === 'NAME' ? 'Gespeichert' : 'Verbinde…'; text = ''; }
    } else if (text.length < (tab === 'NAME' ? 16 : 8)) text += k;
    api.press(); draw();
    setTimeout(() => { if (flash === key) { flash = null; draw(); } }, 180);
  }
  const keyAt = (x, y) => keys.find(k => x >= k.x && x <= k.x + k.w && y >= k.y && y <= k.y + k.h);
  const local = new THREE.Vector3(), was = [false, false], ray = new THREE.Raycaster();
  let wait = 0;
  draw();
  return {
    draw,
    place() { root.position.set(-2.4, height(-2.4, -2.4), -2.4); root.rotation.y = Math.PI / 4; },
    // hands: Weltpositionen; eine Taste zählt erst wieder, wenn die Hand angehoben wurde
    touch(dt, hands) {
      wait -= dt;
      hands.forEach((h, i) => {
        board.mesh.worldToLocal(local.copy(h.p));
        const inside = Math.abs(local.x) < PW / 2 && Math.abs(local.y) < PH / 2;
        const down = inside && local.z < 0.04 && local.z > -0.1;
        if (down && !was[i] && wait <= 0) {
          const key = keyAt((local.x / PW + 0.5) * W, (0.5 - local.y / PH) * H);
          if (key) { press(key); wait = 0.2; }
        }
        was[i] = down || (was[i] && inside && local.z < 0.08);
      });
    },
    click(camera) {
      ray.setFromCamera(new THREE.Vector2(), camera); ray.far = 3;
      const hit = ray.intersectObject(board.mesh)[0]; if (!hit) return;
      const key = keyAt(hit.uv.x * W, (1 - hit.uv.y) * H); if (key) press(key);
    }
  };
}
