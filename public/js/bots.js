// Bots: echter Knöchelgang (Hände setzen auf und bleiben stehen), Umherlaufen, Sprechen
import * as THREE from 'three';
import { height, collide, MAP } from './world.js';
import { sound, babble, voiceVolume, speak } from './audio.js';
import { LINES } from './lines.js';

const V = () => new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), hit = V(), q = new THREE.Quaternion();
const pick = a => a[Math.random() * a.length | 0];

function bestVoice(i) {
  const de = speechSynthesis.getVoices().filter(v => v.lang.startsWith('de'));
  const score = v => /natural|neural/i.test(v.name) ? 3 : /online|premium|enhanced|siri/i.test(v.name) ? 2 : /google/i.test(v.name) ? 1 : 0;
  const top = Math.max(...de.map(score)), good = de.filter(v => score(v) === top);
  return good[i % good.length];                        // verschiedene Bots, verschiedene Stimmen
}
// Sprechblase + Stimme
export function say(scene, n, kind, loud = 1) {
  const line = Math.random() * LINES[kind].length | 0, text = LINES[kind][line];
  n.bubble?.removeFromParent();
  n.cv ||= document.createElement('canvas'); n.cv.width = 512; n.cv.height = 160;
  const g = n.cv.getContext('2d'), bad = kind === 'chase';
  g.font = 'bold 36px sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  const lines = [''];
  for (const w of text.split(' ')) { const t = `${lines.at(-1)} ${w}`.trim(); if (g.measureText(t).width > 450 && lines.at(-1)) lines.push(w); else lines[lines.length - 1] = t; }
  g.fillStyle = bad ? '#2a0508ee' : '#fffffff2'; g.beginPath(); g.roundRect(8, 8, 496, 120, 34); g.moveTo(230, 126); g.lineTo(256, 156); g.lineTo(282, 126); g.fill();
  g.fillStyle = bad ? '#ff5a4a' : '#14202c'; lines.slice(0, 2).forEach((l, i, a) => g.fillText(l, 256, 68 + (i - (a.length - 1) / 2) * 44));
  n.tex?.dispose(); n.tex = new THREE.CanvasTexture(n.cv); n.tex.colorSpace = THREE.SRGBColorSpace;
  n.bubble = new THREE.Sprite(new THREE.SpriteMaterial({ map: n.tex, depthWrite: false, toneMapped: false, fog: false, color: 0xb4b4b4 })); n.bubble.scale.set(1.5, 0.47, 1); scene.add(n.bubble);
  n.talk = 3.5;
  sound(bad ? 'growl' : 'grunt', loud);
  const volume = loud * voiceVolume();
  if (volume <= 0.02) return;
  const rate = bad ? 0.72 : [1, 1.18, 0.9, 1.3, 1.08][n.index % 5];   // jeder Bot klingt anders, Monster tief
  speak(`${kind}-${line}`, Math.min(2, 0.6 + volume * 2), rate).then(ok => { if (!ok) fallback(n, text, bad, volume); });
}
// Ohne Sprachdatei: Stimme des Browsers, sonst Gebrabbel
function fallback(n, text, bad, volume) {
  const tts = window.speechSynthesis;
  if (tts?.getVoices().some(v => v.lang.startsWith('de'))) {
    const u = new SpeechSynthesisUtterance(bad ? text.toLowerCase() : text); u.lang = 'de-DE'; u.voice = bestVoice(n.index); u.volume = Math.min(1, volume);
    u.pitch = bad ? 0.4 : 0.92 + (n.index % 4) * 0.06; u.rate = bad ? 0.8 : 1; tts.cancel(); tts.speak(u);
  } else babble(volume, bad, n.index);
}
export function hush(n) { n.bubble?.removeFromParent(); n.bubble?.material.dispose(); n.bubble = null; n.talk = 0; }

// Bewegt einen Bot und gibt seine Entfernung zum Spieler zurück
export function walk(n, dt, time, cam, chase) {
  if (!n.pos) { n.pos = new THREE.Vector3(Math.cos(n.a) * n.r, 0, -7 + Math.sin(n.a) * n.r); n.vel2 = V(); n.yaw = n.a; n.foot = null; n.wait = 0; n.goal = null; n.follow = 0; }
  const toCam = Math.hypot(cam.x - n.pos.x, cam.z - n.pos.z), social = !chase && (n.follow -= dt) > 0 && toCam < 8;
  let tx = 0, tz = 0, speed = 0;
  if (chase) { tx = cam.x - n.pos.x; tz = cam.z - n.pos.z; speed = n.speed; }
  else if (social) { tx = cam.x - n.pos.x; tz = cam.z - n.pos.z; speed = toCam > 2.2 ? 1.2 : 0; }   // herkommen, Abstand halten
  else if ((n.wait -= dt) <= 0) {
    n.goal ||= { x: (Math.random() - 0.5) * 70, z: -4 + (Math.random() - 0.5) * 70, t: 20 };
    tx = n.goal.x - n.pos.x; tz = n.goal.z - n.pos.z; speed = 1.5; n.goal.t -= dt;
    if (Math.hypot(tx, tz) < 0.6 || n.goal.t < 0) { n.goal = null; n.wait = 1 + Math.random() * 3; }
  }
  const d = Math.hypot(tx, tz) || 1, k = Math.min(1, dt * 5);
  n.vel2.x += (tx / d * speed - n.vel2.x) * k; n.vel2.z += (tz / d * speed - n.vel2.z) * k;   // sanft anfahren/bremsen
  n.pos.addScaledVector(n.vel2, dt);
  n.pos.y = height(n.pos.x, n.pos.z) + 0.6; collide(n.pos, 0.4, hit);
  const moving = Math.hypot(n.vel2.x, n.vel2.z);
  if (speed > 0.1 || social) { const want = Math.atan2(-tx, -tz); n.yaw += Math.atan2(Math.sin(want - n.yaw), Math.cos(want - n.yaw)) * Math.min(1, dt * 6); }
  else if (moving < 0.2) n.yaw += Math.sin(time * 0.7 + n.index) * dt * 0.6;                  // umschauen
  q.setFromAxisAngle(UP, n.yaw);
  const s = n.size, ideal = i => {
    const p = new THREE.Vector3((i ? 1 : -1) * 0.36 * s, 0, -0.34 * s).applyQuaternion(q).add(n.pos).addScaledVector(n.vel2, 0.2);
    p.y = height(p.x, p.z) + 0.07; return p;
  };
  n.foot ||= [0, 1].map(i => ({ p: ideal(i), from: V(), to: V(), t: 1 }));
  n.foot.forEach((f, i) => {
    const other = n.foot[1 - i], goal = ideal(i), off = f.p.distanceTo(goal);
    if (off > 2) { f.p.copy(goal); f.t = 1; }
    else if (f.t >= 1 && (other.t >= 0.7 || chase) && off > (moving > 0.2 ? 0.26 : 0.12) * s && off >= other.p.distanceTo(ideal(1 - i))) { f.from.copy(f.p); f.to.copy(goal).addScaledVector(n.vel2, 0.08); f.t = 0; }
    if (f.t < 1) {                                        // Hand schwingt im Bogen nach vorne, sonst bleibt sie liegen
      f.t = Math.min(1, f.t + dt / Math.max(0.13, 0.3 - moving * 0.05));
      const e = f.t * f.t * (3 - 2 * f.t); f.p.lerpVectors(f.from, f.to, e); f.p.y += Math.sin(f.t * Math.PI) * 0.2 * s;
      if (f.t === 1 && toCam < 10) sound('slap', 0.12 * (1 - toCam / 10));
    }
    n.hands[i].p.copy(f.p); n.hands[i].q.copy(q);
  });
  const lift = n.foot.reduce((a, f) => a + Math.sin(Math.min(1, f.t) * Math.PI), 0);
  n.head.set(n.pos.x, height(n.pos.x, n.pos.z) + 0.86 * s + lift * 0.05 + Math.sin(time * 2 + n.index) * 0.012, n.pos.z);
  if ((n.wave -= dt) > 0) n.hands[1].p.set(0.42 * s + Math.sin(time * 14) * 0.14, 0.3, -0.25).applyQuaternion(q).add(n.head);   // winken
  n.q.copy(q);
  if (social) n.q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(THREE.MathUtils.clamp(Math.atan2(cam.y - n.head.y, toCam), -0.6, 0.6), 0, Math.sin(time * 1.3 + n.index) * 0.07)));
  return toCam;
}
