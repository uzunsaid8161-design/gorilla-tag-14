// Gorilla-Fortbewegung: Hände kollidieren mit der Welt, der Körper bewegt sich entgegengesetzt
import * as THREE from 'three';
import { collide, bouncers, iceAt, inWater } from './world.js';

const V = () => new THREE.Vector3();
const HAND_R = 0.06, GRAVITY = -9.81, MAX_SPEED = 8;
const n = V(), step = V(), tmp = V();

// Bewegt Kugel in kleinen Schritten (kein Tunneln). stop=true: beim ersten Kontakt stehen bleiben
function sweep(pos, delta, r, stop, normal) {
  const count = Math.min(40, Math.max(1, Math.ceil(delta.length() / (r * 0.8))));
  step.copy(delta).divideScalar(count);
  let hit = false;
  for (let i = 0; i < count; i++) {
    pos.add(step);
    if (collide(pos, r, n)) { hit = true; normal?.copy(n); if (stop) break; }
  }
  return hit;
}

export class Locomotion {
  constructor() {
    this.vel = V(); this.hist = [];
    this.hands = [0, 1].map(() => ({ pos: V(), normal: V(), touching: false, ready: false }));
    this.head = V(); this.grounded = false; this.onSlap = () => {}; this.onBounce = () => {};
  }
  reset() { this.vel.set(0, 0, 0); this.hist = []; this.hands.forEach(h => h.ready = h.touching = false); }

  moveBody(rig, head, delta) {
    // Kopf und Rumpf (keine Beine) kollidieren mit der Welt
    for (const [off, r] of [[0, 0.2], [-0.34, 0.22]]) {
      tmp.copy(head).y += off;
      const start = tmp.clone(), normal = V();
      const hit = sweep(tmp, delta, r, false, normal);
      delta.copy(tmp).sub(start);
      if (hit) {
        const into = this.vel.dot(normal);
        if (into < 0) this.vel.addScaledVector(normal, -into);
        if (normal.y > 0.7) { this.grounded = true; this.vel.multiplyScalar(0.92); }
      }
    }
    rig.position.add(delta); head.add(delta);
  }

  // Trampolin-Pilz: Rumpf oder Hand berührt die Kappe von oben
  bounce(head) {
    if (this.vel.y > 3) return false;
    const feet = tmp.copy(head); feet.y -= 0.34;
    for (const b of bouncers) {
      const hit = (p, r) => p.y > b.p.y + b.r * 0.3 && p.distanceTo(b.p) < b.r + r + 0.05;
      if (hit(feet, 0.22) || this.hands.some(h => h.touching && hit(h.pos, HAND_R))) {
        this.vel.y = 9; this.anchored = false; this.hist = []; this.hands.forEach(h => h.touching = h.ready = false); this.onBounce(); return true;
      }
    }
    return false;
  }

  // head: Weltposition Kopf; targets: [{p, grip, valid}] Weltpositionen der Controller
  update(dt, rig, head, targets, armScale) {
    const before = rig.position.clone();
    this.grounded = false;
    this.vel.y += GRAVITY * dt;
    this.moveBody(rig, head, this.vel.clone().multiplyScalar(dt));
    const shift = rig.position.clone().sub(before);
    const corr = [], sag = GRAVITY * dt * dt * 2;

    targets.forEach((t, i) => {
      const h = this.hands[i];
      if (!t.valid) { h.ready = h.touching = false; return; }
      // Armlänge: verstärkt und begrenzt
      const want = t.p.clone().add(shift).sub(head).multiplyScalar(armScale).clampLength(0, 1.25).add(head);
      if (!h.ready) { h.pos.copy(head); sweep(h.pos, want.clone().sub(head), HAND_R, true, h.normal); h.ready = true; return; }
      const move = want.clone().sub(h.pos);
      if (h.touching) move.y += sag;
      const wall = h.normal.y < 0.4;
      // Haften: solange nicht weggezogen wird (Grip hält überall fest)
      let stick = h.touching && (t.grip || move.dot(h.normal) <= 0.0015);
      if (stick && h.pos.distanceTo(want) > (t.grip ? 1.1 : 0.7)) stick = false;
      if (stick) {
        if (!t.grip && iceAt(h.pos)) { h.pos.x += (want.x - h.pos.x) * 0.8; h.pos.z += (want.z - h.pos.z) * 0.8; }   // Eis: Hände rutschen
        if (wall && !t.grip) h.pos.y -= 0.6 * dt;                 // ohne Grip an Wänden abrutschen
      } else {
        const was = h.touching;
        h.touching = sweep(h.pos, move, HAND_R, true, h.normal);
        if (h.touching && !was) this.onSlap(h.pos, move.length() / dt);
      }
      if (h.touching) corr.push(h.pos.clone().sub(want));
    });

    if (corr.length) {
      const c = corr[0];
      if (corr[1]) c.add(corr[1]).multiplyScalar(0.5);
      this.vel.set(0, 0, 0);
      this.moveBody(rig, head, c.clone());
      this.hist.push({ d: rig.position.clone().sub(before).divideScalar(dt), dt });
      if (this.hist.length > 6) this.hist.shift();
      this.anchored = true;
    } else {
      if (this.anchored) {                                        // losgelassen -> Schwung mitnehmen
        const v = V(); this.hist.forEach(s => v.add(s.d)); v.divideScalar(this.hist.length || 1);
        if (v.length() > 0.8) v.multiplyScalar(1.15);
        this.vel.copy(v).clampLength(0, MAX_SPEED);
        this.hist = [];
      }
      this.anchored = false;
    }
    this.vel.clampLength(0, 14);
    if (inWater(head)) this.vel.multiplyScalar(Math.max(0, 1 - dt * 2.5));   // Wasser bremst
    this.bounce(head);
  }
}
