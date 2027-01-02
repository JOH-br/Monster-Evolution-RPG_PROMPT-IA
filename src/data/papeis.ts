import { L, ativarTextos } from '../i18n';
/**
 * Papéis dos selvagens num bando (fase 32, §14): atirador, curandeiro, escudeiro e líder, além do comum.
 * Cada papel muda vida, mordida e comportamento, e tem um sinal visual e sonoro para o jogador ler o grupo
 * (quem curar primeiro, quem contornar). Só dados: a IA fica em systems/bando.
 */

export type PapelId = 'comum' | 'atirador' | 'curandeiro' | 'escudeiro' | 'lider';
export const PAPEL_IDS: readonly PapelId[] = ['comum', 'atirador', 'curandeiro', 'escudeiro', 'lider'];

export interface PapelDef {
  id: PapelId;
  nome: string;
  /** Vida e mordida, em vezes as do selvagem. */
  vida: number;
  mordida: number;
  /** Sinal para a cena: ícone sobre a cabeça e acessório no corpo (o rosto da espécie continua o dela). */
  icone: string;
  acessorio: 'nenhum' | 'bolsaDePedras' | 'folhasDeCura' | 'casco' | 'penacho';
  dica: string;
}

export const PAPEIS: Record<PapelId, PapelDef> = {
  comum: { id: 'comum', nome: L('combate.papeis.comum.nome'), vida: 1, mordida: 1, icone: '', acessorio: 'nenhum', dica: L('combate.papeis.comum.dica') },
  atirador: {
    id: 'atirador',
    nome: L('combate.papeis.atirador.nome'),
    vida: 0.7,
    mordida: 0.8,
    icone: '🎯',
    acessorio: 'bolsaDePedras',
    dica: L('combate.papeis.atirador.dica'),
  },
  curandeiro: {
    id: 'curandeiro',
    nome: L('combate.papeis.curandeiro.nome'),
    vida: 0.8,
    mordida: 0.5,
    icone: '✚',
    acessorio: 'folhasDeCura',
    dica: L('combate.papeis.curandeiro.dica'),
  },
  escudeiro: {
    id: 'escudeiro',
    nome: L('combate.papeis.escudeiro.nome'),
    vida: 1.4,
    mordida: 0.9,
    icone: '🛡',
    acessorio: 'casco',
    dica: L('combate.papeis.escudeiro.dica'),
  },
  lider: {
    id: 'lider',
    nome: L('combate.papeis.lider.nome'),
    vida: 1.6,
    mordida: 1.2,
    icone: '♛',
    acessorio: 'penacho',
    dica: L('combate.papeis.lider.dica'),
  },
};

/** Números da IA de cada papel (metros, ms, frações). */
export const IA_PAPEL = {
  atirador: { perto: 5, min: 7, max: 10, recarga: 2800, aviso: 700, poder: 0.8, velocidadeTiro: 14 },
  curandeiro: { distancia: 9, limiar: 0.6, canal: 900, cura: 0.25, recarga: 5000 },
  escudeiro: { frente: 0.3, anguloFrente: Math.PI / 3, distanciaDoProtegido: 1.6 },
  lider: { raio: 8, mordida: 0.2, velocidade: 0.15, ordemCada: 6000, fuga: 0.5 },
  /** Lugares em volta do jogador para os que mordem (metros do jogador). */
  cerco: 2,
} as const;

/** Vida de cada membro num bando de `n`: o grupo todo vale um pouco mais que um selvagem sozinho. */
export const vidaEmGrupo = (n: number): number => 1 / (1 + 0.25 * Math.max(0, n - 1));

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(PAPEL_IDS, PAPEIS, IA_PAPEL);
