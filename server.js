import http from 'node:http';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import selfsigned from 'selfsigned';
import { makeVoices } from './voices.js';

const dir = path.dirname(fileURLToPath(import.meta.url));
const PORT = +process.env.PORT || 8080, SPORT = +process.env.HTTPS_PORT || 8443;
const ROUND = +process.env.ROUND || 180, COUNT = +process.env.COUNT || 6, MAX = 12;
const MIME = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.glb': 'model/gltf-binary', '.wav': 'audio/wav' };

function serve(req, res) {
  let u; try { u = decodeURIComponent(req.url.split('?')[0]); } catch { return res.writeHead(400).end(); }
  let root = path.join(dir, 'public');
  if (u.startsWith('/vendor/')) { root = path.join(dir, 'node_modules/three/build'); u = u.slice(7); }
  if (u.startsWith('/addons/')) { root = path.join(dir, 'node_modules/three/examples/jsm'); u = u.slice(7); }
  const f = path.join(root, u === '/' ? 'index.html' : u);
  if (!f.startsWith(root + path.sep)) return res.writeHead(403).end();
  fs.readFile(f, (e, d) => {
    if (e) return res.writeHead(404).end('404');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(d);
  });
}

// ---------- Spiel-Logik (Server ist autoritativ) ----------
const rooms = new Map();
let nextId = 1;
const num = v => typeof v === 'number' && Number.isFinite(v) ? Math.max(-500, Math.min(500, v)) : 0;
const colorOf = v => Math.max(0, Math.min(1999, Number(v) | 0));
const vec = (a, n) => Array.from({ length: n }, (_, i) => num(a?.[i]));
const clean = (s, n) => (typeof s === 'string' ? s : '').replace(/[^\p{L}\p{N} _\-]/gu, '').trim().slice(0, n);
const send = (ws, m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
const cast = (r, m) => r.players.forEach(p => send(p.ws, m));
const info = p => ({ id: p.id, name: p.name, color: p.color, hat: p.hat, inf: p.inf, score: Math.floor(p.score), tags: p.tags });
const MAPS = ['forest', 'mine', 'frost', 'swamp', 'deep'];
const state = r => ({ t: 'state', map: r.map, room: r.code, phase: r.phase, time: Math.max(0, Math.ceil(r.time)), players: [...r.players.values()].map(info), msg: r.msg });
const update = r => cast(r, state(r));

function infect(p) { p.inf = true; p.safeUntil = Date.now() + 2000; }
function startRound(r) {
  const a = [...r.players.values()];
  a.forEach(p => { p.inf = false; p.score = 0; p.tags = 0; });
  const z = a[Math.floor(Math.random() * a.length)];
  infect(z);
  r.phase = 'play'; r.time = ROUND; r.msg = `${z.name} ist infiziert!`;
  cast(r, { t: 'event', k: 'start', id: z.id });
}
function endRound(r, infectedWon) {
  if (!infectedWon) r.players.forEach(p => { if (!p.inf) p.score += 25; });
  r.phase = 'end'; r.time = 10; r.msg = infectedWon ? 'Die Infizierten gewinnen!' : 'Die Überlebenden gewinnen!';
  cast(r, { t: 'event', k: 'end' });
}
function check(r) {
  const a = [...r.players.values()];
  if (r.phase === 'play' || r.phase === 'count') {
    if (a.length < 2) { r.phase = 'wait'; r.time = 0; r.msg = 'Warte auf Mitspieler…'; a.forEach(p => p.inf = false); }
    else if (r.phase === 'play') {
      if (a.every(p => p.inf)) endRound(r, true);
      else if (!a.some(p => p.inf)) { const z = a[Math.floor(Math.random() * a.length)]; infect(z); r.msg = `${z.name} ist jetzt infiziert!`; }
    }
  }
}
function leave(p) {
  const r = p.room; if (!r) return;
  p.room = null; r.players.delete(p.id);
  cast(r, { t: 'gone', id: p.id });
  if (!r.players.size) return rooms.delete(r.code);
  check(r); update(r);
}
function join(p, m) {
  leave(p);
  p.name = clean(m.name, 16) || `Affe${p.id}`;
  let code = clean(m.room, 8).toUpperCase();
  if (!code) code = [...rooms.values()].find(r => r.public && r.players.size < MAX)?.code || Math.random().toString(36).slice(2, 6).toUpperCase();
  let r = rooms.get(code);
  if (!r) rooms.set(code, r = { code, map: MAPS.includes(m.map) ? m.map : 'forest', players: new Map(), phase: 'wait', time: 0, msg: 'Warte auf Mitspieler…', public: !m.priv });
  if (r.players.size >= MAX) return send(p.ws, { t: 'error', msg: 'Lobby ist voll.' });
  Object.assign(p, { room: r, inf: r.phase === 'play', score: 0, tags: 0, pose: null, safeUntil: 0 });
  r.players.set(p.id, p);
  send(p.ws, { t: 'joined', id: p.id, room: code });
  update(r);
}
const dist = (a, i, b, j) => Math.hypot(a[i] - b[j], a[i + 1] - b[j + 1], a[i + 2] - b[j + 2]);

function connect(ws) {
  const p = { id: nextId++, ws, color: 0, hat: 0, room: null };
  ws.isAlive = true;
  ws.on('pong', () => ws.isAlive = true);
  ws.on('error', () => {});
  ws.on('close', () => leave(p));
  ws.on('message', raw => { try {
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const r = p.room;
    if (m.t === 'list') send(ws, { t: 'list', rooms: [...rooms.values()].filter(r => r.public).map(r => ({ code: r.code, n: r.players.size, max: MAX, phase: r.phase })) });
    else if (m.t === 'join') { p.color = colorOf(m.color); p.hat = num(m.hat) | 0; join(p, m); }
    else if (m.t === 'leave') leave(p);
    else if (m.t === 'map') { if (r && r.phase === 'wait' && MAPS.includes(m.map)) { r.map = m.map; update(r); } }
    else if (m.t === 'look') { if (clean(m.name, 16)) p.name = clean(m.name, 16); p.color = colorOf(m.color); p.hat = num(m.hat) | 0; if (r) update(r); }
    else if (!r) return;
    else if (m.t === 'pose') p.pose = vec(m.p, 21); // Kopf, linke, rechte Hand: je xyz + Quaternion
    else if (m.t === 'start' && r.phase === 'wait' && r.players.size >= 2) { r.phase = 'count'; r.time = COUNT; r.msg = 'Runde startet…'; update(r); }
    else if (m.t === 'tag') {
      const o = r.players.get(m.id);
      if (r.phase !== 'play' || !o || !p.inf || o.inf || Date.now() < p.safeUntil || !p.pose || !o.pose) return;
      const d = Math.min(...[7, 14].map(h => dist(p.pose, h, o.pose, 0)), ...[7, 14].map(h => Math.hypot(p.pose[h] - o.pose[0], p.pose[h + 1] - (o.pose[1] - 0.35), p.pose[h + 2] - o.pose[2])));
      if (d > 1.1) return;
      infect(o); p.tags++; p.score += 10; r.msg = `${p.name} hat ${o.name} gefangen!`;
      cast(r, { t: 'event', k: 'tag', id: o.id, by: p.id });
      check(r); update(r);
    }
  } catch (e) { console.error('Ungültige Nachricht:', e.message); } });
}

let tick = 0;
setInterval(() => {
  tick++;
  for (const r of rooms.values()) {
    const poses = [...r.players.values()].filter(p => p.pose).map(p => [p.id, p.pose]);
    if (poses.length > 1) cast(r, { t: 'poses', p: poses });
    if (r.phase === 'play') r.players.forEach(p => { if (!p.inf) p.score += 0.05 / 5; });
    if (r.phase !== 'wait') {
      r.time -= 0.05;
      if (r.time <= 0) {
        if (r.phase === 'count') startRound(r);
        else if (r.phase === 'play') endRound(r, false);
        else { r.phase = 'wait'; r.msg = 'Bereit für die nächste Runde'; r.players.forEach(p => p.inf = false); }
        update(r);
      } else if (tick % 20 === 0) update(r);
    }
  }
}, 50);

function listen(server, port, label) {
  const wss = new WebSocketServer({ server, maxPayload: 4096 });
  wss.on('connection', connect);
  wss.on('error', e => { console.error(e.code === 'EADDRINUSE' ? `\nPort ${port} ist belegt: Es läuft schon ein Server. Alte Fenster schließen oder PC neu starten.` : e.message); process.exit(1); });
  setInterval(() => wss.clients.forEach(ws => { if (!ws.isAlive) return ws.terminate(); ws.isAlive = false; ws.ping(); }), 15000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`${label}://localhost:${port}`);
    for (const n of Object.values(os.networkInterfaces()).flat()) if (n.family === 'IPv4' && !n.internal) console.log(`${label}://${n.address}:${port}`);
  });
}
listen(http.createServer(serve), PORT, 'http');
makeVoices();

// HTTPS ist nötig, damit WebXR im Headset über das LAN funktioniert
if (!process.env.NO_HTTPS) {
  const kf = path.join(dir, 'key.pem'), cf = path.join(dir, 'cert.pem');
  if (!fs.existsSync(kf) || !fs.existsSync(cf)) {
    const pems = await selfsigned.generate([{ name: 'commonName', value: 'banana-tag' }], { keySize: 2048 });
    fs.writeFileSync(kf, pems.private); fs.writeFileSync(cf, pems.cert);
  }
  listen(https.createServer({ key: fs.readFileSync(kf), cert: fs.readFileSync(cf) }, serve), SPORT, 'https');
}
