import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import { WILD_IDS, WILD_SPECIES, wildOfBiome, wildsOfBiome } from '../src/data/wild';
import { WILD31, WILD31_IDS } from '../src/data/wild31';
import { isMasmorraId, MASMORRA_IDS } from '../src/data/lugares31';
import { especiesDoBioma } from '../src/systems/eventosMundo';
import { spawnWildAt, type SpawnGround } from '../src/systems/wild';
import { BIOMA_IDS, biomaPai } from '../src/world/regioes';
import type { BiomaId } from '../src/world/regioes';

/** Chão plano de teste: o bioma do sorteio é o pedido. */
const chao = (b: BiomaId): SpawnGround => ({
  heightAt: () => 1,
  slopeAt: () => 0,
  biomeAt: () => biomaPai(b),
  spawnBiomeAt: () => b,
  waterLevel: 0,
  limit: 500,
  resolve: (x, z) => ({ x, z }),
});

describe('fase 31 no jogo: selvagens dos biomas novos', () => {
  it('põe as 4 espécies novas na tabela dos selvagens, no bioma delas', () => {
    for (const id of WILD31_IDS) {
      expect(WILD_IDS).toContain(id);
      expect(WILD_SPECIES[id].biome).toBe(WILD31[id].bioma);
      expect(WILD_SPECIES[id].id).toBe(id);
    }
    expect(WILD_IDS.length).toBe(7);
  });

  it('dá duas espécies ao pântano e ao planalto, e uma a cada bioma antigo', () => {
    expect(wildsOfBiome('pantano').map((w) => w.id).sort()).toEqual(['brumeiro', 'lodoso']);
    expect(wildsOfBiome('planalto').map((w) => w.id).sort()).toEqual(['rochedo', 'ventania']);
    for (const b of ['verdejante', 'gelido', 'brasa'] as const) expect(wildsOfBiome(b)).toEqual([wildOfBiome(b)]);
  });

  it('sorteia as duas espécies do pântano ao nascer lá', () => {
    const vistos = new Set<string>();
    for (let k = 0; k < 60; k++) vistos.add(spawnWildAt(k, chao('pantano'), 400, -60, 0, 0, mulberry32(k)).species);
    expect([...vistos].sort()).toEqual(['brumeiro', 'lodoso']);
  });

  it('não gasta o gerador nos biomas antigos (o nível sorteado é o mesmo da v3)', () => {
    for (let k = 0; k < 20; k++) {
      const w = spawnWildAt(k, chao('verdejante'), 120, 40, 0, 0, mulberry32(k));
      expect(w.species).toBe('rasteiro');
      // Mesma semente, mesmo nível em duas chamadas (nada de sorteio extra no meio).
      expect(spawnWildAt(k, chao('verdejante'), 120, 40, 0, 0, mulberry32(k)).level).toBe(w.level);
    }
  });

  it('lista cada espécie uma vez por bioma (para bandos e guardiões de ninho)', () => {
    for (const b of BIOMA_IDS) {
      const l = especiesDoBioma(b);
      expect(new Set(l).size).toBe(l.length);
      expect(l.length).toBeGreaterThan(0);
    }
  });

  it('reconhece as ids de masmorra (ganchos de teste e save)', () => {
    for (const id of MASMORRA_IDS) expect(isMasmorraId(id)).toBe(true);
    expect(isMasmorraId('toca')).toBe(false);
    expect(isMasmorraId(3)).toBe(false);
  });
});
