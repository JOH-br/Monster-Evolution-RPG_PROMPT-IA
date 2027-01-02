import { hashCell } from '../core/rng';
import { BOSS_IDS, CREATURES, isBossId, type BossId, type CreatureId } from '../data/bosses';
import {
  CORRIDA,
  DESAFIO,
  ESPECIES_DESAFIO,
  MARCOS,
  RECOMPENSA_MARCO,
  RECOMPENSA_MARCO_CHEFE,
  REGRA_IDS,
  REGRAS_ESPECIAIS,
  SEM_FIM,
  type RegraEspecialDef,
  type RegraEspecialId,
} from '../data/fimDeJogo';
import { ITEMS } from '../data/items';
import { RECEITAS } from '../data/receitas';
import { RIFT_MODIFIER_IDS, RIFT_MODIFIERS, type RiftModifierDef, type RiftModifierId } from '../data/riftModifiers';
import { WILD_IDS, type WildSpeciesId } from '../data/wild';
import type { RiftFoe, RiftPlan } from './endgame';
import { aprenderReceita, RECORDES_SAVE_MAX, type RecordeLocal } from './extrasState';
import { addItem } from './inventory';
import type { Session } from './session';

import { t as tr } from '../i18n';
/**
 * Fim de jogo (fase 38): desafio da semana (a mesma semente para todos), corrida de chefes, Fenda sem fim e
 * bestiário com recompensas. Sem Math.random, sem fuso e sem idioma: o mesmo resultado em qualquer aparelho.
 */

// ---------- Semana ----------

const DIA_MS = 86_400_000;
const SEMANA_MS = 7 * DIA_MS;
/** Segunda-feira, 05/01/1970, 00:00 UTC: a semana 0. */
export const EPOCA_SEMANA = Date.UTC(1970, 0, 5);

export const semanaDe = (msUtc: number): number => Math.floor((msUtc - EPOCA_SEMANA) / SEMANA_MS);
export const inicioDaSemana = (semana: number): number => EPOCA_SEMANA + semana * SEMANA_MS;

/** "04/01 a 10/01" (UTC), para a tela. */
export function rotuloDaSemana(semana: number): string {
  const f = (ms: number) => {
    const d = new Date(ms);
    return `${String(d.getUTCDate()).padStart(2, '0')}/${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  };
  const ini = inicioDaSemana(semana);
  return `${f(ini)} a ${f(ini + 6 * DIA_MS)}`;
}

// ---------- Desafio da semana ----------

export interface DesafioSemanal {
  semana: number;
  semente: number;
  modificadores: [RiftModifierId, RiftModifierId];
  regra: RegraEspecialId;
  nivel: number;
  ondas: RiftFoe[][];
  segundos: number;
}

/** O desafio de uma semana: só inteiros e hash, então todo aparelho gera o mesmo. */
export function desafioDaSemana(semana: number): DesafioSemanal {
  const h = (k: number) => hashCell(semana, k, 0xd35a1);
  const n = RIFT_MODIFIER_IDS.length;
  const i1 = h(1) % n;
  const i2 = (i1 + 1 + (h(2) % (n - 1))) % n;
  const modificadores: [RiftModifierId, RiftModifierId] = [RIFT_MODIFIER_IDS[i1], RIFT_MODIFIER_IDS[i2]];
  const mods = modificadores.map((id) => RIFT_MODIFIERS[id]);
  const regra = REGRA_IDS[h(3) % REGRA_IDS.length];
  const r = REGRAS_ESPECIAIS[regra];
  const foeLevel = mods.reduce((a, m) => a + m.foeLevel, 0);
  const foes = mods.reduce((a, m) => a + m.foesPerWave, 0) + r.selvagens;
  const elites = mods.reduce((a, m) => a + m.elitesPerWave, 0) + r.elites;
  const nivel = DESAFIO.nivel + foeLevel;
  const ondas: RiftFoe[][] = [];
  for (let w = 0; w < DESAFIO.ondas; w++) {
    const count = Math.max(1, Math.min(DESAFIO.maxPorOnda, 2 + w + foes));
    const eliteCount = Math.min(count, (w === DESAFIO.ondas - 1 ? 2 : w >= 2 ? 1 : 0) + elites);
    const onda: RiftFoe[] = [];
    for (let i = 0; i < count; i++)
      onda.push({
        species: ESPECIES_DESAFIO[h(100 + w * 16 + i) % ESPECIES_DESAFIO.length],
        level: nivel + (w === DESAFIO.ondas - 1 ? 1 : 0),
        elite: i < eliteCount,
      });
    ondas.push(onda);
  }
  const total = ondas.reduce((a, o) => a + o.length, 0);
  const tempo = mods.reduce((a, m) => a * m.timeMult, 1) * r.tempo;
  return { semana, semente: h(0), modificadores, regra, nivel, ondas, segundos: Math.min(DESAFIO.maxSegundos, Math.round((60 + total * 10) * tempo)) };
}

export const regrasDoDesafio = (d: DesafioSemanal): RegraEspecialDef => REGRAS_ESPECIAIS[d.regra];

/** O desafio no formato do plano da Fenda, para o jogo reaproveitar a arena das ondas. */
export function planoDoDesafio(d: DesafioSemanal): RiftPlan & { ondasTotais: number } {
  return { tier: 0, waves: d.ondas, seconds: d.segundos, reward: { brilhos: 0, xp: 0 }, modifier: null, ondasTotais: d.ondas.length };
}

export interface TentativaDesafio {
  ondasVencidas: number;
  segundosSobrando: number;
  desmaiou: boolean;
  vidaPerdida: number;
}

export function pontuarDesafio(t: TentativaDesafio): number {
  const p =
    Math.max(0, Math.floor(t.ondasVencidas)) * DESAFIO.porOnda +
    Math.max(0, Math.floor(t.segundosSobrando)) * DESAFIO.porSegundo +
    (t.desmaiou ? 0 : DESAFIO.semDesmaio) -
    Math.max(0, Math.round(t.vidaPerdida)) * DESAFIO.porVidaPerdida;
  return Math.max(0, p);
}

/** Só a primeira tentativa da semana vale para o placar; as outras são treino. */
export function registrarTentativa(s: Session, semana: number, pontos: number, nome: string, em: number): { contou: boolean; recorde: RecordeLocal | null } {
  const f = s.extras.fim;
  const k = String(semana);
  f.tentativas[k] = (f.tentativas[k] ?? 0) + 1;
  if (f.tentativas[k] > 1) return { contou: false, recorde: null };
  f.semanas[k] = pontos;
  const recorde = guardarRecorde(s, { modo: `semana:${semana}`, nome, pontos, em });
  return { contou: true, recorde };
}

export const jaTentou = (s: Session, semana: number): boolean => (s.extras.fim.tentativas[String(semana)] ?? 0) > 0;

function guardarRecorde(s: Session, r: RecordeLocal): RecordeLocal {
  s.extras.fim.recordes.push(r);
  if (s.extras.fim.recordes.length > RECORDES_SAVE_MAX) s.extras.fim.recordes.shift();
  return r;
}

// ---------- Corrida de chefes ----------

export interface Corrida {
  ordem: BossId[];
  indice: number;
  /** Segundos somados das lutas vencidas. */
  tempo: number;
  tempos: number[];
  terminada: boolean;
  venceu: boolean;
}

/** Liberada quando todos os chefes já foram vencidos uma vez. */
export const corridaLiberada = (s: Session): boolean => BOSS_IDS.every((b) => (s.world.bossWins[b] ?? 0) > 0);

export const iniciarCorrida = (): Corrida => ({ ordem: [...BOSS_IDS], indice: 0, tempo: 0, tempos: [], terminada: false, venceu: false });
export const proximoChefe = (c: Corrida): BossId | null => (c.terminada ? null : (c.ordem[c.indice] ?? null));
export const nivelNaCorrida = (indice: number): number => CORRIDA.nivelBase + CORRIDA.nivelPorChefe * indice;
/** A vida entre um chefe e outro: volta só um pouco. */
export const vidaEntreChefes = (hp: number, maxHp: number): number => Math.min(maxHp, hp + maxHp * CORRIDA.curaEntreChefes);

export function vitoriaNaCorrida(c: Corrida, segundos: number): void {
  if (c.terminada) return;
  const t = Math.max(0, segundos);
  c.tempos.push(t);
  c.tempo += t;
  c.indice++;
  if (c.indice >= c.ordem.length) {
    c.terminada = true;
    c.venceu = true;
  }
}

/** Desmaiar ou desistir termina a corrida, sem tempo. */
export function derrotaNaCorrida(c: Corrida): void {
  c.terminada = true;
  c.venceu = false;
}

/** Fecha a corrida no save. O recorde é o menor tempo. */
export function fecharCorrida(s: Session, c: Corrida, nome: string, em: number): RecordeLocal | null {
  const f = s.extras.fim.corrida;
  f.vezes++;
  if (!c.venceu) return null;
  const tempo = Math.round(c.tempo);
  f.melhor = f.melhor === null ? tempo : Math.min(f.melhor, tempo);
  return guardarRecorde(s, { modo: 'chefes', nome, pontos: tempo, em });
}

// ---------- Fenda sem fim ----------

export const semFimLiberada = (s: Session): boolean => s.world.rift.best >= SEM_FIM.liberaNaFenda;

/** Os modificadores de um andar: um a mais a cada 5 andares, sorteados pela semente da corrida (podem repetir). */
export function modificadoresDoAndar(andar: number, semente: number): RiftModifierDef[] {
  const n = Math.max(0, Math.floor((Math.max(1, andar) - 1) / SEM_FIM.andaresPorModificador));
  return Array.from({ length: n }, (_, k) => RIFT_MODIFIERS[RIFT_MODIFIER_IDS[hashCell(semente, k, 0x5e3f) % RIFT_MODIFIER_IDS.length]]);
}

export interface PlanoSemFim extends RiftPlan {
  andar: number;
  modificadores: RiftModifierDef[];
}

export function planoSemFim(andar: number, semente: number, nivelMonstro: number): PlanoSemFim {
  const a = Math.max(1, Math.floor(andar));
  const mods = modificadoresDoAndar(a, semente);
  const foeLevel = mods.reduce((n, m) => n + m.foeLevel, 0);
  const foes = mods.reduce((n, m) => n + m.foesPerWave, 0);
  const elites = mods.reduce((n, m) => n + m.elitesPerWave, 0);
  const level = Math.min(99, Math.max(1, nivelMonstro + a + foeLevel));
  const waves: RiftFoe[][] = [];
  for (let w = 0; w < 3; w++) {
    const count = Math.max(1, Math.min(SEM_FIM.maxPorOnda, 2 + w + Math.floor(a / 3) + foes));
    const e = Math.min(count, (w === 2 ? (a >= 6 ? 2 : a >= 3 ? 1 : 0) : 0) + elites);
    waves.push(
      Array.from({ length: count }, (_, i) => ({
        species: WILD_IDS[hashCell(semente, a * 31 + w * 7 + i, 0x51f) % WILD_IDS.length] as WildSpeciesId,
        level: level + (w === 2 ? 1 : 0),
        elite: i < e,
      })),
    );
  }
  const total = waves.reduce((n, w) => n + w.length, 0);
  const timeMult = mods.reduce((n, m) => n * m.timeMult, 1);
  const bm = mods.reduce((n, m) => n * m.brilhosMult, 1);
  const xm = mods.reduce((n, m) => n * m.xpMult, 1);
  return {
    tier: a,
    andar: a,
    waves,
    seconds: Math.min(SEM_FIM.maxSegundos, Math.max(30, Math.round((50 + total * 12) * timeMult))),
    reward: { brilhos: Math.round((40 + 25 * a) * bm), xp: Math.round((50 + 35 * a) * xm) },
    modifier: null,
    modificadores: mods,
  };
}

/** Fim de uma corrida sem fim: o recorde é o andar mais alto vencido. */
export function recordeSemFim(s: Session, andarVencido: number, nome: string, em: number): RecordeLocal | null {
  const f = s.extras.fim.semFim;
  f.vezes++;
  const a = Math.max(0, Math.floor(andarVencido));
  if (a <= 0) return null;
  f.melhor = Math.max(f.melhor, a);
  return guardarRecorde(s, { modo: 'semFim', nome, pontos: a, em });
}

// ---------- Bestiário completo ----------

export interface MarcoBestiario {
  id: CreatureId;
  chefe: boolean;
  /** Quantos marcos (0 a 3) a criatura já alcançou. */
  alcancados: number;
  resgatados: number;
  /** O valor que conta: derrotados (selvagem) ou vitórias (chefe). */
  valor: number;
  proximo: number | null;
}

export const CRIATURAS_BESTIARIO = (): CreatureId[] => Object.keys(CREATURES) as CreatureId[];

export function marcoDe(s: Session, id: CreatureId): MarcoBestiario {
  const chefe = isBossId(id);
  const valor = chefe ? (s.world.bossWins[id as BossId] ?? 0) : (s.kills[id as WildSpeciesId] ?? 0);
  const visto = chefe ? valor > 0 : s.world.seen.includes(id as WildSpeciesId) || valor > 0;
  const limites = chefe ? MARCOS.chefe : MARCOS.selvagem;
  let alcancados = 0;
  for (let i = 0; i < 3; i++) if ((i === 0 && !chefe ? visto : valor >= limites[i]) && alcancados === i) alcancados++;
  return {
    id,
    chefe,
    alcancados,
    resgatados: Math.min(alcancados, s.extras.fim.bestiario[id] ?? 0),
    valor,
    proximo: alcancados < 3 ? limites[alcancados] : null,
  };
}

export const marcosDoBestiario = (s: Session): MarcoBestiario[] => CRIATURAS_BESTIARIO().map((id) => marcoDe(s, id));

/** Resgata o próximo marco de uma criatura. Cada recompensa sai uma vez só. */
export function resgatarMarco(s: Session, id: CreatureId): { ok: boolean; message: string } {
  const m = marcoDe(s, id);
  const ja = s.extras.fim.bestiario[id] ?? 0;
  if (ja >= m.alcancados) return { ok: false, message: tr('sistemas.fimDeJogo.resgatarMarco.nada_resgatar_agora') };
  const r = (m.chefe ? RECOMPENSA_MARCO_CHEFE : RECOMPENSA_MARCO)[ja];
  s.wallet += r.brilhos;
  const notas = [`${r.brilhos} Brilhos`];
  for (const [item, n] of r.items ?? []) if (addItem(s.inventory, item, n)) notas.push(`${n}× ${ITEMS[item].name}`);
  if (r.receita && aprenderReceita(s.extras, r.receita)) notas.push(`receita: ${RECEITAS[r.receita].nome}`);
  s.extras.fim.bestiario[id] = ja + 1;
  return { ok: true, message: tr('sistemas.fimDeJogo.resgatarMarco.recompensa', { lista: notas.join(', ') }) };
}

/** Todas as criaturas com os 3 marcos alcançados. */
export const bestiarioCompleto = (s: Session): boolean => marcosDoBestiario(s).every((m) => m.alcancados === 3);
export const bestiarioProgresso = (s: Session): { feitos: number; total: number } => {
  const all = marcosDoBestiario(s);
  return { feitos: all.reduce((n, m) => n + m.alcancados, 0), total: all.length * 3 };
};
