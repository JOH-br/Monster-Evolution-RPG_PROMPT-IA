/**
 * Genoma de rosto (pedido do dono: cada criatura com o próprio rosto). Código puro, sem three.
 *
 * O rosto sai de forma determinística do genoma do corpo:
 *  - a identidade (olhos, íris, pupila, pálpebras, sobrancelhas, marcas, bigodes, bochechas) vem da base, da paleta,
 *    das proporções da semente e de `faceSeed`: um monstro que evolui continua com os mesmos olhos;
 *  - nariz, boca e dentes acompanham a cabeça (a parte "cabeça" do genoma);
 *  - o elemento dominante das partes e a base pesam as escolhas (linguagem de forma: redondo = amigável, anguloso = ameaça).
 * Moradores e chefes têm rostos feitos à mão (VILLAGER_FACES, BOSS_FACES).
 */
import { hashString, mulberry32, type Rng } from '../../core/rng';
import { PARTS, renderPart, type BaseId, type Genome, type PartSlot } from '../../data/body';
import { BOSS_CREATURES, BOSS_IDS, type BossId } from '../../data/bosses';
import { ELEMENTS, ELEMENT_IDS, type ElementId } from '../../data/elements';
import { hexToHsl, hslToHex } from '../../systems/body';

export type EyeShape = 'redondo' | 'arregalado' | 'amendoa' | 'sonolento' | 'felino' | 'gota';
export type PupilShape = 'redonda' | 'fenda' | 'horizontal' | 'estrela';
export type BrowStyle = 'nenhuma' | 'fina' | 'grossa' | 'tufo' | 'angular' | 'pontos';
export type NoseStyle = 'nenhum' | 'botao' | 'chato' | 'tromba' | 'focinho' | 'bico' | 'narinas';
export type MouthShape = 'sorriso' | 'reta' | 'gato' | 'larga' | 'pequena' | 'torta' | 'bico';
export type TeethStyle = 'nenhum' | 'dentinhos' | 'presas' | 'caninos' | 'dentucos' | 'serrilha' | 'presasBaixo';
export type MarkStyle = 'nenhuma' | 'bochechas' | 'sardas' | 'mascara' | 'listras' | 'lagrimas' | 'losango' | 'pintas';

export const EYE_SHAPES: readonly EyeShape[] = ['redondo', 'arregalado', 'amendoa', 'sonolento', 'felino', 'gota'];
export const PUPILS: readonly PupilShape[] = ['redonda', 'fenda', 'horizontal', 'estrela'];
export const BROWS: readonly BrowStyle[] = ['nenhuma', 'fina', 'grossa', 'tufo', 'angular', 'pontos'];
export const NOSES: readonly NoseStyle[] = ['nenhum', 'botao', 'chato', 'tromba', 'focinho', 'bico', 'narinas'];
export const MOUTHS: readonly MouthShape[] = ['sorriso', 'reta', 'gato', 'larga', 'pequena', 'torta', 'bico'];
export const TEETH: readonly TeethStyle[] = ['nenhum', 'dentinhos', 'presas', 'caninos', 'dentucos', 'serrilha', 'presasBaixo'];
export const MARKS: readonly MarkStyle[] = ['nenhuma', 'bochechas', 'sardas', 'mascara', 'listras', 'lagrimas', 'losango', 'pintas'];

export interface FaceGenome {
  eyes: {
    /** 1 (ciclope), 2, 3 (terceiro olho na testa) ou 4 (dois pares). */
    count: number;
    shape: EyeShape;
    /** Multiplica o raio do olho (~0,78 a 1,25). */
    size: number;
    /** Distância do centro, em raios da cabeça (0,30 a 0,52). */
    spacing: number;
    /** Altura na cabeça, em raios (−0,04 a 0,2). */
    height: number;
    /** Inclinação em radianos (+ = canto de fora para cima). */
    tilt: number;
    iris: number;
    /** Raio da íris na textura (0,55 a 0,9 do máximo). */
    irisSize: number;
    pupil: PupilShape;
    sclera: number;
  };
  lids: { upper: number; lower: number; lashes: number; color: number | null };
  brows: { style: BrowStyle; thick: number; angle: number; lift: number; color: number };
  nose: { style: NoseStyle; size: number; color: number };
  mouth: { shape: MouthShape; width: number; curve: number; offset: number };
  teeth: { style: TeethStyle; size: number };
  whiskers: { count: number; length: number; color: number };
  marks: { style: MarkStyle; color: number; seed: number };
  /** Volume das bochechas (muda o contorno da cabeça). */
  cheeks: number;
}

/** Proporção do globo e pálpebras de repouso de cada forma de olho: [largura, altura, pálpebra de cima, de baixo]. */
export const EYE_SHAPE_LOOK: Record<EyeShape, [number, number, number, number]> = {
  redondo: [1, 1, 0, 0],
  arregalado: [1.04, 1.14, -0.1, -0.02],
  amendoa: [1.22, 0.86, 0.1, 0.14],
  sonolento: [1.1, 0.96, 0.3, 0.06],
  felino: [1.16, 0.94, 0.06, 0.18],
  gota: [0.88, 1.16, 0.02, 0],
};

// ---------- sorteio com pesos ----------

type Weights<T extends string> = Partial<Record<T, number>>;
/** Pesos por elemento e por base: multiplicam o peso de base de cada opção. */
type Bias<T extends string> = { base: Weights<T>; el?: Partial<Record<ElementId, Weights<T>>>; body?: Partial<Record<BaseId, Weights<T>>> };

function weighted<T extends string>(rng: Rng, bias: Bias<T>, el: ElementId | null, base: BaseId, allow?: readonly T[]): T {
  const keys = (Object.keys(bias.base) as T[]).filter((k) => !allow || allow.includes(k));
  const w = keys.map((k) => (bias.base[k] ?? 0) * (el ? (bias.el?.[el]?.[k] ?? 1) : 1) * (bias.body?.[base]?.[k] ?? 1));
  const total = w.reduce((a, b) => a + b, 0);
  let r = rng() * total;
  for (let i = 0; i < keys.length; i++) {
    r -= w[i];
    if (r <= 0) return keys[i];
  }
  return keys[keys.length - 1];
}

const range = (rng: Rng, a: number, b: number) => a + rng() * (b - a);
const mixHex = (a: number, b: number, t: number): number => {
  const ch = (s: number) => Math.round(((a >> s) & 255) + (((b >> s) & 255) - ((a >> s) & 255)) * t);
  return (ch(16) << 16) | (ch(8) << 8) | ch(0);
};
const elHex = (e: ElementId) => parseInt(ELEMENTS[e].color.slice(1), 16);

const SHAPE_BIAS: Bias<EyeShape> = {
  base: { redondo: 3, arregalado: 1.6, amendoa: 1.6, sonolento: 0.8, felino: 1.2, gota: 1.1 },
  el: {
    fogo: { felino: 2.4, amendoa: 1.5, redondo: 0.6 },
    agua: { redondo: 1.6, arregalado: 1.8, gota: 1.6 },
    vento: { amendoa: 2.4, gota: 1.4 },
    terra: { sonolento: 2.2, redondo: 1.2, arregalado: 0.5 },
    luz: { arregalado: 2.2, gota: 1.6, redondo: 1.3 },
    sombra: { felino: 2.2, amendoa: 1.6, sonolento: 1.4, arregalado: 0.4 },
  },
  body: { lesma: { sonolento: 2, gota: 1.5 }, nuvem: { redondo: 1.6, arregalado: 1.6 }, cauda: { felino: 1.8 } },
};
const PUPIL_BIAS: Bias<PupilShape> = {
  base: { redonda: 5, fenda: 1.6, horizontal: 0.9, estrela: 0.55 },
  el: { fogo: { fenda: 2.6 }, sombra: { fenda: 2, horizontal: 1.8 }, terra: { horizontal: 2.4 }, luz: { estrela: 4 }, agua: { redonda: 1.5 } },
  body: { cauda: { fenda: 2.4 }, quadrupede: { horizontal: 1.6 }, nuvem: { estrela: 1.8 } },
};
const BROW_BIAS: Bias<BrowStyle> = {
  base: { nenhuma: 1.2, fina: 2.2, grossa: 1.6, tufo: 1.1, angular: 1.2, pontos: 0.9 },
  el: {
    fogo: { angular: 2.6, grossa: 1.4 },
    terra: { grossa: 2.4, tufo: 1.6 },
    vento: { fina: 2, tufo: 1.3 },
    luz: { pontos: 2, fina: 1.5 },
    sombra: { angular: 2.4, nenhuma: 1.6 },
    agua: { nenhuma: 1.8, pontos: 1.4 },
  },
  body: { cauda: { nenhuma: 2.4 }, nuvem: { pontos: 1.8, tufo: 1.5 } },
};
const NOSE_BIAS: Bias<NoseStyle> = {
  base: { nenhum: 1, botao: 2.6, chato: 1.3, tromba: 0.7, focinho: 0.9, narinas: 1.3 },
  el: {
    terra: { chato: 2.4, tromba: 2 },
    agua: { narinas: 1.6, botao: 1.4 },
    fogo: { narinas: 1.6 },
    sombra: { narinas: 2, nenhum: 1.5 },
    luz: { botao: 1.6 },
    vento: { nenhum: 1.4 },
  },
  body: {
    quadrupede: { focinho: 4, chato: 1.6 },
    cauda: { narinas: 3, botao: 0.5 },
    nuvem: { nenhum: 2, botao: 1.5, tromba: 0.3 },
    lesma: { nenhum: 1.6, narinas: 1.4 },
  },
};
const MOUTH_BIAS: Bias<MouthShape> = {
  base: { sorriso: 2.6, reta: 1.3, gato: 1.3, larga: 1.2, pequena: 1.3, torta: 0.9 },
  el: {
    agua: { gato: 2.2 },
    fogo: { larga: 2, torta: 1.4 },
    sombra: { torta: 2, reta: 1.5 },
    luz: { sorriso: 1.6, pequena: 1.5 },
    terra: { larga: 1.5, reta: 1.4 },
    vento: { pequena: 1.8 },
  },
  body: { quadrupede: { gato: 1.8 }, cauda: { larga: 1.8 }, nuvem: { pequena: 2 } },
};
const TEETH_BIAS: Bias<TeethStyle> = {
  base: { nenhum: 1.6, dentinhos: 2.2, presas: 1.5, caninos: 1, dentucos: 1.1, serrilha: 0.6, presasBaixo: 0.8 },
  el: {
    fogo: { presas: 2.4, caninos: 1.6 },
    sombra: { serrilha: 3, presas: 1.6 },
    terra: { dentucos: 2.2, presasBaixo: 2.4 },
    agua: { nenhum: 1.6, serrilha: 1.4 },
    luz: { dentucos: 1.6, nenhum: 1.5 },
    vento: { nenhum: 1.8 },
  },
  body: { cauda: { serrilha: 2, presas: 1.6 }, nuvem: { nenhum: 2.4, dentinhos: 1.5, serrilha: 0.3 }, quadrupede: { caninos: 1.8, presasBaixo: 1.4 } },
};
const MARK_BIAS: Bias<MarkStyle> = {
  base: { nenhuma: 2.2, bochechas: 1.6, sardas: 1.2, mascara: 1, listras: 1.1, lagrimas: 0.8, losango: 0.8, pintas: 1 },
  el: {
    luz: { losango: 2.6, sardas: 1.8, bochechas: 1.4 },
    sombra: { mascara: 2.6, lagrimas: 2 },
    fogo: { listras: 2.4, mascara: 1.4 },
    agua: { pintas: 2.2, lagrimas: 1.6 },
    terra: { sardas: 1.8, pintas: 1.5 },
    vento: { listras: 1.8, bochechas: 1.4 },
  },
  body: { nuvem: { bochechas: 2.4 }, quadrupede: { mascara: 1.6 }, lesma: { pintas: 1.8 } },
};

/** Elemento dominante das partes: o da própria parte conta 1, o gravado pela fusão conta 2. */
export function dominantElement(g: Genome): ElementId | null {
  const score: Partial<Record<ElementId, number>> = {};
  for (const slot of Object.keys(g.parts) as PartSlot[]) {
    const gene = g.parts[slot];
    const own = PARTS[renderPart(gene.id)]?.element;
    if (own) score[own] = (score[own] ?? 0) + 1;
    if (gene.element) score[gene.element] = (score[gene.element] ?? 0) + 2;
  }
  let best: ElementId | null = null;
  for (const e of ELEMENT_IDS) if ((score[e] ?? 0) > (best ? (score[best] ?? 0) : 0)) best = e;
  return best;
}

/**
 * Elemento da identidade: o mais perto da cor do núcleo da paleta (a cor da espécie). Não muda com as fusões,
 * então os olhos e as marcas ficam os mesmos quando o monstro evolui.
 */
export function paletteElement(g: Genome): ElementId {
  const c = g.palette.core;
  let best: ElementId = 'fogo';
  let bd = Infinity;
  for (const e of ELEMENT_IDS) {
    const h = elHex(e);
    const d = Math.hypot(((c >> 16) & 255) - ((h >> 16) & 255), ((c >> 8) & 255) - ((h >> 8) & 255), (c & 255) - (h & 255));
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

/** Chefe reconhecido pelo corpo (base + cor do corpo), para o rosto feito à mão sem mexer no jogo. */
const BOSS_BY_BODY = new Map<string, BossId>(BOSS_IDS.map((id) => [`${BOSS_CREATURES[id].body.base}|${BOSS_CREATURES[id].look.body}`, id]));
export const bossOfGenome = (g: Genome): BossId | null => BOSS_BY_BODY.get(`${g.base}|${g.palette.body}`) ?? null;

/** Texto estável da identidade: não muda quando o monstro evolui (partes e estágio ficam de fora). */
function identityKey(g: Genome): string {
  // Monstro do jogador: as proporções vêm da semente e não mudam quando ele evolui (a espécie e a paleta mudam).
  if (g.shape) return `${g.base}|${[g.shape.head, g.shape.limbs, g.shape.tail].map((v) => v.toFixed(4)).join(',')}|${g.faceSeed ?? ''}`;
  const p = g.palette;
  return `${g.base}|${p.body}|${p.belly}|${p.accent}|${p.core}|${g.faceSeed ?? ''}`;
}

/** O rosto de um genoma. Sempre o mesmo para o mesmo genoma. */
export function faceGenomeOf(g: Genome): FaceGenome {
  const boss = bossOfGenome(g);
  if (boss && g.faceSeed === undefined) return adaptToHead(BOSS_FACES[boss], g);
  const idHash = hashString(identityKey(g));
  const id = mulberry32(idHash);
  // Identidade (formas): no monstro do jogador só a base pesa, para o rosto sobreviver à evolução; na espécie selvagem,
  // que não evolui, o elemento da paleta também pesa. Cores, nariz, boca e dentes seguem o elemento das partes.
  const palEl = paletteElement(g);
  const el: ElementId | null = g.shape ? null : palEl;
  const partEl = dominantElement(g) ?? palEl;
  const base = g.base;
  const pal = g.palette;

  // Olhos: quantos (raro fora de 2), forma, lugar, íris e pupila.
  const odd = el === 'sombra' || el === 'luz' ? 2 : 1.3;
  const roll = id();
  const count = roll < 0.03 * odd ? 1 : roll < 0.06 * odd ? 3 : roll < 0.08 * odd ? 4 : 2;
  const shape = weighted(id, SHAPE_BIAS, el, base);
  const [, , lidUp, lidLo] = EYE_SHAPE_LOOK[shape];
  const irisPick = id();
  const [h] = hexToHsl(pal.core);
  const iris =
    irisPick < 0.34
      ? mixHex(pal.core, pal.accent, 0.25)
      : irisPick < 0.55 && el
        ? mixHex(elHex(el), pal.core, 0.2)
        : irisPick < 0.72
          ? hslToHex(h + 0.5, 0.7, 0.5)
          : hslToHex(id(), 0.55 + id() * 0.3, 0.38 + id() * 0.2);
  const dark = partEl === 'sombra' ? id() < 0.5 : id() < 0.04;
  const sclera = dark ? 0x1e1828 : id() < 0.2 ? 0xf3e6c4 : 0xfbf8f2;
  const eyes: FaceGenome['eyes'] = {
    count,
    shape,
    size: range(id, 0.8, 1.22),
    spacing: range(id, 0.31, 0.5),
    height: range(id, -0.03, 0.18),
    tilt: (shape === 'felino' || shape === 'amendoa' ? 0.12 : 0) + range(id, -0.2, 0.2),
    iris,
    irisSize: range(id, 0.56, 0.9),
    pupil: weighted(id, PUPIL_BIAS, el, base),
    sclera,
  };
  const lids: FaceGenome['lids'] = {
    upper: Math.min(0.36, lidUp + range(id, -0.06, 0.06)),
    lower: Math.max(0, lidLo + range(id, -0.03, 0.06)),
    lashes: id() < (el === 'vento' || el === 'luz' ? 0.45 : 0.24) ? 1 + Math.floor(id() * 3) : 0,
    color: id() < 0.25 ? mixHex(pal.accent, pal.body, 0.5) : null,
  };
  const browTone = id();
  const brows: FaceGenome['brows'] = {
    style: weighted(id, BROW_BIAS, el, base),
    thick: range(id, 0.75, 1.45),
    angle: range(id, -0.3, 0.3),
    lift: range(id, 0, 0.14),
    color:
      browTone < 0.4
        ? mixHex(pal.accent, 0x1a1420, 0.55)
        : browTone < 0.65
          ? mixHex(pal.body, 0x1a1420, 0.45)
          : browTone < 0.85
            ? mixHex(pal.belly, 0xffffff, 0.3)
            : pal.accent,
  };
  const markTone = id();
  const marks: FaceGenome['marks'] = {
    style: weighted(id, MARK_BIAS, el, base),
    color:
      markTone < 0.3
        ? pal.accent
        : markTone < 0.5
          ? mixHex(pal.accent, 0x1a1420, 0.5)
          : markTone < 0.7
            ? 0xff8fa3
            : markTone < 0.85
              ? mixHex(pal.belly, 0xffffff, 0.4)
              : pal.core,
    seed: Math.floor(id() * 1e6),
  };
  const wh = id();
  const whiskers: FaceGenome['whiskers'] = {
    count: wh < (base === 'quadrupede' || el === 'agua' ? 0.45 : 0.2) ? 1 + Math.floor(id() * 3) : 0,
    length: range(id, 0.7, 1.3),
    color: id() < 0.6 ? 0x2a2230 : 0xf4efe6,
  };
  const cheeks = range(id, 0.76, 1.3);

  // Nariz, boca e dentes: seguem a cabeça (mudam quando a cabeça muda, não a cada fusão).
  const headId = renderPart(g.parts.cabeca.id);
  const hr = mulberry32(idHash ^ hashString(headId));
  let nose: NoseStyle;
  if (headId === 'bico') nose = 'bico';
  else if (headId === 'focinho') nose = 'focinho';
  else nose = weighted(hr, NOSE_BIAS, partEl, base, ['nenhum', 'botao', 'chato', 'tromba', 'focinho', 'narinas']);
  const mouthShape: MouthShape = headId === 'bico' ? 'bico' : weighted(hr, MOUTH_BIAS, partEl, base);
  let teeth: TeethStyle = headId === 'bico' ? 'nenhum' : weighted(hr, TEETH_BIAS, partEl, base);
  if (headId === 'mandibula' && !['presas', 'serrilha', 'presasBaixo', 'caninos'].includes(teeth)) teeth = hr() < 0.5 ? 'presas' : 'serrilha';
  const noseTone = hr();
  return {
    eyes,
    lids,
    brows: headId === 'elmo' && brows.style !== 'nenhuma' && brows.style !== 'grossa' ? { ...brows, style: 'grossa' } : brows,
    nose: {
      style: nose,
      size: range(hr, 0.72, 1.3),
      color: noseTone < 0.5 ? mixHex(pal.accent, 0x1a1420, 0.62) : noseTone < 0.75 ? 0xe07f92 : mixHex(pal.body, 0x1a1420, 0.35),
    },
    mouth: {
      shape: mouthShape,
      width: mouthShape === 'larga' ? range(hr, 1.15, 1.35) : mouthShape === 'pequena' ? range(hr, 0.68, 0.82) : range(hr, 0.85, 1.12),
      curve: mouthShape === 'reta' ? -0.45 : mouthShape === 'sorriso' ? 0.25 : range(hr, -0.2, 0.2),
      offset: mouthShape === 'torta' ? (hr() < 0.5 ? -1 : 1) * range(hr, 0.06, 0.12) : 0,
    },
    teeth: { style: teeth, size: range(hr, 0.82, 1.35) },
    whiskers,
    marks,
    cheeks,
  };
}

/** Rosto feito à mão sobre uma cabeça que pode ter bico (o bico manda no nariz e na boca). */
function adaptToHead(f: FaceGenome, g: Genome): FaceGenome {
  const headId = renderPart(g.parts.cabeca.id);
  if (headId !== 'bico') return f;
  return { ...f, nose: { ...f.nose, style: 'bico' }, mouth: { ...f.mouth, shape: 'bico' }, teeth: { ...f.teeth, style: 'nenhum' } };
}

const q = (v: number, step = 0.05) => Math.round(v / step);
const hx = (v: number | null) => (v === null ? '-' : v.toString(16));

/** Assinatura do rosto (categorias + números arredondados): dois rostos com a mesma assinatura parecem iguais. */
export function faceSignature(f: FaceGenome): string {
  const e = f.eyes;
  return [
    `o${e.count}${e.shape}${e.pupil}`,
    q(e.size),
    q(e.spacing, 0.03),
    q(e.height, 0.03),
    q(e.tilt, 0.06),
    hx(e.iris),
    q(e.irisSize),
    hx(e.sclera),
    `p${q(f.lids.upper)}/${q(f.lids.lower)}/${f.lids.lashes}/${hx(f.lids.color)}`,
    `s${f.brows.style}${q(f.brows.thick, 0.1)}/${q(f.brows.angle, 0.06)}/${q(f.brows.lift, 0.03)}/${hx(f.brows.color)}`,
    `n${f.nose.style}${q(f.nose.size, 0.1)}/${hx(f.nose.color)}`,
    `b${f.mouth.shape}${q(f.mouth.width)}/${q(f.mouth.curve, 0.1)}/${q(f.mouth.offset, 0.03)}`,
    `d${f.teeth.style}${q(f.teeth.size, 0.1)}`,
    `w${f.whiskers.count}/${q(f.whiskers.length, 0.1)}/${hx(f.whiskers.color)}`,
    `m${f.marks.style}/${hx(f.marks.color)}/${f.marks.style === 'nenhuma' ? 0 : f.marks.seed % 97}`,
    `c${q(f.cheeks, 0.05)}`,
  ].join('|');
}

// ---------- rostos feitos à mão ----------

type FacePatch = {
  eyes?: Partial<FaceGenome['eyes']>;
  lids?: Partial<FaceGenome['lids']>;
  brows?: Partial<FaceGenome['brows']>;
  nose?: Partial<FaceGenome['nose']>;
  mouth?: Partial<FaceGenome['mouth']>;
  teeth?: Partial<FaceGenome['teeth']>;
  whiskers?: Partial<FaceGenome['whiskers']>;
  marks?: Partial<FaceGenome['marks']>;
  cheeks?: number;
};

const BASE_FACE: FaceGenome = {
  eyes: { count: 2, shape: 'redondo', size: 1, spacing: 0.4, height: 0.1, tilt: 0, iris: 0x6b4a2a, irisSize: 0.72, pupil: 'redonda', sclera: 0xfbf8f2 },
  lids: { upper: 0.06, lower: 0.04, lashes: 0, color: null },
  brows: { style: 'fina', thick: 1, angle: 0, lift: 0.05, color: 0x3a2a22 },
  nose: { style: 'botao', size: 1, color: 0x3a2a2a },
  mouth: { shape: 'sorriso', width: 1, curve: 0.2, offset: 0 },
  teeth: { style: 'nenhum', size: 1 },
  whiskers: { count: 0, length: 1, color: 0x2a2230 },
  marks: { style: 'nenhuma', color: 0xff8fa3, seed: 1 },
  cheeks: 1,
};

export function handFace(p: FacePatch): FaceGenome {
  const b = BASE_FACE;
  return {
    eyes: { ...b.eyes, ...p.eyes },
    lids: { ...b.lids, ...p.lids },
    brows: { ...b.brows, ...p.brows },
    nose: { ...b.nose, ...p.nose },
    mouth: { ...b.mouth, ...p.mouth },
    teeth: { ...b.teeth, ...p.teeth },
    whiskers: { ...b.whiskers, ...p.whiskers },
    marks: { ...b.marks, ...p.marks },
    cheeks: p.cheeks ?? b.cheeks,
  };
}

/** Moradores: cada um desenhado para o bicho e a personalidade dele. */
export const VILLAGER_FACES = {
  // Velho Tomo, tartaruga sábia: olhos pesados de sono, sobrancelhas brancas em tufo, narinas de réptil, boca reta e serena.
  guia: handFace({
    eyes: { shape: 'sonolento', size: 0.86, spacing: 0.38, height: 0.14, iris: 0x5f7a3a, irisSize: 0.6, sclera: 0xf3e6c4 },
    lids: { upper: 0.3, lower: 0.12, color: 0x7f9a6a },
    brows: { style: 'tufo', thick: 1.45, angle: -0.22, lift: 0.08, color: 0xf4f1e8 },
    nose: { style: 'narinas', size: 1.1, color: 0x3e4a25 },
    mouth: { shape: 'reta', width: 1.15, curve: -0.2 },
    marks: { style: 'sardas', color: 0x5d6b3a, seed: 11 },
    cheeks: 0.85,
  }),
  // Dona Fivela, mercadora peluda: olhos grandes e simpáticos com cílios, nariz rosado, bigodes e bochechas coradas.
  mercador: handFace({
    eyes: { shape: 'arregalado', size: 1.12, spacing: 0.42, height: 0.1, iris: 0x2f7fd0, irisSize: 0.8 },
    lids: { upper: 0.02, lower: 0.06, lashes: 3 },
    brows: { style: 'fina', thick: 0.9, angle: 0.12, lift: 0.1, color: 0x5a2e1f },
    nose: { style: 'botao', size: 1.2, color: 0xe07f92 },
    mouth: { shape: 'sorriso', width: 1.15, curve: 0.35 },
    teeth: { style: 'dentinhos', size: 1 },
    whiskers: { count: 2, length: 1.1, color: 0x5a2e1f },
    marks: { style: 'bochechas', color: 0xff8fa3, seed: 2 },
    cheeks: 1.25,
  }),
  // Seu Malho, toupeira ferreira: olhinhos miúdos e apertados, sobrancelha grossa, nariz chato rosado e dentuços, fuligem no rosto.
  ferreiro: handFace({
    eyes: { shape: 'amendoa', size: 0.74, spacing: 0.34, height: 0.16, tilt: -0.08, iris: 0x2a2230, irisSize: 0.88 },
    lids: { upper: 0.3, lower: 0.2 },
    brows: { style: 'grossa', thick: 1.5, angle: 0.24, lift: 0.02, color: 0x2a1a14 },
    nose: { style: 'chato', size: 1.25, color: 0xe58a9a },
    mouth: { shape: 'larga', width: 1.25, curve: 0.05 },
    teeth: { style: 'dentucos', size: 1.2 },
    whiskers: { count: 3, length: 1.2, color: 0x2a2230 },
    marks: { style: 'pintas', color: 0x3a3032, seed: 7 },
    cheeks: 1.15,
  }),
  // Mestra Trigal, coelha agricultora: olhos amendoados com cílios, boca de gato, dentuços e sardas.
  trigal: handFace({
    eyes: { shape: 'amendoa', size: 1.02, spacing: 0.44, height: 0.12, tilt: 0.14, iris: 0x7a4a9a, irisSize: 0.7 },
    lids: { upper: 0.16, lower: 0.12, lashes: 2 },
    brows: { style: 'fina', thick: 0.8, angle: -0.1, lift: 0.1, color: 0x8a6a3a },
    nose: { style: 'botao', size: 0.85, color: 0xf08aa0 },
    mouth: { shape: 'gato', width: 0.9, curve: 0.15 },
    teeth: { style: 'dentucos', size: 0.95 },
    whiskers: { count: 2, length: 0.9, color: 0xf4efe6 },
    marks: { style: 'sardas', color: 0xb06a3a, seed: 5 },
    cheeks: 1.05,
  }),
  // Nevasco, iéti ancião: olhos fundos e pequenos sob sobrancelhas enormes, nariz chato azulado e presinhas de baixo.
  nevasco: handFace({
    eyes: { shape: 'sonolento', size: 0.78, spacing: 0.36, height: 0.06, iris: 0x4aa8e0, irisSize: 0.76 },
    lids: { upper: 0.2, lower: 0.08, color: 0xdfe8f0 },
    brows: { style: 'tufo', thick: 1.6, angle: -0.3, lift: 0.02, color: 0xffffff },
    nose: { style: 'chato', size: 1.15, color: 0x6a7a9a },
    mouth: { shape: 'larga', width: 1.3, curve: 0.1 },
    teeth: { style: 'presasBaixo', size: 1.1 },
    marks: { style: 'nenhuma' },
    cheeks: 1.2,
  }),
  // Zaira, lagarta guardiã do oásis: olhos felinos dourados com pupila em fenda, narinas, sorriso de canto e escamas sob os olhos.
  zaira: handFace({
    eyes: { shape: 'felino', size: 1.05, spacing: 0.44, height: 0.12, tilt: 0.22, iris: 0xe0a020, irisSize: 0.86, pupil: 'fenda', sclera: 0xf3e6c4 },
    lids: { upper: 0.2, lower: 0.22, lashes: 1, color: 0x2f8f6a },
    brows: { style: 'nenhuma' },
    nose: { style: 'narinas', size: 0.9, color: 0x1f4a3a },
    mouth: { shape: 'torta', width: 1.05, curve: 0.15, offset: 0.1 },
    teeth: { style: 'nenhum' },
    marks: { style: 'listras', color: 0xd05a2a, seed: 9 },
    cheeks: 0.8,
  }),
  // Grão, moleiro: olhos redondos alegres, sobrancelhas grossas brancas de farinha, nariz de botão grande e farinha no rosto.
  moleiro: handFace({
    eyes: { shape: 'redondo', size: 0.92, spacing: 0.38, height: 0.1, iris: 0x6a4a2a, irisSize: 0.66 },
    lids: { upper: 0.1, lower: 0.14 },
    brows: { style: 'grossa', thick: 1.3, angle: -0.12, lift: 0.1, color: 0xf7f2e6 },
    nose: { style: 'botao', size: 1.35, color: 0x4a2a22 },
    mouth: { shape: 'sorriso', width: 1.2, curve: 0.3 },
    teeth: { style: 'dentucos', size: 1.05 },
    whiskers: { count: 1, length: 1.3, color: 0xf7f2e6 },
    marks: { style: 'pintas', color: 0xf7f2e6, seed: 4 },
    cheeks: 1.2,
  }),
  // Tita Colmeia, apicultora: olhões escuros e brilhantes, sobrancelhas de pontinho, boquinha pequena e bochechas coradas.
  colmeia: handFace({
    eyes: { shape: 'arregalado', size: 1.24, spacing: 0.46, height: 0.08, iris: 0x2a1a10, irisSize: 0.9 },
    lids: { upper: 0, lower: 0.02, lashes: 2 },
    brows: { style: 'pontos', thick: 1.1, lift: 0.12, color: 0x2a1a10 },
    nose: { style: 'nenhum' },
    mouth: { shape: 'pequena', width: 0.7, curve: 0.35 },
    teeth: { style: 'nenhum' },
    marks: { style: 'bochechas', color: 0xff7a5a, seed: 3 },
    cheeks: 1.15,
  }),
  // Bruma, foca pescadora: olhos grandes quase só íris, nariz de botão escuro, bigodes longos e pintas de foca.
  bruma: handFace({
    eyes: { shape: 'gota', size: 1.15, spacing: 0.4, height: 0.12, iris: 0x1f2a3a, irisSize: 0.9 },
    lids: { upper: 0.08, lower: 0.02, color: 0x8fa2b8 },
    brows: { style: 'nenhuma' },
    nose: { style: 'botao', size: 1.1, color: 0x1f2028 },
    mouth: { shape: 'gato', width: 1.0, curve: 0.2 },
    teeth: { style: 'nenhum' },
    whiskers: { count: 3, length: 1.35, color: 0xf4efe6 },
    marks: { style: 'pintas', color: 0x4a5a70, seed: 8 },
    cheeks: 1.1,
  }),
  // Vovó Lã, ovelha tecelã: olhos sonolentos com pupila horizontal de ovelha, cílios, nariz rosado e bochechas coradas.
  tecela: handFace({
    eyes: { shape: 'sonolento', size: 0.95, spacing: 0.42, height: 0.08, tilt: -0.1, iris: 0xc08a30, irisSize: 0.8, pupil: 'horizontal' },
    lids: { upper: 0.38, lower: 0.06, lashes: 1 },
    brows: { style: 'fina', thick: 0.9, angle: -0.2, lift: 0.08, color: 0xf4f1e8 },
    nose: { style: 'botao', size: 0.95, color: 0xe08a9a },
    mouth: { shape: 'pequena', width: 0.8, curve: 0.3 },
    teeth: { style: 'nenhum' },
    marks: { style: 'bochechas', color: 0xff9aa8, seed: 6 },
    cheeks: 1.0,
  }),
  // Duna, raposa do deserto e guia de caravana: olhos amendoados e espertos, sobrancelha angular, bigodes e máscara de raposa.
  duna: handFace({
    eyes: { shape: 'amendoa', size: 1.0, spacing: 0.42, height: 0.14, tilt: 0.24, iris: 0xd07a20, irisSize: 0.74 },
    lids: { upper: 0.14, lower: 0.16 },
    brows: { style: 'angular', thick: 0.9, angle: -0.18, lift: 0.08, color: 0x5a3018 },
    nose: { style: 'botao', size: 0.8, color: 0x1f1a1a },
    mouth: { shape: 'gato', width: 0.95, curve: 0.25 },
    teeth: { style: 'caninos', size: 0.9 },
    whiskers: { count: 2, length: 1.0, color: 0x2a2230 },
    marks: { style: 'mascara', color: 0xf4efe6, seed: 12 },
    cheeks: 0.85,
  }),
  // Ferrolho, tatu pedreiro: olhinhos redondos e curiosos, tromba curta de tatu, boca pequena e listras de placa.
  ferrolho: handFace({
    eyes: { shape: 'redondo', size: 0.82, spacing: 0.36, height: 0.18, iris: 0x3a2a1a, irisSize: 0.84 },
    lids: { upper: 0.12, lower: 0.06, color: 0xb09070 },
    brows: { style: 'grossa', thick: 1.1, angle: 0.08, lift: 0.04, color: 0x5a4030 },
    nose: { style: 'tromba', size: 1.1, color: 0x5a4030 },
    mouth: { shape: 'pequena', width: 0.75, curve: 0.05 },
    teeth: { style: 'nenhum' },
    marks: { style: 'listras', color: 0x8a6a4a, seed: 10 },
    cheeks: 0.9,
  }),
  // Pipo, o mascate perdido: olhos enormes com pupila de estrela, sobrancelhas de pontinho, dentuço e sardas.
  pipo: handFace({
    eyes: { shape: 'arregalado', size: 1.2, spacing: 0.43, height: 0.08, iris: 0x8a4ad0, irisSize: 0.82, pupil: 'estrela' },
    lids: { upper: 0, lower: 0.04 },
    brows: { style: 'pontos', thick: 0.9, lift: 0.14, color: 0x3a2a4a },
    nose: { style: 'botao', size: 0.8, color: 0xe07f92 },
    mouth: { shape: 'sorriso', width: 0.95, curve: 0.4 },
    teeth: { style: 'dentucos', size: 0.8 },
    marks: { style: 'sardas', color: 0xc07a4a, seed: 13 },
    cheeks: 1.1,
  }),
} satisfies Record<string, FaceGenome>;

/** Chefes: rostos que assustam, cada um com o seu jeito. */
export const BOSS_FACES: Record<BossId, FaceGenome> = {
  // Guardião do Vale: olhos antigos e pesados, verdes como musgo, pupila horizontal de cervo, presas de baixo e casca no rosto.
  guardiaoVale: handFace({
    eyes: { shape: 'sonolento', size: 0.9, spacing: 0.44, height: 0.1, tilt: -0.12, iris: 0x9be27a, irisSize: 0.86, pupil: 'horizontal', sclera: 0xe8e0c0 },
    lids: { upper: 0.36, lower: 0.18, color: 0x4a5a2e },
    brows: { style: 'grossa', thick: 1.6, angle: 0.3, lift: 0, color: 0x2a3a1a },
    nose: { style: 'chato', size: 1.3, color: 0x2a2014 },
    mouth: { shape: 'larga', width: 1.3, curve: -0.3 },
    teeth: { style: 'presasBaixo', size: 1.45 },
    marks: { style: 'listras', color: 0x3d2b1a, seed: 21 },
    cheeks: 1.1,
  }),
  // Guardião do Gelo: serpente de três olhos gelados, esclera escura, fenda, serrilha e lágrimas de gelo.
  guardiaoGelo: handFace({
    eyes: { count: 3, shape: 'felino', size: 1.0, spacing: 0.46, height: 0.06, tilt: 0.26, iris: 0x7ff0ff, irisSize: 0.88, pupil: 'fenda', sclera: 0x18243a },
    lids: { upper: 0.14, lower: 0.2, color: 0x3f7fb8 },
    brows: { style: 'nenhuma' },
    nose: { style: 'narinas', size: 1.2, color: 0x1f3f60 },
    mouth: { shape: 'larga', width: 1.35, curve: -0.2 },
    teeth: { style: 'serrilha', size: 1.35 },
    marks: { style: 'lagrimas', color: 0xe8fbff, seed: 22 },
    cheeks: 0.8,
  }),
  // Guardião da Brasa: olhos em brasa sob sobrancelha angular, esclera negra, presas grandes e rachaduras de lava.
  guardiaoBrasa: handFace({
    eyes: { shape: 'felino', size: 0.92, spacing: 0.4, height: 0.1, tilt: 0.3, iris: 0xffe35a, irisSize: 0.8, pupil: 'fenda', sclera: 0x1a0c08 },
    lids: { upper: 0.24, lower: 0.18, color: 0x4a140c },
    brows: { style: 'angular', thick: 1.6, angle: 0.34, lift: 0, color: 0x1a0806 },
    nose: { style: 'chato', size: 1.0, color: 0x2a120c },
    mouth: { shape: 'torta', width: 1.25, curve: -0.2, offset: 0.08 },
    teeth: { style: 'presas', size: 1.45 },
    marks: { style: 'mascara', color: 0xffa14a, seed: 23 },
    cheeks: 0.95,
  }),
  // O Vazio: um olho só, enorme, com pupila de estrela que brilha; esclera negra, serrilha e um losango na testa.
  vazio: handFace({
    eyes: { count: 1, shape: 'arregalado', size: 1.1, spacing: 0.4, height: 0.08, tilt: 0, iris: 0xb48cff, irisSize: 0.9, pupil: 'estrela', sclera: 0x0d0a14 },
    lids: { upper: 0.1, lower: 0.08, color: 0x2a2238 },
    brows: { style: 'nenhuma' },
    nose: { style: 'nenhum' },
    mouth: { shape: 'larga', width: 1.2, curve: -0.1 },
    teeth: { style: 'serrilha', size: 1.2 },
    marks: { style: 'losango', color: 0xb48cff, seed: 24 },
    cheeks: 0.85,
  }),
};
