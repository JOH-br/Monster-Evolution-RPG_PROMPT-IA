import { clamp } from '../core/math';
import { BASES, type BaseId, type PartId } from '../data/body';
import type { Stats } from '../data/elements';
import { critChance, meleePower, spellPower } from './combat';
import { maxHpFor } from './monster';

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
  /** Segundos desde o começo da decolagem. */
  tempo: number;
}

export const vooInicial = (folego: number = FLIGHT.folegoBase): VooEstado => ({ estado: 'chao', folego, segurado: 0, tempo: 0 });

export interface VooEntrada {
  /** Encostado no chão neste quadro. */
  noChao: boolean;
  /** Botão de pulo segurado (Espaço, V, A no controle, Pular no toque). */
  segurando: boolean;
  /** O corpo e a situação deixam voar (asas, ramo, sem luta, Fenda, ringue, caído, fora da água). */
  podeVoar: boolean;
  /** Altura acima do terreno, em metros. */
  altura: number;
}

export interface VooPasso {
  voo: VooEstado;
  /** Velocidade vertical imposta pelo voo (m/s). `null` quer dizer gravidade normal. */
  vz: number | null;
}

/**
 * Um passo da máquina de voo. Estados: chao, salto (no ar sem voar), decolagem (subida garantida),
 * voo (segurando: sobe até o teto e para ali), planando (soltou ou sem fôlego: desce devagar, ou a 4 m/s
 * sem fôlego), pousando (planando perto do chão).
 * Fôlego: gasta `gasto` por segundo só nos estados de voo e recupera `recuperacao` por segundo no chão.
 * `subidaVento` (m/s, padrão 0) é o ar subindo na região: ajuda a subir, e nunca leva acima do teto.
 */
export function passoVoo(v: VooEstado, e: VooEntrada, dt: number, capacidade: number, subidaVento = 0): VooPasso {
  if (e.noChao) {
    const folego = Math.min(capacidade, v.folego + FLIGHT.recuperacao * dt);
    return { voo: { estado: 'chao', folego, segurado: 0, tempo: 0 }, vz: null };
  }

  const segurado = e.segurando ? v.segurado + dt : 0;
  if (!e.podeVoar) {
    // Sem permissão (caído, luta, Fenda, ringue, água): só cai.
    return { voo: { estado: 'salto', folego: v.folego, segurado, tempo: 0 }, vz: null };
  }

  let { estado, folego, tempo } = v;
  if (estado === 'chao') estado = 'salto';

  if (estado === 'salto') {
    if (!(e.segurando && segurado >= FLIGHT.segurarParaDecolar && folego > 0)) {
      return { voo: { estado, folego, segurado, tempo: 0 }, vz: null };
    }
    estado = 'decolagem';
    tempo = 0;
  }

  if (estaVoando(estado)) folego = Math.max(0, folego - FLIGHT.gasto * dt);

  if (folego <= 0) estado = 'planando';
  else if (estado === 'decolagem') {
    tempo += dt;
    if (tempo >= FLIGHT.decolagem) estado = e.segurando ? 'voo' : 'planando';
  } else if (!e.segurando) estado = 'planando';
  else if (estado === 'planando' || estado === 'pousando') estado = 'voo';

  if (estado === 'planando' && e.altura <= FLIGHT.alturaPouso) estado = 'pousando';

  let vz: number;
  if (folego <= 0) vz = -FLIGHT.quedaSemFolego;
  else if (estado === 'decolagem' || estado === 'voo') vz = e.altura >= FLIGHT.teto ? 0 : FLIGHT.subida;
  else vz = -FLIGHT.planagem;

  // Vento de subida (fase 31, `world/vento.ts`): soma à velocidade enquanto voa, sem passar do teto.
  if (subidaVento > 0 && estaVoando(estado) && folego > 0) {
    vz = Math.min(vz + subidaVento, Math.max(0, FLIGHT.teto - e.altura) / dt);
  }

  return { voo: { estado, folego, segurado, tempo }, vz };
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
  if (c.caido) return 'Caído não voa.';
  if (c.luta) return 'Sem voo em luta de chefe.';
  if (c.fenda) return 'Sem voo na Fenda.';
  if (c.ringue) return 'Sem voo no ringue de duelo.';
  if (c.naAgua) return 'Sem voo dentro da água.';
  return null;
}

/** Poder de combate de um build: ataque médio (corpo e magia) vezes a vida. Fórmula de comparação, não a do combate. */
export function poderDeCombate(stats: Stats, level: number, fracaoNoAr: number): number {
  const corpo = meleePower(stats, level) * (1 + critChance(stats) * 0.5) * (1 - fracaoNoAr * (1 - FLIGHT.danoCorpoArAr));
  const magia = spellPower(stats, level) * (1 - fracaoNoAr * (1 - 1 / FLIGHT.custoMagiaNoAr));
  return ((corpo + magia) / 2) * maxHpFor(stats, level);
}
