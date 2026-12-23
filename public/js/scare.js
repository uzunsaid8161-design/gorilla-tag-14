// Jumpscare: der Kopf des Monsters schießt direkt vor die Kamera (auch in VR)
import * as THREE from 'three';
import { scream } from './audio.js';

let face = null, age = 0;
export function jumpscare(camera, head) {
  if (face) return;
  face = new THREE.Group(); age = 0;
  const copy = head.clone(); copy.visible = true; copy.position.set(0, 0, 0); copy.rotation.set(0, Math.PI, 0); copy.scale.setScalar(1);
  const light = new THREE.PointLight(0xff2010, 4, 3); light.position.set(0, -0.3, 0.45);
  face.add(copy, light); camera.add(face); scream();
  document.body.classList.add('scare'); setTimeout(() => document.body.classList.remove('scare'), 900);
}
export function updateScare(dt) {
  if (!face) return;
  age += dt;
  const k = Math.min(1, age / 0.12), shake = 0.035;          // blitzschnell heran, dann zittern
  face.position.set((Math.random() - 0.5) * shake, (Math.random() - 0.5) * shake, -2.5 + k * 1.95 + age * 0.08);
  face.rotation.z = (Math.random() - 0.5) * 0.25;
  face.scale.setScalar(1 + k * 0.5);
  if (age > 0.9) { face.removeFromParent(); face = null; }
}
