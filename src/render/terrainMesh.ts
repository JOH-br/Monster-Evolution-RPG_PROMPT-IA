import * as THREE from 'three';
import type { WorldField } from '../world/worldField';

/** Water plane over the whole map. The terrain itself is built per block (chunkStreamer, fase 31). */
export function buildWaterMesh(world: WorldField): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(world.config.size, world.config.size, 1, 1);
  geo.rotateX(-Math.PI / 2);
  const mat = new THREE.MeshLambertMaterial({ color: 0x3b8fc7, transparent: true, opacity: 0.72, depthWrite: false });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.y = world.waterLevel;
  mesh.renderOrder = 1;
  mesh.name = 'water';
  return mesh;
}
