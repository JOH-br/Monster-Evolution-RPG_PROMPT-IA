/**
 * Eventos do mundo (fase 31), funções puras de (semente, relógio):
 * - chuva de meteoros: em 1 de cada 4 dias, à noite, 3 a 5 meteoros caem num setor e deixam veios de
 *   Minério Estelar que duram 2 dias;
 * - migração de bandos: a cada 3 dias, um bando de 4 a 6 selvagens cruza de um bioma para um vizinho,
 *   andando pela rota ao longo do dia;
 * - ninhos: ciclo de 5 dias, 3 com ovos; com ovos, um adulto guarda o ninho.
 * Nada disso é salvo. O que o jogador colhe (veio de meteoro, ovo) vai em `session.harvested`.
 */
import { clamp } from '../core/math';
import { hashCell, mulberry32 } from '../core/rng';
import { NINHOS, type NinhoDef } from '../data/lugares31';
import { TOTEMS, VILLAGES } from '../data/places';
import { WILD31_IDS, WILD31 } from '../data/wild31';
import { WILD_IDS, WILD_SPECIES } from '../data/wild';
import { BIOMA_IDS, BIOMAS, type BiomaId } from '../world/regioes';
import type { Vein } from '../world/veins';
import type { WorldField } from '../world/worldField';
import { PONTO_DO_BIOMA, VIZINHOS } from './ecologia';
import { DAY_SECONDS, dayOf } from './training';
import { hourOf, START_HOUR } from './worldtime';

/**
 * Relógio (s) da hora h do dia d. O dia do jogo vai das 7h às 7h do dia seguinte (o relógio começa às
 * 7h do dia 0), então uma hora antes das 7h é a madrugada do fim daquele dia.
 */
export function relogioDe(dia: number, hora: number): number {
  const h = hora < START_HOUR ? hora + 24 : hora;
  return dia * DAY_SECONDS + ((h - START_HOUR) / 24) * DAY_SECONDS;
}

// ---------- Chuva de meteoros ----------

export const METEORO_CHANCE = 4;
export const METEORO_HORA = 21;
/** Duração da chuva, em horas do jogo (21h às 3h). */
export const METEORO_HORAS = 6;
/** Um veio de meteoro dura 2 dias do jogo depois de cair. */
export const METEORO_DURACAO = 2 * DAY_SECONDS;
/** Longe das aldeias e dos totens (m). */
export const METEORO_LONGE = 60;
export const METEORO_COR = 0x9fb4ff;

export interface Meteoro {
  id: string;
  x: number;
  z: number;
  y: number;
  /** Relógio em que cai. */
  cai: number;
}

export interface ChuvaDeMeteoros {
  dia: number;
  /** Centro do setor onde caem. */
  x: number;
  z: number;
  inicio: number;
  fim: number;
  meteoros: Meteoro[];
}

const longeDeTudo = (x: number, z: number): boolean =>
  Object.values(VILLAGES).every((v) => Math.hypot(v.x - x, v.z - z) >= METEORO_LONGE) &&
  Object.values(TOTEMS).every((t) => Math.hypot(t.x - x, t.z - z) >= METEORO_LONGE * 0.5);

/** A chuva de meteoros do dia, ou null se não há. Dia 0 nunca tem (o começo do jogo fica calmo). */
export function chuvaDoDia(world: WorldField, dia: number): ChuvaDeMeteoros | null {
  if (dia < 1) return null;
  const seed = world.config.seed;
  if (hashCell(dia, 0, seed ^ 0x3e7e) % METEORO_CHANCE !== 0) return null;
  const rng = mulberry32(hashCell(dia, 1, seed ^ 0x3e7e));
  const margem = world.limit - 40;
  // Centro: um ponto em terra firme, longe das aldeias. Tentativas limitadas, sempre as mesmas.
  let cx = 0;
  let cz = 0;
  let achou = false;
  for (let k = 0; k < 60 && !achou; k++) {
    cx = (rng() * 2 - 1) * margem;
    cz = (rng() * 2 - 1) * margem;
    achou = world.heightAt(cx, cz) > world.waterLevel + 1 && longeDeTudo(cx, cz);
  }
  if (!achou) return null;
  const inicio = relogioDe(dia, METEORO_HORA);
  const fim = inicio + (METEORO_HORAS / 24) * DAY_SECONDS;
  const quantos = 3 + Math.floor(rng() * 3);
  const meteoros: Meteoro[] = [];
  for (let k = 0; k < 40 && meteoros.length < quantos; k++) {
    const a = rng() * Math.PI * 2;
    const r = 10 + rng() * 50;
    const x = clamp(cx + Math.cos(a) * r, -world.limit + 20, world.limit - 20);
    const z = clamp(cz + Math.sin(a) * r, -world.limit + 20, world.limit - 20);
    const y = world.heightAt(x, z);
    if (y < world.waterLevel + 0.8 || world.slopeAt(x, z) > 0.8 || !longeDeTudo(x, z)) continue;
    if (meteoros.some((m) => Math.hypot(m.x - x, m.z - z) < 8)) continue;
    const cai = inicio + ((meteoros.length + 0.5) / quantos) * (fim - inicio) * 0.8;
    meteoros.push({ id: `meteoro-${dia}-${meteoros.length}`, x, z, y, cai });
  }
  return { dia, x: cx, z: cz, inicio, fim, meteoros };
}

/** Veios de Minério Estelar que existem agora (caíram e ainda não sumiram). */
export function veiosDeMeteoro(world: WorldField, clock: number): Vein[] {
  const hoje = dayOf(clock);
  const out: Vein[] = [];
  // Uma chuva de até 3 dias atrás ainda pode ter veios (dura 2 dias depois de cair).
  for (let d = Math.max(1, hoje - 3); d <= hoje; d++) {
    const c = chuvaDoDia(world, d);
    if (!c) continue;
    for (const m of c.meteoros) {
      if (clock < m.cai || clock > m.cai + METEORO_DURACAO) continue;
      out.push({ id: m.id, x: m.x, y: m.y, z: m.z, biome: world.biomeAt(m.x, m.z), material: 'minerioEstelar', cor: METEORO_COR });
    }
  }
  return out;
}

/** Meteoros riscando o céu agora (para o renderizador): os que caem nos próximos 20 s. */
export function meteorosNoCeu(world: WorldField, clock: number): Meteoro[] {
  const c = chuvaDoDia(world, dayOf(clock));
  return c ? c.meteoros.filter((m) => clock <= m.cai && clock > m.cai - 20) : [];
}

// ---------- Bandos que migram ----------

export const BANDO_CICLO_DIAS = 3;
export const BANDO_HORA_INICIO = 7;
export const BANDO_HORA_FIM = 20;

export interface Bando {
  ciclo: number;
  origem: BiomaId;
  destino: BiomaId;
  especie: string;
  quantos: number;
  /** Onde o bando está agora e quanto da rota já andou (0 a 1). */
  x: number;
  z: number;
  progresso: number;
}

/** Espécies selvagens de um bioma (as da v3 e as novas da fase 31). */
export function especiesDoBioma(b: BiomaId): string[] {
  const antigas = WILD_IDS.filter((id) => WILD_SPECIES[id].biome === b) as string[];
  const novas = WILD31_IDS.filter((id) => WILD31[id].bioma === b) as string[];
  return [...antigas, ...novas];
}

/** O bando em trânsito agora, ou null. Anda do ponto do bioma de origem ao de um vizinho, das 7h às 20h do 1º dia do ciclo. */
export function bandoAgora(world: WorldField, clock: number): Bando | null {
  const dia = dayOf(clock);
  const ciclo = Math.floor(dia / BANDO_CICLO_DIAS);
  if (ciclo < 1 || dia % BANDO_CICLO_DIAS !== 0) return null;
  const h = hourOf(clock);
  if (h < BANDO_HORA_INICIO || h > BANDO_HORA_FIM) return null;
  const rng = mulberry32(hashCell(ciclo, 7, world.config.seed ^ 0xba2d));
  const origem = BIOMA_IDS[Math.floor(rng() * BIOMA_IDS.length)];
  const viz = VIZINHOS[origem];
  const destino = viz[Math.floor(rng() * viz.length)];
  const especies = especiesDoBioma(origem);
  const especie = especies[Math.floor(rng() * especies.length)];
  const quantos = 4 + Math.floor(rng() * 3);
  const progresso = clamp((h - BANDO_HORA_INICIO) / (BANDO_HORA_FIM - BANDO_HORA_INICIO), 0, 1);
  const a = PONTO_DO_BIOMA[origem];
  const b = PONTO_DO_BIOMA[destino];
  return { ciclo, origem, destino, especie, quantos, x: a.x + (b.x - a.x) * progresso, z: a.z + (b.z - a.z) * progresso, progresso };
}

// ---------- Ninhos ----------

export const NINHO_CICLO_DIAS = 5;
export const NINHO_DIAS_ATIVO = 3;

export interface NinhoAgora {
  ninho: NinhoDef;
  /** Ciclo atual; o ovo pego fica marcado em `harvested` com a id `${id}-${ciclo}`. */
  ciclo: number;
  ativo: boolean;
  /** Espécie do adulto que guarda (só quando ativo). */
  guardiao: string | null;
  chaveOvo: string;
}

/** Estado de um ninho agora. Cada ninho tem a sua fase no ciclo (pela semente), para não abrirem todos juntos. */
export function ninhoAgora(world: WorldField, n: NinhoDef, clock: number): NinhoAgora {
  const dia = dayOf(clock);
  const fase = hashCell(n.x, n.z, world.config.seed ^ 0x7e57) % NINHO_CICLO_DIAS;
  const ciclo = Math.floor((dia + fase) / NINHO_CICLO_DIAS);
  const ativo = (dia + fase) % NINHO_CICLO_DIAS < NINHO_DIAS_ATIVO;
  const especies = especiesDoBioma(n.bioma);
  const guardiao = ativo ? especies[hashCell(ciclo, n.x, world.config.seed) % especies.length] : null;
  return { ninho: n, ciclo, ativo, guardiao, chaveOvo: `${n.id}-${ciclo}` };
}

/** Ninhos com ovo agora que o jogador ainda não pegou neste ciclo. */
export function ninhosComOvo(world: WorldField, clock: number, harvested: Readonly<Record<string, number>>): NinhoAgora[] {
  return NINHOS.map((n) => ninhoAgora(world, n, clock)).filter((a) => a.ativo && harvested[a.chaveOvo] === undefined);
}

// ---------- Tudo junto, para o jogo chamar a cada poucos segundos ----------

export interface EventosAtivos {
  veios: Vein[];
  meteoros: Meteoro[];
  bando: Bando | null;
  ninhos: NinhoAgora[];
  /** Nome do bioma com evento de clima regional agora (para o diário), ou null. */
  chuva: ChuvaDeMeteoros | null;
}

export function eventosAtivos(world: WorldField, clock: number, harvested: Readonly<Record<string, number>> = {}): EventosAtivos {
  const c = chuvaDoDia(world, dayOf(clock));
  return {
    veios: veiosDeMeteoro(world, clock),
    meteoros: meteorosNoCeu(world, clock),
    bando: bandoAgora(world, clock),
    ninhos: ninhosComOvo(world, clock, harvested),
    chuva: c && clock >= c.inicio && clock <= c.fim ? c : null,
  };
}

/** Nome curto do bioma, para textos do diário ("Um bando de Lodosos cruza para os Campos de Verdelume"). */
export const nomeDoBioma = (b: BiomaId): string => BIOMAS[b].name;
