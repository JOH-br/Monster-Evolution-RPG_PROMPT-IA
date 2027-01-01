import * as THREE from 'three';
import { describe, expect, it, vi } from 'vitest';
import { loadBipedGlbOrFallback } from '../src/render/bipedGlb';

describe('carregamento do piloto GLB', () => {
  it('retorna a malha procedural quando o GLB falha', async () => {
    const fallback = new THREE.Group();
    const loader = { loadAsync: vi.fn().mockRejectedValue(new Error('arquivo indisponível')) };
    const result = await loadBipedGlbOrFallback(fallback, '/modelo-inexistente.glb', loader as never);
    expect(result).toBe(fallback);
  });
});
