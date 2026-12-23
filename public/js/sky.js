// Himmel-Shader, Wolken, Sterne und Tag-Nacht-Wechsel (für alle Spieler synchron)
import * as THREE from 'three';
import { uniforms } from './scenery.js';

const C = h => new THREE.Color(h);
// Sonnenhöhe -> Zenit, Horizont, Sonnenfarbe, Sonnenstärke, Umgebungslicht
const KEYS = [
  [-1.0, C(0x06102c), C(0x182850), C(0x9fc0ff), 0.95, 1.15],
  [-0.12, C(0x0c1640), C(0x2a2850), C(0x8fa0ff), 0.6, 0.9],
  [0.06, C(0x2c4a8a), C(0xff7a3a), C(0xff8030), 1.8, 0.75],
  [0.3, C(0x2f74d0), C(0xffd0a0), C(0xffd09a), 2.8, 1.0],
  [1.0, C(0x1f66d8), C(0xb8dcf4), C(0xfff2dc), 3.2, 1.15]
];
export const DAY = 480;                     // Sekunden pro Tag
export function createSky(scene, renderer, Q, start = null) {
  const skyU = { ...uniforms, zenith: { value: C(0) }, horizon: { value: C(0) }, sunPos: { value: new THREE.Vector3() } };
  const dome = new THREE.Mesh(new THREE.SphereGeometry(200, 32, 16), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: skyU,
    vertexShader: `varying vec3 vD; void main() { vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: `uniform float time, night; uniform vec3 zenith, horizon, sunColor, sunPos; varying vec3 vD;
      float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + 1.0), f.x), f.y); }
      float fbm(vec2 p) { float a = 0.5, s = 0.0; for (int i = 0; i < ${Q.clouds}; i++) { s += a * n(p); p = p * 2.03 + 17.1; a *= 0.5; } return s; }
      void main() {
        vec3 d = normalize(vD); float up = max(d.y, 0.0);
        vec3 c = mix(horizon, zenith, pow(up, 0.55));
        float s = max(dot(d, sunPos), 0.0);
        c += sunColor * (pow(s, 8.0) * 0.18 + pow(s, 90.0) * 0.5) * (1.0 - night);
        c += sunColor * smoothstep(0.9993, 0.9996, s) * 14.0 * (1.0 - night);
        float m = dot(d, -sunPos); c += vec3(0.75, 0.82, 1.0) * (smoothstep(0.9994, 0.9996, m) * 2.0 + pow(max(m, 0.0), 200.0) * 0.25) * night;
        vec3 cell = floor(d * 190.0); float star = step(0.9965, h(cell.xy + cell.z * 17.0));
        c += star * night * up * (0.6 + 0.4 * sin(time * 2.0 + cell.x)) * 1.4;
        if (d.y > 0.0) {
          vec2 p = d.xz / (d.y + 0.16) * 1.35 + time * 0.006;
          float f = fbm(p + fbm(p * 1.7) * 0.6), cl = smoothstep(0.5, 0.82, f);
          float lit = clamp((f - fbm(p + sunPos.xz * 0.18)) * 3.0 + 0.6, 0.0, 1.0);
          vec3 cc = mix(horizon * 0.75 + zenith * 0.2, sunColor * 0.9 + 0.12, lit) * (1.0 - night * 0.8);
          c = mix(c, cc, cl * smoothstep(0.0, 0.18, d.y) * 0.92);
        }
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`
  }));
  dome.frustumCulled = false; dome.renderOrder = -10; scene.add(dome);
  const hemi = new THREE.HemisphereLight(0xffffff, 0x444422, 1), sun = new THREE.DirectionalLight(0xffffff, 3), bounce = new THREE.DirectionalLight(0xffe0b0, 0.4);
  sun.castShadow = true; sun.shadow.mapSize.set(Q.shadow, Q.shadow); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.06; sun.shadow.radius = 3;
  const half = Q.follow ? 32 : 75;
  Object.assign(sun.shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 220 });
  scene.add(hemi, sun, sun.target, bounce);
  scene.fog = new THREE.Fog(0xffffff, 18, 135);
  // Umgebungs-Reflexionen für PBR-Materialien
  const env = new THREE.Scene(), eg = new THREE.SphereGeometry(10, 24, 12), ec = [], ep = eg.attributes.position;
  for (let i = 0; i < ep.count; i++) { const y = ep.getY(i) / 10, c = y > 0 ? C(0xbfdcff).lerp(C(0x3a7ad8), y) : C(0xbfdcff).lerp(C(0x35401c), -y * 3 > 1 ? 1 : -y * 3); ec.push(c.r, c.g, c.b); }
  eg.setAttribute('color', new THREE.Float32BufferAttribute(ec, 3));
  env.add(new THREE.Mesh(eg, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env).texture; pm.dispose();

  let lastShadow = -99;
  return function update(cam, mode) {
    const now = Date.now() / 1000;
    // mode: Tageszeit 0..1 fest oder null = läuft (0.25 = Sonnenaufgang)
    const phase = mode ?? start ?? (now % DAY) / DAY;
    const a = (phase - 0.25) * Math.PI * 2, elev = Math.sin(a);
    skyU.sunPos.value.set(Math.cos(a) * 0.85, elev, 0.45).normalize();
    let i = 0; while (i < KEYS.length - 2 && elev > KEYS[i + 1][0]) i++;
    const A = KEYS[i], B = KEYS[i + 1], t = THREE.MathUtils.clamp((elev - A[0]) / (B[0] - A[0]), 0, 1);
    skyU.zenith.value.lerpColors(A[1], B[1], t); skyU.horizon.value.lerpColors(A[2], B[2], t); uniforms.sunColor.value.lerpColors(A[3], B[3], t);
    const night = 1 - THREE.MathUtils.smoothstep(elev, -0.12, 0.1); uniforms.night.value = night;
    const sp = skyU.sunPos.value, dir = uniforms.sunDir.value.copy(sp); if (sp.y < 0) dir.negate();    // nachts Mondlicht
    dir.y = Math.max(dir.y, 0.22); dir.normalize();
    uniforms.skyColor.value.lerpColors(skyU.horizon.value, skyU.zenith.value, 0.45);
    sun.color.copy(uniforms.sunColor.value); sun.intensity = THREE.MathUtils.lerp(A[4], B[4], t);
    const amb = THREE.MathUtils.lerp(A[5], B[5], t);
    hemi.intensity = amb; hemi.color.copy(uniforms.skyColor.value).lerp(C(0xffffff), 0.45); hemi.groundColor.setHex(0x54603a).multiplyScalar(1 - night * 0.3);
    bounce.position.set(-dir.x, 0.35, -dir.z); bounce.intensity = 0.55 * (1 - night);
    scene.environmentIntensity = 0.45 * (1 - night * 0.85);
    scene.fog.color.copy(skyU.horizon.value).lerp(skyU.zenith.value, 0.25);
    dome.position.copy(cam);
    // Schatten: folgt dem Spieler (PC) bzw. selten neu berechnet (Quest)
    if (now - lastShadow > (Q.follow ? 0.25 : 8) || (Q.follow && sun.target.position.distanceTo(cam) > 6)) {
      lastShadow = now;
      if (Q.follow) sun.target.position.set(Math.round(cam.x / 2) * 2, 0, Math.round(cam.z / 2) * 2);
      sun.position.copy(sun.target.position).addScaledVector(dir, 100); sun.target.updateMatrixWorld();
      renderer.shadowMap.needsUpdate = true;
    }
    return { sun };
  };
}
