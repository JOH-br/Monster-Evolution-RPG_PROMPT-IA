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
    tempos: marcosDoClipe(ramo.clipe),
  };
}

/** Quadros do clipe do ramo estão em ordem e dentro da duração (teste da fase 28). */
export function temposOrdenados(t: { preparo: number; impacto: number; fim: number }, duracao: number): boolean {
  return t.preparo > 0 && t.impacto >= t.preparo && t.fim >= t.impacto && t.fim <= duracao + 1e-9;
}
