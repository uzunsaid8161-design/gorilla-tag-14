// Post-Processing (nur Flachbild): Ambient Occlusion, Bloom, Color Grading, SMAA
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { Pass, FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SMAAPass } from 'three/addons/postprocessing/SMAAPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';

// Szene mit MSAA + Tiefentextur rendern, danach eigenes SSAO aus der Tiefe
class ScenePass extends Pass {
  constructor(scene, camera, samples, ao) {
    super(); this.scene = scene; this.camera = camera; this.needsSwap = true;
    this.rt = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4, depthTexture: new THREE.DepthTexture(1, 1) });
    this.quad = new FullScreenQuad(new THREE.ShaderMaterial({
      defines: { SAMPLES: samples }, depthTest: false, depthWrite: false,
      uniforms: { tColor: { value: this.rt.texture }, tDepth: { value: this.rt.depthTexture }, near: { value: 0.05 }, far: { value: 420 }, proj: { value: new THREE.Vector2() }, strength: { value: ao ? 1 : 0 } },
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D tColor, tDepth; uniform float near, far, strength; uniform vec2 proj; varying vec2 vUv;
        float lin(vec2 uv) { float d = texture2D(tDepth, uv).x; return near * far / (far - d * (far - near)); }
        void main() {
          vec3 c = texture2D(tColor, vUv).rgb; float z = lin(vUv), occ = 0.0;
          if (strength > 0.0 && z < 45.0) {
            float rot = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.0671, 0.0058)))) * 6.2832;
            vec2 rad = min(proj * 0.55 / z, vec2(0.06));
            for (int i = 0; i < SAMPLES; i++) {
              float t = (float(i) + 0.5) / float(SAMPLES), a = rot + float(i) * 2.39996;
              vec2 o = vec2(cos(a), sin(a)) * rad * sqrt(t);
              // Paarvergleich: ebene Flächen verdecken sich nicht selbst
              float d1 = z - lin(vUv + o), d2 = z - lin(vUv - o), bend = d1 + d2;
              occ += smoothstep(0.015, 0.25, bend) * (1.0 - smoothstep(0.8, 1.8, max(abs(d1), abs(d2))));
            }
            c *= 1.0 - min(0.65, occ / float(SAMPLES) * 1.5 * strength) * (1.0 - smoothstep(25.0, 45.0, z));
          }
          gl_FragColor = vec4(c, 1.0);
        }`
    }));
  }
  setSize(w, h) { this.rt.setSize(w, h); }
  render(renderer, writeBuffer) {
    renderer.setRenderTarget(this.rt); renderer.render(this.scene, this.camera);
    const t = Math.tan(this.camera.fov * Math.PI / 360);
    this.quad.material.uniforms.proj.value.set(0.5 / (t * this.camera.aspect), 0.5 / t);
    renderer.setRenderTarget(this.renderToScreen ? null : writeBuffer); this.quad.render(renderer);
  }
}

export function createPost(renderer, scene, camera, Q) {
  const composer = new EffectComposer(renderer);
  composer.addPass(new ScenePass(scene, camera, Q.name === 'ultra' ? 20 : 12, Q.ao));
  composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.32, 0.5, 0.92));
  composer.addPass(new OutputPass());
  composer.addPass(new ShaderPass({
    uniforms: { tDiffuse: { value: null } },
    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform sampler2D tDiffuse; varying vec2 vUv;
      void main() { vec3 c = texture2D(tDiffuse, vUv).rgb; float l = dot(c, vec3(0.299, 0.587, 0.114));
        c = mix(vec3(l), c, 1.14);                                              // Sättigung
        c = mix(c, c * c * (3.0 - 2.0 * c), 0.22);                              // Kontrast
        c *= mix(vec3(0.95, 0.98, 1.06), vec3(1.05, 1.01, 0.94), smoothstep(0.15, 0.85, l));
        c *= 1.0 - 0.28 * pow(length(vUv - 0.5) * 1.3, 3.0);                    // Vignette
        gl_FragColor = vec4(c, 1.0); }`
  }));
  composer.addPass(new SMAAPass());
  const resize = () => { composer.setPixelRatio(renderer.getPixelRatio()); composer.setSize(innerWidth, innerHeight); };
  addEventListener('resize', resize); resize();
  return composer;
}
