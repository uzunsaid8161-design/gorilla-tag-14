// Weihnachtsupdate: Schnee, Baum, Geschenke, herumlaufende Gorillas, Adventskalender
import * as THREE from 'three';
import { height, collide } from './world.js';
import { Gorilla } from './gorilla.js';
import { makeMonster, slime } from './monster.js';
import { sound } from './audio.js';
import { walk, say, hush } from './bots.js';
import { individual, sizeOf } from './individual.js';
import { detail, shape } from './detail.js';
import { MAP } from './world.js';

const NAMES = ['Bobo', 'Kiki', 'Momo', 'Nana', 'Coco', 'Lulu', 'Pipo', 'Zuzu', 'Tika', 'Moki'];
const TREE = { x: 0, z: -7 };
export function buildXmas(scene, low) {
  const y0 = height(TREE.x, TREE.z), tree = new THREE.Group(); tree.position.set(TREE.x, y0, TREE.z); scene.add(tree);
  const mat = (color, glow = 0) => new THREE.MeshStandardMaterial({ color, roughness: 0.7, emissive: color, emissiveIntensity: glow });
  const add = (geo, m, x, y, z, parent = tree) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); parent.add(o); return o; };
  add(new THREE.CylinderGeometry(0.25, 0.3, 0.8), mat(0x6b4226), 0, 0.4, 0);
  const green = mat(0x14713a, 0.08);
  [[1.6, 1.6, 1.4], [1.25, 1.4, 2.3], [0.9, 1.3, 3.1]].forEach(([r, h, y]) => add(new THREE.ConeGeometry(r, h, 14), green, 0, y, 0));
  const star = add(new THREE.OctahedronGeometry(0.25), mat(0xffd23a, 1.5), 0, 4, 0);
  const bulb = new THREE.SphereGeometry(0.07, 8, 6), colors = [0xff3b30, 0xffd60a, 0x32ade6, 0xff66c4].map(c => mat(c, 1.6));
  for (let i = 0; i < 48; i++) { const t = i / 48, a = t * Math.PI * 9, r = 1.55 * (1 - t) + 0.25; add(bulb, colors[i % 4], Math.cos(a) * r, 0.9 + t * 2.7, Math.sin(a) * r); }
  const box = new THREE.BoxGeometry(1, 1, 1), red = mat(0xc81e2d), gold = mat(0xf2b824, 0.2), blue = mat(0x2464c8);
  for (let i = 0; i < 7; i++) {
    const a = i * 0.9, s = 0.3 + (i % 3) * 0.1, x = Math.cos(a) * 1.9, z = Math.sin(a) * 1.9, y = height(TREE.x + x, TREE.z + z) - y0 + s / 2;
    add(box, [red, blue, green][i % 3], x, y, z).scale.setScalar(s);
    add(box, gold, x, y, z).scale.set(s * 1.04, s * 1.04, s * 0.18);
  }

  // NPC-Gorillas mit Weihnachtsmützen, Knöchelgang im Kreis
  const npcs = Array.from({ length: low ? 5 : 10 }, (_, i) => {
    const g = new Gorilla(scene, NAMES[i]);
    const type = i % 3;                            // 0 normal, 1 groß, 2 schnell
    const size = [1.15, 1.35, 1][type], speed = [2.4, 1.8, 3.1][type];
    g.setLook(i % 3, 7, false);                   // freundlich: Gorilla mit Weihnachtsmütze
    const stump = null;
    detail(g.root); shape(g, false, low);
    return { cool: 1 + i * 2, talk: 0, wave: 0, met: false, size, speed, pos: null, disguised: false, isMonster: false, name: NAMES[i], index: i, stump, dead: 0, holder: -1, vel: new THREE.Vector3(), g, r: 3.5 + i * 1.1, a: i * 2.1, v: (i % 2 ? -1 : 1) * 0.9, head: new THREE.Vector3(), q: new THREE.Quaternion(), hands: [0, 1].map(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() })) };
  });

  // Schnee folgt der Kamera
  const N = low ? 700 : 2500, pos = new Float32Array(N * 3);
  for (let i = 0; i < N * 3; i++) pos[i] = Math.random() * 30;
  const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, '#fff'); gr.addColorStop(1, '#fff0'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  const snow = new THREE.Points(geo, new THREE.PointsMaterial({ map: new THREE.CanvasTexture(c), size: 0.09, transparent: true, depthWrite: false }));
  snow.frustumCulled = false; scene.add(snow);

  const puffs = [], puffGeo = new THREE.SphereGeometry(0.05, 6, 4), snowPuff = mat(0xffffff, 0.4);
  function behead(n, hand) {
    hush(n);
    n.dead = 6; n.holder = hand; n.vel.set(0, 3, 0);
    for (const o of n.g.root.children) o.visible = o === n.g.head || o === n.g.body;
    if (n.stump) n.stump.visible = true;
    for (let k = 0; k < 60; k++) {
      const m = add(puffGeo, n.isMonster ? slime : snowPuff, 0, 0, 0, scene); m.position.copy(n.head); m.position.y -= 0.15;
      puffs.push({ m, life: 1, v: new THREE.Vector3(Math.random() - 0.5, Math.random(), Math.random() - 0.5).multiplyScalar(3) });
    }
    sound('bounce'); sound('coin');
  }
  const held = [null, null], was = [false, false], hit = new THREE.Vector3();
  let mode = 'off', grace = 0;
  // Ein Bot ist nur zeitweise ein Monster, danach wieder ein normaler Gorilla
  let hunter = 0, timer = 0;
  const probe = new THREE.Vector3(), normal = new THREE.Vector3();
  function visible(from, to) {
    const d = from.distanceTo(to);
    if (d > 45) return false;
    for (let s = 0.6; s < d - 0.4; s += 0.3) if (collide(probe.lerpVectors(from, to, s / d), 0.05, normal)) return false;
    return true;
  }
  function become(n, monster, label) {
    n.seen = null; n.turn = false;
    hush(n); n.cool = 1;
    n.dead = 0; n.holder = -1;
    n.g.root.traverse(o => o.isInstancedMesh && o.dispose());
    n.g.dispose(); n.g = new Gorilla(scene, label || (monster ? 'MONSTER' : n.name));
    n.isMonster = monster; n.disguised = false; n.stump = null;
    if (monster) n.stump = makeMonster(n.g, n.index); else n.g.setLook(n.index % 3, 7, false);
    for (const o of [n.g.head, n.g.body]) o.scale.setScalar(n.size * (monster ? 1.3 : 1));
    n.g.hands.forEach(h => h.scale.setScalar(n.size * (monster ? 1.55 : 1.2)));
    if (!monster) individual(n.g, n.index);
    detail(n.g.root, monster); shape(n.g, monster, low);
  }
  const wrap = (v, m) => m + ((((v - m + 15) % 30) + 30) % 30) - 15;
  const UP = new THREE.Vector3(0, 1, 0);
  function setMode(v) {
    mode = v; grace = 5;
    hunter = 0; timer = 0;
    for (const n of npcs) { become(n, false); n.pos = null; n.dead = 0; n.holder = -1; }
    const pack = v === 'infect' ? 0 : low ? 2 : 4;
    for (const n of npcs) n.stun = n.rage = 0;
    if (v === 'infect') become(npcs[Math.random() * npcs.length | 0], true);   // genau ein Monster, der Rest wird angesteckt
    else if (v !== 'off') for (let i = 1; i <= pack; i++) become(npcs[i], true);
    if (v !== 'off' && v !== 'shift' && v !== 'infect') become(npcs[0], true);
    if (v === 'shift') { become(npcs[0], false, 'Freund?'); npcs[0].disguised = true; }
  }
  // Fangen: aus einem Gorilla wird ein Monster, niemand stirbt
  function bite(n) { become(n, true); n.stun = 6; sound('tag'); }
  let quiet = 0, raised = 0;
  // Spieler grüßt (Taste G, A-Knopf oder Hand über den Kopf heben): nächster Bot antwortet und winkt
  function greet(cam) {
    const n = npcs.filter(n => !n.dead && !(n.isMonster && !n.disguised) && n.head.distanceTo(cam) < 7).sort((a, b) => a.head.distanceTo(cam) - b.head.distanceTo(cam))[0];
    if (!n || n.wave > 0) return;
    say(scene, n, 'reply'); n.wave = 2; n.follow = 6; n.met = true; n.cool = 8; quiet = 3.5;
  }
  function animate(time, dt, cam, hands, aim, hi) {   // gibt die Zahl neu abgerissener Köpfe zurück
    let kills = 0; grace -= dt; quiet -= dt; animate.caught = false; animate.reveal = null;
    raised = hands.some(h => h.p.y > cam.y + 0.1) ? raised + dt : 0;
    if (hi || raised > 0.5) { greet(cam); raised = 0; }
    star.rotation.y = time;
    colors.forEach((m, i) => m.emissiveIntensity = 1 + Math.sin(time * 3 + i * 1.6) * 0.8);
    for (let i = 0; i < N; i++) {
      pos[i * 3] = wrap(pos[i * 3] + Math.sin(time + i) * dt * 0.3, cam.x);
      pos[i * 3 + 1] = wrap(pos[i * 3 + 1] - dt * (0.6 + (i % 5) * 0.15), cam.y);
      pos[i * 3 + 2] = wrap(pos[i * 3 + 2], cam.z);
    }
    geo.attributes.position.needsUpdate = true;
    // Im Infektionsmodus oder als Monster kann niemandem der Kopf abgerissen werden
    const safe = mode === 'infect' || animate.infected || animate.noKill;
    animate.bites = 0;
    if (mode === 'infect' && animate.infected && grace <= 0) for (const n of npcs) {
      if (!n.isMonster && hands.some(h => h.p.distanceTo(n.head) < 0.5 || Math.hypot(h.p.x - n.head.x, h.p.y - n.head.y + 0.35, h.p.z - n.head.z) < 0.5)) { bite(n); animate.bites++; }
    }
    if (safe) held.fill(null);
    hands.forEach((h, i) => {
      const pressed = h.grip && !was[i]; was[i] = h.grip;
      if (held[i]) {                                   // Kopf am Hals gepackt: wegziehen
        const n = held[i];
        if (!h.grip || n.dead) held[i] = null;
        else if (h.p.distanceTo(n.head) > 0.45) { behead(n, i); held[i] = null; kills++; }
      } else if (pressed && !safe) held[i] = npcs.find(n => !n.dead && n.head.distanceTo(h.p) < 0.35) || null;
    });
    if (aim && !safe) {                                         // Flachbild: anschauen + F
      const n = npcs.find(n => !n.dead && n.head.distanceTo(cam) < 3 && n.head.clone().sub(cam).normalize().dot(aim) > 0.9);
      if (n) { behead(n, -1); kills++; }
    }
    for (let i = puffs.length - 1; i >= 0; i--) {
      const p = puffs[i]; p.life -= dt; p.v.y -= 6 * dt; p.m.position.addScaledVector(p.v, dt); p.m.scale.setScalar(Math.max(0.01, p.life));
      if (p.life <= 0) { scene.remove(p.m); puffs.splice(i, 1); }
    }
    // Infektion: alle 30 s verwandelt sich ein anderer. Shapeshifter: nach 12 s wieder harmlos.
    const h = npcs[hunter];
    if (mode !== 'off' && !h.dead) {
      if (h.isMonster) timer += dt;
      if (mode === 'shift' && timer > 12) { become(h, false); do hunter = (hunter + 1) % npcs.length; while (npcs[hunter].isMonster); become(npcs[hunter], false, 'Freund?'); npcs[hunter].disguised = true; timer = 0; grace = 3; }
    }
    for (const n of npcs) {
      if (n.dead) {
        n.dead -= dt;
        const body = n.g.body, ground = height(body.position.x, body.position.z) + 0.6;   // Körper kippt um
        body.position.y = Math.max(ground, body.position.y - dt * 1.5); body.rotation.x = Math.max(-1.4, body.rotation.x - dt * 3);
        const hd = n.g.head.position;
        if (n.holder >= 0 && hands[n.holder].grip) hd.copy(hands[n.holder].p);
        else {                                         // losgelassen: Kopf fliegt und bleibt liegen
          if (n.holder >= 0) n.holder = -1;
          n.vel.y -= 9.81 * dt; hd.addScaledVector(n.vel, dt);
          const floor = height(hd.x, hd.z) + 0.18;
          if (hd.y < floor) { hd.y = floor; n.vel.set(0, 0, 0); }
        }
        if (n.dead <= 0) { n.pos = null; n.dead = 0; n.holder = -1; if (n.stump) n.stump.visible = false; n.g.body.rotation.set(0, 0, 0); for (const o of n.g.root.children) o.visible = true; if (n.stump) n.stump.visible = false; }
        continue;
      }
      if (n.pos) for (const o of npcs) {             // Bots nicht ineinander laufen lassen
        if (o === n || !o.pos || o.dead) continue;
        const ox = n.pos.x - o.pos.x, oz = n.pos.z - o.pos.z, od = Math.hypot(ox, oz), min = 0.55 * (n.size + o.size);
        if (od < min) { const push = (min - od) / (od || 1) * 0.5; n.pos.x += (ox || 0.1) * push; n.pos.z += oz * push; }
      }
      n.stun -= dt;
      const chase = grace <= 0 && n.stun <= 0 && n.isMonster && !n.disguised;
      if (!chase || animate.infected) n.seen = null;
      else if (visible(n.head, cam)) (n.seen ||= new THREE.Vector3()).copy(cam);
      else if (n.seen && Math.hypot(n.seen.x - n.head.x, n.seen.z - n.head.z) < 0.8) n.seen = null;   // Spur verloren
      const atMe = !!n.seen;                           // gesehen: folgen, bis zur letzten Stelle          // Monster jagen keine Monster-Spieler
      let rival = null;                                // anderes Monster näher als du? Dann angreifen
      if (chase && (n.rage -= dt) <= 0) {
        // Infektion: nächstes Opfer jagen. Bist du schon Monster, zählen nur die Bots.
        let best = mode !== 'infect' ? n.head.distanceTo(cam) + 2 : n.seen ? n.head.distanceTo(cam) : Infinity;
        for (const o of npcs) if (o !== n && !o.isMonster && !o.disguised && !o.dead && o.head.distanceTo(n.head) < best) { best = o.head.distanceTo(n.head); rival = o; }
      }
      let near = walk(n, dt, time, rival ? rival.head : n.seen || cam, atMe || !!rival);
      if (!rival) near = Math.hypot(cam.x - n.pos.x, cam.z - n.pos.z);
      if (rival) {
        if (near < 0.55 * (n.size + rival.size) + 0.3) {
          if (mode === 'infect') { bite(rival); n.stun = 8; } else { behead(rival, -1); n.rage = 4; }
        }
        near = Math.hypot(cam.x - n.pos.x, cam.z - n.pos.z);
      }
      if (n.isMonster && !n.disguised) {               // unruhiges Zucken
        const jerk = Math.max(0, Math.sin(time * 1.7 + n.index * 2)) ** 8;
        n.q.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), Math.sin(time * 40) * jerk * 0.6));
      }
      if (n.disguised && mode === 'shift' && grace <= 0 && near < 3) { become(n, true); animate.reveal = n; timer = 0; grace = 1; sound('tag'); say(scene, n, 'chase'); }
      if (chase && atMe && near < 0.4 + n.size * 0.3 && Math.abs(cam.y - n.head.y) < 1.5) { animate.caught = true; animate.by = n; }
      if (rival && near < 9 && n.head.distanceTo(rival.head) < 0.55 * (n.size + rival.size) + 0.9)   // beide Hände an den Kopf
        n.hands.forEach((hand, i) => hand.p.copy(rival.head).x += i ? 0.18 : -0.18);
      if (!n.isMonster && !n.disguised) {
        const foe = npcs.find(o => o.isMonster && !o.disguised && !o.dead && o.head.distanceTo(n.head) < 4);
        if (foe) {
          n.wait = 0; n.goal = { x: n.head.x * 2 - foe.head.x, z: n.head.z * 2 - foe.head.z, t: 1 };
          if (quiet <= 0 && n.cool <= 0 && near < 12) { say(scene, n, 'help', 1 - near / 14); n.cool = 8; quiet = 3; }
        } else if (quiet > 0 && quiet < 1.2 && !n.talk && n.cool <= 0) {     // ein Nachbar antwortet
          if (npcs.some(o => o !== n && o.talk > 0 && !o.isMonster && o.head.distanceTo(n.head) < 5)) { say(scene, n, 'answer', Math.max(0, 1 - near / 12)); n.cool = 10; quiet = 3.5; }
        }
      }
      n.g.update(n.head, n.q, n.hands);
      // Sprechen: nie durcheinander, lauter je näher
      const loud = Math.max(0, 1 - near / 12);
      n.cool -= dt;
      if (quiet <= 0 && n.cool <= 0 && near < (n.isMonster && !n.disguised ? 14 : 9)) {
        say(scene, n, n.isMonster && !n.disguised ? 'chase' : !n.met ? 'hi' : Math.random() < 0.5 ? 'idle' : MAP, loud);
        n.met = true; n.cool = 9 + Math.random() * 8; quiet = 3.5;
      }
      if (n.talk > 0) { n.talk -= dt; n.bubble.position.copy(n.head).y += 1.02; if (n.talk <= 0) hush(n); }
      for (const [up, low] of n.g.arms) for (const a of [up, low]) a.scale.x = a.scale.z = 0.1 * n.size * 1.15;
    }
    animate.left = npcs.filter(n => !n.isMonster).length;
    return kills;
  }
  for (const n of npcs) { n.size = sizeOf(n.index); become(n, false); }
  animate.setMode = setMode;
  animate.bots = npcs;
  animate.setMap = id => { tree.visible = id === 'forest'; snow.visible = id !== 'deep'; tree.position.y = height(TREE.x, TREE.z); setMode(mode); };
  return animate;
}

// ---------- Adventskalender ----------
export function canOpen(n, d = new Date()) { return (d.getMonth() === 11 && d.getDate() >= n) || (d.getMonth() === 0 && d.getDate() <= 6); }
export function openDoor(me, n) {
  if (me.doors.includes(n) || !canOpen(n)) return null;
  me.doors.push(n);
  const hat = n === 6 ? 7 : n === 24 ? 8 : 0, coins = n === 24 ? 200 : 10 + n * 2;
  me.bananas += coins;
  if (hat) me.owned.push('h' + hat);
  return `Türchen ${n}: ${coins} Bananen${hat === 7 ? ' und die Weihnachtsmütze!' : hat === 8 ? ' und das Rentiergeweih!' : '!'}`;
}
