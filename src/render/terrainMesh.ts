import * as THREE from 'three';
import { smoothstep } from '../core/math';
import { BIOMES } from '../world/biomes';
import type { WorldField } from '../world/worldField';

const C = {
  gelido: new THREE.Color(BIOMES.gelido.ground),
  gelidoAlt: new THREE.Color(BIOMES.gelido.groundAlt),
  verde: new THREE.Color(BIOMES.verdejante.ground),
  verdeAlt: new THREE.Color(BIOMES.verdejante.groundAlt),
  brasa: new THREE.Color(BIOMES.brasa.ground),
  brasaAlt: new THREE.Color(BIOMES.brasa.groundAlt),
  sand: new THREE.Color(0xd9c48f),
  rock: new THREE.Color(0x8a8378),
  snow: new THREE.Color(0xf4f8fb),
  lakeBed: new THREE.Color(0x6b6a4f),
};

/** Builds the low-poly terrain: one indexed grid, flat shaded, coloured per vertex by biome. */
export function buildTerrainMesh(world: WorldField, segments: number): THREE.Mesh {
  const size = world.config.size;
  const half = size / 2;
  const n = segments + 1;
  const positions = new Float32Array(n * n * 3);
  const colors = new Float32Array(n * n * 3);
  const heights = new Float32Array(n * n);
  const step = size / segments;

  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const i = iz * n + ix;
      const x = -half + ix * step;
      const z = -half + iz * step;
      heights[i] = world.heightAt(x, z);
      positions[i * 3] = x;
      positions[i * 3 + 1] = heights[i];
      positions[i * 3 + 2] = z;
    }
  }

  const col = new THREE.Color();
  const tmp = new THREE.Color();
  for (let iz = 0; iz < n; iz++) {
    for (let ix = 0; ix < n; ix++) {
      const i = iz * n + ix;
      const x = -half + ix * step;
      const z = -half + iz * step;
      const y = heights[i];
      const w = world.biomeWeightsAt(x, z);
      const variation = (Math.sin(x * 0.37 + z * 0.11) * Math.cos(z * 0.29 - x * 0.07) + 1) * 0.5;

      col.setRGB(0, 0, 0);
      col.add(tmp.copy(C.gelido).lerp(C.gelidoAlt, variation).multiplyScalar(w.gelido));
      col.add(tmp.copy(C.verde).lerp(C.verdeAlt, variation).multiplyScalar(w.verdejante));
      col.add(tmp.copy(C.brasa).lerp(C.brasaAlt, variation).multiplyScalar(w.brasa));

      // Beaches and lake beds.
      const shore = 1 - smoothstep(world.waterLevel + 0.4, world.waterLevel + 1.6, y);
      if (shore > 0) col.lerp(C.sand, shore * (1 - w.gelido * 0.7));
      if (y < world.waterLevel - 0.8) col.lerp(C.lakeBed, 0.6);

      // Steep faces show rock, peaks get snow.
      const right = heights[iz * n + Math.min(ix + 1, n - 1)];
      const down = heights[Math.min(iz + 1, n - 1) * n + ix];
      const slope = Math.hypot(right - y, down - y) / step;
      col.lerp(C.rock, smoothstep(0.6, 1.3, slope) * 0.85);
      col.lerp(C.snow, smoothstep(18, 30, y) * (1 - smoothstep(1.2, 2, slope) * 0.6));

      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
  }

  const index = new Uint32Array(segments * segments * 6);
  let k = 0;
  for (let iz = 0; iz < segments; iz++) {
    for (let ix = 0; ix < segments; ix++) {
      const a = iz * n + ix;
      const b = a + 1;
      const c = a + n;
      const d = c + 1;
      index[k++] = a;
      index[k++] = c;
      index[k++] = b;
      index[k++] = b;
      index[k++] = c;
      index[k++] = d;
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geo.setIndex(new THREE.BufferAttribute(index, 1));
  geo.computeVertexNormals();
  geo.computeBoundingSphere();

  const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true, flatShading: true }));
  mesh.receiveShadow = true;
  mesh.name = 'terrain';
  return mesh;
}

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
