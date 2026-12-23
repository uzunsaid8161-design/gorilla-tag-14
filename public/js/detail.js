import * as THREE from 'three';
import { MeshSurfaceSampler } from 'three/addons/math/MeshSurfaceSampler.js';
// Feine Hautporen, Fellstruktur und Flecken direkt im Shader (ohne Texturen)
const NOISE = `varying vec3 vP;
float h3(vec3 p){return fract(sin(dot(p,vec3(12.9,78.2,37.7)))*43758.5);}
float nz(vec3 p){vec3 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),
mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1)),f.x),f.y),f.z);}
float crack(vec3 p){vec3 w=p+0.06*vec3(nz(p*17.),nz(p*19.+3.),nz(p*23.+7.));
float a=abs(nz(w*9.)-.5), b=abs(nz(w*21.+5.)-.5);
return max(1.-smoothstep(.008,.035,a), (1.-smoothstep(.005,.025,b))*step(.5,nz(p*6.)));}
`;
// Büschel/Splitter auf der Oberfläche verteilen (Gesicht bleibt frei: es zeigt nach -z)
const tuft = new THREE.ConeGeometry(1, 1, 4).translate(0, 0.5, 0);
// weiße Vertexfarben, sonst wären die Büschel schwarz (Fellmaterial nutzt vertexColors)
tuft.setAttribute('color', new THREE.Float32BufferAttribute(new Array(tuft.attributes.position.count * 3).fill(0.8), 3));
const boneMat = new THREE.MeshStandardMaterial({ color: 0xb8ab8e, roughness: 0.4 });
function sprout(mesh, mat, count, keep, len, thick, comb) {
  const sampler = new MeshSurfaceSampler(mesh).build(), inst = new THREE.InstancedMesh(tuft, mat, count);
  const o = new THREE.Object3D(), p = new THREE.Vector3(), n = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
  let used = 0;
  for (let i = 0; i < count * 4 && used < count; i++) {
    sampler.sample(p, n); if (!keep(n)) continue;
    n.y -= comb; n.normalize();                       // Fell hängt nach unten
    const l = len * (0.5 + Math.random());
    o.position.copy(p); o.quaternion.setFromUnitVectors(up, n); o.scale.set(thick, l, thick); o.updateMatrix(); inst.setMatrixAt(used++, o.matrix);
  }
  inst.count = used; inst.castShadow = true; mesh.add(inst);
}
export function shape(g, monster, low) {
  if (monster && g.custom) return;
  for (const part of [g.head, g.body]) {
    const meshes = part.children.filter(c => c.isMesh && !c.isInstancedMesh && c.geometry.attributes.position.count > 100);
    if (!meshes.length) continue;
    const big = meshes.reduce((a, b) => a.geometry.attributes.position.count > b.geometry.attributes.position.count ? a : b);
    if (monster) sprout(big, boneMat, part === g.body ? 28 : 10, n => n.z > 0.55, 0.09, 0.018, -0.3);
    else sprout(big, big.material, low ? 350 : 1200, n => n.z > -0.3 || n.y > 0.6, 0.045, 0.006, 0.9);
  }
}
export function detail(root, monster) {
  root.traverse(o => {
    const m = o.material;
    if (!o.isMesh || !m.isMeshStandardMaterial || m.userData.detail || m.emissive.g > m.emissive.r) return;
    m.userData.detail = true;
    m.onBeforeCompile = s => {
      s.vertexShader = 'varying vec3 vP;\n' + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position;');
      s.fragmentShader = NOISE + s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\ndiffuseColor.rgb *= 0.55 + 0.6 * nz(vP * 14.) + 0.3 * nz(vP * 60.);\ndiffuseColor.rgb *= 1. - ' + (monster ? '0.9' : '0.55') + ' * crack(vP);')
        .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
          totalEmissiveRadiance += vec3(${monster ? '0.9, 0.08, 0.01' : '0.0, 0.0, 0.0'}) * crack(vP) * (0.4 + 0.6 * nz(vP * 5.));`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
          float bh = (nz(vP * 30.) + 0.5 * nz(vP * 80.)) * 0.008 - crack(vP) * ${monster ? '0.02' : '0.008'};
          vec3 sx = dFdx(-vViewPosition), sy = dFdy(-vViewPosition), r1 = cross(sy, normal), r2 = cross(normal, sx);
          float det = dot(sx, r1);
          normal = normalize(abs(det) * normal - sign(det) * (dFdx(bh) * r1 + dFdy(bh) * r2));`);
    };
    m.customProgramCacheKey = () => 'detail' + !!monster;
    m.needsUpdate = true;
  });
}
