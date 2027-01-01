import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

export const BIPED_GLB_URL = `${import.meta.env.BASE_URL}modelos/bipede_base.glb`; // relativo: funciona no .exe, no .apk e em subpasta

export interface BipedGlb {
  root: THREE.Group;
  bones: number;
  triangles: number;
}

export async function loadBipedGlb(
  url = BIPED_GLB_URL,
  loader = new GLTFLoader(),
): Promise<BipedGlb> {
  await MeshoptDecoder.ready;
  loader.setMeshoptDecoder(MeshoptDecoder);
  const gltf = await loader.loadAsync(url);
  let bones = 0;
  let triangles = 0;
  gltf.scene.traverse((object) => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    const position = mesh.geometry.attributes.position;
    triangles += mesh.geometry.index
      ? mesh.geometry.index.count / 3
      : position.count / 3;
    const skinned = mesh as THREE.SkinnedMesh;
    if (skinned.isSkinnedMesh) bones = Math.max(bones, skinned.skeleton.bones.length);
  });
  if (bones === 0) throw new Error('O GLB do Bípede não contém uma malha esquelética.');
  return { root: gltf.scene, bones, triangles };
}

export async function loadBipedGlbOrFallback(
  fallback: THREE.Object3D,
  url = BIPED_GLB_URL,
  loader = new GLTFLoader(),
): Promise<THREE.Object3D> {
  try {
    const model = await loadBipedGlb(url, loader);
    return model.root;
  } catch (error) {
    console.warn('Não foi possível carregar o GLB do Bípede; usando a malha procedural.', error);
    return fallback;
  }
}
