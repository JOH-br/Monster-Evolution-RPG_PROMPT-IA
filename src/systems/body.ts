import { clamp } from '../core/math';
import { BASES, gene, type BaseId, type BaseMods, type BodyParts, type Genome, type Palette, type PartId, type PartSlot } from '../data/body';
import type { LineageId } from '../data/lineages';
import type { HornStyle, EarStyle, MonsterLook } from '../data/species';

import { L, ativarTextos } from '../i18n';
// ---------- Colour helpers (pure, sRGB hex) ----------

export function hexToHsl(hex: number): [number, number, number] {
  const r = ((hex >> 16) & 255) / 255;
  const g = ((hex >> 8) & 255) / 255;
  const b = (hex & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h: number;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h / 6, s, l];
}

export function hslToHex(h: number, s: number, l: number): number {
  const hue = ((h % 1) + 1) % 1;
  const f = (n: number) => {
    const k = (n + hue * 12) % 12;
    const a = s * Math.min(l, 1 - l);
    return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  const to = (v: number) => Math.round(clamp(v, 0, 1) * 255);
  return (to(f(0)) << 16) | (to(f(8)) << 8) | to(f(4));
}

const shift = (hex: number, dh: number, ds = 0, dl = 0): number => {
  const [h, s, l] = hexToHsl(hex);
  return hslToHex(h + dh, clamp(s + ds, 0, 1), clamp(l + dl, 0.05, 0.95));
};

export const PALETTE_VARIANTS = 3;
export const PALETTE_LABEL = [L('sistemas.body.paletteLabel.0'), L('sistemas.body.paletteLabel.1'), L('sistemas.body.paletteLabel.2')];

/** Palette 0 is the species' own colours; 1 shifts the hue a little; 2 is a rare, bolder shift. */
export function paletteOf(look: MonsterLook, variant: number): Palette {
  const base: Palette = { body: look.body, belly: look.belly, accent: look.accent, core: look.core };
  if (variant === 1) return { body: shift(base.body, 0.08, 0.05), belly: shift(base.belly, 0.04), accent: shift(base.accent, -0.1, 0.05), core: base.core };
  if (variant === 2)
    return {
      body: shift(base.body, 0.5, 0.1, -0.05),
      belly: shift(base.belly, 0.45, 0, 0.03),
      accent: shift(base.accent, 0.5, 0.1),
      core: shift(base.core, 0.35, 0.1),
    };
  return base;
}

// ---------- Default parts (before any merge) ----------

const HORN_PART: Record<HornStyle, PartId> = {
  chifres: 'chifres',
  antenas: 'antenas',
  crista: 'crista',
  nenhum: 'semChifre',
  coroa: 'coroa',
  galhada: 'galhada',
};

const EAR_PART: Record<EarStyle, PartId> = { orelha: 'orelha', barbatana: 'barbatana', asa: 'asinha' };

export const LINEAGE_LOOK: Record<LineageId, { head: PartId; arms: PartId; back: PartId; tail: PartId }> = {
  fera: { head: 'focinho', arms: 'garras', back: 'chamas', tail: 'tocha' },
  aurora: { head: 'redonda', arms: 'patinhas', back: 'asas', tail: 'leque' },
  mare: { head: 'redonda', arms: 'tentaculos', back: 'nadadeira', tail: 'leque' },
  umbra: { head: 'mandibula', arms: 'laminas', back: 'espinhos', tail: 'ferrao' },
  ventania: { head: 'bico', arms: 'patinhas', back: 'asas', tail: 'curta' },
  rochedo: { head: 'elmo', arms: 'punhos', back: 'carapaca', tail: 'clava' },
};

/**
 * Parts a monster has from its species and stage alone: hatchlings are simple,
 * and each stage grows the lineage's own arms, back and tail.
 */
export function defaultParts(look: MonsterLook, lineage: LineageId, stage: number): BodyParts {
  const l = LINEAGE_LOOK[lineage];
  const tier = clamp(stage - 1, 1, 4);
  return {
    cabeca: gene(stage >= 2 ? l.head : 'redonda', tier),
    chifres: gene(HORN_PART[look.horns], tier),
    orelhas: gene(EAR_PART[look.ears], 1),
    bracos: gene(stage >= 3 ? l.arms : stage === 2 ? 'patinhas' : 'semBraco', tier),
    costas: gene(stage >= 3 ? l.back : 'lisa', tier),
    cauda: gene(stage >= 2 ? l.tail : look.tailScale > 1.15 ? 'tocha' : 'curta', tier),
  };
}

/** Builds a genome. `parts` overrides the defaults slot by slot (merges, wild designs). */
export function makeGenome(look: MonsterLook, lineage: LineageId, base: BaseId, stage: number, paletteVariant = 0, parts: Partial<BodyParts> = {}): Genome {
  const [sx, sy, sz] = look.bodyScale;
  return {
    base,
    parts: { ...defaultParts(look, lineage, stage), ...parts },
    palette: paletteOf(look, paletteVariant),
    stage,
    bulk: clamp((sx + sz) / 2 / Math.max(0.6, sy), 0.85, 1.3),
    glow: paletteOf(look, paletteVariant).core,
  };
}

export const baseMods = (base: BaseId): BaseMods => BASES[base].mods;

/** Posture from 0 (round hatchling) to 1 (fully upright or fully quadruped), by stage. */
export const postureOf = (stage: number): number => clamp([0, 0.15, 0.55, 0.85, 1, 1][Math.round(stage)] ?? 1, 0, 1);

export const slotOrder: readonly PartSlot[] = ['cabeca', 'chifres', 'orelhas', 'bracos', 'costas', 'cauda'];

/** Look used on the title screen, before anything hatches. */
export const NEUTRAL_LOOK: MonsterLook = {
  body: 0xd9c7a0,
  belly: 0xfff1d6,
  accent: 0x6fc7bb,
  core: 0xffb347,
  horns: 'chifres',
  ears: 'orelha',
  earScale: 1,
  tailScale: 1,
  bodyScale: [1, 1, 1],
};

export const neutralGenome = (base: BaseId = 'bipede'): Genome => makeGenome(NEUTRAL_LOOK, 'fera', base, 1);

/** Genome from a hand-made design (wild species): every slot not named keeps the hatchling default. */
export function designGenome(look: MonsterLook, base: BaseId, stage: number, parts: Partial<Record<PartSlot, PartId>>, paletteVariant = 0): Genome {
  const tier = clamp(stage - 1, 1, 4);
  const genes: Partial<BodyParts> = {};
  for (const slot of slotOrder) {
    const id = parts[slot];
    if (id) genes[slot] = gene(id, tier);
  }
  return makeGenome(look, 'fera', base, stage, paletteVariant, genes);
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(PALETTE_VARIANTS, PALETTE_LABEL, HORN_PART, EAR_PART, LINEAGE_LOOK, slotOrder, NEUTRAL_LOOK);
