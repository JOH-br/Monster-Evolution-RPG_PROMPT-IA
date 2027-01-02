/**
 * Efeitos de habilidade (fase 28): cor, forma, partículas, trilha e impacto por elemento e por ramo.
 * Puro, sem Three.js. Os tempos de preparo, impacto e fim vêm dos eventos do clipe de corpo
 * (`src/data/clipes.ts`), então o efeito de impacto dispara no mesmo quadro do golpe.
 */
import type { ElementId } from './elements';
import { marcosDoClipe } from './clipes';
import type { SpellDef, SpellKind } from './spells';

/** Os cinco ramos de corpo e de magia que têm animação própria. */
export type CategoriaHabilidade = 'golpe' | 'investida' | 'area' | 'projetil' | 'buff';

/** Forma do impacto no quadro do golpe. Brasas, respingo, corte, poeira, halo e pulso são os elementos; arco e anel são os ramos. */
export type FormaImpacto = 'brasas' | 'respingo' | 'corte' | 'poeira' | 'halo' | 'pulso' | 'neutro';

export interface EfeitoDeElemento {
  cor: number;
  cor2: number;
  impacto: FormaImpacto;
  /** Partículas extras no impacto (antes do ajuste de qualidade). */
  particulas: number;
}

/** Cada elemento tem cor própria e uma forma de impacto que o identifica sem texto. */
export const EFEITO_ELEMENTO: Record<ElementId, EfeitoDeElemento> = {
  fogo: { cor: 0xff8a4c, cor2: 0xffd27a, impacto: 'brasas', particulas: 26 },
  agua: { cor: 0x5fb8ff, cor2: 0xd6f0ff, impacto: 'respingo', particulas: 22 },
  vento: { cor: 0x9be8d0, cor2: 0xf2fff9, impacto: 'corte', particulas: 18 },
  terra: { cor: 0xc9a26b, cor2: 0x8a6d44, impacto: 'poeira', particulas: 24 },
  luz: { cor: 0xffe27a, cor2: 0xffffff, impacto: 'halo', particulas: 20 },
  sombra: { cor: 0xa98bff, cor2: 0x2a1a44, impacto: 'pulso', particulas: 22 },
};

/** Habilidade sem elemento (ramos de corpo): tom neutro da casca do monstro. */
export const EFEITO_NEUTRO: EfeitoDeElemento = { cor: 0xfff1d6, cor2: 0xffffff, impacto: 'neutro', particulas: 14 };

export interface EfeitoDeRamo {
  /** Nome do clipe de corpo que toca para este ramo. */
  clipe: string;
  /** Desenho do impacto: arco (golpe), anel (área, investida), explosão (projétil, buff). */
  formaImpacto: 'arco' | 'anel' | 'explosao';
  /** Deixa rastro em fita atrás do efeito. */
  trilha: boolean;
  /** Raio (m) do desenho de impacto no chão ou no ar. */
  raio: number;
}

export const EFEITO_RAMO: Record<CategoriaHabilidade, EfeitoDeRamo> = {
  golpe: { clipe: 'golpe', formaImpacto: 'arco', trilha: false, raio: 1.6 },
  investida: { clipe: 'investida', formaImpacto: 'anel', trilha: true, raio: 1.2 },
  area: { clipe: 'area', formaImpacto: 'anel', trilha: false, raio: 3 },
  projetil: { clipe: 'projetil', formaImpacto: 'explosao', trilha: true, raio: 0.8 },
  buff: { clipe: 'buff', formaImpacto: 'anel', trilha: false, raio: 2 },
};

/** Cada tipo de habilidade (`SpellKind`) cai em um dos ramos de animação. */
export const CATEGORIA_DO_TIPO: Record<SpellKind, CategoriaHabilidade> = {
  projetil: 'projetil',
  area: 'area',
  cura: 'buff',
  dreno: 'golpe',
  golpe: 'golpe',
  investida: 'investida',
  buff: 'buff',
};

export interface VisualDeHabilidade {
  categoria: CategoriaHabilidade;
  clipe: string;
  elemento: ElementId | null;
  cor: number;
  cor2: number;
  impacto: FormaImpacto;
  formaImpacto: EfeitoDeRamo['formaImpacto'];
  particulas: number;
  trilha: boolean;
  raio: number;
  /** Magia (tem elemento): só ela passa do limiar do bloom (regra da fase 15). */
  brilha: boolean;
  /** Segundos: preparo (o efeito começa), impacto (o golpe acerta) e fim. */
  tempos: { preparo: number; impacto: number; fim: number };
}

/** Efeito visual completo de uma habilidade, a partir do elemento e do tipo. */
export function visualDeHabilidade(h: Pick<SpellDef, 'kind' | 'element'>): VisualDeHabilidade {
  const categoria = CATEGORIA_DO_TIPO[h.kind];
  const ramo = EFEITO_RAMO[categoria];
  const el = h.element ? EFEITO_ELEMENTO[h.element] : EFEITO_NEUTRO;
  return {
    categoria,
    clipe: ramo.clipe,
    elemento: h.element,
    cor: el.cor,
    cor2: el.cor2,
    impacto: el.impacto,
    formaImpacto: ramo.formaImpacto,
    particulas: el.particulas,
    trilha: ramo.trilha,
    raio: ramo.raio,
    brilha: h.element !== null,
    tempos: marcosDoClipe(ramo.clipe),
  };
}

/** Quadros do clipe do ramo estão em ordem e dentro da duração (teste da fase 28). */
export function temposOrdenados(t: { preparo: number; impacto: number; fim: number }, duracao: number): boolean {
  return t.preparo > 0 && t.impacto >= t.preparo && t.fim >= t.impacto && t.fim <= duracao + 1e-9;
}

// ---------------------------------------------------------------------------------------------
// Fases de cada habilidade (fase 28): preparo, impacto e fim, feitas de camadas de primitivas.
// As camadas são só números; o motor de efeitos (src/render/fx/motor.ts) é quem desenha.
// ---------------------------------------------------------------------------------------------

/** Sprites do atlas gerado por código (src/render/fx/atlas.ts). Fumaça e chama têm 4 quadros (flipbook). */
export type SpriteId = 'brilho' | 'faisca' | 'fumaca' | 'chama' | 'gota' | 'lasca' | 'pena' | 'estrela';
export const SPRITE_IDS: readonly SpriteId[] = ['brilho', 'faisca', 'fumaca', 'chama', 'gota', 'lasca', 'pena', 'estrela'];

/** Formas de emissão das partículas (as mesmas da simulação). */
export type FormaEmissao = 'esfera' | 'cima' | 'anel' | 'espiral' | 'converge';

/** Primitivas que o motor sabe desenhar. */
export type Primitiva = 'particulas' | 'anel' | 'disco' | 'esfera' | 'pilar' | 'corte' | 'lascas' | 'raio' | 'fita';

/** Estilos de cada primitiva (o shader da primitiva escolhe o desenho por estilo). */
export const ESTILOS = {
  anel: ['onda', 'fino', 'ruido', 'fechando', 'runas'],
  disco: ['brilho', 'redemoinho', 'rachado', 'poca', 'aviso', 'listras', 'setas', 'nevoa', 'prisma'],
  esfera: ['fresnel', 'solido', 'eclipse', 'hex', 'dissolve'],
  pilar: ['luz', 'vento', 'agua'],
  corte: ['arco'],
  lascas: ['cristal', 'pedra', 'vidro'],
} as const;
export type EstiloDe<P extends keyof typeof ESTILOS> = (typeof ESTILOS)[P][number];
export type Estilo = EstiloDe<keyof typeof ESTILOS>;

/** Índice do estilo dentro da primitiva (o número que vai para o shader). */
export function indiceDoEstilo(p: keyof typeof ESTILOS, e: string): number {
  const i = (ESTILOS[p] as readonly string[]).indexOf(e);
  return i < 0 ? 0 : i;
}

/** Cor da camada: um hex fixo, ou a cor do elemento da habilidade ('el'/'el2'). */
export type CorRef = number | 'el' | 'el2';

/**
 * Uma camada de efeito. `vida` em segundos; 'evento' = a duração que vem do evento (aviso, campo, postura).
 * Tamanhos em metros. Nas partículas, `n` é o total, soltas de uma vez (ou ao longo de `emite` segundos).
 */
export interface Camada {
  p: Primitiva;
  cor: CorRef;
  vida: number | 'evento';
  /** Segundos depois do início da fase. */
  atraso?: number;
  estilo?: Estilo;
  /** 'chao': deitado no chão; 'ar': virado para a câmera; 'frente': de pé, virado para onde o golpe vai. */
  em?: 'chao' | 'ar' | 'frente';
  /** Altura acima do ponto (m). */
  y?: number;
  /** `y` conta a partir do alto de quem está no ponto (cabeça), não do chão. */
  topo?: boolean;
  /** Raio inicial e final (m). Sem r0, começa em r1. */
  r0?: number;
  r1?: number;
  /** Multiplica r0/r1 pelo raio que vem do evento (reação, aviso, campo). */
  escala?: boolean;
  /** Altura do pilar / das lascas (m). */
  alt?: number;
  /** Quantidade: partículas, lascas ou raios. */
  n?: number;
  /** Acompanha quem disparou (ou o alvo) enquanto dura. */
  segue?: boolean;
  /** Inclinação do corte (rad). */
  inclina?: number;
  /** Opacidade máxima (0..1). */
  alfa?: number;
  // Partículas
  sprite?: SpriteId;
  forma?: FormaEmissao;
  vel?: number;
  grav?: number;
  arrasto?: number;
  tam?: [number, number];
  vidaP?: [number, number];
  /** Raio de onde saem (anel, espiral, converge). */
  raioE?: number;
  /** Fumaça e poeira usam mistura normal (não somam luz). */
  fumaca?: boolean;
  /** Quanto o sprite cresce até o fim da vida (1 = igual). */
  cresce?: number;
  /** Solta as partículas ao longo deste tempo (s), em vez de uma vez só. */
  emite?: number;
}

export type FaseHabilidade = 'preparo' | 'impacto' | 'fim';
export const FASES_HABILIDADE: readonly FaseHabilidade[] = ['preparo', 'impacto', 'fim'];
export type FasesFx = Record<FaseHabilidade, Camada[]>;

/** Preparo, impacto e fim de cada elemento (as camadas do "material" da magia). */
export const FASES_ELEMENTO: Record<ElementId, FasesFx> = {
  fogo: {
    preparo: [
      { p: 'particulas', cor: 'el', vida: 0, sprite: 'chama', forma: 'converge', raioE: 0.9, n: 14, tam: [0.16, 0.26], vidaP: [0.22, 0.3] },
      { p: 'disco', cor: 'el2', vida: 0.25, estilo: 'brilho', em: 'ar', r0: 0.15, r1: 0.55 },
    ],
    impacto: [
      { p: 'esfera', cor: 'el', vida: 0.3, estilo: 'solido', r0: 0.35, r1: 1.35 },
      { p: 'disco', cor: 'el2', vida: 0.16, estilo: 'brilho', em: 'ar', r0: 0.4, r1: 1.3 },
      {
        p: 'particulas',
        cor: 0xff5a1a,
        vida: 0,
        sprite: 'chama',
        forma: 'esfera',
        n: 24,
        vel: 3.2,
        grav: -3.5,
        arrasto: 1.2,
        tam: [0.32, 0.5],
        vidaP: [0.5, 0.85],
        cresce: 0.6,
      },
      { p: 'particulas', cor: 'el2', vida: 0, sprite: 'faisca', forma: 'esfera', n: 12, vel: 7, grav: 6, arrasto: 1.5, tam: [0.1, 0.18], vidaP: [0.3, 0.55] },
    ],
    fim: [
      {
        p: 'particulas',
        cor: 0x4a3c36,
        vida: 0,
        sprite: 'fumaca',
        forma: 'cima',
        fumaca: true,
        n: 7,
        vel: 1.1,
        tam: [0.35, 0.55],
        vidaP: [0.9, 1.4],
        cresce: 2.4,
        alfa: 0.55,
      },
      { p: 'particulas', cor: 'el', vida: 0, sprite: 'chama', forma: 'cima', n: 6, vel: 1.4, tam: [0.1, 0.16], vidaP: [0.4, 0.7] },
    ],
  },
  agua: {
    preparo: [
      { p: 'particulas', cor: 'el2', vida: 0, sprite: 'gota', forma: 'converge', raioE: 0.9, n: 12, tam: [0.1, 0.16], vidaP: [0.22, 0.3] },
      { p: 'anel', cor: 'el', vida: 0.25, estilo: 'fino', em: 'ar', r0: 0.9, r1: 0.25 },
    ],
    impacto: [
      { p: 'particulas', cor: 'el', vida: 0, sprite: 'gota', forma: 'esfera', n: 22, vel: 5.5, grav: 10, arrasto: 0.6, tam: [0.12, 0.2], vidaP: [0.4, 0.7] },
      { p: 'anel', cor: 'el2', vida: 0.4, estilo: 'onda', em: 'chao', r0: 0.3, r1: 1.7 },
      { p: 'esfera', cor: 'el', vida: 0.2, estilo: 'fresnel', r0: 0.3, r1: 0.9 },
    ],
    fim: [
      { p: 'disco', cor: 'el', vida: 0.9, estilo: 'poca', em: 'chao', r0: 0.7, r1: 1.2, alfa: 0.6 },
      { p: 'particulas', cor: 'el2', vida: 0, sprite: 'gota', forma: 'cima', n: 6, vel: 2.5, grav: 9, tam: [0.08, 0.12], vidaP: [0.4, 0.6] },
    ],
  },
  vento: {
    preparo: [
      { p: 'particulas', cor: 'el2', vida: 0, sprite: 'pena', forma: 'espiral', raioE: 0.8, n: 10, vel: 1.2, tam: [0.14, 0.2], vidaP: [0.3, 0.4] },
      { p: 'anel', cor: 'el', vida: 0.25, estilo: 'fino', em: 'ar', r0: 1.0, r1: 0.3 },
    ],
    impacto: [
      { p: 'corte', cor: 'el2', vida: 0.2, estilo: 'arco', r1: 1.3, inclina: 0.4 },
      { p: 'particulas', cor: 'el2', vida: 0, sprite: 'faisca', forma: 'anel', raioE: 0.5, n: 18, vel: 9, arrasto: 4, tam: [0.08, 0.14], vidaP: [0.15, 0.3] },
      { p: 'anel', cor: 'el', vida: 0.35, estilo: 'fino', em: 'chao', r0: 0.4, r1: 2.1 },
    ],
    fim: [
      { p: 'particulas', cor: 'el', vida: 0, sprite: 'pena', forma: 'espiral', raioE: 1.1, n: 6, vel: 1.5, tam: [0.14, 0.2], vidaP: [0.6, 0.9] },
      { p: 'anel', cor: 'el2', vida: 0.5, estilo: 'ruido', em: 'chao', r0: 1.2, r1: 2.2, alfa: 0.5 },
    ],
  },
  terra: {
    preparo: [
      { p: 'particulas', cor: 'el', vida: 0, sprite: 'lasca', forma: 'converge', raioE: 1, n: 8, fumaca: true, tam: [0.14, 0.22], vidaP: [0.22, 0.3] },
      { p: 'disco', cor: 'el2', vida: 0.3, estilo: 'rachado', em: 'chao', r0: 0.4, r1: 0.7, alfa: 0.7 },
    ],
    impacto: [
      { p: 'lascas', cor: 'el', vida: 0.6, estilo: 'pedra', n: 6, r1: 0.9, alt: 0.8 },
      {
        p: 'particulas',
        cor: 'el2',
        vida: 0,
        sprite: 'fumaca',
        forma: 'anel',
        raioE: 0.6,
        n: 12,
        fumaca: true,
        vel: 2.6,
        arrasto: 2,
        grav: 0.5,
        tam: [0.4, 0.6],
        vidaP: [0.6, 0.9],
        cresce: 2,
        alfa: 0.7,
      },
      { p: 'particulas', cor: 'el', vida: 0, sprite: 'lasca', forma: 'esfera', n: 10, fumaca: true, vel: 5, grav: 14, tam: [0.12, 0.2], vidaP: [0.5, 0.8] },
    ],
    fim: [
      {
        p: 'particulas',
        cor: 'el',
        vida: 0,
        sprite: 'fumaca',
        forma: 'cima',
        n: 8,
        fumaca: true,
        vel: 0.8,
        tam: [0.4, 0.6],
        vidaP: [0.9, 1.3],
        cresce: 2,
        alfa: 0.5,
      },
      { p: 'disco', cor: 'el2', vida: 0.8, estilo: 'rachado', em: 'chao', r1: 1.2, alfa: 0.6 },
    ],
  },
  luz: {
    preparo: [
      { p: 'particulas', cor: 'el2', vida: 0, sprite: 'estrela', forma: 'converge', raioE: 0.9, n: 12, tam: [0.12, 0.2], vidaP: [0.22, 0.3] },
      { p: 'pilar', cor: 'el', vida: 0.3, estilo: 'luz', r0: 0.1, r1: 0.3, alt: 2 },
    ],
    impacto: [
      { p: 'esfera', cor: 'el', vida: 0.3, estilo: 'fresnel', r0: 0.3, r1: 1.4 },
      { p: 'particulas', cor: 'el2', vida: 0, sprite: 'estrela', forma: 'espiral', raioE: 0.8, n: 12, vel: 1, grav: -1.5, tam: [0.12, 0.2], vidaP: [0.5, 0.8] },
      { p: 'anel', cor: 'el2', vida: 0.35, estilo: 'fino', em: 'chao', r0: 0.3, r1: 1.8 },
    ],
    fim: [
      { p: 'particulas', cor: 'el', vida: 0, sprite: 'brilho', forma: 'cima', n: 10, vel: 1, tam: [0.1, 0.16], vidaP: [0.7, 1] },
      { p: 'pilar', cor: 'el2', vida: 0.6, estilo: 'luz', r0: 0.35, r1: 0.05, alt: 3, alfa: 0.7 },
    ],
  },
  sombra: {
    preparo: [
      { p: 'particulas', cor: 'el', vida: 0, sprite: 'brilho', forma: 'converge', raioE: 1, n: 14, tam: [0.12, 0.2], vidaP: [0.22, 0.3] },
      { p: 'esfera', cor: 'el', vida: 0.3, estilo: 'eclipse', r0: 0.55, r1: 0.2 },
    ],
    impacto: [
      { p: 'esfera', cor: 'el', vida: 0.35, estilo: 'eclipse', r0: 0.2, r1: 1.2 },
      { p: 'particulas', cor: 'el', vida: 0, sprite: 'brilho', forma: 'esfera', n: 20, vel: 3.2, arrasto: 2, tam: [0.14, 0.24], vidaP: [0.4, 0.7] },
      { p: 'anel', cor: 'el', vida: 0.4, estilo: 'ruido', em: 'chao', r0: 0.3, r1: 1.6 },
    ],
    fim: [
      {
        p: 'particulas',
        cor: 0x2a1a44,
        vida: 0,
        sprite: 'fumaca',
        forma: 'cima',
        n: 7,
        fumaca: true,
        vel: 0.9,
        tam: [0.35, 0.5],
        vidaP: [0.8, 1.2],
        cresce: 2,
        alfa: 0.65,
      },
      { p: 'esfera', cor: 'el', vida: 0.5, estilo: 'dissolve', r0: 0.9, r1: 0.3, alfa: 0.6 },
    ],
  },
};

/** Habilidade sem elemento (ramos de corpo): estalo neutro, sem brilho. */
export const FASES_NEUTRAS: FasesFx = {
  preparo: [{ p: 'particulas', cor: 'el2', vida: 0, sprite: 'brilho', forma: 'converge', raioE: 0.7, n: 6, tam: [0.08, 0.12], vidaP: [0.2, 0.26] }],
  impacto: [
    { p: 'particulas', cor: 'el2', vida: 0, sprite: 'faisca', forma: 'esfera', n: 14, vel: 5, grav: 4, arrasto: 2, tam: [0.1, 0.16], vidaP: [0.25, 0.45] },
  ],
  fim: [
    {
      p: 'particulas',
      cor: 0x9a8a78,
      vida: 0,
      sprite: 'fumaca',
      forma: 'cima',
      n: 4,
      fumaca: true,
      vel: 0.6,
      tam: [0.3, 0.4],
      vidaP: [0.6, 0.9],
      cresce: 1.8,
      alfa: 0.45,
    },
  ],
};

const R = EFEITO_RAMO;

/** Preparo, impacto e fim de cada ramo (o desenho do golpe). */
export const FASES_RAMO: Record<CategoriaHabilidade, FasesFx> = {
  golpe: {
    preparo: [{ p: 'anel', cor: 'el2', vida: 0.14, estilo: 'fino', em: 'ar', r0: 0.55, r1: 0.15, alfa: 0.8 }],
    impacto: [
      { p: 'corte', cor: 'el2', vida: 0.3, estilo: 'arco', r1: R.golpe.raio, inclina: -0.35 },
      { p: 'anel', cor: 'el', vida: 0.3, estilo: 'fino', em: 'chao', r0: 0.3, r1: R.golpe.raio * 0.7 },
    ],
    fim: [{ p: 'particulas', cor: 'el', vida: 0, sprite: 'brilho', forma: 'cima', n: 4, vel: 0.8, tam: [0.08, 0.12], vidaP: [0.4, 0.6] }],
  },
  investida: {
    preparo: [{ p: 'disco', cor: 'el', vida: 0.2, estilo: 'brilho', em: 'chao', r0: 0.5, r1: 0.9, alfa: 0.7 }],
    impacto: [
      { p: 'fita', cor: 'el', vida: 0.35, segue: true, r1: 0.35 },
      { p: 'anel', cor: 'el2', vida: 0.4, estilo: 'onda', em: 'chao', r0: 0.3, r1: R.investida.raio * 1.4 },
      {
        p: 'particulas',
        cor: 0xb8a890,
        vida: 0,
        sprite: 'fumaca',
        forma: 'anel',
        raioE: 0.4,
        n: 8,
        fumaca: true,
        vel: 2,
        arrasto: 2,
        tam: [0.3, 0.45],
        vidaP: [0.5, 0.8],
        cresce: 1.8,
        alfa: 0.6,
      },
    ],
    fim: [
      {
        p: 'particulas',
        cor: 0xb8a890,
        vida: 0,
        sprite: 'fumaca',
        forma: 'cima',
        n: 5,
        fumaca: true,
        vel: 0.6,
        tam: [0.3, 0.4],
        vidaP: [0.6, 0.9],
        cresce: 1.6,
        alfa: 0.45,
      },
    ],
  },
  area: {
    preparo: [{ p: 'anel', cor: 'el', vida: 0.3, estilo: 'runas', em: 'chao', r0: R.area.raio * 0.6, r1: R.area.raio, alfa: 0.8 }],
    impacto: [
      { p: 'anel', cor: 'el2', vida: 0.5, estilo: 'onda', em: 'chao', r0: 0.3, r1: R.area.raio },
      { p: 'disco', cor: 'el', vida: 0.3, estilo: 'brilho', em: 'chao', r0: R.area.raio * 0.6, r1: R.area.raio, alfa: 0.35 },
      {
        p: 'particulas',
        cor: 'el',
        vida: 0,
        sprite: 'brilho',
        forma: 'anel',
        raioE: 0.4,
        n: 14,
        vel: R.area.raio * 1.6,
        arrasto: 2.5,
        tam: [0.14, 0.24],
        vidaP: [0.35, 0.6],
      },
    ],
    fim: [
      { p: 'anel', cor: 'el', vida: 0.6, estilo: 'ruido', em: 'chao', r1: R.area.raio, alfa: 0.55 },
      {
        p: 'particulas',
        cor: 'el2',
        vida: 0,
        sprite: 'brilho',
        forma: 'espiral',
        raioE: R.area.raio * 0.9,
        n: 8,
        vel: 1.2,
        tam: [0.1, 0.16],
        vidaP: [0.6, 0.9],
      },
    ],
  },
  projetil: {
    preparo: [{ p: 'esfera', cor: 'el', vida: 0.26, estilo: 'solido', r0: 0.05, r1: 0.35, y: 0.3 }],
    impacto: [
      { p: 'disco', cor: 'el2', vida: 0.15, estilo: 'brilho', em: 'ar', r0: 0.3, r1: 0.95, y: 0.3 },
      { p: 'anel', cor: 'el', vida: 0.22, estilo: 'fino', em: 'frente', r0: 0.2, r1: 0.9, y: 0.3 },
    ],
    fim: [{ p: 'particulas', cor: 'el', vida: 0, sprite: 'brilho', forma: 'esfera', n: 4, vel: 1.2, tam: [0.08, 0.12], vidaP: [0.3, 0.5], y: 0.3 }],
  },
  buff: {
    preparo: [{ p: 'anel', cor: 'el', vida: 0.35, estilo: 'runas', em: 'chao', r0: R.buff.raio * 1.2, r1: R.buff.raio }],
    impacto: [
      { p: 'pilar', cor: 'el', vida: 0.6, estilo: 'luz', r0: 0.6, r1: 0.45, alt: 2.8, alfa: 0.6 },
      { p: 'particulas', cor: 'el', vida: 0, sprite: 'estrela', forma: 'espiral', raioE: 0.9, n: 10, vel: 1.6, tam: [0.1, 0.16], vidaP: [0.6, 0.9] },
      { p: 'anel', cor: 'el2', vida: 0.4, estilo: 'fino', em: 'chao', r0: 0.5, r1: R.buff.raio },
    ],
    fim: [
      { p: 'particulas', cor: 'el', vida: 0, sprite: 'estrela', forma: 'cima', n: 8, vel: 1.2, tam: [0.1, 0.16], vidaP: [0.6, 0.9] },
      { p: 'anel', cor: 'el', vida: 0.5, estilo: 'runas', em: 'chao', r1: R.buff.raio, alfa: 0.5 },
    ],
  },
};

/** As camadas de uma fase de uma habilidade: as do ramo (desenho) mais as do elemento (material). */
export function camadasDaFase(v: Pick<VisualDeHabilidade, 'categoria' | 'elemento'>, fase: FaseHabilidade): Camada[] {
  const el = v.elemento ? FASES_ELEMENTO[v.elemento] : FASES_NEUTRAS;
  return [...FASES_RAMO[v.categoria][fase], ...el[fase]];
}

/** Tempo que uma camada fica viva (s), contando o atraso e a vida das partículas. */
export function duracaoDaCamada(c: Camada, evento = 0): number {
  const vida = c.vida === 'evento' ? evento : c.vida;
  const part = c.p === 'particulas' ? (c.vidaP?.[1] ?? 0.8) + (c.emite ?? 0) : 0;
  return (c.atraso ?? 0) + Math.max(vida, part);
}
