/**
 * Kit de modelagem das bases em GLB (fases 25 e 26). Código puro, sem three.
 *
 * A "escultura" de cada base é a receita autoral (recipes.ts) de um genoma canônico (estágio 3, proporções 1, rosto
 * neutro). Daqui saem, por base: o esqueleto com nomes estáveis, as primitivas do corpo e, separadas por encaixe, as
 * primitivas e tubos de cada peça. O script do Blender (tools/pipeline/blender/build_bases.py) lê isso de
 * tools/pipeline/blender/receitas.json, faz a retopologia (pele de Skin com anéis nas juntas, projetada na escultura),
 * os pesos, as shape keys e exporta o GLB. O jogo usa os mesmos nomes de osso para ligar o GLB ao esqueleto do genoma.
 */
import { BASE_IDS, gene, partsOfSlot, renderPart, EXCLUSIVE_PARTS, type BaseId, type Genome, type PartId, type PartSlot } from '../../data/body';
import { makeGenome, NEUTRAL_LOOK } from '../../systems/body';
import type { Prim, TubeSpec, V3 } from '../sculpt/field';
import { REGION } from '../sculpt/field';
import { handFace, type FaceGenome, type NoseStyle } from '../sculpt/faceGenome';
import { recipe, type BoneSpec, type SculptSpec } from '../sculpt/recipes';

export const CANON_STAGE = 3;
export const GLB_SLOTS: readonly PartSlot[] = ['cabeca', 'chifres', 'orelhas', 'bracos', 'costas', 'cauda'];
/** Encaixe vazio: o que o corpo tem quando a parte "não existe" ainda. */
export const EMPTY_OF: Record<PartSlot, PartId> = {
  cabeca: 'redonda',
  chifres: 'semChifre',
  orelhas: 'orelha',
  bracos: 'semBraco',
  costas: 'lisa',
  cauda: 'curta',
};
/** Narizes que mudam o contorno da cabeça (o resto do rosto é do FaceRig). */
export const GLB_NOSES: readonly NoseStyle[] = ['focinho', 'tromba', 'chato'];

/** Rosto neutro para modelar: dois olhos, nariz de botão, bochechas 1. */
export const NEUTRAL_FACE: FaceGenome = handFace({ nose: { style: 'botao' }, cheeks: 1 });

/** Nome estável de cada osso: papel, lado (.L/.R), elo da cadeia e, se repetir, a ordem (#1, #2). */
export function boneNames(bones: BoneSpec[]): string[] {
  const seen = new Map<string, number>();
  return bones.map((b) => {
    const base = `${b.role}${b.side > 0 ? '.L' : b.side < 0 ? '.R' : ''}${b.chain !== undefined ? `.${b.chain}` : ''}`;
    const n = seen.get(base) ?? 0;
    seen.set(base, n + 1);
    return n ? `${base}#${n}` : base;
  });
}

/** Genoma canônico de uma base (as partes pedidas; o resto vazio). */
export function canonGenome(base: BaseId, parts: Partial<Record<PartSlot, PartId>> = {}): Genome {
  const genes: Partial<Record<PartSlot, ReturnType<typeof gene>>> = {};
  for (const slot of GLB_SLOTS) genes[slot] = gene(parts[slot] ?? EMPTY_OF[slot], 2);
  const g = makeGenome(NEUTRAL_LOOK, 'fera', base, CANON_STAGE, 0, genes);
  g.bulk = 1;
  g.shape = { head: 1, limbs: 1, tail: 1 };
  return g;
}

export type Region = 'body' | 'belly' | 'accent' | 'dark' | 'core' | 'light' | 'mouth';
const REGION_NAME: Region[] = ['body', 'belly', 'accent', 'dark', 'core', 'light', 'mouth'];

export interface KitPrim {
  a: V3;
  b?: V3;
  r: number;
  r2?: number;
  scale?: V3;
  k: number;
  bone: string;
  region: Region;
  pattern?: number;
}
export interface KitTube {
  pts: V3[];
  radii: number[];
  region: Region;
  bone: string;
  round?: boolean;
  glow?: number;
}
export interface KitPiece {
  prims: KitPrim[];
  tubes: KitTube[];
}
export interface KitBone {
  name: string;
  parent: string | null;
  pos: V3;
}
export interface BaseKit {
  base: BaseId;
  bones: KitBone[];
  /** Cabeça canônica: centro, raio e a boca (frações do raio, como em SculptSpec.face). */
  head: { c: V3; r: number; mouthY: number; mouthZ: number };
  torsoR: number;
  hover: number;
  body: KitPiece;
  /** slot → peça → o que ela acrescenta ao corpo. */
  parts: Record<string, Record<string, KitPiece>>;
  noses: Record<string, KitPiece>;
}

const r4 = (v: number) => Math.round(v * 1e4) / 1e4;
const v3 = (v: V3): V3 => [r4(v[0]), r4(v[1]), r4(v[2])];

function kitPrim(p: Prim, names: string[]): KitPrim {
  const o: KitPrim = { a: v3(p.a), r: r4(p.r), k: r4(p.k), bone: names[p.bone], region: REGION_NAME[p.region] };
  if (p.b) o.b = v3(p.b);
  if (p.r2 !== undefined) o.r2 = r4(p.r2);
  if (p.scale) o.scale = v3(p.scale);
  if (p.pattern !== undefined) o.pattern = p.pattern;
  return o;
}

/** A região de um tubo, pela cor (a paleta canônica tem uma cor por região; cor desconhecida = detalhe tingido). */
function tubeRegion(t: TubeSpec, spec: SculptSpec): Region {
  const same = (a: V3, b: V3) => Math.abs(a[0] - b[0]) + Math.abs(a[1] - b[1]) + Math.abs(a[2] - b[2]) < 1e-6;
  for (const id of [REGION.dark, REGION.core, REGION.light, REGION.accent, REGION.belly, REGION.body])
    if (spec.colors[id] && same(t.color, spec.colors[id])) return REGION_NAME[id];
  return 'accent';
}

function kitTube(t: TubeSpec, names: string[], spec: SculptSpec): KitTube {
  const o: KitTube = { pts: t.pts.map(v3), radii: t.radii.map(r4), region: tubeRegion(t, spec), bone: names[t.bone] };
  if (t.round) o.round = true;
  if (t.glow) o.glow = t.glow;
  return o;
}

interface Flat {
  prims: KitPrim[];
  tubes: KitTube[];
  names: string[];
  spec: SculptSpec;
}
function flat(g: Genome, face: FaceGenome = NEUTRAL_FACE): Flat {
  const spec = recipe(g, face);
  const names = boneNames(spec.bones);
  // Órbitas (cortes) ficam de fora: o GLB não tem órbita, o olho do FaceRig senta na pele.
  return { prims: spec.prims.filter((p) => !p.carve).map((p) => kitPrim(p, names)), tubes: spec.tubes.map((t) => kitTube(t, names, spec)), names, spec };
}

/** O que `b` tem a mais que `a` (multiconjunto por conteúdo). */
function diff<T>(b: T[], a: T[]): T[] {
  const count = new Map<string, number>();
  for (const x of a) count.set(JSON.stringify(x), (count.get(JSON.stringify(x)) ?? 0) + 1);
  const out: T[] = [];
  for (const x of b) {
    const k = JSON.stringify(x);
    const n = count.get(k) ?? 0;
    if (n > 0) count.set(k, n - 1);
    else out.push(x);
  }
  return out;
}

/** Peças que o GLB traz por encaixe (as exclusivas dos chefes usam a peça normal, maior). */
export const glbPartsOf = (slot: PartSlot): PartId[] =>
  partsOfSlot(slot)
    .map((p) => p.id)
    .filter((id) => !EXCLUSIVE_PARTS.includes(id));

export function baseKit(base: BaseId): BaseKit {
  const empty = flat(canonGenome(base));
  // Esqueleto: a união dos ossos de todas as variantes (as asas criam ossos próprios).
  const bones = new Map<string, KitBone>();
  const addBones = (f: Flat) =>
    f.spec.bones.forEach((b, i) => {
      if (!bones.has(f.names[i])) bones.set(f.names[i], { name: f.names[i], parent: b.parent >= 0 ? f.names[b.parent] : null, pos: v3(b.pos) });
    });
  addBones(empty);
  const onEar = (x: { bone: string }) => x.bone.startsWith('ear.');
  const onTail = (x: { bone: string }) => base !== 'cauda' && x.bone.startsWith('tail.');
  const body: KitPiece = { prims: empty.prims.filter((p) => !onEar(p) && !onTail(p)), tubes: empty.tubes.filter((t) => !onEar(t) && !onTail(t)) };
  const parts: BaseKit['parts'] = {};
  for (const slot of GLB_SLOTS) {
    parts[slot] = {};
    for (const id of glbPartsOf(slot)) {
      const f = flat(canonGenome(base, { [slot]: id }));
      addBones(f);
      let piece: KitPiece;
      if (slot === 'orelhas') piece = { prims: f.prims.filter(onEar), tubes: f.tubes.filter(onEar) };
      else if (slot === 'cauda' && base !== 'cauda') piece = { prims: f.prims.filter(onTail), tubes: f.tubes.filter(onTail) };
      else piece = { prims: diff(f.prims, empty.prims), tubes: diff(f.tubes, empty.tubes) };
      parts[slot][id] = piece;
    }
  }
  const noses: BaseKit['noses'] = {};
  for (const style of GLB_NOSES) {
    const f = flat(canonGenome(base), handFace({ nose: { style }, cheeks: 1 }));
    noses[style] = { prims: diff(f.prims, empty.prims), tubes: diff(f.tubes, empty.tubes) };
  }
  return {
    base,
    bones: [...bones.values()],
    head: { c: v3(empty.spec.face.c), r: r4(empty.spec.face.r), mouthY: r4(empty.spec.face.mouthY), mouthZ: r4(empty.spec.face.mouthZ) },
    torsoR: r4(empty.spec.dims.torsoR),
    hover: empty.spec.hover,
    body,
    parts,
    noses,
  };
}

/** Tudo o que o Blender precisa, para as 5 bases. */
export function allKits(): Record<BaseId, BaseKit> {
  return Object.fromEntries(BASE_IDS.map((b) => [b, baseKit(b)])) as Record<BaseId, BaseKit>;
}

/** Peça que o GLB mostra para um gene (as exclusivas viram a normal). */
export const glbPiece = (id: PartId): PartId => renderPart(id);
