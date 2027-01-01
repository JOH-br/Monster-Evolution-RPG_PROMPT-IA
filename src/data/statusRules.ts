/** Estados que um golpe pode pôr num selvagem (ou num monstro). */
export type StatusId = 'queimando' | 'encharcado' | 'congelado' | 'atordoado' | 'cego' | 'envenenado';
export const STATUS_IDS: readonly StatusId[] = ['queimando', 'encharcado', 'congelado', 'atordoado', 'cego', 'envenenado'];

export interface StatusRule {
  /** Segundos que o estado dura depois do último golpe que o pôs (cada golpe renova a duração). */
  seconds: number;
  /** Quantos golpes empilham (1 = não empilha). */
  maxStacks: number;
  /** Estados que este remove quando entra. */
  cancels: StatusId[];
}

/**
 * Regras de cada estado. Como cada pilha muda o efeito:
 * - queimando e envenenado: o dano por tempo é multiplicado pelo número de pilhas;
 * - encharcado: anda mais devagar a cada pilha (SLOW_BY_STACK);
 * - cego: erra mais mordidas a cada pilha (BLIND_MISS_BY_STACK);
 * - congelado e atordoado: cada pilha extra aumenta a duração em STACK_TIME_BONUS (são controles, não dano).
 * Cancelamentos: água apaga o fogo; o gelo (congelado) tira o encharcado, como já era.
 */
export const STATUS_RULES: Record<StatusId, StatusRule> = {
  queimando: { seconds: 3, maxStacks: 3, cancels: [] },
  encharcado: { seconds: 3, maxStacks: 3, cancels: ['queimando'] },
  congelado: { seconds: 1.6, maxStacks: 3, cancels: ['encharcado'] },
  atordoado: { seconds: 1.2, maxStacks: 3, cancels: [] },
  cego: { seconds: 3, maxStacks: 3, cancels: [] },
  envenenado: { seconds: 6, maxStacks: 3, cancels: [] },
};

/** Estados de controle: a duração cresce com as pilhas, e não o dano. */
export const CONTROL_STATUS: readonly StatusId[] = ['congelado', 'atordoado'];
/** Duração extra por pilha acima da primeira (congelado e atordoado). */
export const STACK_TIME_BONUS = 0.5;
/** Velocidade do selvagem encharcado, pela quantidade de pilhas (índice = pilhas). */
export const SLOW_BY_STACK: readonly number[] = [1, 0.5, 0.35, 0.2];
/** Chance de a mordida errar com o cego, pela quantidade de pilhas (índice = pilhas). */
export const BLIND_MISS_BY_STACK: readonly number[] = [0, 0.6, 0.75, 0.9];

