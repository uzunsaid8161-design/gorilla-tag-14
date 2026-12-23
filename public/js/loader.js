// 3D-Ladescreen: echte Spiel-Gorillas laufen durchs Bild
import * as THREE from 'three';
import { Gorilla } from './gorilla.js';

export function startLoader(box) {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  box.prepend(renderer.domElement);
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(45, 1, 0.1, 50);
  cam.position.set(0, 1.7, 5); cam.lookAt(0, 1.25, 0);
  const sun = new THREE.DirectionalLight(0xfff0dd, 2.5); sun.position.set(2, 4, 3);
  scene.add(new THREE.HemisphereLight(0xbfd8ff, 0x55402c, 2), sun);
  const apes = [0, 1, 2].map(i => {
    const g = new Gorilla(scene, ''); g.setLook(i, 7, false); g.tag.visible = false;
    return { g, x: -3 + i * 2.2, z: -i * 0.6, head: new THREE.Vector3(), q: new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -Math.PI / 2 + 0.3),
      hands: [0, 1].map(() => ({ p: new THREE.Vector3(), q: new THREE.Quaternion() })) };
  });
  let last = performance.now(), w = 0, h = 0;
  renderer.setAnimationLoop(now => {
    if (!box.isConnected) { renderer.setAnimationLoop(null); apes.forEach(a => a.g.dispose()); renderer.dispose(); renderer.forceContextLoss(); return; }
    if (w !== box.clientWidth || h !== box.clientHeight) { w = box.clientWidth; h = box.clientHeight; renderer.setSize(w, h); cam.aspect = w / h; cam.updateProjectionMatrix(); }
    const dt = Math.min(0.05, (now - last) / 1000), t = now / 1000; last = now;
    const edge = 2.6 * cam.aspect + 1;
    apes.forEach((a, i) => {
      a.x += dt * 0.9; if (a.x > edge) a.x = -edge;
      const step = t * 5 + i * 2;
      a.head.set(a.x, 0.86 + Math.abs(Math.sin(step)) * 0.05, a.z);
      a.hands.forEach((hand, k) => {
        const s = k ? 1 : -1, p = step + k * Math.PI;
        hand.q.copy(a.q);
        hand.p.set(s * 0.36, 0.07 + Math.max(0, Math.cos(p)) * 0.18, -0.34 - Math.sin(p) * 0.25).applyQuaternion(a.q);
        hand.p.x += a.x; hand.p.z += a.z;
      });
      a.g.update(a.head, a.q, a.hands);
    });
    renderer.render(scene, cam);
  });
}
