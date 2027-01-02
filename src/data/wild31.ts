/**
 * Selvagens dos biomas novos (fase 31): dois no Brejo das Brumas e dois no Planalto dos Ventos.
 * Aqui ficam só os dados (espécie, base, elemento, cor, corpo e rosto). O modelo é do agente ARTE,
 * que lê o campo `rosto` com o mesmo vocabulário do genoma de rosto (`docs/planos/rostos.md`).
 * Cada um tem rosto próprio: o teste confere que nenhum par se parece.
 */
import type { RegiaoId } from '../world/regioes';
import type { WildSpeciesDef } from './wild';

import { L, ativarTextos } from '../i18n';
export type WildId31 = 'lodoso' | 'brumeiro' | 'ventania' | 'rochedo';
export const WILD31_IDS: readonly WildId31[] = ['lodoso', 'brumeiro', 'ventania', 'rochedo'];

/** Rosto fixo da espécie, no vocabulário do genoma de rosto do agente ARTE. */
export interface RostoFixo {
  olhos: 1 | 2 | 3 | 4;
  formaOlho: 'redondo' | 'arregalado' | 'amendoa' | 'sonolento' | 'felino' | 'gota';
  /** Olhos no alto da cabeça (de sapo) ou na frente (de coruja). */
  posicaoOlho: 'alto' | 'frente' | 'lado';
  pupila: 'redonda' | 'fenda' | 'horizontal' | 'estrela';
  esclera: 'clara' | 'creme' | 'escura';
  sobrancelha: 'nenhuma' | 'fina' | 'grossa' | 'tufo' | 'angular' | 'pontos';
  nariz: 'nenhum' | 'botao' | 'chato' | 'tromba' | 'focinho' | 'bico' | 'narinas';
  boca: 'sorriso' | 'reta' | 'gato' | 'larga' | 'pequena' | 'torta';
  dentes: 'nenhum' | 'dentinhos' | 'presas' | 'caninos' | 'dentucos' | 'serrilha' | 'presasBaixo';
  marcas: 'nenhuma' | 'bochechas' | 'sardas' | 'mascara' | 'listras' | 'lagrimas' | 'losango' | 'pintas' | 'rachaduras';
  /** Cor das marcas (sRGB). */
  corMarca: number;
}

export interface WildDef31 extends Omit<WildSpeciesDef, 'id' | 'biome'> {
  id: WildId31;
  bioma: RegiaoId;
  rosto: RostoFixo;
  /** Uma linha para o bestiário. */
  nota: string;
}

export const WILD31: Record<WildId31, WildDef31> = {
  lodoso: {
    id: 'lodoso',
    name: L('mundo.wild31.lodoso.name'),
    bioma: 'pantano',
    element: 'agua',
    temperament: 'passivo',
    hp: 40,
    attack: 8,
    defense: 7,
    speed: 2.8,
    aggroRadius: 0,
    size: 0.9,
    xp: 18,
    brilhos: [4, 8],
    drops: [
      { id: 'musgoBrejo', chance: 0.6, min: 1, max: 2 },
      { id: 'erva', chance: 0.35, min: 1, max: 1 },
      { id: 'couro', chance: 0.2, min: 1, max: 1 },
    ],
    body: {
      base: 'lesma',
      stage: 2,
      parts: { cabeca: 'redonda', chifres: 'antenas', orelhas: 'barbatana', bracos: 'semBraco', costas: 'lisa', cauda: 'curta' },
    },
    look: {
      body: 0x5f7a3a,
      belly: 0xd8c59a,
      accent: 0x3e5a2a,
      core: 0x9fe07a,
      horns: 'antenas',
      ears: 'barbatana',
      earScale: 0.7,
      tailScale: 0.6,
      bodyScale: [1.2, 0.75, 1.25],
    },
    rosto: {
      olhos: 2,
      formaOlho: 'arregalado',
      posicaoOlho: 'alto',
      pupila: 'horizontal',
      esclera: 'creme',
      sobrancelha: 'nenhuma',
      nariz: 'narinas',
      boca: 'larga',
      dentes: 'nenhum',
      marcas: 'pintas',
      corMarca: 0xc9b27a,
    },
    nota: L('mundo.wild31.lodoso.nota'),
  },
  brumeiro: {
    id: 'brumeiro',
    name: L('mundo.wild31.brumeiro.name'),
    bioma: 'pantano',
    element: 'sombra',
    temperament: 'agressivo',
    hp: 38,
    attack: 11,
    defense: 5,
    speed: 4.6,
    aggroRadius: 13,
    size: 0.85,
    xp: 22,
    brilhos: [5, 10],
    drops: [
      { id: 'escama', chance: 0.5, min: 1, max: 2 },
      { id: 'musgoBrejo', chance: 0.3, min: 1, max: 1 },
    ],
    body: {
      base: 'cauda',
      stage: 3,
      parts: { cabeca: 'mandibula', chifres: 'crista', orelhas: 'barbatana', bracos: 'semBraco', costas: 'nadadeira', cauda: 'ferrao' },
    },
    look: {
      body: 0x5a6478,
      belly: 0xb9a6d6,
      accent: 0x2e2a40,
      core: 0xc39bff,
      horns: 'crista',
      ears: 'barbatana',
      earScale: 0.9,
      tailScale: 1.3,
      bodyScale: [0.85, 0.9, 1.3],
    },
    rosto: {
      olhos: 4,
      formaOlho: 'felino',
      posicaoOlho: 'frente',
      pupila: 'fenda',
      esclera: 'escura',
      sobrancelha: 'angular',
      nariz: 'nenhum',
      boca: 'reta',
      dentes: 'presas',
      marcas: 'mascara',
      corMarca: 0x2a2438,
    },
    nota: L('mundo.wild31.brumeiro.nota'),
  },
  ventania: {
    id: 'ventania',
    name: L('mundo.wild31.ventania.name'),
    bioma: 'planalto',
    element: 'vento',
    temperament: 'agressivo',
    hp: 30,
    attack: 10,
    defense: 4,
    speed: 5.4,
    aggroRadius: 15,
    size: 0.8,
    xp: 20,
    brilhos: [4, 9],
    drops: [
      { id: 'pedraVento', chance: 0.45, min: 1, max: 1 },
      { id: 'fibra', chance: 0.5, min: 1, max: 2 },
    ],
    body: { base: 'nuvem', stage: 2, parts: { cabeca: 'bico', chifres: 'crista', orelhas: 'asinha', bracos: 'semBraco', costas: 'asas', cauda: 'leque' } },
    look: {
      body: 0xe8d9a8,
      belly: 0xffffff,
      accent: 0x6fb2e8,
      core: 0xbfe9ff,
      horns: 'crista',
      ears: 'asa',
      earScale: 1.1,
      tailScale: 1.1,
      bodyScale: [1, 1, 0.95],
    },
    rosto: {
      olhos: 2,
      formaOlho: 'redondo',
      posicaoOlho: 'frente',
      pupila: 'redonda',
      esclera: 'clara',
      sobrancelha: 'tufo',
      nariz: 'bico',
      boca: 'pequena',
      dentes: 'nenhum',
      marcas: 'lagrimas',
      corMarca: 0x4a7fb8,
    },
    nota: L('mundo.wild31.ventania.nota'),
  },
  rochedo: {
    id: 'rochedo',
    name: L('mundo.wild31.rochedo.name'),
    bioma: 'planalto',
    element: 'terra',
    temperament: 'passivo',
    hp: 52,
    attack: 9,
    defense: 10,
    speed: 2.6,
    aggroRadius: 0,
    size: 1.05,
    xp: 24,
    brilhos: [5, 10],
    drops: [
      { id: 'pedraVento', chance: 0.55, min: 1, max: 2 },
      { id: 'pedraFerro', chance: 0.4, min: 1, max: 2 },
    ],
    body: {
      base: 'bipede',
      stage: 3,
      parts: { cabeca: 'elmo', chifres: 'semChifre', orelhas: 'orelha', bracos: 'punhos', costas: 'carapaca', cauda: 'clava' },
    },
    look: {
      body: 0xb08a5a,
      belly: 0xd8c27a,
      accent: 0x5d7a3a,
      core: 0xffd27a,
      horns: 'nenhum',
      ears: 'orelha',
      earScale: 0.6,
      tailScale: 0.9,
      bodyScale: [1.2, 1.05, 1.1],
    },
    rosto: {
      olhos: 2,
      formaOlho: 'sonolento',
      posicaoOlho: 'frente',
      pupila: 'redonda',
      esclera: 'creme',
      sobrancelha: 'grossa',
      nariz: 'chato',
      boca: 'reta',
      dentes: 'dentucos',
      marcas: 'rachaduras',
      corMarca: 0x6b5232,
    },
    nota: L('mundo.wild31.rochedo.nota'),
  },
};

/** Espécies novas de um bioma novo. */
export const selvagensDaRegiao = (r: RegiaoId): WildDef31[] => WILD31_IDS.map((id) => WILD31[id]).filter((w) => w.bioma === r);

/** Quantos campos de rosto diferem entre dois rostos (a cor da marca não conta). */
export function diferencaDeRosto(a: RostoFixo, b: RostoFixo): number {
  const campos: Array<keyof RostoFixo> = ['olhos', 'formaOlho', 'posicaoOlho', 'pupila', 'esclera', 'sobrancelha', 'nariz', 'boca', 'dentes', 'marcas'];
  return campos.filter((k) => a[k] !== b[k]).length;
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(WILD31_IDS, WILD31);
