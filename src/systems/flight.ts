import { clamp } from '../core/math';
import { BASES, type BaseId, type PartId } from '../data/body';
import type { Stats } from '../data/elements';
import { critChance, meleePower, spellPower } from './combat';
import { maxHpFor } from './monster';

import { t as tr } from '../i18n';
/**
 * Voo com fôlego (fase 30). Regra pura, sem Three.js: o corpo do jogador (`entities/player.ts`)
 * aplica a velocidade vertical que esta máquina devolve, e a luta/o HUD leem os mesmos números.
 * Todos os valores ficam aqui, em um lugar só, para o dono ajustar depois do teste de jogo.
 */
export const FLIGHT = {
  /** Fôlego: base em segundos de voo, mais ganho por ponto de Velocidade, com teto. */
  folegoBase: 4,
  folegoPorVelocidade: 0.4,
  folegoTeto: 12,
  /** Segundos de fôlego gastos por segundo no ar (só voando). */
  gasto: 1,
  /** Segundos de fôlego recuperados por segundo no chão: o dobro do gasto. */
  recuperacao: 2,
  /** Segundos com o botão de pulo segurado no ar até decolar. */
  segurarParaDecolar: 0.25,
  /** Tempo de subida garantida depois da decolagem (a fase de decolar). */
  decolagem: 0.6,
  /** Subida, em m/s, enquanto o botão está segurado e há fôlego. */
  subida: 3,
  /** Descida planando ao soltar o botão (devagar). */
  planagem: 1.5,
  /** Descida com fôlego zero, até pousar. */
  quedaSemFolego: 4,
  /** Velocidade horizontal no ar, em m/s (0,8 da corrida de 10,2 m/s). */
  horizontal: 8,
  /** Altura máxima acima do terreno, em metros. */
  teto: 10,
  /** Abaixo desta altura (m) o voo vira pouso. */
  alturaPouso: 2,
  /** Pouso suave: abaixo desta altura (m) a descida amacia até o arremate. */
  alturaArremate: 1.2,
  /** Descida no toque do chão, com fôlego (m/s). */
  arremate: 0.8,
  /** Descida no toque do chão, sem fôlego (m/s): o arremate custa uma batida que já não há. */
  arremateSemFolego: 2,
  /** Segundos entre duas batidas de asa subindo (evento de som). */
  batida: 0.42,
  /** Dano do corpo a corpo enquanto voa. Magias e projéteis valem normalmente. */
  danoCorpoArAr: 0.75,
  /** Custo de energia das magias enquanto voa. */
  custoMagiaNoAr: 1.25,
  /** Altura (m) até onde um selvagem de perto ainda acerta o voador. */
  alcanceSelvagemAr: 3,
} as const;

/** Margem do teste de equilíbrio: o build voador pode ter até 5% a mais que o terrestre. */
export const MARGEM_PODER = 0.05;

/** Fração do tempo no ar, no ciclo de voo e pouso com o fôlego cheio: recupera / (gasta + recupera). */
export const FRACAO_MAX_NO_AR = FLIGHT.recuperacao / (FLIGHT.gasto + FLIGHT.recuperacao);

export type EstadoVoo = 'chao' | 'salto' | 'decolagem' | 'voo' | 'planando' | 'pousando';

/** Estados em que o monstro voa (gasta fôlego e usa as regras de voo). */
const ESTADOS_DE_VOO: ReadonlySet<EstadoVoo> = new Set(['decolagem', 'voo', 'planando', 'pousando']);
export const estaVoando = (estado: EstadoVoo): boolean => ESTADOS_DE_VOO.has(estado);

/** Fôlego máximo, em segundos de voo, de um monstro com essa Velocidade. */
export const capacidadeFolego = (velocidade: number): number =>
  clamp(FLIGHT.folegoBase + Math.max(0, velocidade) * FLIGHT.folegoPorVelocidade, FLIGHT.folegoBase, FLIGHT.folegoTeto);

export interface VooEstado {
  estado: EstadoVoo;
  /** Fôlego restante, em segundos de voo. */
  folego: number;
  /** Segundos que o botão de pulo está segurado desde o último toque no chão ou no salto. */
  segurado: number;
  /** Segundos desde a decolagem (zera no chão). */
  tempo: number;
  /** Dentro de uma corrente de ar, voando (para os eventos de entrar e sair). */
  naCorrente?: boolean;
}

export const vooInicial = (folego: number = FLIGHT.folegoBase): VooEstado => ({ estado: 'chao', folego, segurado: 0, tempo: 0, naCorrente: false });

export interface VooEntrada {
  /** Encostado no chão neste quadro. */
  noChao: boolean;
  /** Botão de pulo segurado (Espaço, V, A no controle, Pular no toque). */
  segurando: boolean;
  /** O corpo e a situação deixam voar (asas, ramo, sem luta, Fenda, ringue, caído, fora da água). */
  podeVoar: boolean;
  /** Altura acima do terreno, em metros. */
  altura: number;
  /** Subida de uma corrente de ar de pilar neste ponto (m/s), já com o perfil da altura (`systems/correntes`). */
  corrente?: number;
  /** Há ameaça por perto: a corrente ainda sobe, mas o fôlego gasta normalmente. */
  emCombate?: boolean;
}

/**
 * O que a máquina de voo avisa a cada passo, para o som, os efeitos e o jogo:
 * - `decolou`: começou a voar; `batida`: uma batida de asa subindo (ritmo `FLIGHT.batida`);
 * - `planou`: soltou o botão (ou acabou o fôlego) e abriu as asas; `voltouASubir`: segurou de novo;
 * - `semFolego`: o fôlego chegou a zero no ar; `entrouNaCorrente` / `saiuDaCorrente`;
 * - `pousou`: tocou o chão depois de voar; `bloqueado`: tentou voar (segurou 0,25 s) onde não pode.
 */
export type EventoVoo = 'decolou' | 'batida' | 'planou' | 'voltouASubir' | 'semFolego' | 'entrouNaCorrente' | 'saiuDaCorrente' | 'pousou' | 'bloqueado';

export interface VooPasso {
  voo: VooEstado;
  /** Velocidade vertical imposta pelo voo (m/s). `null` quer dizer gravidade normal. */
  vz: number | null;
  /** Eventos deste passo, na ordem em que aconteceram. */
  eventos: EventoVoo[];
}

/** Subida mínima (m/s) para contar como "dentro da corrente" (fôlego sem custo e eventos). */
export const CORRENTE_MINIMA = 0.5;

/**
 * Um passo da máquina de voo. Estados: chao, salto (no ar sem voar), decolagem (subida garantida),
 * voo (segurando: sobe até o teto), planando (soltou ou sem fôlego: desce devagar, ou a 4 m/s sem
 * fôlego), pousando (planando perto do chão).
 *
 * Fôlego: gasta `gasto` por segundo só nos estados de voo e recupera `recuperacao` por segundo no chão.
 * Numa corrente de ar (`e.corrente` de pelo menos `CORRENTE_MINIMA`) e fora de combate, não gasta.
 *
 * Subida: a batida (3 m/s), o vento de encosta (`subidaVento`, fase 31) e a corrente somam, mas o
 * total nunca passa de `FLIGHT.subida`, e o monstro nunca passa do teto. Acima do teto (ao sair de um
 * penhasco, por exemplo) ele desce pelo menos na velocidade de planar. Com fôlego zero, nem vento nem
 * corrente seguram: desce a 4 m/s. No último `alturaArremate` metro a descida amacia (pouso suave).
 */
export function passoVoo(v: VooEstado, e: VooEntrada, dt: number, capacidade: number, subidaVento = 0): VooPasso {
  const eventos: EventoVoo[] = [];
  if (e.noChao) {
    if (estaVoando(v.estado)) eventos.push('pousou');
    if (v.naCorrente) eventos.push('saiuDaCorrente');
    const folego = Math.min(capacidade, v.folego + FLIGHT.recuperacao * dt);
    return { voo: { estado: 'chao', folego, segurado: 0, tempo: 0, naCorrente: false }, vz: null, eventos };
  }

  const segurado = e.segurando ? v.segurado + dt : 0;
  const cruzouLimiar = e.segurando && v.segurado < FLIGHT.segurarParaDecolar && segurado >= FLIGHT.segurarParaDecolar;
  if (!e.podeVoar) {
    // Sem permissão (caído, luta, Fenda, ringue, água, sem asas): só cai.
    if (cruzouLimiar) eventos.push('bloqueado');
    if (v.naCorrente) eventos.push('saiuDaCorrente');
    return { voo: { estado: 'salto', folego: v.folego, segurado, tempo: 0, naCorrente: false }, vz: null, eventos };
  }

  let { estado, folego, tempo } = v;
  if (estado === 'chao') estado = 'salto';

  if (estado === 'salto') {
    if (!(e.segurando && segurado >= FLIGHT.segurarParaDecolar && folego > 0)) {
      return { voo: { estado, folego, segurado, tempo: 0, naCorrente: false }, vz: null, eventos };
    }
    estado = 'decolagem';
    tempo = 0;
    eventos.push('decolou');
  }
  const antes = estado;

  // Fôlego: a corrente fora de combate não gasta.
  const corrente = Math.max(0, e.corrente ?? 0);
  const emCorrente = corrente >= CORRENTE_MINIMA;
  const gasto = emCorrente && !e.emCombate ? 0 : FLIGHT.gasto;
  const folegoAntes = folego;
  folego = Math.max(0, folego - gasto * dt);
  if (folegoAntes > 0 && folego <= 0) eventos.push('semFolego');
  const tempoAntes = tempo;
  tempo += dt;

  if (folego <= 0) estado = 'planando';
  else if (estado === 'decolagem') {
    if (tempo >= FLIGHT.decolagem) estado = e.segurando ? 'voo' : 'planando';
  } else if (!e.segurando) estado = 'planando';
  else if (estado === 'planando' || estado === 'pousando') estado = 'voo';

  if (estado === 'planando' && e.altura <= FLIGHT.alturaPouso) estado = 'pousando';

  const subindo = estado === 'decolagem' || estado === 'voo';
  const subiaAntes = antes === 'decolagem' || antes === 'voo';
  if (subiaAntes && !subindo) eventos.push('planou');
  else if (!subiaAntes && subindo) eventos.push('voltouASubir');

  let vz: number;
  if (folego <= 0) vz = -FLIGHT.quedaSemFolego;
  else {
    vz = (subindo ? FLIGHT.subida : -FLIGHT.planagem) + Math.max(0, subidaVento) + corrente;
    vz = Math.min(vz, FLIGHT.subida);
  }

  // Teto: nunca passa; acima dele (saindo de um penhasco), desce pelo menos planando.
  const folga = FLIGHT.teto - e.altura;
  if (folga <= 0) vz = Math.min(vz, dt > 0 ? Math.max(-FLIGHT.planagem, folga / dt) : 0);
  else if (dt > 0) vz = Math.min(vz, folga / dt);

  // Pouso suave: no último trecho a descida amacia até o arremate.
  if (vz < 0 && e.altura < FLIGHT.alturaArremate) {
    const minimo = folego > 0 ? FLIGHT.arremate : FLIGHT.arremateSemFolego;
    if (-vz > minimo) {
      const t = clamp(e.altura / FLIGHT.alturaArremate, 0, 1);
      vz = -(minimo + (-vz - minimo) * t);
    }
  }
  // Passo longo (aparelho lento): se este passo já toca o chão, toca no arremate, não mais rápido.
  if (vz < 0 && e.altura + vz * dt <= 0) vz = Math.max(vz, -(folego > 0 ? FLIGHT.arremate : FLIGHT.arremateSemFolego));

  if (subindo && vz > 0 && Math.floor(tempo / FLIGHT.batida) > Math.floor(tempoAntes / FLIGHT.batida)) eventos.push('batida');

  const naCorrente = emCorrente;
  if (naCorrente && !v.naCorrente) eventos.push('entrouNaCorrente');
  else if (!naCorrente && v.naCorrente) eventos.push('saiuDaCorrente');

  return { voo: { estado, folego, segurado, tempo, naCorrente }, vz, eventos };
}

/** Pose das asas no modelo: batendo (decolando ou subindo), abertas (planando ou pousando) ou nenhuma. */
export function poseDeVoo(estado: EstadoVoo): 'bater' | 'planar' | null {
  if (estado === 'decolagem' || estado === 'voo') return 'bater';
  if (estado === 'planando' || estado === 'pousando') return 'planar';
  return null;
}

/** Vento do som (0 a 1) pela velocidade do voo: nada até 4 m/s, cheio a 10 m/s. */
export function ventoDoVoo(velocidade: number, voando: boolean): number {
  if (!voando) return 0;
  return clamp((velocidade - 4) / 6, 0, 1) * 0.8;
}

/**
 * Alcance do corpo a corpo de um selvagem: no chão sempre acerta; voando, só acerta quem está
 * a até `alcanceSelvagemAr` metros do chão (voar não dá imunidade).
 */
export function alcancaCorpoACorpo(estado: EstadoVoo, altura: number): boolean {
  if (!estaVoando(estado)) return true;
  return altura <= FLIGHT.alcanceSelvagemAr;
}

/** Quem pode voar pelo corpo: base que voa, asas nas costas e o ramo "voo" desbloqueado. */
export function corpoPodeVoar(base: BaseId, costas: PartId, ramos: readonly string[]): boolean {
  return BASES[base].mods.flight && (costas === 'asas' || costas === 'asasVazio') && ramos.includes('voo');
}

export interface ContextoVoo {
  /** Luta de chefe em andamento. */
  luta: boolean;
  /** Dentro da Fenda. */
  fenda: boolean;
  /** Dentro do ringue de duelo. */
  ringue: boolean;
  /** Caído no co-op ou desmaiado. */
  caido: boolean;
  /** Dentro da água. */
  naAgua: boolean;
}

/** Motivo de o voo estar bloqueado agora, para mostrar ao jogador; `null` quer dizer que pode voar. */
export function bloqueioDoVoo(c: ContextoVoo): string | null {
  if (c.caido) return tr('sistemas.flight.bloqueioDoVoo.caido_nao_voa');
  if (c.luta) return tr('sistemas.flight.bloqueioDoVoo.sem_voo_luta_chefe');
  if (c.fenda) return tr('sistemas.flight.bloqueioDoVoo.sem_voo_fenda');
  if (c.ringue) return tr('sistemas.flight.bloqueioDoVoo.sem_voo_ringue_duelo');
  if (c.naAgua) return tr('sistemas.flight.bloqueioDoVoo.sem_voo_dentro_agua');
  return null;
}

/** Poder de combate de um build: ataque médio (corpo e magia) vezes a vida. Fórmula de comparação, não a do combate. */
export function poderDeCombate(stats: Stats, level: number, fracaoNoAr: number): number {
  const corpo = meleePower(stats, level) * (1 + critChance(stats) * 0.5) * (1 - fracaoNoAr * (1 - FLIGHT.danoCorpoArAr));
  const magia = spellPower(stats, level) * (1 - fracaoNoAr * (1 - 1 / FLIGHT.custoMagiaNoAr));
  return ((corpo + magia) / 2) * maxHpFor(stats, level);
}

/**
 * Pode voar agora? Junta o corpo (`corpoPodeVoar`) e a situação (`bloqueioDoVoo`). O `motivo` é o
 * texto curto para o aviso; fica `null` quando o corpo não tem asas (não há o que explicar a quem
 * nunca voou). Com asas mas sem o ramo, o aviso ensina o caminho.
 */
export function podeVoarAgora(base: BaseId, costas: PartId, ramos: readonly string[], c: ContextoVoo): { pode: boolean; motivo: string | null } {
  const temAsas = costas === 'asas' || costas === 'asasVazio';
  if (!temAsas) return { pode: false, motivo: null };
  if (!BASES[base].mods.flight) return { pode: false, motivo: tr('sistemas.flight.podeVoarAgora.este_corpo_pesado_demais') };
  if (!ramos.includes('voo')) return { pode: false, motivo: tr('sistemas.flight.podeVoarAgora.desbloqueie_ramo_voo_voar') };
  const bloqueio = bloqueioDoVoo(c);
  return { pode: bloqueio === null, motivo: bloqueio };
}

/** Multiplicador do dano corpo a corpo de quem está nesse estado: 0,75 voando, 1 no chão ou num pulo. */
export const danoCorpoNoAr = (estado: EstadoVoo): number => (estaVoando(estado) ? FLIGHT.danoCorpoArAr : 1);

/** Multiplicador do custo de uma magia ou projétil: 1,25 voando. */
export const custoMagiaNoAr = (estado: EstadoVoo): number => (estaVoando(estado) ? FLIGHT.custoMagiaNoAr : 1);

/**
 * O golpe corpo a corpo do jogador que voa só alcança alvo no chão se ele estiver a até 3 m de altura
 * (a mesma regra do selvagem, nos dois sentidos): ninguém bate de cima sem poder ser batido.
 */
export const jogadorAlcancaAlvo = (estado: EstadoVoo, altura: number): boolean => alcancaCorpoACorpo(estado, altura);
