import type { PartSlot } from './body';

/**
 * Editor de aparência (fase 36): cor por zona do corpo, padrão na pele e acessórios ganhos em conquistas.
 * Só muda a aparência, nunca a força. O rosto continua vindo do genoma do monstro.
 */

/** Zonas que o jogador pinta: as 4 cores da paleta e as 6 partes do corpo. */
export type ZonaCor = 'corpo' | 'barriga' | 'detalhe' | 'nucleo' | PartSlot;
export const ZONAS_COR: readonly ZonaCor[] = ['corpo', 'barriga', 'detalhe', 'nucleo', 'cabeca', 'chifres', 'orelhas', 'bracos', 'costas', 'cauda'];
export const ZONA_LABEL: Record<ZonaCor, string> = {
  corpo: 'Corpo',
  barriga: 'Barriga',
  detalhe: 'Detalhes',
  nucleo: 'Núcleo',
  cabeca: 'Cabeça',
  chifres: 'Chifres',
  orelhas: 'Orelhas',
  bracos: 'Braços',
  costas: 'Costas',
  cauda: 'Cauda',
};

/** As cores que o editor oferece (sRGB). Uma lista fixa deixa todo save válido e legível. */
export const AMOSTRAS: readonly number[] = [
  0xf4efe2, 0xd9cfb8, 0x8a8f9c, 0x3b3f4a, 0x1f2230, 0xc8452c, 0xff8a6b, 0xffb15e, 0xffd34d, 0xf6e3a6, 0xb9e27a, 0x6fae4c, 0x2f5e2a, 0x5ac8a8, 0x7fd8c4,
  0x8fd3ff, 0x6fb2e8, 0x3a5fd9, 0x2c2f4a, 0x9a6cff, 0xb48cff, 0xff7bb5, 0x8a5a1c, 0x5d3a24,
];

export type PadraoId = 'liso' | 'listras' | 'pintas' | 'manchas' | 'escamas' | 'aneis' | 'degrade';
export interface PadraoDef {
  id: PadraoId;
  nome: string;
  /** Conquista que libera (sem = liberado desde o começo). */
  fonte?: string;
  descricao: string;
}
export const PADROES: Record<PadraoId, PadraoDef> = {
  liso: { id: 'liso', nome: 'Liso', descricao: 'Uma cor só, do jeito que nasceu.' },
  listras: { id: 'listras', nome: 'Listras', descricao: 'Faixas pelo corpo, do dorso para a barriga.' },
  pintas: { id: 'pintas', nome: 'Pintas', descricao: 'Bolinhas espalhadas, maiores nas costas.' },
  manchas: { id: 'manchas', nome: 'Manchas', descricao: 'Manchas grandes e irregulares.' },
  escamas: { id: 'escamas', nome: 'Escamas', fonte: 'mutante', descricao: 'Um desenho de escamas miúdas.' },
  aneis: { id: 'aneis', nome: 'Anéis', fonte: 'ato4', descricao: 'Anéis na cauda e nos braços.' },
  degrade: { id: 'degrade', nome: 'Degradê', fonte: 'finais2', descricao: 'A cor do padrão vai surgindo do dorso até a ponta da cauda.' },
};
export const PADRAO_IDS = Object.keys(PADROES) as PadraoId[];

export type EncaixeId = 'cabeca' | 'rosto' | 'pescoco' | 'costas' | 'cauda';
export const ENCAIXES: readonly EncaixeId[] = ['cabeca', 'rosto', 'pescoco', 'costas', 'cauda'];
export const ENCAIXE_LABEL: Record<EncaixeId, string> = { cabeca: 'Cabeça', rosto: 'Rosto', pescoco: 'Pescoço', costas: 'Costas', cauda: 'Cauda' };

export type AcessorioId =
  | 'coroaFolhas'
  | 'chapeuExplorador'
  | 'tiaraEstrelas'
  | 'gorroLa'
  | 'oculosSol'
  | 'monoculo'
  | 'mascaraFesta'
  | 'cachecol'
  | 'laco'
  | 'medalha'
  | 'sinoFesta'
  | 'colarCristal'
  | 'capaHeroi'
  | 'mochila'
  | 'asasPapel'
  | 'capaEco'
  | 'fitaCauda'
  | 'lanternaCauda'
  | 'anelVazio';

export interface AcessorioDef {
  id: AcessorioId;
  nome: string;
  icone: string;
  encaixe: EncaixeId;
  /** A conquista que dá o acessório. */
  fonte: string;
  /** Cor principal (o desenho usa como base). */
  cor: number;
}

const a = (id: AcessorioId, nome: string, icone: string, encaixe: EncaixeId, fonte: string, cor: number): AcessorioDef => ({ id, nome, icone, encaixe, fonte, cor });

export const ACESSORIOS: Record<AcessorioId, AcessorioDef> = {
  coroaFolhas: a('coroaFolhas', 'Coroa de folhas', '🌿', 'cabeca', 'naturalista', 0x6fae4c),
  chapeuExplorador: a('chapeuExplorador', 'Chapéu de explorador', '🤠', 'cabeca', 'cartografo', 0x8a5a1c),
  tiaraEstrelas: a('tiaraEstrelas', 'Tiara de estrelas', '✨', 'cabeca', 'fendas10', 0xffd34d),
  gorroLa: a('gorroLa', 'Gorro de lã', '🧶', 'cabeca', 'confidente', 0xc8452c),
  oculosSol: a('oculosSol', 'Óculos de sol', '🕶️', 'rosto', 'hipertermia', 0x1f2230),
  monoculo: a('monoculo', 'Monóculo', '🧐', 'rosto', 'bestiarioCompleto', 0xf6d36b),
  mascaraFesta: a('mascaraFesta', 'Máscara de festa', '🎭', 'rosto', 'festa', 0xff6b8a),
  cachecol: a('cachecol', 'Cachecol', '🧣', 'pescoco', 'hipotermia', 0x3a5fd9),
  laco: a('laco', 'Laço de fita', '🎀', 'pescoco', 'cartao', 0xff7bb5),
  medalha: a('medalha', 'Medalha de ouro', '🥇', 'pescoco', 'podio', 0xffd34d),
  sinoFesta: a('sinoFesta', 'Sininho de festa', '🔔', 'pescoco', 'festaFrame', 0xf6e3a6),
  colarCristal: a('colarCristal', 'Colar de cristal', '💠', 'pescoco', 'ato2', 0x8fd3ff),
  capaHeroi: a('capaHeroi', 'Capa das três aldeias', '🦸', 'costas', 'herois', 0xc8452c),
  mochila: a('mochila', 'Mochila de viagem', '🎒', 'costas', 'aldeias', 0x8a5a1c),
  asasPapel: a('asasPapel', 'Asas de papel', '🪁', 'costas', 'semFim20', 0xf4efe2),
  capaEco: a('capaEco', 'Manto do Eco', '🌫️', 'costas', 'ato5', 0x2c2f4a),
  fitaCauda: a('fitaCauda', 'Fita na cauda', '🎗️', 'cauda', 'emote1', 0xffb15e),
  lanternaCauda: a('lanternaCauda', 'Lanterninha', '🏮', 'cauda', 'cozinheiro', 0xff8a6b),
  anelVazio: a('anelVazio', 'Anel do Vazio', '💍', 'cauda', 'vazio', 0x9a6cff),
};
export const ACESSORIO_IDS = Object.keys(ACESSORIOS) as AcessorioId[];
export const isAcessorioId = (v: unknown): v is AcessorioId => typeof v === 'string' && v in ACESSORIOS;
export const isPadraoId = (v: unknown): v is PadraoId => typeof v === 'string' && v in PADROES;
export const isZonaCor = (v: unknown): v is ZonaCor => typeof v === 'string' && (ZONAS_COR as readonly string[]).includes(v);

/** Intensidade do padrão: de 0,2 a 1, em passos de 0,1. */
export const INTENSIDADE_MIN = 0.2;
export const INTENSIDADE_MAX = 1;
