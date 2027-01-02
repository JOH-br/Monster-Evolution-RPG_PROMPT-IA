import { clamp } from '../core/math';
import { hashCell } from '../core/rng';
import type { ItemId } from '../data/items';
import { ITEMS } from '../data/items';
import { WILD_SPECIES, type WildSpeciesId } from '../data/wild';
import { wildStats } from './combat';
import { AJUDADOS_MAX, genomaDoSelvagem, type Ajudado, type Companheiro, type Necessidade } from './extrasState';
import { countOf, removeItem } from './inventory';
import type { Session } from './session';
import { dayOf } from './training';

import { t, L, ativarTextos } from '../i18n';
/**
 * Companheiro (fase 36): um selvagem que o jogador ajudou passa a seguir e lutar junto. Só um de cada vez.
 * Tudo puro: o jogo passa a posição do jogador e dos selvagens, e aplica a mordida que sai daqui.
 */

// ---------- Números ----------

export const COMPANHEIRO = {
  /** Distância que ele tenta manter do jogador. */
  perto: 2.5,
  longe: 4,
  /** A mais que isso, aparece ao lado do jogador. */
  teleporte: 40,
  /** Procura alvo neste raio em volta do jogador. */
  raioAlvo: 10,
  /** Nunca persegue a mais que isso do jogador. */
  coleira: 16,
  alcance: 2.1,
  recarga: 1.4,
  desmaio: 30,
  /** Vida com que volta do desmaio. */
  volta: 0.5,
  /** Vida por segundo fora de luta (parte da máxima). */
  regen: 0.02,
  /** Companheiros aguentam mais que um selvagem comum do mesmo nível. */
  vidaExtra: 1.6,
  /** Chance de um selvagem comum aparecer precisando de ajuda. */
  chanceNecessidade: 12,
} as const;

export const NECESSIDADE_LABEL: Record<Necessidade, string> = {
  ferido: L('sistemas.companheiro.necessidadeLabel.ferido'),
  faminto: L('sistemas.companheiro.necessidadeLabel.faminto'),
  sedento: L('sistemas.companheiro.necessidadeLabel.sedento'),
};
const NECESSIDADES: readonly Necessidade[] = ['ferido', 'faminto', 'sedento'];
/** A comida que cada espécie aceita quando está com fome (espécies novas caem na fruta). */
export const COMIDA_PREFERIDA: Partial<Record<WildSpeciesId, ItemId>> = { rasteiro: 'frutaDoce', geadinho: 'peixe', escaldante: 'carneTostada' };

// ---------- Selvagens em necessidade ----------

/** Se um selvagem aparece precisando de ajuda, hoje. O mesmo selvagem no mesmo dia dá sempre a mesma resposta. */
export function necessidadeDe(wildId: number, dia: number): Necessidade | null {
  const h = hashCell(wildId, dia, 0xa1d0);
  if (h % 100 >= COMPANHEIRO.chanceNecessidade) return null;
  return NECESSIDADES[Math.floor(h / 100) % NECESSIDADES.length];
}

export function itemParaNecessidade(especie: WildSpeciesId, n: Necessidade): ItemId {
  if (n === 'ferido') return 'erva';
  if (n === 'sedento') return 'cantil';
  return COMIDA_PREFERIDA[especie] ?? 'frutaDoce';
}

export interface AjudaResult {
  ok: boolean;
  message: string;
  ajudado?: Ajudado;
}

/** Dá ao selvagem o que ele precisa. Ele vira "grato" e pode ser chamado para o grupo. */
export function ajudarSelvagem(s: Session, w: { id: number; species: WildSpeciesId; level: number }, n: Necessidade): AjudaResult {
  const item = itemParaNecessidade(w.species, n);
  if (countOf(s.inventory, item) < 1) return { ok: false, message: t('sistemas.companheiro.ajudarSelvagem.precisa', { nome: ITEMS[item].name }) };
  removeItem(s.inventory, item, 1);
  const e = s.extras;
  const dia = dayOf(s.clock);
  const a: Ajudado = {
    uid: e.proximoUid++,
    especie: w.species,
    nivel: Math.max(1, w.level),
    semente: hashCell(w.id, dia, s.monster.seed) >>> 0,
    // A mesma regra de variante dos selvagens (combatScene): um em quatro usa a paleta variante.
    paleta: w.id % 4 === 3 ? 1 : 0,
    nome: WILD_SPECIES[w.species].name,
    dia,
  };
  e.ajudados.push(a);
  if (e.ajudados.length > AJUDADOS_MAX) e.ajudados.shift();
  e.ajudadosTotal++;
  return { ok: true, message: t('sistemas.companheiro.ajudarSelvagem.ficou_grato_fale_ele', { nome: a.nome }), ajudado: a };
}

// ---------- Entrar e sair do grupo ----------

function statsPara(especie: WildSpeciesId, nivel: number): { maxHp: number; ataque: number; defesa: number } {
  const st = wildStats(WILD_SPECIES[especie], nivel);
  return { maxHp: Math.round(st.maxHp * COMPANHEIRO.vidaExtra), ataque: st.attack, defesa: st.defense };
}

export function criarCompanheiro(a: Ajudado, nivelJogador: number, x: number, z: number): Companheiro {
  const nivel = Math.max(a.nivel, nivelJogador - 2);
  const st = statsPara(a.especie, nivel);
  return {
    ...a,
    nivel,
    genoma: genomaDoSelvagem(a.especie, a.paleta, a.semente),
    hp: st.maxHp,
    maxHp: st.maxHp,
    ataque: st.ataque,
    defesa: st.defesa,
    estado: 'segue',
    x,
    z,
    alvo: null,
    recarga: 0,
    desmaioT: 0,
    vitorias: 0,
  };
}

const paraAjudado = (c: Companheiro): Ajudado => ({
  uid: c.uid,
  especie: c.especie,
  nivel: c.nivel,
  semente: c.semente,
  paleta: c.paleta,
  nome: c.nome,
  dia: c.dia,
});

/**
 * Chama um ajudado para o grupo. Com outro já no grupo, só troca com `trocar` (o antigo volta para a lista).
 * Nunca há mais de um companheiro.
 */
export function convidarCompanheiro(s: Session, uid: number, px: number, pz: number, trocar = false): { ok: boolean; message: string } {
  const e = s.extras;
  const i = e.ajudados.findIndex((a) => a.uid === uid);
  if (i < 0) return { ok: false, message: t('sistemas.companheiro.convidarCompanheiro.esse_selvagem_nao_esta') };
  if (e.companheiro && !trocar)
    return { ok: false, message: t('sistemas.companheiro.convidarCompanheiro.ja_anda_voce_confirme', { nome: e.companheiro.nome }) };
  const [a] = e.ajudados.splice(i, 1);
  if (e.companheiro) e.ajudados.push(paraAjudado(e.companheiro));
  while (e.ajudados.length > AJUDADOS_MAX) e.ajudados.shift();
  e.companheiro = criarCompanheiro(a, s.monster.level, px + 1.5, pz + 1.5);
  return { ok: true, message: t('sistemas.companheiro.convidarCompanheiro.agora_anda_voce', { nome: a.nome }) };
}

/** Manda o companheiro para casa (ele continua na lista de ajudados). */
export function dispensarCompanheiro(s: Session): boolean {
  const e = s.extras;
  if (!e.companheiro) return false;
  e.ajudados.push(paraAjudado(e.companheiro));
  while (e.ajudados.length > AJUDADOS_MAX) e.ajudados.shift();
  e.companheiro = null;
  return true;
}

export function renomearCompanheiro(c: Companheiro, nome: string): boolean {
  const n = nome.replace(/[<>]/g, '').trim().slice(0, 20);
  if (!n) return false;
  c.nome = n;
  return true;
}

/** O nível acompanha o jogador (dois abaixo), e a vida sobe na mesma proporção. */
export function sincronizarNivel(c: Companheiro, nivelJogador: number): void {
  const nivel = Math.max(c.nivel, nivelJogador - 2);
  if (nivel === c.nivel) return;
  const share = c.maxHp > 0 ? c.hp / c.maxHp : 1;
  const st = statsPara(c.especie, nivel);
  c.nivel = nivel;
  c.maxHp = st.maxHp;
  c.ataque = st.ataque;
  c.defesa = st.defesa;
  if (c.estado !== 'desmaiado') c.hp = Math.max(1, Math.round(st.maxHp * share));
}

// ---------- A cada quadro ----------

export interface AlvoVisivel {
  id: number;
  x: number;
  z: number;
  /** Ataca quem chega perto (agressivo, ou passivo irritado). */
  hostil: boolean;
  vivo: boolean;
  /** Está mordendo o jogador agora. */
  mordendoJogador?: boolean;
}

export interface CtxCompanheiro {
  px: number;
  pz: number;
  dt: number;
  /** Velocidade de andar do jogador (m/s). */
  velocidade: number;
  inimigos: readonly AlvoVisivel[];
  /** O selvagem que o jogador travou, se houver. */
  travado?: number | null;
  /** 0 a 1, para variar o dano (o jogo passa o rng do combate). */
  sorte?: number;
}

export interface PassoCompanheiro {
  mordida: { alvo: number; dano: number } | null;
  teleportou: boolean;
  voltou: boolean;
  /** Metros andados neste passo (para a animação). */
  andou: number;
}

const dist = (ax: number, az: number, bx: number, bz: number) => Math.hypot(ax - bx, az - bz);

function escolherAlvo(c: Companheiro, ctx: CtxCompanheiro): AlvoVisivel | null {
  const valido = (a: AlvoVisivel | undefined): a is AlvoVisivel => !!a && a.vivo && dist(a.x, a.z, ctx.px, ctx.pz) <= COMPANHEIRO.coleira;
  const atual = ctx.inimigos.find((a) => a.id === c.alvo);
  if (valido(atual)) return atual;
  const travado = ctx.travado != null ? ctx.inimigos.find((a) => a.id === ctx.travado) : undefined;
  if (valido(travado)) return travado;
  const mordendo = ctx.inimigos.find((a) => valido(a) && a.mordendoJogador);
  if (mordendo) return mordendo;
  let best: AlvoVisivel | null = null;
  let bd: number = COMPANHEIRO.raioAlvo;
  for (const a of ctx.inimigos) {
    if (!a.vivo || !a.hostil) continue;
    const d = dist(a.x, a.z, ctx.px, ctx.pz);
    if (d < bd) {
      bd = d;
      best = a;
    }
  }
  return best;
}

function andar(c: Companheiro, tx: number, tz: number, parar: number, vel: number, dt: number): number {
  const d = dist(c.x, c.z, tx, tz);
  if (d <= parar) return 0;
  const passo = Math.min(d - parar, vel * dt);
  c.x += ((tx - c.x) / d) * passo;
  c.z += ((tz - c.z) / d) * passo;
  return passo;
}

export function passoCompanheiro(c: Companheiro, ctx: CtxCompanheiro): PassoCompanheiro {
  const out: PassoCompanheiro = { mordida: null, teleportou: false, voltou: false, andou: 0 };
  const dt = Math.max(0, ctx.dt);
  if (c.estado === 'desmaiado') {
    c.desmaioT -= dt;
    if (c.desmaioT > 0) return out;
    c.estado = 'segue';
    c.desmaioT = 0;
    c.hp = Math.max(1, Math.round(c.maxHp * COMPANHEIRO.volta));
    c.x = ctx.px + 1.5;
    c.z = ctx.pz + 1.5;
    out.voltou = true;
    return out;
  }
  c.recarga = Math.max(0, c.recarga - dt);
  const dJog = dist(c.x, c.z, ctx.px, ctx.pz);
  if (dJog > COMPANHEIRO.teleporte) {
    c.x = ctx.px + 1.5;
    c.z = ctx.pz + 1.5;
    c.alvo = null;
    out.teleportou = true;
  }
  const alvo = escolherAlvo(c, ctx);
  const vel = ctx.velocidade * (dJog > 12 ? 1.6 : 1.1);
  if (alvo) {
    c.estado = 'luta';
    c.alvo = alvo.id;
    out.andou = andar(c, alvo.x, alvo.z, COMPANHEIRO.alcance * 0.8, vel, dt);
    if (dist(c.x, c.z, alvo.x, alvo.z) <= COMPANHEIRO.alcance && c.recarga <= 0) {
      const sorte = clamp(ctx.sorte ?? 0.5, 0, 1);
      out.mordida = { alvo: alvo.id, dano: Math.round(c.ataque * (0.85 + sorte * 0.3) * 10) / 10 };
      c.recarga = COMPANHEIRO.recarga;
    }
    return out;
  }
  c.estado = 'segue';
  c.alvo = null;
  if (dist(c.x, c.z, ctx.px, ctx.pz) > COMPANHEIRO.longe) out.andou = andar(c, ctx.px, ctx.pz, COMPANHEIRO.perto, vel, dt);
  c.hp = Math.min(c.maxHp, c.hp + c.maxHp * COMPANHEIRO.regen * dt);
  return out;
}

/** Um selvagem mordeu o companheiro. Devolve true quando ele desmaiou. */
export function ferirCompanheiro(c: Companheiro, dano: number): boolean {
  if (c.estado === 'desmaiado' || dano <= 0) return false;
  const real = Math.max(1, dano * (100 / (100 + c.defesa * 2)));
  c.hp = Math.max(0, c.hp - real);
  if (c.hp > 0) return false;
  c.estado = 'desmaiado';
  c.desmaioT = COMPANHEIRO.desmaio;
  c.alvo = null;
  return true;
}

/** Um alvo do companheiro caiu (o jogo avisa). */
export function vitoriaDoCompanheiro(c: Companheiro): void {
  c.vitorias++;
  c.alvo = null;
}

/** Selvagens não mordem um companheiro desmaiado. */
export const companheiroAlvejavel = (c: Companheiro | null): c is Companheiro => !!c && c.estado !== 'desmaiado';

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(COMPANHEIRO, NECESSIDADE_LABEL, NECESSIDADES, COMIDA_PREFERIDA);
