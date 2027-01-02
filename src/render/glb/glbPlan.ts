/**
 * Genoma → plano de montagem do GLB (fase 26). Puro, sem three: testado no Node.
 *
 * O GLB de cada base traz o corpo e TODAS as peças variantes. O plano diz quais peças aparecem (uma por encaixe, a que
 * o genoma pede, com as exclusivas de chefe trocadas pela peça normal maior), o nariz do rosto, a escala de cada peça
 * (nível da parte) e a escala por papel de osso (proporção do genoma contra o modelo canônico).
 */
import type { BaseId, Genome, PartId, PartSlot } from '../../data/body';
import { renderPart } from '../../data/body';
import { faceGenomeOf, faceSignature, type FaceGenome } from '../sculpt/faceGenome';
import { recipe, tierScale, type SculptSpec } from '../sculpt/recipes';
import { boneNames, canonGenome, EMPTY_OF, GLB_NOSES, GLB_SLOTS, NEUTRAL_FACE } from './glbKit';

/** Nível das peças no modelo canônico (canonGenome usa tier 2). */
const CANON_TIER_SCALE = 1.14;

export type GlbLod = 'alto' | 'baixo';
export const GLB_FILE = (base: BaseId, lod: GlbLod) => `${base}${lod === 'baixo' ? '_baixo' : ''}.glb`;

/** Nome de cada peça dentro do GLB. */
export const pieceName = (slot: PartSlot, id: PartId) => `parte.${slot}.${id}`;
export const noseName = (style: string) => `nariz.${style}`;
export const BODY_PIECE = 'corpo';

export interface GlbPiece {
  name: string;
  slot: PartSlot | 'corpo' | 'nariz';
  /** Escala extra da peça (nível da parte), em volta do osso. */
  scale: number;
}

export interface GlbPlan {
  base: BaseId;
  pieces: GlbPiece[];
  /** Escala por papel de osso: cabeça, tronco, braços, pernas e cauda. */
  boneScale: Record<string, number>;
  face: FaceGenome;
  /** Assinatura da montagem: base, peças, níveis, cores, escalas e rosto. */
  signature: string;
}

const CANON = new Map<BaseId, SculptSpec>();
export function canonSpec(base: BaseId): SculptSpec {
  let s = CANON.get(base);
  if (!s) CANON.set(base, (s = recipe(canonGenome(base), NEUTRAL_FACE)));
  return s;
}

/** Papel do osso → grupo de escala. */
export function scaleGroup(role: string): 'cabeca' | 'bracos' | 'pernas' | 'cauda' | 'tronco' {
  if (role === 'head' || role === 'jaw' || role === 'ear') return 'cabeca';
  if (role === 'armU' || role === 'armL' || role === 'hand') return 'bracos';
  if (role === 'legU' || role === 'legL' || role === 'foot') return 'pernas';
  if (role === 'tail') return 'cauda';
  return 'tronco';
}

const r3 = (v: number) => Math.round(v * 1000) / 1000;

export function glbPlan(g: Genome, spec: SculptSpec = recipe(g)): GlbPlan {
  const canon = canonSpec(g.base);
  const k = (a: number, b: number) => r3(a / Math.max(1e-6, b));
  const shape = g.shape ?? { head: 1, limbs: 1, tail: 1 };
  const boneScale = {
    cabeca: k(spec.face.r, canon.face.r),
    tronco: k(spec.dims.torsoR, canon.dims.torsoR),
    bracos: k(spec.dims.armR, canon.dims.armR),
    pernas: k(spec.dims.legR, canon.dims.legR),
    cauda: r3(k(spec.dims.torsoR, canon.dims.torsoR) * shape.tail),
  };
  const pieces: GlbPiece[] = [{ name: BODY_PIECE, slot: 'corpo', scale: 1 }];
  for (const slot of GLB_SLOTS) {
    const gene = g.parts[slot];
    const id = renderPart(gene.id);
    // Encaixe vazio sem peça própria (semChifre, semBraco, lisa, redonda): nada a mostrar.
    if (id === EMPTY_OF[slot] && slot !== 'orelhas' && slot !== 'cauda') continue;
    pieces.push({ name: pieceName(slot, id), slot, scale: r3(tierScale(gene) / CANON_TIER_SCALE) });
  }
  const face = spec.face.gene ?? faceGenomeOf(g);
  if ((GLB_NOSES as readonly string[]).includes(face.nose.style)) pieces.push({ name: noseName(face.nose.style), slot: 'nariz', scale: r3(face.nose.size) });
  const pal = g.palette;
  const signature = [
    g.base,
    g.stage,
    pieces.map((p) => `${p.name}*${p.scale}`).join(','),
    [pal.body, pal.belly, pal.accent, pal.core].join('.'),
    Object.values(boneScale).join('.'),
    faceSignature(face),
    g.tint ? JSON.stringify(g.tint) : '',
  ].join('|');
  return { base: g.base, pieces, boneScale, face, signature };
}

/** Nomes dos ossos do genoma (os mesmos do GLB) → índice no esqueleto do esculpido. */
export function boneIndex(spec: SculptSpec): Map<string, number> {
  return new Map(boneNames(spec.bones).map((n, i) => [n, i]));
}
