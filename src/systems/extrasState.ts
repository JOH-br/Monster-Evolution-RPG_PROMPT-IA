import { clamp } from '../core/math';
import { hashCell } from '../core/rng';
import { ACESSORIOS, AMOSTRAS, ENCAIXES, INTENSIDADE_MAX, INTENSIDADE_MIN, isAcessorioId, isPadraoId, isZonaCor, type AcessorioId, type EncaixeId, type PadraoId, type ZonaCor } from '../data/aparencia';
import { isBaseId, isPartId, PART_SLOTS, PARTS, type BodyParts, type Genome } from '../data/body';
import { ELEMENT_IDS, type ElementId } from '../data/elements';
import { isFinalId, type FinalId } from '../data/historia';
import { isItemId, type ItemId } from '../data/items';
import { isLoreId } from '../data/lore';
import { MEMORIA_PRESENTES, AFINIDADE_MAX } from '../data/moradores';
import { NPCS, type NpcId } from '../data/npcs';
import { isReceitaId, RECEITAS_INICIAIS, type ReceitaId } from '../data/receitas';
import { WILD_IDS, WILD_SPECIES, type WildSpeciesId } from '../data/wild';
import { designGenome } from './body';

/**
 * Estado novo da v4 (fases 36 a 38), guardado em `session.extras`. Este arquivo é a folha: só tipos,
 * valores iniciais e o sanitizador do save. As regras ficam em aparencia.ts, companheiro.ts, culinaria.ts,
 * historia.ts, afinidade.ts, lore.ts e fimDeJogo.ts.
 */

// ---------- Aparência ----------

export interface Aparencia {
  /** Cor escolhida por zona (as que faltam ficam com a cor do genoma). */
  cores: Partial<Record<ZonaCor, number>>;
  padrao: PadraoId;
  corPadrao: number;
  /** 0,2 a 1. */
  intensidade: number;
  acessorios: Partial<Record<EncaixeId, AcessorioId>>;
}

// ---------- Companheiro ----------

export type Necessidade = 'ferido' | 'faminto' | 'sedento';

/** Um selvagem que o jogador ajudou e pode chamar para o grupo. */
export interface Ajudado {
  uid: number;
  especie: WildSpeciesId;
  nivel: number;
  /** Semente do indivíduo: dá a forma do corpo e o rosto (agente ARTE). */
  semente: number;
  /** Variante de paleta (0, 1 ou 2), como nos selvagens. */
  paleta: number;
  nome: string;
  /** Dia do jogo em que foi ajudado. */
  dia: number;
}

export type EstadoCompanheiro = 'segue' | 'luta' | 'desmaiado';

export interface Companheiro extends Ajudado {
  /** O genoma completo, salvo: é o mesmo a cada carga. */
  genoma: Genome;
  hp: number;
  maxHp: number;
  ataque: number;
  defesa: number;
  estado: EstadoCompanheiro;
  x: number;
  z: number;
  /** Id do selvagem que ele está atacando. */
  alvo: number | null;
  /** Segundos até poder morder de novo. */
  recarga: number;
  /** Segundos até voltar de um desmaio. */
  desmaioT: number;
  vitorias: number;
}

// ---------- História, afinidade e fim de jogo ----------

export interface HistoriaState {
  /** O final desta volta (null = ainda não). */
  final: FinalId | null;
  /** O ciclo do NG+ em que o final foi visto. */
  ciclo: number;
  /** Todos os finais já vistos neste save (ficam no NG+). */
  vistos: FinalId[];
}

export interface AfinidadeNpc {
  pontos: number;
  /** Dia da última conversa que contou (−1 = nunca). */
  conversa: number;
  /** Dia do último presente (−1 = nunca). */
  presente: number;
  /** Os últimos presentes (o mais novo no fim). */
  ultimos: ItemId[];
  /** Marcos de 3 e 5 corações já entregues. */
  marcos: number[];
}

/** Uma entrada do placar local (e um recorde que o save carrega). */
export interface RecordeLocal {
  modo: string;
  nome: string;
  pontos: number;
  /** Epoch ms. */
  em: number;
}

export interface FimState {
  /** Melhor pontuação por semana (só a primeira tentativa conta). */
  semanas: Record<string, number>;
  /** Tentativas por semana (a partir da segunda, é treino). */
  tentativas: Record<string, number>;
  corrida: { melhor: number | null; vezes: number };
  semFim: { melhor: number; vezes: number };
  /** Marcos do bestiário já resgatados, por criatura (quantos: 0 a 3). */
  bestiario: Record<string, number>;
  /** Os recordes deste save, para o placar local (até 40). */
  recordes: RecordeLocal[];
}

export interface ExtrasState {
  aparencia: Aparencia | null;
  companheiro: Companheiro | null;
  ajudados: Ajudado[];
  ajudadosTotal: number;
  proximoUid: number;
  receitas: ReceitaId[];
  cozinhados: number;
  historia: HistoriaState;
  afinidade: Partial<Record<NpcId, AfinidadeNpc>>;
  lore: string[];
  fim: FimState;
}

export const AJUDADOS_MAX = 6;
export const RECORDES_SAVE_MAX = 40;

export const emptyFim = (): FimState => ({ semanas: {}, tentativas: {}, corrida: { melhor: null, vezes: 0 }, semFim: { melhor: 0, vezes: 0 }, bestiario: {}, recordes: [] });

export const emptyExtras = (): ExtrasState => ({
  aparencia: null,
  companheiro: null,
  ajudados: [],
  ajudadosTotal: 0,
  proximoUid: 1,
  receitas: [...RECEITAS_INICIAIS],
  cozinhados: 0,
  historia: { final: null, ciclo: 0, vistos: [] },
  afinidade: {},
  lore: [],
  fim: emptyFim(),
});

export const novaAfinidade = (): AfinidadeNpc => ({ pontos: 0, conversa: -1, presente: -1, ultimos: [], marcos: [] });

// ---------- Genoma do companheiro ----------

/** O genoma de um selvagem ajudado: o da espécie, com a variante de paleta e uma forma própria tirada da semente. */
export function genomaDoSelvagem(especie: WildSpeciesId, paleta: number, semente: number): Genome {
  const def = WILD_SPECIES[especie];
  const g = designGenome(def.look, def.body.base, def.body.stage, def.body.parts, paleta);
  const f = (k: number) => 0.88 + ((hashCell(semente, k, 0x5eed) % 1000) / 1000) * 0.24;
  return { ...g, shape: { head: f(1), limbs: f(2), tail: f(3) } };
}

// ---------- Sanitizador ----------

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const obj = (v: unknown): Obj => (isObj(v) ? v : {});
const num = (v: unknown, min: number, max: number, def: number): number => (typeof v === 'number' && Number.isFinite(v) ? clamp(v, min, max) : def);
const int = (v: unknown, min: number, max: number, def: number): number => Math.round(num(v, min, max, def));
const arr = (v: unknown): unknown[] => (Array.isArray(v) ? v : []);
const text = (v: unknown, max: number, def: string): string => (typeof v === 'string' && v.trim().length > 0 ? v.slice(0, max) : def);
const isNpcId = (v: unknown): v is NpcId => typeof v === 'string' && v in NPCS;

/** A amostra mais perto de uma cor qualquer (distância em RGB). */
export function amostraMaisPerto(c: number): number {
  const r = (c >> 16) & 255;
  const g = (c >> 8) & 255;
  const b = c & 255;
  let best = AMOSTRAS[0];
  let bd = Infinity;
  for (const s of AMOSTRAS) {
    const d = (((s >> 16) & 255) - r) ** 2 + (((s >> 8) & 255) - g) ** 2 + ((s & 255) - b) ** 2;
    if (d < bd) {
      bd = d;
      best = s;
    }
  }
  return best;
}
const cor = (v: unknown): number | null => (typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 0xffffff ? amostraMaisPerto(v) : null);

export function sanitizeAparencia(v: unknown): Aparencia | null {
  if (!isObj(v)) return null;
  const cores: Aparencia['cores'] = {};
  for (const [k, c] of Object.entries(obj(v.cores))) {
    const ok = cor(c);
    if (isZonaCor(k) && ok !== null) cores[k] = ok;
  }
  const acessorios: Aparencia['acessorios'] = {};
  for (const [k, id] of Object.entries(obj(v.acessorios))) {
    if ((ENCAIXES as readonly string[]).includes(k) && isAcessorioId(id) && ACESSORIOS[id].encaixe === k) acessorios[k as EncaixeId] = id;
  }
  return {
    cores,
    padrao: isPadraoId(v.padrao) ? v.padrao : 'liso',
    corPadrao: cor(v.corPadrao) ?? AMOSTRAS[3],
    intensidade: Math.round(num(v.intensidade, INTENSIDADE_MIN, INTENSIDADE_MAX, 0.6) * 10) / 10,
    acessorios,
  };
}

function genoma(v: unknown, fallback: Genome): Genome {
  if (!isObj(v) || !isBaseId(v.base)) return fallback;
  const parts = { ...fallback.parts } as BodyParts;
  const o = obj(v.parts);
  for (const slot of PART_SLOTS) {
    const g = obj(o[slot]);
    if (!isPartId(g.id) || PARTS[g.id].slot !== slot) continue;
    const element = ELEMENT_IDS.includes(g.element as ElementId) ? (g.element as ElementId) : null;
    parts[slot] = { id: g.id, tier: int(g.tier, 1, 4, 1), element };
  }
  const pal = obj(v.palette);
  const c = (x: unknown, d: number) => (typeof x === 'number' && Number.isInteger(x) && x >= 0 && x <= 0xffffff ? x : d);
  const sh = obj(v.shape);
  return {
    base: v.base,
    parts,
    palette: { body: c(pal.body, fallback.palette.body), belly: c(pal.belly, fallback.palette.belly), accent: c(pal.accent, fallback.palette.accent), core: c(pal.core, fallback.palette.core) },
    stage: int(v.stage, 1, 5, fallback.stage),
    bulk: num(v.bulk, 0.5, 2, fallback.bulk),
    glow: c(v.glow, fallback.glow),
    shape: { head: num(sh.head, 0.7, 1.3, 1), limbs: num(sh.limbs, 0.7, 1.3, 1), tail: num(sh.tail, 0.7, 1.3, 1) },
  };
}

function ajudado(v: unknown): Ajudado | null {
  if (!isObj(v) || !WILD_IDS.includes(v.especie as WildSpeciesId)) return null;
  const especie = v.especie as WildSpeciesId;
  return {
    uid: int(v.uid, 1, 1e9, 1),
    especie,
    nivel: int(v.nivel, 1, 99, 1),
    semente: int(v.semente, 0, 2 ** 32 - 1, 1),
    paleta: int(v.paleta, 0, 2, 0),
    nome: text(v.nome, 20, WILD_SPECIES[especie].name),
    dia: int(v.dia, 0, 1e7, 0),
  };
}

function companheiro(v: unknown): Companheiro | null {
  const a = ajudado(v);
  if (!a || !isObj(v)) return null;
  const maxHp = int(v.maxHp, 1, 1e6, 30);
  const estado: EstadoCompanheiro = v.estado === 'desmaiado' ? 'desmaiado' : 'segue';
  return {
    ...a,
    genoma: genoma(v.genoma, genomaDoSelvagem(a.especie, a.paleta, a.semente)),
    hp: estado === 'desmaiado' ? 0 : num(v.hp, 1, maxHp, maxHp),
    maxHp,
    ataque: num(v.ataque, 1, 1e5, 5),
    defesa: num(v.defesa, 0, 1e5, 3),
    estado,
    x: num(v.x, -1e4, 1e4, 0),
    z: num(v.z, -1e4, 1e4, 0),
    alvo: null,
    recarga: 0,
    desmaioT: estado === 'desmaiado' ? num(v.desmaioT, 0, 60, 30) : 0,
    vitorias: int(v.vitorias, 0, 1e7, 0),
  };
}

function afinidade(v: unknown): AfinidadeNpc {
  const o = obj(v);
  return {
    pontos: int(o.pontos, 0, AFINIDADE_MAX, 0),
    conversa: int(o.conversa, -1, 1e7, -1),
    presente: int(o.presente, -1, 1e7, -1),
    ultimos: arr(o.ultimos).filter(isItemId).slice(-MEMORIA_PRESENTES),
    marcos: [...new Set(arr(o.marcos).filter((x): x is number => x === 3 || x === 5))],
  };
}

function recorde(v: unknown): RecordeLocal | null {
  if (!isObj(v) || typeof v.modo !== 'string' || !/^[a-zA-Z]+(:\d+)?$/.test(v.modo) || v.modo.length > 20) return null;
  if (typeof v.pontos !== 'number' || !Number.isFinite(v.pontos)) return null;
  return { modo: v.modo, nome: text(v.nome, 20, '???'), pontos: clamp(Math.round(v.pontos), 0, 1e9), em: int(v.em, 0, 1e15, 0) };
}

function fim(v: unknown): FimState {
  const o = obj(v);
  const f = emptyFim();
  for (const [k, n] of Object.entries(obj(o.semanas)).slice(0, 200)) if (/^\d+$/.test(k) && typeof n === 'number') f.semanas[k] = int(n, 0, 1e9, 0);
  for (const [k, n] of Object.entries(obj(o.tentativas)).slice(0, 200)) if (/^\d+$/.test(k) && typeof n === 'number') f.tentativas[k] = int(n, 0, 1e6, 0);
  const c = obj(o.corrida);
  f.corrida = { melhor: typeof c.melhor === 'number' && Number.isFinite(c.melhor) && c.melhor > 0 ? Math.min(1e6, c.melhor) : null, vezes: int(c.vezes, 0, 1e6, 0) };
  const sf = obj(o.semFim);
  f.semFim = { melhor: int(sf.melhor, 0, 1e4, 0), vezes: int(sf.vezes, 0, 1e6, 0) };
  for (const [k, n] of Object.entries(obj(o.bestiario)).slice(0, 100)) if (/^[a-zA-Z]+$/.test(k)) f.bestiario[k] = int(n, 0, 3, 0);
  f.recordes = arr(o.recordes)
    .map(recorde)
    .filter((r): r is RecordeLocal => !!r)
    .slice(-RECORDES_SAVE_MAX);
  return f;
}

/** Lê `session.extras` de um save qualquer. Save da v3 (sem o campo): tudo no valor inicial, aparência null. */
export function sanitizeExtras(v: unknown): ExtrasState {
  const e = emptyExtras();
  if (!isObj(v)) return e;
  e.aparencia = sanitizeAparencia(v.aparencia);
  e.companheiro = companheiro(v.companheiro);
  const uids = new Set<number>();
  e.ajudados = arr(v.ajudados)
    .map(ajudado)
    .filter((a): a is Ajudado => !!a && !uids.has(a.uid) && !!uids.add(a.uid))
    .slice(-AJUDADOS_MAX);
  e.ajudadosTotal = int(v.ajudadosTotal, 0, 1e7, e.ajudados.length);
  const maxUid = Math.max(0, ...e.ajudados.map((a) => a.uid), e.companheiro?.uid ?? 0);
  e.proximoUid = Math.max(maxUid + 1, int(v.proximoUid, 1, 1e9, 1));
  e.receitas = [...new Set<ReceitaId>([...RECEITAS_INICIAIS, ...arr(v.receitas).filter(isReceitaId)])];
  e.cozinhados = int(v.cozinhados, 0, 1e7, 0);
  const h = obj(v.historia);
  e.historia = {
    final: isFinalId(h.final) ? h.final : null,
    ciclo: int(h.ciclo, 0, 99, 0),
    vistos: [...new Set(arr(h.vistos).filter(isFinalId))],
  };
  if (e.historia.final && !e.historia.vistos.includes(e.historia.final)) e.historia.vistos.push(e.historia.final);
  for (const [k, a] of Object.entries(obj(v.afinidade))) if (isNpcId(k)) e.afinidade[k] = afinidade(a);
  e.lore = [...new Set(arr(v.lore).filter(isLoreId))];
  e.fim = fim(v.fim);
  return e;
}

// ---------- Pequenas ações usadas por mais de um sistema (sem dependências) ----------

/** Soma pontos de afinidade com um morador (0 a 100). Devolve os pontos novos. */
export function somarAfinidade(e: ExtrasState, npc: NpcId, n: number): number {
  const a = (e.afinidade[npc] ??= novaAfinidade());
  a.pontos = clamp(Math.round(a.pontos + n), 0, AFINIDADE_MAX);
  return a.pontos;
}

/** Aprende uma receita; true quando é nova. */
export function aprenderReceita(e: ExtrasState, id: ReceitaId): boolean {
  if (e.receitas.includes(id)) return false;
  e.receitas.push(id);
  return true;
}
