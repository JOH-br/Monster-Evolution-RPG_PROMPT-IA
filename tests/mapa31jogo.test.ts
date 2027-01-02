import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import { WILD_IDS, WILD_SPECIES, wildOfBiome, wildsOfBiome } from '../src/data/wild';
import { WILD31, WILD31_IDS } from '../src/data/wild31';
import { ENTRADAS_MASMORRA, isMasmorraId, MASMORRA_IDS, TOCA_ENTRADA } from '../src/data/lugares31';
import { colisoresDasEntradas } from '../src/render/mapa31Render';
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
    expect(
      wildsOfBiome('pantano')
        .map((w) => w.id)
        .sort(),
    ).toEqual(['brumeiro', 'lodoso']);
    expect(
      wildsOfBiome('planalto')
        .map((w) => w.id)
        .sort(),
    ).toEqual(['rochedo', 'ventania']);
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

describe('fase 31 no jogo: bocas das entradas', () => {
  it('põe dois pilares em cada masmorra e o monte da Toca atrás da entrada, sem tapar o ponto de entrar', () => {
    const c = colisoresDasEntradas();
    expect(c.length).toBe(MASMORRA_IDS.length * 2 + 1);
    for (const id of MASMORRA_IDS) {
      const e = ENTRADAS_MASMORRA[id];
      const pilares = c.filter((k) => Math.abs(Math.hypot(k.x - e.x, k.z - e.z) - 1.9) < 1e-6);
      expect(pilares.length).toBe(2);
    }
    // O jogador alcança cada entrada (3 m) de um ponto livre de colisão (corpo de 0,6 m).
    const livre = (x: number, z: number) => c.every((k) => Math.hypot(k.x - x, k.z - z) >= k.r + 0.6);
    for (const e of [...MASMORRA_IDS.map((id) => ENTRADAS_MASMORRA[id]), TOCA_ENTRADA]) {
      let acha = false;
      for (let a = 0; a < 16 && !acha; a++)
        for (const r of [0, 1, 2, 2.8]) if (livre(e.x + Math.cos((a / 16) * Math.PI * 2) * r, e.z + Math.sin((a / 16) * Math.PI * 2) * r)) acha = true;
      expect(acha).toBe(true);
    }
  });
});

describe('Fase 31 + 37: salas com página de lore', () => {
  it('as páginas raiz e cristal têm sala numa masmorra, com chão andável dentro', async () => {
    const { MASMORRAS } = await import('../src/data/masmorras');
    const { LORE_MAP } = await import('../src/data/lore');
    const achadas: string[] = [];
    for (const def of Object.values(MASMORRAS)) {
      for (const sala of def.salasLore ?? []) {
        expect(LORE_MAP.get(sala.lore)?.capitulo).toBe('masmorras');
        achadas.push(sala.lore);
        let andavel = 0;
        for (let j = sala.linhas[0]; j <= sala.linhas[1]; j++)
          for (let i = sala.colunas[0]; i <= sala.colunas[1]; i++) if ((def.grade[j]?.[i] ?? '#') !== '#') andavel++;
        expect(andavel).toBeGreaterThan(0);
      }
    }
    expect(achadas.sort()).toEqual(['masmorra:cristal', 'masmorra:raiz']);
  });
});
