import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import type { SkinnedMesh } from 'three';

/**
 * Piloto do Bípede (fase 25, pipeline de arte): o GLB comprimido em public/modelos carrega pelo mesmo caminho do jogo
 * (GLTFLoader + MeshoptDecoder), tem uma malha com esqueleto, e cabe no orçamento do nível baixo e no limite de ossos.
 * Gerado por tools/pipeline/blender/build_biped.py e comprimido com glTF-Transform (ver docs/pipeline.md).
 */
const GLB = 'public/modelos/bipede_base.glb';
const TRI_BAIXO = 4000; // mesmo número de creatureGeometry.test.ts (TRI_BUDGET.baixo)
const MAX_OSSOS = 64; // CONTRATO.md, fase 25

async function carregar() {
  await MeshoptDecoder.ready;
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  const buf = readFileSync(GLB);
  return loader.parseAsync(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength), '');
}

describe('Bípede piloto (GLB comprimido)', () => {
  it('carrega com meshopt e tem uma malha com esqueleto', { timeout: 60000 }, async () => {
    const gltf = await carregar();
    const peles: SkinnedMesh[] = [];
    gltf.scene.traverse((o) => {
      if ((o as SkinnedMesh).isSkinnedMesh) peles.push(o as SkinnedMesh);
    });
    expect(peles).toHaveLength(1);
    expect(peles[0].skeleton.bones.length).toBeGreaterThan(0);
    expect(peles[0].skeleton.bones.length).toBeLessThanOrEqual(MAX_OSSOS);
  });

  it('cabe no orçamento de triângulos do nível baixo', { timeout: 60000 }, async () => {
    const gltf = await carregar();
    let tris = 0;
    gltf.scene.traverse((o) => {
      const m = o as SkinnedMesh;
      if (m.isMesh) tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
    });
    expect(tris).toBeGreaterThan(0);
    expect(tris).toBeLessThanOrEqual(TRI_BAIXO);
  });
});
