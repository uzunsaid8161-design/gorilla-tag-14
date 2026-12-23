import * as THREE from 'three';
import { height, secrets, collide, setMap, MAP } from './world.js';
import { buildMap, MAPS } from './maps.js';
import { buildScenery } from './scenery.js';
import { createSky } from './sky.js';
import { createPost } from './post.js';
import { quality } from './quality.js';
import { Gorilla, COLORS, HATS } from './gorilla.js';
import { Locomotion } from './physics.js';
import { VRMenu } from './vrmenu.js';
import { buildComputer } from './computer.js';
import { createMining } from './mining.js';
import { buildXmas, canOpen, openDoor } from './xmas.js';
import { makeMonster } from './monster.js';
import { jumpscare, updateScare } from './scare.js';
import { initAudio, setVolume, sound } from './audio.js';

const $ = s => document.querySelector(s), V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
const load = (k, d) => { try { return { ...d, ...JSON.parse(localStorage.getItem(k)) }; } catch { return d; } };
const save = () => { try { localStorage.setItem('bt-set', JSON.stringify(cfg)); localStorage.setItem('bt-me', JSON.stringify(me)); } catch {} };
const cfg = load('bt-set', { music: 0.4, sfx: 0.7, turn: 'snap', arm: 1.2, res: 1, shadows: true, gfx: 'auto', tod: 'cycle' });
const GQ = quality(cfg.gfx);
const me = load('bt-me', { name: '', bananas: 0, color: 0, hat: 0, owned: ['c0', 'c1', 'c2', 'h0'], found: [], doors: [] });

// ---------- Szene ----------
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(devicePixelRatio, GQ.name === 'low' ? 1 : GQ.name === 'ultra' ? 2 : 1.5)); renderer.setSize(innerWidth, innerHeight);
renderer.xr.enabled = true; renderer.xr.setReferenceSpaceType('local-floor');
renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.05;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene();
let worldGroup = new THREE.Group(), animateWorld = buildScenery(worldGroup, GQ), bananas = [];
scene.add(worldGroup);
const updateSky = createSky(scene, renderer, GQ);
const animateXmas = buildXmas(scene, GQ.name === 'low');
const TIMES = { cycle: null, morning: 0.29, noon: 0.45, evening: 0.73, night: 0.95 };
const rig = new THREE.Group(), camera = new THREE.PerspectiveCamera(80, innerWidth / innerHeight, 0.05, 420);
rig.add(camera); scene.add(rig);
addEventListener('resize', () => { if (renderer.xr.isPresenting) return; camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); renderer.setSize(innerWidth, innerHeight); });

const bananaMat = new THREE.MeshStandardMaterial({ color: 0xffc800, metalness: 0.9, roughness: 0.22, emissive: 0xff9000, emissiveIntensity: 0.5 }), bananaGeo = new THREE.TorusGeometry(0.16, 0.055, 14, 32, 2.4);
const post = GQ.post ? createPost(renderer, scene, camera, GQ) : null;
function addBananas() {
  const base = Object.keys(MAPS).indexOf(MAP) * 100;
  bananas = secrets.map((p, i) => { const m = new THREE.Mesh(bananaGeo, bananaMat); m.position.copy(p); m.userData.id = base + i; m.visible = !me.found.includes(base + i); worldGroup.add(m); return m; });
}
// Map zur Laufzeit wechseln (funktioniert auch während VR)
function loadMap(id) {
  if (id === MAP || !MAPS[id]) return;
  scene.remove(worldGroup);
  worldGroup.traverse(o => {
    o.geometry?.dispose(); o.isInstancedMesh && o.dispose();
    for (const mat of [o.material || []].flat()) {
      for (const v of Object.values(mat)) v?.isTexture && v.dispose();
      for (const t of mat.userData.tex || []) t.dispose();
      for (const u of Object.values(mat.uniforms || {})) u.value?.isTexture && u.value.dispose();
      mat.dispose();
    }
  });
  setMap(id); worldGroup = new THREE.Group(); scene.add(worldGroup);
  animateWorld = id === 'deep' ? (mining.build(worldGroup), () => {}) : id === 'forest' ? buildScenery(worldGroup, GQ) : buildMap(worldGroup, GQ, id, () => { sound('tag'); pulse(1, 500); spawn(); });
  addBananas(); monster = false; self.look = ''; animateXmas.setMap(id); spawn(); renderer.shadowMap.needsUpdate = true; mapButtons(); computer.place();
}
function chooseMap(id) {
  if (room && room.phase !== 'wait') { $('#msg').textContent = 'Map-Wechsel erst nach der Runde.'; return; }
  room ? send({ t: 'map', map: id }) : loadMap(id);
}
const mapImages = Object.fromEntries(Object.keys(MAPS).map(id => { const i = new Image(); i.src = `/img/${id}.jpg`; i.onload = () => menu.open && drawVR(); return [id, i]; }));
function mapButtons() {
  $('#maps').replaceChildren(...Object.entries(MAPS).map(([id, name]) => {
    const b = button('', () => chooseMap(id), id === MAP ? 'on' : ''), s = document.createElement('span');
    s.textContent = name; b.append(mapImages[id].cloneNode(), s); return b;
  }));
}

const loco = new Locomotion(), self = new Gorilla(scene, '', true), menu = new VRMenu(scene);
loco.onSlap = (_, speed) => { if (speed > 0.6) { sound('slap', Math.min(1, speed / 4)); pulse(0.4, 30); } };
loco.onBounce = () => { sound('bounce'); pulse(0.8, 80); };
function pulse(i, ms) { for (const s of renderer.xr.getSession()?.inputSources || []) s.gamepad?.hapticActuators?.[0]?.pulse(i, ms)?.catch(() => {}); }
function spawn() {
  const x = (Math.random() - 0.5) * 8, z = (Math.random() - 0.5) * 8;
  rig.position.set(x, height(x, z) + 0.1, z); rig.rotation.set(0, 0, 0); loco.reset();
  if (!renderer.xr.isPresenting) camera.position.set(0, 0.8, 0);
}
spawn();
addBananas();

let ws, myId = 0, room = null, queue = [], lastScore = 0;
const computer = buildComputer(scene, {
  get: () => ({ name: me.name, color: me.color, room: room?.room, turn: { snap: 'in Schritten', smooth: 'fließend', off: 'aus' }[cfg.turn] }),
  setName: n => { me.name = n; $('#name').value = n; save(); send({ t: 'look', name: n, color: me.color, hat: me.hat }); },
  setColor: ([r, g, b]) => { me.color = 1000 + r * 100 + g * 10 + b; save(); send({ t: 'look', color: me.color, hat: me.hat }); },
  join: code => join(code),
  setTurn: t => { cfg.turn = t; applySettings(); },
  press: () => { sound('slap', 0.5); pulse(0.3, 25); }
});
computer.place();
const mining = createMining(scene, me, { save, sound, pulse, changed: () => queueMicrotask(refresh) });

// ---------- Netzwerk ----------
const others = new Map();
const send = m => ws?.readyState === 1 && ws.send(JSON.stringify(m));
function connect() {
  ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`);
  ws.onopen = () => { $('#msg').textContent = 'Mit Server verbunden.'; queue.splice(0).forEach(send); send({ t: 'list' }); };
  ws.onclose = () => { $('#msg').textContent = 'Verbindung verloren – neuer Versuch…'; leftRoom(); setTimeout(connect, 2000); };
  ws.onmessage = e => handle(JSON.parse(e.data));
}
function leftRoom() { others.forEach(o => o.g.dispose()); others.clear(); room = null; myId = 0; refresh(); }
function join(code) {
  me.name = $('#name').value.trim(); save(); initAudio(); leftRoom();
  const m = { t: 'join', name: me.name, room: code, map: MAP, priv: $('#priv').checked, color: me.color, hat: me.hat };
  ws.readyState === 1 ? send(m) : queue.push(m);
}
function handle(m) {
  if (m.t === 'joined') { myId = m.id; lastScore = 0; $('#msg').textContent = `Lobby ${m.room} beigetreten.`; spawn(); }
  else if (m.t === 'error') $('#msg').textContent = m.msg;
  else if (m.t === 'list') {
    $('#rooms').replaceChildren(...m.rooms.map(r => button(`${r.code} · ${r.n}/${r.max} · ${r.phase === 'wait' ? 'wartet' : 'läuft'}`, () => join(r.code))));
    if (!m.rooms.length) $('#rooms').textContent = 'Noch keine – erstelle eine!';
  } else if (m.t === 'state' && myId) {
    room = m;
    loadMap(m.map);
    for (const p of m.players) {
      if (p.id === myId) {
        if (p.score > lastScore) { me.bananas += p.score - lastScore; save(); }
        lastScore = p.score; continue;
      }
      let o = others.get(p.id);
      if (!o) others.set(p.id, o = { g: new Gorilla(scene, p.name), cur: null, to: null, handY: [0, 0] });
      if (o.info && o.info.name !== p.name) { o.g.dispose(); o.g = new Gorilla(scene, p.name); o.monster = false; }
      o.info = p;
      if (o.monster && !p.inf) { o.g.dispose(); o.g = new Gorilla(scene, p.name); o.monster = false; }
      if (!o.monster) o.g.setLook(p.color, p.hat, p.inf);
      if (p.inf && !o.monster) { makeMonster(o.g); o.monster = true; for (const q of [o.g.head, o.g.body, ...o.g.hands]) q.scale.setScalar(1.3); }
    }
    refresh(); computer.draw();
  } else if (m.t === 'gone') { others.get(m.id)?.g.dispose(); others.delete(m.id); }
  else if (m.t === 'poses') {
    for (const [id, a] of m.p) {
      const o = others.get(id); if (!o) continue;
      o.to = [0, 7, 14].map(i => ({ p: V().fromArray(a, i), q: Q().fromArray(a, i + 3).normalize() }));
      o.cur ||= o.to.map(t => ({ p: t.p.clone(), q: t.q.clone() }));
    }
  } else if (m.t === 'event') {
    if (m.k === 'tag') { sound('tag', m.id === myId || m.by === myId ? 1 : 0.4); if (m.id === myId || m.by === myId) pulse(1, 300); }
    else sound(m.k);
  }
}

// ---------- UI ----------
function button(text, fn, cls) { const b = document.createElement('button'); b.textContent = text; b.onclick = fn; if (cls) b.className = cls; return b; }
const mine = () => room?.players.find(p => p.id === myId);
const fmt = t => `${t / 60 | 0}:${String(t % 60).padStart(2, '0')}`;
const ranking = () => room ? [...room.players].sort((a, b) => b.score - a.score) : [];
function statusLine() {
  if (result) return result;
  if (botTime > 0) return `${MODES[botMode]}: noch ${Math.ceil(botTime)} s${botMode === 'hunt' ? ` · ${score} Köpfe` : ' · nicht erwischen lassen!'}`;
  if (monster) return botMode === 'infect' ? `👹 MONSTER – fang noch ${animateXmas.left ?? 0}!` : '👹 DU BIST EIN MONSTER';
  if (botMode !== 'off' && !room) return `${MODES[botMode]}: LAUF WEG!`;
  if (!room) return 'Freies Erkunden – tritt einer Lobby bei';
  const p = mine(), time = room.phase === 'wait' ? `${room.players.length} Spieler` : fmt(room.time);
  return `${room.room} · ${time} · ${room.phase === 'play' ? (p?.inf ? '🧟 FANGE SIE!' : '🏃 FLIEH!') : room.msg}`;
}
function refresh() {
  const rank = ranking().map((p, i) => `${i + 1}. ${p.inf ? '🧟' : '🦍'} ${p.name}  ${p.score}`);
  $('#status').textContent = (MAP === 'deep' ? mining.info() + '\n' : '') + statusLine() + (room?.phase === 'play' ? `\n${room.msg}` : '');
  $('#board').textContent = rank.join('\n');
  $('#roomInfo').textContent = room ? `In Lobby ${room.room}: ${room.players.map(p => p.name).join(', ')}` : 'Nicht in einer Lobby.';
  $('#startBtn').disabled = !(room?.phase === 'wait' && room.players.length >= 2);
  $('#leaveBtn').disabled = !room;
  $('#bananas').textContent = me.bananas;
  menu.drawHud([...(MAP === 'deep' ? [mining.info()] : []), statusLine(), room?.msg && room.phase === 'play' ? room.msg : '', ...rank.slice(0, 4)]);
  if (menu.open) drawVR();
}
function item(kind, i) {
  const list = kind === 'c' ? COLORS : HATS, price = list[i].at(-1), id = kind + i, key = kind === 'c' ? 'color' : 'hat';
  const owned = me.owned.includes(id);
  return {
    label: `${list[i][0]} ${me[key] === i ? '✔' : owned ? '' : price === 999 ? '🎄' : `🍌${price}`}`, on: me[key] === i,
    action() {
      if (!me.owned.includes(id)) { if (price === 999 || me.bananas < price) return; me.bananas -= price; me.owned.push(id); sound('coin'); }
      me[key] = i; save(); send({ t: 'look', color: me.color, hat: me.hat }); shop(); refresh();
    }
  };
}
const items = () => [...COLORS.map((_, i) => item('c', i)), ...HATS.map((_, i) => item('h', i))];
function shop() {
  $('#items').replaceChildren(...items().map(it => button(it.label, it.action, it.on ? 'on' : '')));
  $('#bananas').textContent = me.bananas;
}
function door(n) {
  const text = openDoor(me, n); if (!text) return;
  save(); sound('coin'); calendar(); shop(); refresh(); $('#gift').textContent = text;
}
function calendar() {
  const order = [7, 19, 3, 12, 24, 1, 15, 9, 22, 5, 17, 11, 2, 20, 14, 6, 23, 10, 18, 4, 16, 8, 21, 13];
  $('#doors').replaceChildren(...order.map(n => {
    const open = me.doors.includes(n), b = button(open ? '🎁' : n, () => door(n), open ? 'open' : canOpen(n) ? 'ready' : '');
    b.disabled = open || !canOpen(n); return b;
  }));
}
const nextDoor = () => Array.from({ length: 24 }, (_, i) => i + 1).find(n => !me.doors.includes(n) && canOpen(n));
let vrPage = 'main';
function drawVR() {
  const go = p => () => { vrPage = p; drawVR(); }, set = (k, v) => () => { cfg[k] = v; applySettings(); drawVR(); };
  const back = { label: '← Zurück', action: go('main') };
  if (vrPage === 'shop') return menu.draw(`Shop · 🍌 ${me.bananas}`, [...items(), back]);
  if (vrPage === 'set') return menu.draw('Einstellungen', [
    { label: `Musik ${Math.round(cfg.music * 100)}%`, action: set('music', (Math.round(cfg.music * 5) + 1) % 6 / 5) },
    { label: `Effekte ${Math.round(cfg.sfx * 100)}%`, action: set('sfx', (Math.round(cfg.sfx * 5) + 1) % 6 / 5) },
    { label: `Drehen: ${cfg.turn}`, action: set('turn', { snap: 'smooth', smooth: 'off', off: 'snap' }[cfg.turn]) },
    { label: `Arme ×${(+cfg.arm).toFixed(1)}`, action: set('arm', cfg.arm >= 1.55 ? 0.9 : +cfg.arm + 0.1) },
    { label: `Schatten: ${cfg.shadows ? 'an' : 'aus'}`, action: set('shadows', !cfg.shadows) },
    { label: `Zeit: ${{ cycle: 'Wechsel', morning: 'Morgen', noon: 'Mittag', evening: 'Abend', night: 'Nacht' }[cfg.tod]}`, action: set('tod', { cycle: 'morning', morning: 'noon', noon: 'evening', evening: 'night', night: 'cycle' }[cfg.tod]) }, back]);
  menu.draw(`BANANA TAG\n${statusLine()}${ranking().length ? '\n' + ranking().slice(0, 3).map(p => `${p.name} ${p.score}`).join('  ·  ') : ''}`, [
    ...Object.entries(MAPS).map(([id, name]) => ({ label: name, img: mapImages[id], on: id === MAP, action: () => { chooseMap(id); drawVR(); } })),
    { label: '▶  Schnellspiel', primary: true, action: () => join('') },
    { label: 'Runde starten', on: room?.phase === 'wait' && room.players.length >= 2, action: () => send({ t: 'start' }) },
    { label: `Bots: ${MODES[botMode]}`, action: () => { setBots({ off: 'infect', infect: 'shift', shift: 'hunt', hunt: 'survive', survive: 'off' }[botMode]); drawVR(); } },
    { label: 'Shop', action: go('shop') }, { label: 'Einstellungen', action: go('set') }, { label: 'Zum Start', action: spawn },
    { label: nextDoor() ? `🎄 Türchen ${nextDoor()}` : '🎄 Alles offen', action: () => { if (nextDoor()) door(nextDoor()); drawVR(); } },
    { label: 'Lobby verlassen', action: () => { send({ t: 'leave' }); leftRoom(); } },
    { label: 'VR beenden', action: () => renderer.xr.getSession()?.end() },
    { label: '✕ Schließen', action: () => menu.show(false) }]);
}
let shadowsOn = true;
function applySettings() {
  setVolume(+cfg.sfx, +cfg.music);
  if (shadowsOn !== !!cfg.shadows) { shadowsOn = !!cfg.shadows; scene.traverse(o => { if (o.isDirectionalLight && o.shadow.camera.far === 220) o.castShadow = shadowsOn; }); }
  renderer.shadowMap.needsUpdate = true;
  save();
  document.querySelectorAll('[data-set]').forEach(el => el[el.type === 'checkbox' ? 'checked' : 'value'] = cfg[el.dataset.set]);
}
document.querySelectorAll('[data-set]').forEach(el => el.oninput = () => {
  const k = el.dataset.set; cfg[k] = el.type === 'checkbox' ? el.checked : ['turn', 'gfx', 'tod'].includes(k) ? el.value : +el.value; applySettings();
  if (k === 'gfx') location.reload();                        // Welt wird mit neuer Stufe aufgebaut
});
document.querySelectorAll('[data-tab]').forEach(b => b.onclick = () => {
  document.querySelectorAll('[data-tab]').forEach(x => x.classList.toggle('on', x === b));
  document.querySelectorAll('#menu section').forEach(s => s.hidden = s.id !== b.dataset.tab);
  if (b.dataset.tab === 'lobby') send({ t: 'list' });
  if (b.dataset.tab === 'shop') shop();
  if (b.dataset.tab === 'advent') calendar();
});
setInterval(() => { if (!$('#lobby').hidden && !$('#menu').hidden) send({ t: 'list' }); }, 3000);
const showMenu = on => { $('#menu').hidden = !on; $('#hud').hidden = on; if (on) document.exitPointerLock?.(); };
$('#name').value = me.name;
$('#playBtn').onclick = () => { if (!room) join(''); initAudio(); showMenu(false); renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); };
$('#joinBtn').onclick = () => join($('#code').value.trim());
$('#startBtn').onclick = () => { send({ t: 'start' }); showMenu(false); };
$('#leaveBtn').onclick = () => { send({ t: 'leave' }); leftRoom(); };
$('#menuBtn').onclick = () => showMenu(true);

addEventListener('mousedown', () => { if (!document.pointerLockElement) return; computer.click(camera); if (MAP === 'deep') mining.click(camera); });

// ---------- VR ----------
const xrOK = await navigator.xr?.isSessionSupported('immersive-vr').catch(() => false);
$('#vrBtn').textContent = xrOK ? '🥽 VR starten' : isSecureContext ? 'Kein VR-Headset gefunden' : 'VR benötigt HTTPS';
$('#vrBtn').disabled = !xrOK;
$('#vrBtn').onclick = async () => {
  initAudio(); me.name = $('#name').value.trim(); save();
  renderer.xr.setFramebufferScaleFactor(+cfg.res);
  try {
    const s = await navigator.xr.requestSession('immersive-vr', { requiredFeatures: ['local-floor'], optionalFeatures: ['hand-tracking', 'bounded-floor'] });
    await renderer.xr.setSession(s);
    renderer.xr.setFoveation(1); s.updateTargetFrameRate?.(72)?.catch(() => {});
    showMenu(false); $('#hud').hidden = true; camera.position.set(0, 0, 0); loco.reset();
    if (!room) join('');
    s.addEventListener('end', () => { menu.show(false); menu.hud.mesh.visible = false; camera.position.set(0, 0.8, 0); camera.rotation.set(0, 0, 0); loco.reset(); showMenu(true); });
  } catch (e) { $('#msg').textContent = 'VR-Start fehlgeschlagen: ' + e.message; }
};

const controllers = [0, 1].map(i => { const c = { ray: renderer.xr.getController(i), grip: renderer.xr.getControllerGrip(i), hand: renderer.xr.getHand(i), src: null, prev: {} }; rig.add(c.ray, c.grip, c.hand); c.ray.addEventListener('connected', e => c.src = e.data); c.ray.addEventListener('disconnected', () => c.src = null); return c; });
const sides = () => ['left', 'right'].map(h => controllers.find(c => c.src?.handedness === h));

// Liest Controller bzw. Handtracking: Weltposition, Orientierung, Greifen, Tasten
function readHand(c) {
  const t = { p: V(), q: Q(), grip: false, valid: false, menu: false, click: false, stick: 0 };
  if (!c) return t;
  if (c.src.hand) {
    const j = c.hand.joints, wrist = j?.['wrist'], mid = j?.['middle-finger-metacarpal'];
    if (!wrist || !c.hand.visible) return t;
    (mid || wrist).getWorldPosition(t.p); wrist.getWorldQuaternion(t.q); t.valid = true;
    const w = wrist.getWorldPosition(V()), tip = n => j[n]?.getWorldPosition(V());
    const curled = ['middle', 'ring', 'pinky'].filter(f => (tip(`${f}-finger-tip`)?.distanceTo(w) ?? 1) < 0.095).length;
    const pinch = tip('index-finger-tip')?.distanceTo(tip('thumb-tip') || w) < 0.025;
    t.grip = curled >= 2;
    t.click = pinch && !c.prev.pinch; c.prev.pinch = pinch;
    const palmUp = V().set(0, -1, 0).applyQuaternion(t.q).y > 0.8;          // Handfläche hoch + Pinch = Menü
    t.menu = t.click && palmUp && c.src.handedness === 'left';
  } else {
    c.grip.getWorldPosition(t.p); c.grip.getWorldQuaternion(t.q); t.valid = c.grip.visible;
    const pad = c.src.gamepad, b = i => !!pad?.buttons[i]?.pressed;
    t.grip = b(1); t.click = b(0) && !c.prev.trig; t.menu = b(5) && !c.prev.menu; t.hi = b(4) && !c.prev.hi;
    c.prev = { trig: b(0), menu: b(5), hi: b(4) }; t.stick = pad?.axes[2] || 0;
  }
  return t;
}
function turn(angle, head) {
  const up = V().set(0, 1, 0);
  rig.position.sub(head).applyAxisAngle(up, angle).add(head); rig.rotation.y += angle;
  loco.vel.applyAxisAngle(up, angle); loco.hands.forEach(h => h.ready = h.touching = false); loco.hist = [];
  rig.updateMatrixWorld(true);
}
let stickUsed = false, fWas = false, hi = false;
addEventListener('keydown', e => { if (e.code === 'KeyG' && !e.repeat && $('#menu').hidden) hi = true; });
const grips = [false, false];
let botMode = 'off', monster = false;
function setBots(v) { botMode = v; monster = false; score = 0; result = ''; botTime = v === 'hunt' || v === 'survive' ? 90 : 0; animateXmas.setMode(v); document.querySelectorAll('[data-mode]').forEach(b => b.setAttribute('aria-pressed', b.dataset.mode === v)); refresh(); }
const MODES = { off: 'Friedlich', infect: 'Infektion', shift: 'Shapeshifter', hunt: 'Kopfjagd', survive: 'Überleben' };
let botTime = 0, score = 0, result = '';
function endRound(text) { setBots('off'); result = text; refresh(); setTimeout(() => { result = ''; refresh(); }, 6000); }
document.querySelectorAll('[data-mode]').forEach(b => b.onclick = () => setBots(b.dataset.mode));

// ---------- Flachbild-Steuerung ----------
const keys = {}; let yaw = 0, pitch = 0;
addEventListener('keydown', e => { keys[e.code] = true; if (e.code === 'Escape') showMenu(true); });
addEventListener('keyup', e => keys[e.code] = false);
addEventListener('mousemove', e => { if (document.pointerLockElement) { yaw -= e.movementX * 0.0025; pitch = THREE.MathUtils.clamp(pitch - e.movementY * 0.0025, -1.4, 1.4); } });
document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && !renderer.xr.isPresenting) { showMenu(true); for (const k in keys) keys[k] = false; } });
renderer.domElement.onclick = () => { if ($('#menu').hidden) renderer.domElement.requestPointerLock?.()?.catch?.(() => {}); };
function desktop(dt, head) {
  camera.rotation.set(pitch, yaw, 0, 'YXZ');
  const f = V().set(-Math.sin(yaw), 0, -Math.cos(yaw)), r = V().set(-f.z, 0, f.x), m = V();
  if (keys.KeyW) m.add(f); if (keys.KeyS) m.sub(f); if (keys.KeyD) m.add(r); if (keys.KeyA) m.sub(r);
  m.normalize().multiplyScalar(4.2);
  const k = Math.min(1, dt * (loco.grounded ? 10 : 2));
  if (loco.grounded || m.lengthSq()) { loco.vel.x += (m.x - loco.vel.x) * k; loco.vel.z += (m.z - loco.vel.z) * k; }
  if (keys.Space && loco.grounded) { loco.vel.y = 4.8; sound('slap'); }
  // Klettern: Fläche vor oder unter dem Spieler greifen
  const probe = head.clone().addScaledVector(f, 0.35); probe.y -= 0.3;
  if (keys.ShiftLeft && collidesAt(probe)) loco.vel.set(m.x * 0.3, keys.KeyS ? -2.5 : keys.KeyW || keys.Space ? 2.8 : 0.16, m.z * 0.3);
  loco.grounded = false;
  loco.vel.y -= 9.81 * dt;
  loco.moveBody(rig, head, loco.vel.clone().multiplyScalar(dt));
  loco.bounce(head);
}
const tmpN = V(), collidesAt = p => !!collide(p, 0.3, tmpN);

// ---------- Hauptschleife ----------
const clock = new THREE.Timer();
let netT = 0, tagT = 0;
const head = V(), headQ = Q(), pose = [0, 1].map(() => ({ p: V(), q: Q() }));
renderer.setAnimationLoop(time => {
  clock.update(time);
  const dt = Math.min(clock.getDelta(), 1 / 30) || 1 / 72, xr = renderer.xr.isPresenting;
  rig.updateMatrixWorld(true);
  if (xr) renderer.xr.updateCamera(camera);
  camera.getWorldPosition(head); camera.getWorldQuaternion(headQ);

  if (xr) {
    const src = sides(), input = src.map(readHand);
    const stick = input[1].stick;
    if (cfg.turn === 'smooth' && Math.abs(stick) > 0.2) turn(-stick * 2 * dt, head);
    if (cfg.turn === 'snap') { if (Math.abs(stick) > 0.7 && !stickUsed) { turn(-Math.sign(stick) * Math.PI / 4, head); stickUsed = true; } else if (Math.abs(stick) < 0.3) stickUsed = false; }
    if (input[0].menu || input[1].menu) { vrPage = 'main'; menu.show(!menu.open, head, headQ); if (menu.open) drawVR(); }
    if (menu.open && src[1]) menu.point(src[1].ray.getWorldPosition(V()), V().set(0, 0, -1).applyQuaternion(src[1].ray.getWorldQuaternion(Q())), input[1].click);
    input.forEach((t, i) => grips[i] = t.valid && t.grip && !menu.open);
    if (!menu.open && input.some(t => t.hi)) hi = true;
    loco.update(dt, rig, head, input, +cfg.arm * (monster || mine()?.inf ? 1.3 : 1));
    input.forEach((t, i) => {
      const h = loco.hands[i];
      if (t.valid && h.ready) { pose[i].p.copy(h.pos); pose[i].q.copy(t.q); }
      else { pose[i].p.set(i ? 0.3 : -0.3, -0.55, -0.15).applyQuaternion(headQ).add(head); pose[i].q.copy(headQ); }
    });
    // HUD am linken Handgelenk
    const hud = menu.hud.mesh; hud.visible = input[0].valid && !menu.open; hud.scale.setScalar(0.7);
    hud.position.copy(pose[0].p).y += 0.18; hud.lookAt(head);
  } else {
    if ($('#menu').hidden) desktop(dt, head); else loco.vel.set(0, 0, 0);
    pose.forEach((h, i) => {
      const reach = keys[`Key${i ? 'E' : 'Q'}`] || monster || (room?.phase === 'play' && mine()?.inf) ? -0.65 : -0.42;
      h.p.set(i ? 0.28 : -0.28, -0.32 + Math.sin(time / 150 + i * 3) * 0.04 * Math.min(1, Math.hypot(loco.vel.x, loco.vel.z)), reach).applyQuaternion(headQ).add(head); h.q.copy(headQ);
    });
  }
  if (head.y < -10) spawn();
  rig.updateMatrixWorld(true);
  self.setLook(me.color, me.hat, !!mine()?.inf);
  self.update(head, headQ, pose);
  if (xr ? !menu.open : $('#menu').hidden) computer.touch(dt, pose);
  mining.update(MAP === 'deep', dt, head, headQ, pose, grips, xr, rig);

  // Andere Spieler interpolieren und Fangen prüfen
  const k = 1 - Math.exp(-dt * 18); tagT -= dt;
  for (const [id, o] of others) {
    o.g.root.visible = !!o.cur; if (!o.cur) continue;
    o.cur.forEach((c, i) => { c.p.lerp(o.to[i].p, k); c.q.slerp(o.to[i].q, k); });
    o.g.update(o.cur[0].p, o.cur[0].q, o.cur.slice(1));
    [1, 2].forEach((i, s) => {   // Schlaggeräusche der anderen, abstandsabhängig
      const y = o.cur[i].p.y, dy = (y - o.handY[s]) / dt;
      if (dy > -0.1 && o.vy?.[s] < -1.2) sound('slap', 0.5 - head.distanceTo(o.cur[i].p) / 30);
      (o.vy ||= [0, 0])[s] = dy; o.handY[s] = y;
    });
    if (tagT <= 0 && room?.phase === 'play' && mine()?.inf && !o.info?.inf) {
      const t = o.cur[0].p, chest = t.clone(); chest.y -= 0.35;
      if (pose.some(h => h.p.distanceTo(t) < 0.45 || h.p.distanceTo(chest) < 0.45)) { send({ t: 'tag', id }); tagT = 0.3; }
    }
  }
  // Goldene Bananen
  bananas.forEach(b => {
    if (!b.visible) return;
    b.rotation.y += dt * 2;
    const i = b.userData.id;
    if (b.position.distanceTo(head) < 0.8 || pose.some(h => h.p.distanceTo(b.position) < 0.35)) { b.visible = false; me.found.push(i); me.bananas += 50; save(); sound('coin'); refresh(); }
  });
  netT += dt;
  if (myId && netT > 0.05) { netT = 0; send({ t: 'pose', p: [{ p: head, q: headQ }, ...pose].flatMap(h => [...h.p.toArray(), ...h.q.toArray()].map(v => +v.toFixed(3))) }); }
  const eye = camera.getWorldPosition(V());
  updateSky(eye, TIMES[cfg.tod]); animateWorld(time / 1000, eye, dt);
  const look = { forest: [null, 18, 135], mine: [0.765, 6, 48], frost: [0.36, 24, 130], swamp: [0.74, 4, 46], deep: [0.95, 10, 60] }[MAP];
  if (look[0] && cfg.tod === 'cycle') updateSky(eye, look[0]);
  scene.fog.near = look[1]; scene.fog.far = look[2]; renderer.toneMappingExposure = MAP === 'frost' ? 0.78 : 1.05; const f = !xr && $('#menu').hidden && !!keys.KeyF;
  const aim = f && !fWas ? camera.getWorldDirection(V()) : null; fWas = f;
  if (botMode === 'shift' && hi) { monster = !monster; self.look = ''; hi = false; sound('tag'); refresh(); }
  animateXmas.infected = monster || !!mine()?.inf;
  animateXmas.noKill = room?.phase === 'play' || MAP === 'deep';
  const kills = animateXmas(time / 1000, dt, eye, pose.map((h, i) => ({ p: h.p, grip: xr && grips[i] })), aim, hi);
  hi = false;
  const attacker = animateXmas.reveal || (animateXmas.caught && !monster ? animateXmas.by : null);
  if (attacker) { jumpscare(camera, attacker.g.head); pulse(1, 600); }
  updateScare(dt);
  if (botTime > 0 && (xr || $('#menu').hidden)) {
    const before = Math.ceil(botTime); botTime -= dt; score += kills;
    if (animateXmas.caught) endRound(`Erwischt! ${botMode === 'hunt' ? `${score} Köpfe` : 'Versuch es nochmal.'}`);
    else if (botTime <= 0) endRound(botMode === 'hunt' ? `Zeit um: ${score} Köpfe!` : 'Überlebt! Gut gemacht.');
    else if (Math.ceil(botTime) !== before || kills) refresh();
  } else if (animateXmas.caught && !monster && !botTime) { monster = true; sound('tag'); pulse(1, 500); refresh(); }
  if (animateXmas.bites) { pulse(1, 300); refresh(); }
  if (botMode === 'infect' && monster && animateXmas.left === 0) {   // alle gefangen: neue Runde
    endRound('Alle sind jetzt Monster! Neue Runde gleich…');
    setTimeout(() => { if (botMode === 'off') setBots('infect'); }, 6000);
  }
  const big = monster || !!mine()?.inf;
  self.hands.forEach(h => h.scale.setScalar(big ? 1.7 : 1));
  self.arms.forEach(a => a.slice(0, 2).forEach(b => b.scale.x = b.scale.z = big ? 0.13 : 0.1));
  if (big) { self.fur.color.setHex(0x8fa3ad); self.joint.color.setHex(0x8fa3ad); self.look = ''; }
  if (kills) { me.bananas += kills * 5; save(); pulse(1, 150); refresh(); }
  if (post && !xr) post.render(); else renderer.render(scene, camera);
});

mapButtons(); applySettings(); connect(); refresh(); shop(); calendar();
setTimeout(() => $('#loading').classList.add('done'), 4500);
setTimeout(() => $('#loading').remove(), 5300);
window.game = { bots: animateXmas.bots, renderer, cfg, rig, loco, head, others, get room() { return room; } };   // Debug
