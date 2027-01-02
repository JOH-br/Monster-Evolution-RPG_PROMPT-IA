/**
 * Quatro chefes novos (fase 32, §14), um para cada mecânica nova do Combate 2.0:
 * - Brumagoa (pântano com névoa): some na névoa; o bote só se evita com esquiva, e a esquiva perfeita a revela;
 * - Altaneiro (planalto de vento): voa; o mergulho esquivado na hora certa o crava no chão; penas aparadas voltam;
 * - Grilhão (masmorra): guarda frontal até a postura quebrar (aparar e Quebra-guarda);
 * - Lumiara (masmorra): reflexos que só o aparo e as reações quebram, e um escudo de luz que só reação quebra.
 * Nomes, visuais e rostos originais. Ficam num registro próprio (ChefeId), fora de BOSS_IDS, até a integração.
 * Só dados: a luta fica em systems/chefes.
 */
import type { GearBaseId } from './gear';
import type { ElementId } from './elements';
import type { WildSpeciesDef, WildSpeciesId } from './wild';
import type { DefesaGolpe } from '../systems/eventosCombate';
import type { Arena31Id, MasmorraId } from './lugares31';
import type { RuneFamily } from './items';

import { L, ativarTextos } from '../i18n';
export type ChefeId = 'brumagoa' | 'altaneiro' | 'grilhao' | 'lumiara';
export const CHEFE_IDS: readonly ChefeId[] = ['brumagoa', 'altaneiro', 'grilhao', 'lumiara'];

export type GolpeChefeId =
  | 'lingua'
  | 'bote'
  | 'onda'
  | 'bolhas'
  | 'garras'
  | 'penas'
  | 'mergulho'
  | 'rajada'
  | 'corrente'
  | 'martelo'
  | 'salto'
  | 'grilhoes'
  | 'raio'
  | 'leque'
  | 'vitral';

export interface GolpeChefe {
  id: GolpeChefeId;
  nome: string;
  defesa: DefesaGolpe;
  /** Aviso antes do primeiro acerto, em ms (o assistido soma JANELAS.assistido.avisoExtra). */
  aviso: number;
  /** Dano de cada acerto, em vezes a mordida do chefe. */
  poder: number;
  /** Acertos da corrente e o intervalo entre eles (ms). Cada acerto pede a sua defesa. */
  acertos: number;
  intervalo: number;
  /** Forma da marca no chão e o tamanho (m): alvo = no jogador, círculo, linha. */
  forma: 'alvo' | 'circulo' | 'linha';
  alcance: number;
  /** Depois do golpe, o chefe fica parado este tempo (ms): a janela para bater. */
  recuperacao: number;
  /** Só no ar (Altaneiro) / só escondido na névoa (Brumagoa). */
  so?: 'ar' | 'nevoa';
  aoAparar?: { postura?: number; reflete?: number; quebraEspelho?: boolean; expoeMs?: number };
  aoEsquivaPerfeita?: { expoeMs?: number; revela?: boolean; crava?: boolean };
}

/** Mecânicas de fase. Os tempos de `assistido` substituem os normais no modo assistido. */
export interface MecanicasFase {
  nevoa?: { cada: number; dura: number; duraAssistido: number; boteCada: number };
  voo?: { cada: number; dura: number; duraAssistido: number; danoNoAr: number };
  guarda?: { passa: number; passaAssistido: number };
  espelhos?: { copias: number; copiasAssistido: number; cada: number };
  escudo?: { passa: number; cada: number; duraAssistido: number };
}

export interface FaseChefe {
  /** Começa quando a vida cai a esta fração. */
  em: number;
  nome: string;
  golpes: GolpeChefeId[];
  /** Tempo entre golpes (ms). */
  intervalo: number;
  mecanicas: MecanicasFase;
}

/** Onde o chefe mora: bioma novo (arena reservada pelo MAPA) ou a sala final de uma masmorra. */
export type LocalChefe = { tipo: 'bioma'; bioma: 'pantano' | 'planalto' } | { tipo: 'masmorra'; masmorra: MasmorraId };

/** Rosto próprio (pedido do dono: nenhum rosto igual). A malha sai de render/chefesNovos. */
export interface RostoDef {
  olhos: {
    n: number;
    forma: 'redondo' | 'fenda' | 'amendoa' | 'losango';
    /** Raio do olho em fração do raio da cabeça. */
    tamanho: number;
    /** Distância entre os olhos e altura no rosto (fração do raio da cabeça). */
    espaco: number;
    altura: number;
    pupila: 'redonda' | 'horizontal' | 'vertical' | 'nenhuma';
    cor: number;
    /** Brilho próprio (0..1). */
    brilho: number;
    /** Olhos saltados no alto da cabeça (sapo). */
    saltados?: boolean;
  };
  boca: { forma: 'larga' | 'bico' | 'grade' | 'fenda' | 'nenhuma'; largura: number; dentes: 'nenhum' | 'presas' | 'serrilha' };
  extras: Array<'barbilhoes' | 'papo' | 'sobrancelhaPesada' | 'cristaDePenas' | 'mascaraDePedra' | 'musgo' | 'veuDeLuz' | 'coroaDeEspelhos' | 'lagrimasDeLuz'>;
  pele: 'lisa' | 'escamas' | 'penas' | 'pedra' | 'vidro';
  /** Cores do rosto (hex). */
  cores: { pele: number; detalhe: number };
}

export interface ChefeDef {
  id: ChefeId;
  nome: string;
  titulo: string;
  elemento: ElementId;
  /** Nível recomendado (a simulação mede aqui) e nível para acordar. */
  nivel: number;
  minNivel: number;
  local: LocalChefe;
  /** A arena reservada pelo MAPA (fase 31). */
  arenaId: Arena31Id;
  /** Centro da arena (o de `ARENAS_31`): coordenadas do mapa num bioma, locais do espaço numa masmorra. */
  posicao: { x: number; z: number };
  arena: number;
  base: { vida: number; ataque: number; defesa: number };
  postura: number;
  /** A marca do próprio elemento volta a cada tanto (ms): é ela que abre as reações contra o chefe. */
  marcaCada: number;
  fases: FaseChefe[];
  golpes: Partial<Record<GolpeChefeId, GolpeChefe>>;
  rosto: RostoDef;
  /** Corpo para o modelo esculpido (o mesmo formato dos selvagens e dos guardiões). */
  criatura: WildSpeciesDef;
  recompensa: { skillPoints: number; essences: number; gear: GearBaseId };
  musica: number;
  intro: string;
  /** Dicas curtas que aparecem depois de uma derrota (e sempre no assistido). */
  dicas: string[];
}

/** Crescimento por nível acima do 1 (a mesma ideia do BOSS_GROWTH dos guardiões). */
export const CHEFE_CRESCE = { vida: 0.1, ataque: 0.08, defesa: 0.7 } as const;

const g = (d: GolpeChefe): GolpeChefe => d;

const criatura = (
  id: ChefeId,
  nome: string,
  element: ElementId,
  o: Omit<WildSpeciesDef, 'id' | 'name' | 'element' | 'temperament' | 'aggroRadius' | 'drops' | 'xp' | 'brilhos' | 'hp' | 'attack' | 'defense'> & {
    xp: number;
    brilhos: [number, number];
  },
): WildSpeciesDef => ({
  id: id as unknown as WildSpeciesId,
  name: nome,
  element,
  temperament: 'agressivo',
  aggroRadius: 40,
  drops: [],
  hp: 0,
  attack: 0,
  defense: 0,
  ...o,
});

export const CHEFES: Record<ChefeId, ChefeDef> = {
  brumagoa: {
    id: 'brumagoa',
    nome: L('combate.chefes.brumagoa.nome'),
    titulo: L('combate.chefes.brumagoa.titulo'),
    elemento: 'agua',
    nivel: 12,
    minNivel: 11,
    local: { tipo: 'bioma', bioma: 'pantano' },
    arenaId: 'arenaPantano',
    posicao: { x: 420, z: -142 },
    arena: 18,
    base: { vida: 1320, ataque: 19.5, defesa: 9 },
    postura: 120,
    marcaCada: 6000,
    fases: [
      {
        em: 1,
        nome: L('combate.chefes.brumagoa.fases.0.nome'),
        golpes: ['lingua', 'onda'],
        intervalo: 3400,
        mecanicas: { nevoa: { cada: 16000, dura: 6000, duraAssistido: 4000, boteCada: 2000 } },
      },
      {
        em: 0.55,
        nome: L('combate.chefes.brumagoa.fases.1.nome'),
        golpes: ['lingua', 'onda', 'bolhas'],
        intervalo: 2900,
        mecanicas: { nevoa: { cada: 12000, dura: 8000, duraAssistido: 4500, boteCada: 1800 } },
      },
    ],
    golpes: {
      lingua: g({
        id: 'lingua',
        nome: L('combate.chefes.brumagoa.golpes.lingua.nome'),
        defesa: 'aparavel',
        aviso: 650,
        poder: 1.2,
        acertos: 1,
        intervalo: 0,
        forma: 'linha',
        alcance: 7,
        recuperacao: 700,
        aoAparar: { postura: 30, expoeMs: 1200 },
      }),
      bote: g({
        id: 'bote',
        nome: L('combate.chefes.brumagoa.golpes.bote.nome'),
        defesa: 'esquivavel',
        aviso: 520,
        poder: 1.7,
        acertos: 1,
        intervalo: 0,
        forma: 'alvo',
        alcance: 3,
        recuperacao: 400,
        so: 'nevoa',
        aoEsquivaPerfeita: { revela: true, expoeMs: 2500 },
      }),
      onda: g({
        id: 'onda',
        nome: L('combate.chefes.brumagoa.golpes.onda.nome'),
        defesa: 'area',
        aviso: 1100,
        poder: 1.3,
        acertos: 1,
        intervalo: 0,
        forma: 'circulo',
        alcance: 6,
        recuperacao: 900,
      }),
      bolhas: g({
        id: 'bolhas',
        nome: L('combate.chefes.brumagoa.golpes.bolhas.nome'),
        defesa: 'area',
        aviso: 1300,
        poder: 1,
        acertos: 3,
        intervalo: 200,
        forma: 'circulo',
        alcance: 2.6,
        recuperacao: 800,
      }),
    },
    rosto: {
      olhos: { n: 2, forma: 'redondo', tamanho: 0.3, espaco: 0.7, altura: 0.62, pupila: 'horizontal', cor: 0xd8f07a, brilho: 0.35, saltados: true },
      boca: { forma: 'larga', largura: 1.5, dentes: 'nenhum' },
      extras: ['barbilhoes', 'papo'],
      pele: 'lisa',
      cores: { pele: 0x5f7a5a, detalhe: 0xc8d8a0 },
    },
    criatura: criatura('brumagoa', 'Brumagoa', 'agua', {
      biome: 'verdejante',
      speed: 4.2,
      size: 2.5,
      xp: 80,
      brilhos: [60, 90],
      body: {
        base: 'lesma',
        stage: 4,
        parts: { cabeca: 'redonda', chifres: 'semChifre', orelhas: 'barbatana', bracos: 'tentaculos', costas: 'nadadeira', cauda: 'leque' },
      },
      look: {
        body: 0x56705a,
        belly: 0xc9d6a2,
        accent: 0x2c3a2e,
        core: 0xa8f0d0,
        horns: 'nenhum',
        ears: 'barbatana',
        earScale: 0.9,
        tailScale: 1.2,
        bodyScale: [1.35, 0.85, 1.3],
      },
    }),
    recompensa: { skillPoints: 2, essences: 2, gear: 'botasCristal' },
    musica: 92,
    intro: L('combate.chefes.brumagoa.intro'),
    dicas: [L('combate.chefes.brumagoa.dicas.0'), L('combate.chefes.brumagoa.dicas.1'), L('combate.chefes.brumagoa.dicas.2')],
  },
  altaneiro: {
    id: 'altaneiro',
    nome: L('combate.chefes.altaneiro.nome'),
    titulo: L('combate.chefes.altaneiro.titulo'),
    elemento: 'vento',
    nivel: 18,
    minNivel: 17,
    local: { tipo: 'bioma', bioma: 'planalto' },
    arenaId: 'arenaPlanalto',
    posicao: { x: -400, z: 10 },
    arena: 18,
    base: { vida: 1200, ataque: 27, defesa: 10 },
    postura: 110,
    marcaCada: 6000,
    fases: [
      {
        em: 1,
        nome: L('combate.chefes.altaneiro.fases.0.nome'),
        golpes: ['garras', 'rajada'],
        intervalo: 3200,
        mecanicas: { voo: { cada: 15000, dura: 7000, duraAssistido: 4500, danoNoAr: 0.35 } },
      },
      {
        em: 0.5,
        nome: L('combate.chefes.altaneiro.fases.1.nome'),
        golpes: ['garras', 'rajada'],
        intervalo: 2700,
        mecanicas: { voo: { cada: 11000, dura: 8500, duraAssistido: 5000, danoNoAr: 0.35 } },
      },
    ],
    golpes: {
      garras: g({
        id: 'garras',
        nome: L('combate.chefes.altaneiro.golpes.garras.nome'),
        defesa: 'aparavel',
        aviso: 600,
        poder: 1.1,
        acertos: 2,
        intervalo: 350,
        forma: 'linha',
        alcance: 4,
        recuperacao: 600,
        aoAparar: { postura: 18 },
      }),
      penas: g({
        id: 'penas',
        nome: L('combate.chefes.altaneiro.golpes.penas.nome'),
        defesa: 'aparavel',
        aviso: 800,
        poder: 0.9,
        acertos: 3,
        intervalo: 250,
        forma: 'alvo',
        alcance: 2,
        recuperacao: 500,
        so: 'ar',
        aoAparar: { reflete: 0.5 },
      }),
      mergulho: g({
        id: 'mergulho',
        nome: L('combate.chefes.altaneiro.golpes.mergulho.nome'),
        defesa: 'esquivavel',
        aviso: 550,
        poder: 1.9,
        acertos: 1,
        intervalo: 0,
        forma: 'alvo',
        alcance: 3,
        recuperacao: 800,
        so: 'ar',
        aoEsquivaPerfeita: { crava: true, expoeMs: 2600 },
      }),
      rajada: g({
        id: 'rajada',
        nome: L('combate.chefes.altaneiro.golpes.rajada.nome'),
        defesa: 'area',
        aviso: 1000,
        poder: 1.1,
        acertos: 1,
        intervalo: 0,
        forma: 'circulo',
        alcance: 5.5,
        recuperacao: 800,
      }),
    },
    rosto: {
      olhos: { n: 2, forma: 'amendoa', tamanho: 0.2, espaco: 0.55, altura: 0.2, pupila: 'redonda', cor: 0xffb030, brilho: 0.15 },
      boca: { forma: 'bico', largura: 0.8, dentes: 'nenhum' },
      extras: ['sobrancelhaPesada', 'cristaDePenas'],
      pele: 'penas',
      cores: { pele: 0x8a7a66, detalhe: 0xf0e6cc },
    },
    criatura: criatura('altaneiro', 'Altaneiro', 'vento', {
      biome: 'gelido',
      speed: 5.6,
      size: 2.4,
      xp: 90,
      brilhos: [80, 110],
      body: { base: 'bipede', stage: 4, parts: { cabeca: 'bico', chifres: 'crista', orelhas: 'asinha', bracos: 'garras', costas: 'asas', cauda: 'leque' } },
      look: {
        body: 0x7d6e5c,
        belly: 0xeadfc6,
        accent: 0x3a2f26,
        core: 0xbff2e0,
        horns: 'crista',
        ears: 'asa',
        earScale: 1,
        tailScale: 1.3,
        bodyScale: [1, 1.1, 1],
      },
    }),
    recompensa: { skillPoints: 2, essences: 2, gear: 'tiaraCristal' },
    musica: 116,
    intro: L('combate.chefes.altaneiro.intro'),
    dicas: [L('combate.chefes.altaneiro.dicas.0'), L('combate.chefes.altaneiro.dicas.1'), L('combate.chefes.altaneiro.dicas.2')],
  },
  grilhao: {
    id: 'grilhao',
    nome: L('combate.chefes.grilhao.nome'),
    titulo: L('combate.chefes.grilhao.titulo'),
    elemento: 'terra',
    nivel: 10,
    minNivel: 9,
    local: { tipo: 'masmorra', masmorra: 'fornoAntigo' },
    arenaId: 'arenaForno',
    posicao: { x: 0, z: -10 },
    arena: 7,
    base: { vida: 1050, ataque: 21.5, defesa: 12 },
    postura: 100,
    marcaCada: 6000,
    fases: [
      {
        em: 1,
        nome: L('combate.chefes.grilhao.fases.0.nome'),
        golpes: ['corrente', 'martelo'],
        intervalo: 3200,
        mecanicas: { guarda: { passa: 0.15, passaAssistido: 0.7 } },
      },
      {
        em: 0.5,
        nome: L('combate.chefes.grilhao.fases.1.nome'),
        golpes: ['corrente', 'martelo', 'salto', 'grilhoes'],
        intervalo: 2600,
        mecanicas: { guarda: { passa: 0.15, passaAssistido: 0.7 } },
      },
    ],
    golpes: {
      corrente: g({
        id: 'corrente',
        nome: L('combate.chefes.grilhao.golpes.corrente.nome'),
        defesa: 'aparavel',
        aviso: 700,
        poder: 0.9,
        acertos: 3,
        intervalo: 420,
        forma: 'linha',
        alcance: 5,
        recuperacao: 700,
        aoAparar: { postura: 18 },
      }),
      martelo: g({
        id: 'martelo',
        nome: L('combate.chefes.grilhao.golpes.martelo.nome'),
        defesa: 'aparavel',
        aviso: 900,
        poder: 1.5,
        acertos: 1,
        intervalo: 0,
        forma: 'circulo',
        alcance: 3.5,
        recuperacao: 900,
        aoAparar: { postura: 30 },
      }),
      salto: g({
        id: 'salto',
        nome: L('combate.chefes.grilhao.golpes.salto.nome'),
        defesa: 'esquivavel',
        aviso: 800,
        poder: 1.8,
        acertos: 1,
        intervalo: 0,
        forma: 'alvo',
        alcance: 5,
        recuperacao: 1000,
        aoEsquivaPerfeita: { expoeMs: 2000 },
      }),
      grilhoes: g({
        id: 'grilhoes',
        nome: L('combate.chefes.grilhao.golpes.grilhoes.nome'),
        defesa: 'aparavel',
        aviso: 600,
        poder: 1,
        acertos: 1,
        intervalo: 0,
        forma: 'linha',
        alcance: 9,
        recuperacao: 500,
        aoAparar: { postura: 25 },
      }),
    },
    rosto: {
      olhos: { n: 1, forma: 'fenda', tamanho: 0.34, espaco: 0, altura: 0.25, pupila: 'nenhuma', cor: 0x9cff6a, brilho: 0.9 },
      boca: { forma: 'grade', largura: 1.1, dentes: 'nenhum' },
      extras: ['mascaraDePedra', 'musgo'],
      pele: 'pedra',
      cores: { pele: 0x6b6a5e, detalhe: 0x4f7a3a },
    },
    criatura: criatura('grilhao', 'Grilhão', 'terra', {
      biome: 'verdejante',
      speed: 3.8,
      size: 2.6,
      xp: 75,
      brilhos: [50, 75],
      body: {
        base: 'bipede',
        stage: 4,
        parts: { cabeca: 'elmo', chifres: 'semChifre', orelhas: 'orelha', bracos: 'punhos', costas: 'carapaca', cauda: 'clava' },
      },
      look: {
        body: 0x66655a,
        belly: 0xa8a38a,
        accent: 0x3d5a2e,
        core: 0x9cff6a,
        horns: 'nenhum',
        ears: 'orelha',
        earScale: 0.6,
        tailScale: 0.8,
        bodyScale: [1.3, 1.15, 1.2],
      },
    }),
    recompensa: { skillPoints: 2, essences: 2, gear: 'grevasPedra' },
    musica: 100,
    intro: L('combate.chefes.grilhao.intro'),
    dicas: [L('combate.chefes.grilhao.dicas.0'), L('combate.chefes.grilhao.dicas.1'), L('combate.chefes.grilhao.dicas.2')],
  },
  lumiara: {
    id: 'lumiara',
    nome: L('combate.chefes.lumiara.nome'),
    titulo: L('combate.chefes.lumiara.titulo'),
    elemento: 'luz',
    nivel: 20,
    minNivel: 19,
    local: { tipo: 'masmorra', masmorra: 'observatorio' },
    arenaId: 'arenaEstelar',
    posicao: { x: 0, z: -8 },
    arena: 7,
    base: { vida: 1350, ataque: 29.7, defesa: 11 },
    postura: 110,
    marcaCada: 5000,
    fases: [
      {
        em: 1,
        nome: L('combate.chefes.lumiara.fases.0.nome'),
        golpes: ['raio', 'leque'],
        intervalo: 3100,
        mecanicas: { espelhos: { copias: 3, copiasAssistido: 2, cada: 16000 } },
      },
      {
        em: 0.6,
        nome: L('combate.chefes.lumiara.fases.1.nome'),
        golpes: ['raio', 'leque', 'vitral'],
        intervalo: 2800,
        mecanicas: { escudo: { passa: 0.2, cada: 14000, duraAssistido: 7000 } },
      },
      {
        em: 0.3,
        nome: L('combate.chefes.lumiara.fases.2.nome'),
        golpes: ['raio', 'leque', 'vitral'],
        intervalo: 2500,
        mecanicas: { espelhos: { copias: 3, copiasAssistido: 2, cada: 18000 }, escudo: { passa: 0.2, cada: 16000, duraAssistido: 7000 } },
      },
    ],
    golpes: {
      raio: g({
        id: 'raio',
        nome: L('combate.chefes.lumiara.golpes.raio.nome'),
        defesa: 'aparavel',
        aviso: 750,
        poder: 1.3,
        acertos: 1,
        intervalo: 0,
        forma: 'linha',
        alcance: 14,
        recuperacao: 600,
        aoAparar: { quebraEspelho: true, reflete: 0.4 },
      }),
      leque: g({
        id: 'leque',
        nome: L('combate.chefes.lumiara.golpes.leque.nome'),
        defesa: 'esquivavel',
        aviso: 650,
        poder: 1.5,
        acertos: 1,
        intervalo: 0,
        forma: 'linha',
        alcance: 8,
        recuperacao: 600,
        aoEsquivaPerfeita: { expoeMs: 1800 },
      }),
      vitral: g({
        id: 'vitral',
        nome: L('combate.chefes.lumiara.golpes.vitral.nome'),
        defesa: 'area',
        aviso: 1200,
        poder: 1.1,
        acertos: 4,
        intervalo: 150,
        forma: 'circulo',
        alcance: 2.4,
        recuperacao: 800,
      }),
    },
    rosto: {
      olhos: { n: 4, forma: 'losango', tamanho: 0.17, espaco: 0.42, altura: 0.32, pupila: 'vertical', cor: 0xfff0a0, brilho: 0.7 },
      boca: { forma: 'fenda', largura: 0.5, dentes: 'nenhum' },
      extras: ['veuDeLuz', 'coroaDeEspelhos', 'lagrimasDeLuz'],
      pele: 'vidro',
      cores: { pele: 0xe8e2f4, detalhe: 0xffe27a },
    },
    criatura: criatura('lumiara', 'Lumiara', 'luz', {
      biome: 'gelido',
      speed: 4.8,
      size: 2.2,
      xp: 95,
      brilhos: [90, 130],
      body: {
        base: 'nuvem',
        stage: 5,
        parts: { cabeca: 'redonda', chifres: 'coroa', orelhas: 'asinha', bracos: 'tentaculos', costas: 'asas', cauda: 'leque' },
      },
      look: {
        body: 0xe4def0,
        belly: 0xfff8e6,
        accent: 0x8a7ab8,
        core: 0xffe27a,
        horns: 'coroa',
        ears: 'asa',
        earScale: 1.1,
        tailScale: 1.1,
        bodyScale: [0.95, 1.2, 0.95],
      },
    }),
    recompensa: { skillPoints: 3, essences: 3, gear: 'cetroAmbar' },
    musica: 88,
    intro: L('combate.chefes.lumiara.intro'),
    dicas: [L('combate.chefes.lumiara.dicas.0'), L('combate.chefes.lumiara.dicas.1'), L('combate.chefes.lumiara.dicas.2')],
  },
};

/** O chefe como criatura (para o modelo, as resistências e o CREATURES na integração). */
export const CRIATURAS_CHEFES: Record<ChefeId, WildSpeciesDef> = Object.fromEntries(CHEFE_IDS.map((id) => [id, CHEFES[id].criatura])) as Record<
  ChefeId,
  WildSpeciesDef
>;

export const isChefeId = (v: unknown): v is ChefeId => typeof v === 'string' && (CHEFE_IDS as readonly string[]).includes(v);

/** Vida, mordida e defesa no nível. */
export function statsDoChefe(id: ChefeId, nivel: number): { vida: number; ataque: number; defesa: number } {
  const b = CHEFES[id].base;
  const k = Math.max(0, nivel - 1);
  return {
    vida: Math.round(b.vida * (1 + k * CHEFE_CRESCE.vida)),
    ataque: b.ataque * (1 + k * CHEFE_CRESCE.ataque),
    defesa: b.defesa + k * CHEFE_CRESCE.defesa,
  };
}

/** A família da runa do baú de cada masmorra (pelo tema e pelo que a masmorra pede). */
export const RUNA_DA_MASMORRA: Record<MasmorraId, RuneFamily> = {
  grutaMusgo: 'runaForca',
  cavernaCristal: 'runaMare',
  fornoAntigo: 'runaBrasa',
  cisternaBrejo: 'runaCasca',
  fendaVentos: 'runaVento',
  observatorio: 'runaMente',
};

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(CHEFE_IDS, CHEFE_CRESCE, CHEFES, CRIATURAS_CHEFES, RUNA_DA_MASMORRA);
