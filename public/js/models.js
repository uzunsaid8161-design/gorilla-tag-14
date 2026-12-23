// In Blender erzeugte Modelle (siehe blender/characters.py)
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const names = ['gorilla', 'monster'].flatMap(k => ['head', 'body', 'upper', 'fore', 'hand_l', 'hand_r'].map(p => `${k}_${p}`));
const loader = new GLTFLoader();
export const MODELS = Object.fromEntries(await Promise.all(names.map(async n => {
  const { scene } = await loader.loadAsync(`/models/${n}.glb`), parts = [];
  scene.traverse(o => { if (o.isMesh) parts.push({ geo: o.geometry, mat: o.material.name.replace(/[._]?\d+$/, '') }); }); // Blender nummeriert: fur.001
  return [n, parts];
})));

// hängt alle Teile eines Modells an parent; die Geometrie wird geteilt
export function attach(parent, name, materials) {
  for (const { geo, mat } of MODELS[name]) parent.add(new THREE.Mesh(geo, materials[mat]));
  return parent;
}
