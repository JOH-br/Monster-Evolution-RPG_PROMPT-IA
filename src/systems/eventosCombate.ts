/**
 * Eventos do Combate 2.0 (fase 32). As regras puras (combate2, reacoes, bando, chefes) devolvem estes eventos;
 * a cena os publica aqui, e o som (SOM, fase 29) e os efeitos (EFEITOS, fase 28) escutam. A regra nunca toca
 * som nem desenha: só avisa. Fica separado do `EventoDeCombate` da fase 28 (systems/combat) para não mudar
 * o tipo que o game.ts já usa.
 */
import type { ChefeId, GolpeChefeId } from '../data/chefes';
import type { PapelId } from '../data/papeis';
import type { ReacaoId } from '../data/reacoes';
import type { ElementId } from '../data/elements';

/** Quem: um herói (índice do jogador, 0 = P1) ou um selvagem / chefe (id do WildState). */
export type Ref = { lado: 'heroi'; id: number } | { lado: 'selvagem'; id: number };

/** Como o jogador se defende de um golpe avisado: a cor e o som do aviso saem daqui. */
export type DefesaGolpe = 'aparavel' | 'esquivavel' | 'area';

export type AcaoChefe =
  | 'fase'
  | 'escondeu'
  | 'revelou'
  | 'voou'
  | 'pousou'
  | 'cravou'
  | 'escudo'
  | 'escudoQuebrado'
  | 'espelhos'
  | 'espelhoQuebrado'
  | 'guardaQuebrada'
  | 'exposto'
  | 'marca'
  | 'furia';

export type EventoCombate2 =
  /** Um golpe do combo começou (som de balanço, clipe leve ou pesado). */
  | { tipo: 'golpe'; ator: Ref; corrente: string; nome: string; pesado: boolean; fim: boolean }
  /** O golpe ficou ativo: é o quadro em que a cena aplica o dano. */
  | { tipo: 'golpeAtivo'; ator: Ref; corrente: string }
  /** Pausa curta no impacto. */
  | { tipo: 'hitstop'; ms: number }
  | { tipo: 'aparoPerfeito'; defensor: Ref; atacante: Ref | null }
  | { tipo: 'guarda'; defensor: Ref; atacante: Ref | null }
  /** Apertou aparar e nada veio: trava curta. */
  | { tipo: 'aparoNoVazio'; defensor: Ref; travaMs: number }
  | { tipo: 'esquivaPerfeita'; defensor: Ref; atacante: Ref | null }
  /** Câmera lenta curta: a cena multiplica o dt do mundo por `fator` durante `ms` de tempo real. */
  | { tipo: 'cameraLenta'; fator: number; ms: number }
  /** O próximo golpe bate mais forte (brilho na arma, som de carga). */
  | { tipo: 'contraGolpe'; ator: Ref; mult: number; ms: number }
  | { tipo: 'posturaQuebrada'; alvo: Ref; ms: number }
  | { tipo: 'marcaElemental'; alvo: Ref; elemento: ElementId }
  | { tipo: 'reacao'; reacao: ReacaoId; alvo: Ref; x: number; z: number; raio: number }
  /** Aviso de golpe inimigo (telegrafia): a marca no chão, o brilho e o som de aviso. */
  | { tipo: 'aviso'; origem: Ref; golpe: string; ms: number; defesa: DefesaGolpe }
  | { tipo: 'papel'; ator: Ref; papel: PapelId; acao: 'disparo' | 'cura' | 'curaInterrompida' | 'proteger' | 'ordem' | 'fuga' | 'moralQuebrada' }
  | { tipo: 'chefe'; chefe: ChefeId; acao: AcaoChefe; fase?: number; golpe?: GolpeChefeId };

type Ouvinte = (e: EventoCombate2) => void;
const ouvintes = new Set<Ouvinte>();

/** Passa a receber os eventos. Devolve a função que cancela a inscrição. */
export function ouvirCombate2(fn: Ouvinte): () => void {
  ouvintes.add(fn);
  return () => {
    ouvintes.delete(fn);
  };
}

/** Publica uma lista de eventos, na ordem. */
export function emitirCombate2(evs: readonly EventoCombate2[]): void {
  for (const e of evs) for (const fn of ouvintes) fn(e);
}

export const heroi = (id: number): Ref => ({ lado: 'heroi', id });
export const selvagem = (id: number): Ref => ({ lado: 'selvagem', id });
