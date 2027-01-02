import type { PartSlot } from './body';

import { L, ativarTextos } from '../i18n';
/**
 * Editor de aparência (fase 36): cor por zona do corpo, padrão na pele e acessórios ganhos em conquistas.
 * Só muda a aparência, nunca a força. O rosto continua vindo do genoma do monstro.
 */

/** Zonas que o jogador pinta: as 4 cores da paleta e as 6 partes do corpo. */
export type ZonaCor = 'corpo' | 'barriga' | 'detalhe' | 'nucleo' | PartSlot;
export const ZONAS_COR: readonly ZonaCor[] = ['corpo', 'barriga', 'detalhe', 'nucleo', 'cabeca', 'chifres', 'orelhas', 'bracos', 'costas', 'cauda'];
export const ZONA_LABEL: Record<ZonaCor, string> = {
  corpo: L('criaturas.aparencia.zonaLabel.corpo'),
  barriga: L('criaturas.aparencia.zonaLabel.barriga'),
  detalhe: L('criaturas.aparencia.zonaLabel.detalhe'),
  nucleo: L('criaturas.aparencia.zonaLabel.nucleo'),
  cabeca: L('criaturas.aparencia.zonaLabel.cabeca'),
  chifres: L('criaturas.aparencia.zonaLabel.chifres'),
  orelhas: L('criaturas.aparencia.zonaLabel.orelhas'),
  bracos: L('criaturas.aparencia.zonaLabel.bracos'),
  costas: L('criaturas.aparencia.zonaLabel.costas'),
  cauda: L('criaturas.aparencia.zonaLabel.cauda'),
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
  liso: { id: 'liso', nome: L('criaturas.aparencia.padroes.liso.nome'), descricao: L('criaturas.aparencia.padroes.liso.descricao') },
  listras: { id: 'listras', nome: L('criaturas.aparencia.padroes.listras.nome'), descricao: L('criaturas.aparencia.padroes.listras.descricao') },
  pintas: { id: 'pintas', nome: L('criaturas.aparencia.padroes.pintas.nome'), descricao: L('criaturas.aparencia.padroes.pintas.descricao') },
  manchas: { id: 'manchas', nome: L('criaturas.aparencia.padroes.manchas.nome'), descricao: L('criaturas.aparencia.padroes.manchas.descricao') },
  escamas: {
    id: 'escamas',
    nome: L('criaturas.aparencia.padroes.escamas.nome'),
    fonte: 'mutante',
    descricao: L('criaturas.aparencia.padroes.escamas.descricao'),
  },
  aneis: { id: 'aneis', nome: L('criaturas.aparencia.padroes.aneis.nome'), fonte: 'ato4', descricao: L('criaturas.aparencia.padroes.aneis.descricao') },
  degrade: {
    id: 'degrade',
    nome: L('criaturas.aparencia.padroes.degrade.nome'),
    fonte: 'finais2',
    descricao: L('criaturas.aparencia.padroes.degrade.descricao'),
  },
};
export const PADRAO_IDS = Object.keys(PADROES) as PadraoId[];

export type EncaixeId = 'cabeca' | 'rosto' | 'pescoco' | 'costas' | 'cauda';
export const ENCAIXES: readonly EncaixeId[] = ['cabeca', 'rosto', 'pescoco', 'costas', 'cauda'];
export const ENCAIXE_LABEL: Record<EncaixeId, string> = {
  cabeca: L('criaturas.aparencia.encaixeLabel.cabeca'),
  rosto: L('criaturas.aparencia.encaixeLabel.rosto'),
  pescoco: L('criaturas.aparencia.encaixeLabel.pescoco'),
  costas: L('criaturas.aparencia.encaixeLabel.costas'),
  cauda: L('criaturas.aparencia.encaixeLabel.cauda'),
};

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

const a = (id: AcessorioId, nome: string, icone: string, encaixe: EncaixeId, fonte: string, cor: number): AcessorioDef => ({
  id,
  nome,
  icone,
  encaixe,
  fonte,
  cor,
});

export const ACESSORIOS: Record<AcessorioId, AcessorioDef> = {
  coroaFolhas: a('coroaFolhas', L('criaturas.aparencia.acessorios.coroaFolhas.nome'), '🌿', 'cabeca', 'naturalista', 0x6fae4c),
  chapeuExplorador: a('chapeuExplorador', L('criaturas.aparencia.acessorios.chapeuExplorador.nome'), '🤠', 'cabeca', 'cartografo', 0x8a5a1c),
  tiaraEstrelas: a('tiaraEstrelas', L('criaturas.aparencia.acessorios.tiaraEstrelas.nome'), '✨', 'cabeca', 'fendas10', 0xffd34d),
  gorroLa: a('gorroLa', L('criaturas.aparencia.acessorios.gorroLa.nome'), '🧶', 'cabeca', 'confidente', 0xc8452c),
  oculosSol: a('oculosSol', L('criaturas.aparencia.acessorios.oculosSol.nome'), '🕶️', 'rosto', 'hipertermia', 0x1f2230),
  monoculo: a('monoculo', L('criaturas.aparencia.acessorios.monoculo.nome'), '🧐', 'rosto', 'bestiarioCompleto', 0xf6d36b),
  mascaraFesta: a('mascaraFesta', L('criaturas.aparencia.acessorios.mascaraFesta.nome'), '🎭', 'rosto', 'festa', 0xff6b8a),
  cachecol: a('cachecol', L('criaturas.aparencia.acessorios.cachecol.nome'), '🧣', 'pescoco', 'hipotermia', 0x3a5fd9),
  laco: a('laco', L('criaturas.aparencia.acessorios.laco.nome'), '🎀', 'pescoco', 'cartao', 0xff7bb5),
  medalha: a('medalha', L('criaturas.aparencia.acessorios.medalha.nome'), '🥇', 'pescoco', 'podio', 0xffd34d),
  sinoFesta: a('sinoFesta', L('criaturas.aparencia.acessorios.sinoFesta.nome'), '🔔', 'pescoco', 'festaFrame', 0xf6e3a6),
  colarCristal: a('colarCristal', L('criaturas.aparencia.acessorios.colarCristal.nome'), '💠', 'pescoco', 'ato2', 0x8fd3ff),
  capaHeroi: a('capaHeroi', L('criaturas.aparencia.acessorios.capaHeroi.nome'), '🦸', 'costas', 'herois', 0xc8452c),
  mochila: a('mochila', L('criaturas.aparencia.acessorios.mochila.nome'), '🎒', 'costas', 'aldeias', 0x8a5a1c),
  asasPapel: a('asasPapel', L('criaturas.aparencia.acessorios.asasPapel.nome'), '🪁', 'costas', 'semFim20', 0xf4efe2),
  capaEco: a('capaEco', L('criaturas.aparencia.acessorios.capaEco.nome'), '🌫️', 'costas', 'ato5', 0x2c2f4a),
  fitaCauda: a('fitaCauda', L('criaturas.aparencia.acessorios.fitaCauda.nome'), '🎗️', 'cauda', 'emote1', 0xffb15e),
  lanternaCauda: a('lanternaCauda', L('criaturas.aparencia.acessorios.lanternaCauda.nome'), '🏮', 'cauda', 'cozinheiro', 0xff8a6b),
  anelVazio: a('anelVazio', L('criaturas.aparencia.acessorios.anelVazio.nome'), '💍', 'cauda', 'vazio', 0x9a6cff),
};
export const ACESSORIO_IDS = Object.keys(ACESSORIOS) as AcessorioId[];
export const isAcessorioId = (v: unknown): v is AcessorioId => typeof v === 'string' && v in ACESSORIOS;
export const isPadraoId = (v: unknown): v is PadraoId => typeof v === 'string' && v in PADROES;
export const isZonaCor = (v: unknown): v is ZonaCor => typeof v === 'string' && (ZONAS_COR as readonly string[]).includes(v);

/** Intensidade do padrão: de 0,2 a 1, em passos de 0,1. */
export const INTENSIDADE_MIN = 0.2;
export const INTENSIDADE_MAX = 1;

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(ZONAS_COR, ZONA_LABEL, AMOSTRAS, PADROES, PADRAO_IDS, ENCAIXES, ENCAIXE_LABEL, ACESSORIOS, ACESSORIO_IDS, INTENSIDADE_MIN, INTENSIDADE_MAX);
