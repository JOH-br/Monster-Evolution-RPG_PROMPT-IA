/**
 * Dinâmica do mundo (fase 31), função pura de (semente, setor, relógio):
 * - clima por setor de 256 m (4 × 4 blocos), com eventos regionais que afetam só um setor;
 * - selvagens migram entre biomas vizinhos de borda de dia e de noite (só no sorteio de espécies);
 * - regra geral de recursos: o que se esgota volta depois de um intervalo (arbustos e veios).
 * Nada disso é salvo: tudo sai da semente e do relógio, como o clima da fase 11.
 */
import { hashCell } from '../core/rng';
import type { BiomeId } from '../world/biomes';
import type { BiomaId } from '../world/regioes';
import { biomeFromClimate, type WorldField } from '../world/worldField';
import { DAY_SECONDS } from './training';
import { daylight, hourOf, weatherAt, type WeatherId } from './worldtime';

/** Side of a sector, in metres. */
export const SECTOR_SIZE = 256;

export interface Setor {
  sx: number;
  sz: number;
}

export function setorDe(x: number, z: number): Setor {
  return { sx: Math.floor(x / SECTOR_SIZE), sz: Math.floor(z / SECTOR_SIZE) };
}

/** Seed part that makes each sector's weather differ from its neighbours. Never 0 (0 is the map-wide clock). */
export function setorSalt(s: Setor): number {
  return (s.sx + 64) * 256 + (s.sz + 64) + 1;
}

/** A regional event lasts one window of 6 game hours, and each sector rolls for it separately. */
export const EVENTO_JANELA = DAY_SECONDS / 4;
/** Chance in percent that a sector has a regional event in a window. */
export const EVENTO_CHANCE = 25;

/** The bad weather a biome's regional event brings. */
const EVENTO_CLIMA: Record<BiomeId, WeatherId> = { verdejante: 'chuva', gelido: 'neve', brasa: 'areia' };

/**
 * Weather of one sector at this moment. Sectors follow the biome's weather table with their own roll,
 * and now and then a regional event (a storm of the biome's kind) covers that sector alone.
 */
export function climaDoSetor(seed: number, biome: BiomeId, s: Setor, clock: number): WeatherId {
  const janela = Math.floor(clock / EVENTO_JANELA);
  // As in weatherAt, the first window of a new game is always clear.
  if (janela === 0) return 'limpo';
  const roll = hashCell(janela, setorSalt(s), seed ^ 0xe7e7) % 100;
  if (roll < EVENTO_CHANCE) return EVENTO_CLIMA[biome];
  return weatherAt(biome, clock, setorSalt(s));
}

/** How far the wild climate moves toward a neighbour biome at full night. Smaller than a biome band (0.7), so it never jumps two biomes. */
export const MIGRACAO_PASSO = 0.25;

/**
 * Biome used to pick wild species at a point. In the border strips the wilds drift into the neighbour
 * biome at night and return at day. Only adjacent biomes are ever reached.
 */
export function biomaMigratorio(seed: number, climate: number, s: Setor, clock: number): BiomeId {
  const noite = 1 - daylight(hourOf(clock));
  // Each sector drifts to one side only: cold side or hot side, fixed by the seed.
  const lado = hashCell(s.sx, s.sz, seed ^ 0x3a1a) & 1 ? 1 : -1;
  return biomeFromClimate(climate + lado * MIGRACAO_PASSO * noite);
}

/** Whether a resource harvested at `colhidoEm` is back. A resource never harvested is ready. */
export function recursoPronto(colhidoEm: number | undefined, clock: number, intervalo: number): boolean {
  return colhidoEm === undefined || clock - colhidoEm >= intervalo;
}

// ---------- Fase 31: cinco biomas ----------

/**
 * Biomas que se tocam no mapa (conferido em teste, amostrando o campo). A migração só vai de um
 * bioma para um vizinho desta lista. Gélido e brasa nunca se tocam (o verdejante fica entre eles),
 * e o pântano (leste) e o planalto (oeste) ficam em lados opostos.
 */
export const VIZINHOS: Record<BiomaId, readonly BiomaId[]> = {
  gelido: ['verdejante', 'pantano', 'planalto'],
  verdejante: ['gelido', 'brasa', 'pantano', 'planalto'],
  brasa: ['verdejante', 'pantano', 'planalto'],
  pantano: ['gelido', 'verdejante', 'brasa'],
  planalto: ['gelido', 'verdejante', 'brasa'],
};

/** Na noite cheia, a faixa de borda das regiões novas onde os selvagens trocam de lado (peso da máscara). */
export const MIGRACAO_BORDA = 0.3;

/**
 * Bioma usado para sortear a espécie selvagem num ponto, com os 5 biomas. Fora das regiões novas vale
 * a regra da v3 (`biomaMigratorio`). Na borda de uma região nova, à noite, os selvagens de dentro
 * saem para o bioma de fora e os de fora entram; de dia, cada um fica no seu. Como a troca só
 * acontece na faixa de transição, onde os dois biomas se tocam, ela sempre vai para um vizinho.
 */
export function biomaMigratorioEm(world: WorldField, x: number, z: number, clock: number): BiomaId {
  const r = world.regiaoAt(x, z);
  const peso = Math.max(r.pantano, r.planalto);
  const s = setorDe(x, z);
  if (peso === 0) return biomaMigratorio(world.config.seed, world.climateAt(x, z), s, clock);
  const regiao: BiomaId = r.pantano >= r.planalto ? 'pantano' : 'planalto';
  const fora = biomeFromClimate(world.climateAt(x, z));
  const noite = 1 - daylight(hourOf(clock));
  const faixa = MIGRACAO_BORDA * noite;
  // Cada setor empurra para um lado só (pela semente): uns deixam os de dentro saírem, outros os de fora entrarem.
  const sai = (hashCell(s.sx, s.sz, world.config.seed ^ 0x5a17) & 1) === 1;
  if (peso > 0.5) return sai && peso < 0.5 + faixa ? fora : regiao;
  return !sai && peso > 0.5 - faixa ? regiao : fora;
}

/** Pontos de referência de cada bioma, para a rota dos bandos que migram. */
export const PONTO_DO_BIOMA: Record<BiomaId, { x: number; z: number }> = {
  verdejante: { x: 40, z: 30 },
  gelido: { x: -60, z: -330 },
  brasa: { x: 60, z: 320 },
  pantano: { x: 410, z: -80 },
  planalto: { x: -400, z: -70 },
};
