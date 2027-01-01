import type { ItemId } from './items';
import type { ReceitaId } from './receitas';
import type { WildSpeciesId } from './wild';

/**
 * Fim de jogo (fase 38): regras especiais do desafio da semana, números da corrida de chefes e da
 * Fenda sem fim, e as recompensas do bestiário.
 */

export type RegraEspecialId = 'semCura' | 'soMagia' | 'vidaDividida' | 'relogioCurto' | 'eliteSempre' | 'velozes' | 'energiaEscassa' | 'golpeExtra';

export interface RegraEspecialDef {
  id: RegraEspecialId;
  nome: string;
  icone: string;
  texto: string;
  /** Multiplicadores que o jogo aplica durante o desafio (1 = sem mudança). */
  cura: number;
  danoCorpo: number;
  danoMagia: number;
  vidaMax: number;
  tempo: number;
  energia: number;
  velocidadeSelvagem: number;
  /** Elites a mais por onda. */
  elites: number;
  /** Selvagens a mais por onda. */
  selvagens: number;
}

const regra = (d: Partial<RegraEspecialDef> & Pick<RegraEspecialDef, 'id' | 'nome' | 'icone' | 'texto'>): RegraEspecialDef => ({
  cura: 1,
  danoCorpo: 1,
  danoMagia: 1,
  vidaMax: 1,
  tempo: 1,
  energia: 1,
  velocidadeSelvagem: 1,
  elites: 0,
  selvagens: 0,
  ...d,
});

export const REGRAS_ESPECIAIS: Record<RegraEspecialId, RegraEspecialDef> = {
  semCura: regra({ id: 'semCura', nome: 'Sem cura', icone: '🚫', texto: 'Ervas, comidas e magias não curam.', cura: 0 }),
  soMagia: regra({ id: 'soMagia', nome: 'Só magia', icone: '🔮', texto: 'Golpes de corpo quase não ferem; magias ferem mais.', danoCorpo: 0.25, danoMagia: 1.4 }),
  vidaDividida: regra({ id: 'vidaDividida', nome: 'Vida dividida', icone: '💔', texto: 'Você começa com metade da vida máxima.', vidaMax: 0.5 }),
  relogioCurto: regra({ id: 'relogioCurto', nome: 'Relógio curto', icone: '⏳', texto: 'Um terço a menos de tempo.', tempo: 0.67 }),
  eliteSempre: regra({ id: 'eliteSempre', nome: 'Elite sempre', icone: '💎', texto: 'Dois elites a mais em cada onda.', elites: 2 }),
  velozes: regra({ id: 'velozes', nome: 'Selvagens velozes', icone: '💨', texto: 'Os selvagens correm 30% mais.', velocidadeSelvagem: 1.3 }),
  energiaEscassa: regra({ id: 'energiaEscassa', nome: 'Energia escassa', icone: '🪫', texto: 'A energia volta na metade da velocidade.', energia: 0.5 }),
  golpeExtra: regra({ id: 'golpeExtra', nome: 'Um a mais', icone: '➕', texto: 'Um selvagem a mais em cada onda.', selvagens: 1 }),
};
export const REGRA_IDS = Object.keys(REGRAS_ESPECIAIS) as RegraEspecialId[];

export const DESAFIO = {
  /** Nível dos selvagens, igual para todos. */
  nivel: 22,
  ondas: 5,
  /** Pontuação. */
  porOnda: 1000,
  porSegundo: 5,
  semDesmaio: 300,
  porVidaPerdida: 2,
  /** Limite de selvagens por onda e de tempo (igual à Fenda). */
  maxPorOnda: 8,
  maxSegundos: 300,
} as const;

/**
 * As espécies que o desafio da semana sorteia. Lista fixa de propósito: uma espécie nova no jogo não muda os
 * desafios já gerados. Para incluir espécies novas, acrescente no fim (muda os desafios dali para a frente).
 */
export const ESPECIES_DESAFIO: readonly WildSpeciesId[] = ['rasteiro', 'geadinho', 'escaldante'];

export const CORRIDA = {
  nivelBase: 24,
  nivelPorChefe: 2,
  /** Parte da vida máxima que volta entre um chefe e outro. */
  curaEntreChefes: 0.25,
} as const;

export const SEM_FIM = {
  /** A cada tantos andares entra mais um modificador. */
  andaresPorModificador: 5,
  maxPorOnda: 8,
  maxSegundos: 240,
  /** Liberada depois deste recorde da Fenda normal. */
  liberaNaFenda: 10,
} as const;

export const PLACAR_MAX = 10;

// ---------- Bestiário completo ----------

/** Os três marcos de cada criatura. Selvagem: visto (0), 10 e 25 derrotados. Chefe: 1, 2 e 4 vitórias. */
export const MARCOS = {
  selvagem: [0, 10, 25],
  chefe: [1, 2, 4],
} as const;
export const MARCO_LABEL = ['Visto', 'Conhecido', 'Dominado'] as const;

export interface RecompensaMarco {
  brilhos: number;
  items?: Array<[ItemId, number]>;
  receita?: ReceitaId;
}

/** A recompensa de cada marco (o índice é o marco: 0, 1 e 2). */
export const RECOMPENSA_MARCO: readonly [RecompensaMarco, RecompensaMarco, RecompensaMarco] = [
  { brilhos: 20 },
  { brilhos: 80, items: [['erva', 2]] },
  { brilhos: 200, items: [['runaMente2', 1]] },
];
/** Chefes pagam mais. */
export const RECOMPENSA_MARCO_CHEFE: readonly [RecompensaMarco, RecompensaMarco, RecompensaMarco] = [
  { brilhos: 60 },
  { brilhos: 200, items: [['pocaoCasca', 2]] },
  { brilhos: 500, items: [['runaForca3', 1]] },
];
