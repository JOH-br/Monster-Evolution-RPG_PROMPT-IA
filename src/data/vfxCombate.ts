/**
 * Efeitos do Combate 2.0 (fase 28 sobre a fase 32): as 15 reações, aparar, guarda, esquiva perfeita, contra-golpe,
 * postura quebrada, marca elemental, o aviso de golpe por tipo de defesa e as ações dos chefes novos.
 * Só dados, sem Three.js: o motor (src/render/fx/motor.ts) lê as camadas e desenha.
 *
 * Regras de leitura (docs/planos/fase-28.md §3):
 * - só magia brilha (`brilha`); aparar, guarda, postura, poeira e lama ficam abaixo do limiar do bloom;
 * - o aviso de chefe usa forma E cor: anel que fecha (aparável, amarelo), área com setas (esquivável, vermelho),
 *   disco listrado (área, laranja);
 * - nenhuma reação repete a assinatura (primitivas e estilos) de outra.
 */
import type { Camada } from './vfx';
import { CAMPOS, MARCA_MS, REACOES, type ReacaoId } from './reacoes';
import type { ChefeId } from './chefes';

import { L, ativarTextos } from '../i18n';
export interface EfeitoFx {
  /** Só magia passa do limiar do bloom. */
  brilha: boolean;
  camadas: Camada[];
  /** Clarão na tela (0..1) com a cor. Com "Reduzir movimento", no máximo `CLARAO_REDUZIDO`. */
  tela?: { clarao: number; cor: number };
  /** Ondas de calor (só no preset Alta): força 0..1 e duração (s). */
  calor?: { forca: number; s: number; raio: number };
  /** Camadas que ficam ligadas até uma ação que encerra a chave (escudo, névoa, voo, espelhos). */
  sustenta?: { chave: string; camadas: Camada[]; em?: 'reflexos' };
  /** Chaves sustentadas que esta ação desliga. */
  encerra?: string[];
  /** Fantasmas do monstro (esquiva perfeita). */
  fantasmas?: number;
}

/** Clarão máximo da tela com "Reduzir movimento" ligado. */
export const CLARAO_REDUZIDO = 0.25;

// ---------- Reações (15) ----------

const campoMs = (id: ReacaoId): number => (REACOES[id].campo?.ms ?? 0) / 1000;
const campoRaio = (id: ReacaoId): number => REACOES[id].campo?.raio ?? 0;

export const EFEITO_REACAO: Record<ReacaoId, EfeitoFx> = {
  vapor: {
    brilha: true,
    camadas: [
      {
        p: 'particulas',
        cor: 0xeef3f6,
        vida: 0,
        sprite: 'fumaca',
        forma: 'anel',
        raioE: 0.9,
        n: 26,
        fumaca: true,
        vel: 1.2,
        grav: -1.6,
        arrasto: 0.8,
        tam: [0.7, 1.05],
        vidaP: [1.2, 1.8],
        cresce: 2.4,
        alfa: 0.85,
        emite: 0.35,
      },
      { p: 'anel', cor: 0xdfe8ee, vida: 0.5, estilo: 'onda', em: 'chao', r0: 0.4, r1: 1, escala: true },
      { p: 'particulas', cor: 0xffffff, vida: 0, sprite: 'gota', forma: 'esfera', n: 10, vel: 4, grav: 6, tam: [0.08, 0.12], vidaP: [0.3, 0.5] },
    ],
  },
  labareda: {
    brilha: true,
    camadas: [
      {
        p: 'particulas',
        cor: 0xff7a2a,
        vida: 0,
        sprite: 'chama',
        forma: 'espiral',
        raioE: 1.2,
        n: 30,
        vel: 2.6,
        tam: [0.3, 0.5],
        vidaP: [0.5, 0.8],
        cresce: 0.6,
      },
      { p: 'anel', cor: 0xff9a3a, vida: 0.55, estilo: 'ruido', em: 'chao', r0: 0.1, r1: 1, escala: true },
      { p: 'disco', cor: 0xff5a1a, vida: 0.35, estilo: 'brilho', em: 'chao', r0: 0.5, r1: 0.9, escala: true, alfa: 0.6 },
    ],
    calor: { forca: 0.8, s: 1.2, raio: 4 },
  },
  brasa: {
    brilha: true,
    camadas: [
      { p: 'disco', cor: 0xff4a1a, vida: campoMs('brasa'), estilo: 'rachado', em: 'chao', r1: campoRaio('brasa') },
      {
        p: 'particulas',
        cor: 0xff6a2a,
        vida: 0,
        sprite: 'chama',
        forma: 'anel',
        raioE: campoRaio('brasa') * 0.6,
        n: 40,
        vel: 0.2,
        grav: -1.6,
        tam: [0.12, 0.22],
        vidaP: [0.5, 0.9],
        emite: campoMs('brasa'),
      },
      { p: 'particulas', cor: 0xffc27a, vida: 0, sprite: 'faisca', forma: 'esfera', n: 14, vel: 5, grav: 7, tam: [0.08, 0.14], vidaP: [0.3, 0.6] },
    ],
    calor: { forca: 0.6, s: campoMs('brasa'), raio: campoRaio('brasa') },
  },
  clarao: {
    brilha: true,
    camadas: [
      { p: 'esfera', cor: 0xfff2b0, vida: 0.3, estilo: 'solido', r0: 0.4, r1: 2 },
      { p: 'particulas', cor: 0xffffff, vida: 0, sprite: 'estrela', forma: 'esfera', n: 16, vel: 6, arrasto: 3, tam: [0.2, 0.32], vidaP: [0.35, 0.6] },
      { p: 'disco', cor: 0xfff6d0, vida: 0.2, estilo: 'brilho', em: 'ar', r0: 1, r1: 3.2 },
    ],
    tela: { clarao: 0.55, cor: 0xfff6d8 },
  },
  fogoFatuo: {
    brilha: true,
    camadas: [
      {
        p: 'particulas',
        cor: 0x9a6bff,
        vida: 0,
        sprite: 'chama',
        forma: 'espiral',
        raioE: 0.9,
        n: 16,
        vel: 0.9,
        tam: [0.22, 0.34],
        vidaP: [0.9, 1.3],
        emite: 0.4,
      },
      {
        p: 'particulas',
        cor: 0x6bffb0,
        vida: 0,
        sprite: 'chama',
        forma: 'espiral',
        raioE: 0.6,
        n: 10,
        vel: 1.2,
        tam: [0.16, 0.26],
        vidaP: [0.8, 1.1],
        emite: 0.4,
      },
      { p: 'esfera', cor: 0x9a6bff, vida: 0.5, estilo: 'dissolve', r0: 0.5, r1: 1.2, alfa: 0.7 },
    ],
  },
  tempestade: {
    brilha: true,
    camadas: [
      { p: 'raio', cor: 0xcfe6ff, vida: 0.3, n: 3, alt: 9, r1: 0.6, escala: true },
      {
        p: 'particulas',
        cor: 0x9fc8ff,
        vida: 0,
        sprite: 'gota',
        forma: 'anel',
        raioE: 1.5,
        n: 30,
        vel: 0.4,
        grav: 18,
        tam: [0.08, 0.12],
        vidaP: [0.4, 0.6],
        y: 5,
        emite: 0.5,
      },
      { p: 'anel', cor: 0x7fb8ff, vida: 0.45, estilo: 'fino', em: 'chao', r0: 0.3, r1: 1, escala: true },
    ],
    tela: { clarao: 0.3, cor: 0xdfeaff },
  },
  lama: {
    brilha: false,
    camadas: [
      { p: 'disco', cor: 0x6a4a2a, vida: campoMs('lama'), estilo: 'poca', em: 'chao', r1: campoRaio('lama'), alfa: 0.9 },
      { p: 'particulas', cor: 0x7a5a36, vida: 0, sprite: 'gota', forma: 'esfera', n: 20, fumaca: true, vel: 5, grav: 14, tam: [0.16, 0.26], vidaP: [0.4, 0.7] },
      {
        p: 'particulas',
        cor: 0x5a4028,
        vida: 0,
        sprite: 'fumaca',
        forma: 'anel',
        raioE: 0.5,
        n: 6,
        fumaca: true,
        vel: 1.6,
        arrasto: 2,
        tam: [0.4, 0.6],
        vidaP: [0.5, 0.8],
        cresce: 1.6,
        alfa: 0.7,
      },
    ],
  },
  prisma: {
    brilha: true,
    camadas: [
      { p: 'disco', cor: 0xffffff, vida: 0.7, estilo: 'prisma', em: 'frente', r0: 0.8, r1: 1.8, y: 0.4 },
      { p: 'particulas', cor: 0xb8f0ff, vida: 0, sprite: 'estrela', forma: 'cima', n: 14, vel: 2, tam: [0.12, 0.2], vidaP: [0.6, 1] },
    ],
  },
  mareNegra: {
    brilha: true,
    camadas: [
      { p: 'disco', cor: 0x2c3a6e, vida: 0.9, estilo: 'redemoinho', em: 'chao', r0: 1.2, r1: 0.9, escala: true },
      { p: 'particulas', cor: 0x5a7ad8, vida: 0, sprite: 'gota', forma: 'converge', raioE: 4, n: 26, tam: [0.12, 0.18], vidaP: [0.5, 0.7] },
      { p: 'anel', cor: 0x3a4a9e, vida: 0.6, estilo: 'onda', em: 'chao', r0: 1, r1: 0.1, escala: true },
    ],
  },
  tempestadeDeAreia: {
    brilha: false,
    camadas: [
      {
        p: 'particulas',
        cor: 0xd8b27a,
        vida: 0,
        sprite: 'fumaca',
        forma: 'espiral',
        raioE: 2.2,
        n: 18,
        fumaca: true,
        vel: 0.8,
        tam: [0.6, 0.9],
        vidaP: [0.9, 1.3],
        cresce: 1.8,
        alfa: 0.75,
        emite: 0.4,
      },
      {
        p: 'particulas',
        cor: 0xe8c890,
        vida: 0,
        sprite: 'lasca',
        forma: 'espiral',
        raioE: 1.6,
        n: 24,
        fumaca: true,
        vel: 1.2,
        tam: [0.06, 0.1],
        vidaP: [0.6, 1],
      },
      { p: 'anel', cor: 0xd8b27a, vida: 0.6, estilo: 'ruido', em: 'chao', r0: 0.5, r1: 1, escala: true, alfa: 0.7 },
    ],
  },
  relampago: {
    brilha: true,
    camadas: [
      { p: 'raio', cor: 0xfff7c2, vida: 0.35, n: 1, alt: 12, r1: 0 },
      { p: 'disco', cor: 0xfff7c2, vida: 0.18, estilo: 'brilho', em: 'ar', r0: 0.8, r1: 2.6 },
      { p: 'anel', cor: 0xfff2a0, vida: 0.3, estilo: 'fino', em: 'chao', r0: 0.2, r1: 2.2 },
      { p: 'particulas', cor: 0xffffff, vida: 0, sprite: 'faisca', forma: 'esfera', n: 14, vel: 8, grav: 4, arrasto: 2, tam: [0.08, 0.14], vidaP: [0.2, 0.4] },
    ],
    tela: { clarao: 0.45, cor: 0xfffbe0 },
  },
  uivo: {
    brilha: true,
    camadas: [
      { p: 'anel', cor: 0x8a7ad0, vida: 0.5, estilo: 'onda', em: 'chao', r0: 0.3, r1: 3.2 },
      { p: 'anel', cor: 0x6a5a9e, vida: 0.5, estilo: 'onda', em: 'chao', r0: 0.3, r1: 3.2, atraso: 0.12 },
      { p: 'anel', cor: 0x4a3a7e, vida: 0.5, estilo: 'onda', em: 'chao', r0: 0.3, r1: 3.2, atraso: 0.24 },
      { p: 'particulas', cor: 0xb8a8ff, vida: 0, sprite: 'faisca', forma: 'anel', raioE: 0.6, n: 20, vel: 8, arrasto: 3, tam: [0.1, 0.16], vidaP: [0.25, 0.4] },
    ],
  },
  cristal: {
    brilha: true,
    camadas: [
      { p: 'lascas', cor: 0xf6eec0, vida: 1.4, estilo: 'cristal', n: 8, r1: 1, alt: 1.6 },
      {
        p: 'particulas',
        cor: 0xfffbe0,
        vida: 0,
        sprite: 'estrela',
        forma: 'esfera',
        n: 8,
        vel: 3,
        arrasto: 2,
        tam: [0.1, 0.16],
        vidaP: [0.4, 0.7],
        atraso: 0.15,
      },
      { p: 'disco', cor: 0xf2e6a8, vida: 0.5, estilo: 'brilho', em: 'chao', r0: 0.6, r1: 1.6, alfa: 0.25 },
    ],
  },
  areiaMovedica: {
    brilha: false,
    camadas: [
      { p: 'disco', cor: 0x7a6040, vida: 1.2, estilo: 'redemoinho', em: 'chao', r0: 0.6, r1: 1, escala: true },
      {
        p: 'particulas',
        cor: 0x9a7e56,
        vida: 0,
        sprite: 'fumaca',
        forma: 'converge',
        raioE: 2.2,
        n: 12,
        fumaca: true,
        tam: [0.4, 0.6],
        vidaP: [0.7, 0.9],
        alfa: 0.7,
      },
      {
        p: 'particulas',
        cor: 0xb8946a,
        vida: 0,
        sprite: 'lasca',
        forma: 'anel',
        raioE: 1.5,
        n: 14,
        fumaca: true,
        vel: -1.2,
        grav: 2,
        tam: [0.08, 0.12],
        vidaP: [0.6, 0.9],
      },
    ],
  },
  eclipse: {
    brilha: true,
    camadas: [
      { p: 'esfera', cor: 0xd8c8ff, vida: 0.9, estilo: 'eclipse', r0: 2.2, r1: 0.5, y: 0.4 },
      { p: 'anel', cor: 0xfff2d0, vida: 0.55, estilo: 'onda', em: 'chao', r0: 0.3, r1: 3.6, atraso: 0.7 },
      { p: 'particulas', cor: 0xfff2d0, vida: 0, sprite: 'estrela', forma: 'converge', raioE: 2.4, n: 18, tam: [0.14, 0.22], vidaP: [0.45, 0.55] },
      {
        p: 'particulas',
        cor: 0x8a6ad8,
        vida: 0,
        sprite: 'brilho',
        forma: 'esfera',
        n: 24,
        vel: 6,
        arrasto: 2,
        tam: [0.16, 0.26],
        vidaP: [0.4, 0.7],
        atraso: 0.7,
      },
    ],
    tela: { clarao: 0.35, cor: 0x1a1428 },
  },
};

// ---------- Combate 2.0: aparar, guarda, esquiva, contra-golpe, postura, marca ----------

export type EfeitoCombateId = 'aparoPerfeito' | 'guarda' | 'esquivaPerfeita' | 'contraGolpe' | 'posturaQuebrada' | 'marcaElemental';

export const EFEITO_COMBATE: Record<EfeitoCombateId, EfeitoFx> = {
  aparoPerfeito: {
    brilha: false,
    camadas: [
      { p: 'disco', cor: 0xfff4d0, vida: 0.12, estilo: 'brilho', em: 'ar', r0: 0.4, r1: 1.5, y: 1 },
      { p: 'anel', cor: 0xffffff, vida: 0.3, estilo: 'fino', em: 'ar', r0: 0.3, r1: 2.1, y: 1 },
      { p: 'anel', cor: 0xffe27a, vida: 0.35, estilo: 'onda', em: 'ar', r0: 0.2, r1: 1.5, y: 1, atraso: 0.04 },
      {
        p: 'particulas',
        cor: 0xffe8a8,
        vida: 0,
        sprite: 'faisca',
        forma: 'esfera',
        n: 26,
        vel: 10,
        grav: 8,
        arrasto: 2,
        tam: [0.16, 0.28],
        vidaP: [0.25, 0.5],
        y: 1,
      },
      { p: 'particulas', cor: 0xffffff, vida: 0, sprite: 'estrela', forma: 'esfera', n: 6, vel: 2, arrasto: 3, tam: [0.28, 0.4], vidaP: [0.2, 0.35], y: 1 },
    ],
  },
  guarda: {
    brilha: false,
    camadas: [
      { p: 'disco', cor: 0xd8c8a0, vida: 0.08, estilo: 'brilho', em: 'ar', r0: 0.2, r1: 0.5, y: 1, alfa: 0.7 },
      {
        p: 'particulas',
        cor: 0xd8c8a0,
        vida: 0,
        sprite: 'faisca',
        forma: 'esfera',
        n: 8,
        vel: 5,
        grav: 8,
        arrasto: 2,
        tam: [0.08, 0.12],
        vidaP: [0.15, 0.3],
        y: 1,
      },
    ],
  },
  esquivaPerfeita: {
    brilha: false,
    camadas: [
      { p: 'fita', cor: 0x9fd8ff, vida: 0.45, segue: true, r1: 0.45, y: 0.8 },
      { p: 'anel', cor: 0x9fd8ff, vida: 0.4, estilo: 'fino', em: 'chao', r0: 0.3, r1: 2 },
    ],
    fantasmas: 3,
  },
  contraGolpe: {
    brilha: false,
    camadas: [{ p: 'anel', cor: 0xffd27a, vida: 0.3, estilo: 'fino', em: 'ar', r0: 1.2, r1: 0.4, y: 1 }],
    sustenta: {
      chave: 'contra',
      camadas: [
        {
          p: 'particulas',
          cor: 0xffd27a,
          vida: 0.5,
          sprite: 'brilho',
          forma: 'cima',
          raioE: 0.5,
          n: 6,
          vel: 1.2,
          tam: [0.08, 0.14],
          vidaP: [0.4, 0.6],
          segue: true,
        },
        { p: 'esfera', cor: 0xffc860, vida: 0.6, estilo: 'fresnel', r1: 0.9, y: 0.9, segue: true, alfa: 0.45 },
      ],
    },
  },
  posturaQuebrada: {
    brilha: false,
    camadas: [
      { p: 'anel', cor: 0xfff0a0, vida: 0.45, estilo: 'ruido', em: 'ar', r0: 0.5, r1: 2.2, y: 1 },
      { p: 'lascas', cor: 0xe8e0c8, vida: 0.7, estilo: 'vidro', n: 8, r1: 1.1, alt: 0.6, y: 0.6 },
      {
        p: 'particulas',
        cor: 0xffe8a8,
        vida: 0,
        sprite: 'faisca',
        forma: 'esfera',
        n: 16,
        vel: 7,
        grav: 6,
        arrasto: 2,
        tam: [0.1, 0.16],
        vidaP: [0.3, 0.5],
        y: 1,
      },
    ],
    sustenta: {
      chave: 'postura',
      camadas: [
        {
          p: 'particulas',
          cor: 0xffe27a,
          vida: 0.5,
          sprite: 'estrela',
          forma: 'espiral',
          raioE: 0.55,
          n: 3,
          vel: 0,
          tam: [0.2, 0.26],
          vidaP: [0.7, 0.9],
          y: 0.25,
          topo: true,
          segue: true,
        },
      ],
    },
  },
  marcaElemental: {
    brilha: true,
    camadas: [{ p: 'anel', cor: 'el', vida: MARCA_MS / 1000, estilo: 'runas', em: 'chao', r1: 0.8, segue: true, alfa: 0.75 }],
  },
};

// ---------- Golpes do combo e ações dos papéis ----------

/** Corte do golpe corpo a corpo (não é magia: não brilha). Leve, pesado e o último da corrente. */
export const EFEITO_GOLPE: Record<'leve' | 'pesado' | 'fim', EfeitoFx> = {
  leve: {
    brilha: false,
    camadas: [{ p: 'corte', cor: 0xfff1d6, vida: 0.18, estilo: 'arco', r1: 1.3, inclina: -0.3, alfa: 0.85 }],
  },
  pesado: {
    brilha: false,
    camadas: [
      { p: 'corte', cor: 0xfff1d6, vida: 0.24, estilo: 'arco', r1: 1.7, inclina: 0.5 },
      { p: 'anel', cor: 0xe8dcc0, vida: 0.3, estilo: 'fino', em: 'chao', r0: 0.3, r1: 1.6, alfa: 0.7 },
    ],
  },
  fim: {
    brilha: false,
    camadas: [
      { p: 'corte', cor: 0xffffff, vida: 0.28, estilo: 'arco', r1: 2, inclina: 0.15 },
      { p: 'anel', cor: 0xe8dcc0, vida: 0.4, estilo: 'onda', em: 'chao', r0: 0.3, r1: 2.2, alfa: 0.8 },
      {
        p: 'particulas',
        cor: 0xb8a890,
        vida: 0,
        sprite: 'fumaca',
        forma: 'anel',
        raioE: 0.6,
        n: 8,
        fumaca: true,
        vel: 3,
        arrasto: 2,
        tam: [0.35, 0.5],
        vidaP: [0.5, 0.8],
        cresce: 1.8,
        alfa: 0.55,
        em: 'chao',
      },
    ],
  },
};

export type AcaoPapelFx = 'disparo' | 'cura' | 'curaInterrompida' | 'proteger' | 'ordem' | 'fuga' | 'moralQuebrada';

/** Sinal visual das ações dos papéis (fase 32): curta e sobre quem age. */
export const EFEITO_PAPEL: Record<AcaoPapelFx, EfeitoFx | null> = {
  disparo: { brilha: false, camadas: [{ p: 'disco', cor: 0xffe0a0, vida: 0.15, estilo: 'brilho', em: 'ar', r0: 0.2, r1: 0.7, y: -0.2, topo: true }] },
  cura: {
    brilha: true,
    camadas: [
      { p: 'anel', cor: 0x7dffa0, vida: 0.9, estilo: 'runas', em: 'chao', r1: 1.2 },
      {
        p: 'particulas',
        cor: 0x9dffb8,
        vida: 0,
        sprite: 'estrela',
        forma: 'espiral',
        raioE: 0.7,
        n: 12,
        vel: 1.4,
        tam: [0.12, 0.2],
        vidaP: [0.7, 1],
        emite: 0.6,
      },
    ],
  },
  curaInterrompida: {
    brilha: false,
    camadas: [
      {
        p: 'particulas',
        cor: 0x9a9a9a,
        vida: 0,
        sprite: 'fumaca',
        forma: 'esfera',
        n: 6,
        fumaca: true,
        vel: 1.5,
        tam: [0.3, 0.4],
        vidaP: [0.4, 0.6],
        cresce: 1.6,
        alfa: 0.6,
        topo: true,
      },
    ],
  },
  proteger: { brilha: false, camadas: [{ p: 'anel', cor: 0xffe27a, vida: 0.35, estilo: 'fino', em: 'frente', r0: 0.4, r1: 1.1, alfa: 0.8 }] },
  ordem: { brilha: false, camadas: [{ p: 'anel', cor: 0xff5a3a, vida: 0.6, estilo: 'onda', em: 'chao', r0: 0.5, r1: 8, alfa: 0.7 }] },
  fuga: {
    brilha: false,
    camadas: [
      {
        p: 'particulas',
        cor: 0xb8a890,
        vida: 0,
        sprite: 'fumaca',
        forma: 'anel',
        raioE: 0.4,
        n: 6,
        fumaca: true,
        vel: 2,
        arrasto: 2,
        tam: [0.3, 0.45],
        vidaP: [0.4, 0.7],
        cresce: 1.6,
        alfa: 0.5,
        em: 'chao',
      },
    ],
  },
  moralQuebrada: {
    brilha: false,
    camadas: [
      {
        p: 'particulas',
        cor: 0x8a8a9a,
        vida: 0,
        sprite: 'fumaca',
        forma: 'cima',
        n: 5,
        fumaca: true,
        vel: 0.8,
        tam: [0.3, 0.4],
        vidaP: [0.8, 1.1],
        cresce: 1.8,
        alfa: 0.6,
        topo: true,
      },
    ],
  },
};

// ---------- Aviso de golpe por tipo de defesa ----------

export type DefesaFx = 'aparavel' | 'esquivavel' | 'area';

/** Cor do aviso por defesa (a mesma do COR_DEFESA da fase 32). */
export const COR_AVISO: Record<DefesaFx, number> = { aparavel: 0xffd23a, esquivavel: 0xff3b30, area: 0xff8a1f };

/** Camadas do aviso: tamanho em "escala" (× alcance do golpe) e vida = o aviso do evento. */
export const EFEITO_AVISO: Record<DefesaFx, EfeitoFx> = {
  aparavel: {
    brilha: false,
    camadas: [
      { p: 'anel', cor: COR_AVISO.aparavel, vida: 'evento', estilo: 'fechando', em: 'chao', r0: 2.6, r1: 0.8 },
      { p: 'anel', cor: COR_AVISO.aparavel, vida: 'evento', estilo: 'fino', em: 'chao', r1: 0.8, alfa: 0.9 },
      { p: 'disco', cor: COR_AVISO.aparavel, vida: 0.3, estilo: 'brilho', em: 'ar', r0: 0.2, r1: 0.9, y: 0.5, topo: true },
    ],
  },
  esquivavel: {
    brilha: false,
    camadas: [
      { p: 'disco', cor: COR_AVISO.esquivavel, vida: 'evento', estilo: 'setas', em: 'chao', r1: 1, escala: true },
      { p: 'disco', cor: COR_AVISO.esquivavel, vida: 0.3, estilo: 'brilho', em: 'ar', r0: 0.2, r1: 0.9, y: 0.5, topo: true },
    ],
  },
  area: {
    brilha: false,
    camadas: [
      { p: 'disco', cor: COR_AVISO.area, vida: 'evento', estilo: 'listras', em: 'chao', r1: 1, escala: true },
      { p: 'disco', cor: COR_AVISO.area, vida: 0.3, estilo: 'brilho', em: 'ar', r0: 0.2, r1: 0.9, y: 0.5, topo: true },
    ],
  },
};

// ---------- Chefes novos ----------

export type AcaoChefeFx =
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

/** Efeito de cada ação de chefe. 'el' é a cor do elemento do chefe. `null` = sem efeito próprio (outro evento já desenha). */
export const EFEITO_CHEFE: Record<AcaoChefeFx, EfeitoFx | null> = {
  fase: {
    brilha: true,
    camadas: [
      { p: 'anel', cor: 'el', vida: 0.8, estilo: 'onda', em: 'chao', r0: 0.5, r1: 9 },
      { p: 'anel', cor: 'el2', vida: 0.8, estilo: 'ruido', em: 'chao', r0: 0.5, r1: 7, atraso: 0.15 },
      { p: 'pilar', cor: 'el', vida: 0.9, estilo: 'vento', r0: 1.6, r1: 2.4, alt: 6, alfa: 0.7 },
      { p: 'particulas', cor: 'el2', vida: 0, sprite: 'faisca', forma: 'anel', raioE: 1, n: 40, vel: 10, arrasto: 2, tam: [0.14, 0.24], vidaP: [0.4, 0.7] },
    ],
    calor: { forca: 1, s: 1, raio: 6 },
  },
  escondeu: {
    brilha: false,
    camadas: [
      { p: 'esfera', cor: 0xcfdccf, vida: 0.6, estilo: 'dissolve', r0: 1.6, r1: 2.6, y: 1.2, alfa: 0.8 },
      {
        p: 'particulas',
        cor: 0xd8e4d8,
        vida: 0,
        sprite: 'fumaca',
        forma: 'esfera',
        n: 22,
        fumaca: true,
        vel: 2.4,
        arrasto: 1.6,
        tam: [0.9, 1.3],
        vidaP: [1, 1.6],
        cresce: 2.2,
        alfa: 0.7,
        y: 1,
      },
    ],
    sustenta: {
      chave: 'nevoa',
      camadas: [
        { p: 'disco', cor: 0xcfdccf, vida: 6, estilo: 'nevoa', em: 'chao', r1: 11, y: 0.5, alfa: 0.6 },
        { p: 'disco', cor: 0xdfe8df, vida: 7.5, estilo: 'nevoa', em: 'chao', r1: 10, y: 1.4, alfa: 0.45 },
        { p: 'disco', cor: 0xe8efe8, vida: 9, estilo: 'nevoa', em: 'chao', r1: 9, y: 2.4, alfa: 0.35 },
        {
          p: 'particulas',
          cor: 0xd8e4d8,
          vida: 1,
          sprite: 'fumaca',
          forma: 'anel',
          raioE: 6,
          n: 4,
          fumaca: true,
          vel: 0.3,
          tam: [1.6, 2.2],
          vidaP: [2.5, 3.5],
          cresce: 1.5,
          alfa: 0.35,
          y: 0.8,
        },
      ],
    },
  },
  revelou: {
    brilha: false,
    camadas: [
      { p: 'anel', cor: 0xdfe8df, vida: 0.7, estilo: 'onda', em: 'chao', r0: 1, r1: 10 },
      {
        p: 'particulas',
        cor: 0xe8efe8,
        vida: 0,
        sprite: 'fumaca',
        forma: 'anel',
        raioE: 2,
        n: 18,
        fumaca: true,
        vel: 7,
        arrasto: 1.5,
        tam: [0.9, 1.2],
        vidaP: [0.7, 1],
        cresce: 1.8,
        alfa: 0.6,
        y: 0.8,
      },
      { p: 'particulas', cor: 0x5fb8ff, vida: 0, sprite: 'gota', forma: 'esfera', n: 16, vel: 5, grav: 10, tam: [0.12, 0.2], vidaP: [0.4, 0.7], y: 1.4 },
    ],
    encerra: ['nevoa'],
  },
  voou: {
    brilha: false,
    camadas: [
      { p: 'anel', cor: 0xd8d0c0, vida: 0.6, estilo: 'ruido', em: 'chao', r0: 0.8, r1: 5 },
      {
        p: 'particulas',
        cor: 0xc8b898,
        vida: 0,
        sprite: 'fumaca',
        forma: 'anel',
        raioE: 1.2,
        n: 16,
        fumaca: true,
        vel: 6,
        arrasto: 2,
        tam: [0.6, 0.9],
        vidaP: [0.6, 1],
        cresce: 2,
        alfa: 0.6,
      },
      {
        p: 'particulas',
        cor: 0xe8e0d0,
        vida: 0,
        sprite: 'pena',
        forma: 'esfera',
        n: 12,
        vel: 3,
        grav: 1.5,
        arrasto: 1.5,
        tam: [0.2, 0.3],
        vidaP: [1, 1.5],
        y: 1.5,
      },
    ],
    sustenta: {
      chave: 'voo',
      camadas: [
        { p: 'fita', cor: 0xe8fff6, vida: 99, segue: true, r1: 0.22, y: 0.6 },
        { p: 'pilar', cor: 0x9be8d0, vida: 1.2, estilo: 'vento', r0: 1.6, r1: 1.2, alt: 3, y: -2, segue: true, alfa: 0.4 },
        { p: 'particulas', cor: 0xe8e0d0, vida: 1, sprite: 'pena', forma: 'esfera', n: 2, vel: 1, grav: 1, tam: [0.18, 0.26], vidaP: [1, 1.4], segue: true },
      ],
    },
  },
  pousou: {
    brilha: false,
    camadas: [
      { p: 'anel', cor: 0xd8d0c0, vida: 0.5, estilo: 'ruido', em: 'chao', r0: 0.8, r1: 4 },
      {
        p: 'particulas',
        cor: 0xc8b898,
        vida: 0,
        sprite: 'fumaca',
        forma: 'anel',
        raioE: 1,
        n: 12,
        fumaca: true,
        vel: 4,
        arrasto: 2,
        tam: [0.5, 0.8],
        vidaP: [0.6, 0.9],
        cresce: 1.8,
        alfa: 0.55,
      },
    ],
    encerra: ['voo'],
  },
  cravou: {
    brilha: false,
    camadas: [
      { p: 'disco', cor: 0x5a4a38, vida: 2.2, estilo: 'rachado', em: 'chao', r1: 3, alfa: 0.9 },
      { p: 'lascas', cor: 0x9c8a6a, vida: 1.6, estilo: 'pedra', n: 9, r1: 2.2, alt: 1.3 },
      { p: 'anel', cor: 0xfff0c0, vida: 0.5, estilo: 'onda', em: 'chao', r0: 0.5, r1: 6 },
      {
        p: 'particulas',
        cor: 0xb8a888,
        vida: 0,
        sprite: 'fumaca',
        forma: 'anel',
        raioE: 1,
        n: 24,
        fumaca: true,
        vel: 6,
        arrasto: 2,
        tam: [0.7, 1],
        vidaP: [0.8, 1.3],
        cresce: 2.2,
        alfa: 0.75,
      },
      { p: 'particulas', cor: 0x8a7a5a, vida: 0, sprite: 'lasca', forma: 'esfera', n: 18, fumaca: true, vel: 8, grav: 16, tam: [0.16, 0.3], vidaP: [0.6, 1] },
    ],
    encerra: ['voo'],
  },
  escudo: {
    brilha: true,
    camadas: [
      { p: 'esfera', cor: 0xffc24a, vida: 0.5, estilo: 'fresnel', r0: 0.5, r1: 2.6, y: 1.4, alfa: 0.7 },
      { p: 'particulas', cor: 0xfff2c8, vida: 0, sprite: 'estrela', forma: 'converge', raioE: 3, n: 20, tam: [0.16, 0.24], vidaP: [0.4, 0.5], y: 1.4 },
    ],
    sustenta: {
      chave: 'escudo',
      camadas: [
        { p: 'esfera', cor: 0xffc24a, vida: 2, estilo: 'hex', r1: 2.4, y: 1.4, segue: true, alfa: 0.65 },
        {
          p: 'particulas',
          cor: 0xfff6d8,
          vida: 1,
          sprite: 'estrela',
          forma: 'espiral',
          raioE: 2.2,
          n: 3,
          vel: 0.6,
          tam: [0.12, 0.18],
          vidaP: [0.9, 1.2],
          segue: true,
        },
      ],
    },
  },
  escudoQuebrado: {
    brilha: true,
    camadas: [
      { p: 'lascas', cor: 0xfff2c8, vida: 0.9, estilo: 'vidro', n: 14, r1: 2.6, alt: 0.9, y: 1 },
      { p: 'esfera', cor: 0xffffff, vida: 0.25, estilo: 'solido', r0: 1.5, r1: 3, y: 1.4 },
      {
        p: 'particulas',
        cor: 0xfff6d8,
        vida: 0,
        sprite: 'lasca',
        forma: 'esfera',
        n: 30,
        vel: 8,
        grav: 8,
        arrasto: 1,
        tam: [0.12, 0.2],
        vidaP: [0.5, 0.9],
        y: 1.4,
      },
    ],
    tela: { clarao: 0.35, cor: 0xfff6d8 },
    encerra: ['escudo'],
  },
  espelhos: {
    brilha: true,
    camadas: [{ p: 'anel', cor: 0xf0f4ff, vida: 0.6, estilo: 'fino', em: 'chao', r0: 0.5, r1: 6 }],
    sustenta: {
      chave: 'espelhos',
      em: 'reflexos',
      camadas: [
        { p: 'pilar', cor: 0xe8f0ff, vida: 1.6, estilo: 'luz', r1: 0.35, alt: 4.5, alfa: 0.55 },
        { p: 'particulas', cor: 0xffffff, vida: 1, sprite: 'estrela', forma: 'cima', raioE: 0.4, n: 2, vel: 1, tam: [0.12, 0.18], vidaP: [0.8, 1.1] },
      ],
    },
  },
  espelhoQuebrado: {
    brilha: true,
    camadas: [
      { p: 'lascas', cor: 0xe8f0ff, vida: 0.8, estilo: 'vidro', n: 10, r1: 1.2, alt: 0.8, y: 1.2 },
      { p: 'particulas', cor: 0xffffff, vida: 0, sprite: 'lasca', forma: 'esfera', n: 24, vel: 7, grav: 9, tam: [0.1, 0.18], vidaP: [0.5, 0.8], y: 1.4 },
      { p: 'disco', cor: 0xf0f4ff, vida: 0.15, estilo: 'brilho', em: 'ar', r0: 0.5, r1: 2, y: 1.4 },
    ],
  },
  guardaQuebrada: {
    brilha: false,
    camadas: [
      { p: 'lascas', cor: 0x6f8a5a, vida: 1, estilo: 'pedra', n: 10, r1: 1.6, alt: 0.9, y: 0.8 },
      {
        p: 'particulas',
        cor: 0xffe8a8,
        vida: 0,
        sprite: 'faisca',
        forma: 'esfera',
        n: 30,
        vel: 10,
        grav: 8,
        arrasto: 2,
        tam: [0.12, 0.22],
        vidaP: [0.3, 0.6],
        y: 1.2,
      },
      { p: 'anel', cor: 0xfff0a0, vida: 0.5, estilo: 'onda', em: 'ar', r0: 0.5, r1: 3, y: 1.2 },
    ],
  },
  exposto: {
    brilha: false,
    camadas: [
      { p: 'disco', cor: 0xffe27a, vida: 0.4, estilo: 'brilho', em: 'ar', r0: 0.3, r1: 1.2, y: 0.6, topo: true },
      {
        p: 'particulas',
        cor: 0xffe27a,
        vida: 0,
        sprite: 'estrela',
        forma: 'espiral',
        raioE: 0.9,
        n: 10,
        vel: 1,
        tam: [0.16, 0.24],
        vidaP: [0.7, 1],
        y: 0.5,
        topo: true,
      },
    ],
  },
  /** A marca do próprio elemento: o evento `marcaElemental` não vem junto, então desenha aqui. */
  marca: {
    brilha: true,
    camadas: [{ p: 'anel', cor: 'el', vida: MARCA_MS / 1000, estilo: 'runas', em: 'chao', r1: 2, segue: true, alfa: 0.7 }],
  },
  furia: {
    brilha: true,
    camadas: [
      { p: 'anel', cor: 0xff3b30, vida: 0.7, estilo: 'onda', em: 'chao', r0: 0.5, r1: 6 },
      { p: 'particulas', cor: 0xff5a3a, vida: 0, sprite: 'chama', forma: 'espiral', raioE: 1.6, n: 24, vel: 2, tam: [0.3, 0.5], vidaP: [0.6, 0.9] },
    ],
    calor: { forca: 0.7, s: 1, raio: 4 },
  },
};

/** Cor do campo deixado por uma reação (para conferir com os dados das regras). */
export const corDoCampo = (id: ReacaoId): number | null => {
  const c = REACOES[id].campo;
  return c ? CAMPOS[c.id].cor : null;
};

/** Chefes que voam, se escondem ou têm escudo (para a página de teste montar a cena certa). */
export const CHEFE_MECANICA: Record<ChefeId, string> = {
  brumagoa: L('mundo.vfxCombate.chefeMecanica.brumagoa'),
  altaneiro: 'voo',
  grilhao: 'guarda',
  lumiara: L('mundo.vfxCombate.chefeMecanica.lumiara'),
};

/** Assinatura visual de um efeito: as primitivas e estilos, em ordem (teste de "nenhuma reação igual"). */
export function assinaturaFx(e: EfeitoFx): string {
  return e.camadas.map((c) => `${c.p}:${c.estilo ?? c.sprite ?? ''}`).join('+');
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(CLARAO_REDUZIDO, EFEITO_REACAO, EFEITO_COMBATE, EFEITO_GOLPE, EFEITO_PAPEL, COR_AVISO, EFEITO_AVISO, EFEITO_CHEFE, CHEFE_MECANICA);
