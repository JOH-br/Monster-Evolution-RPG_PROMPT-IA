import type { Affinity, Stats } from './elements';

import { t, L, ativarTextos, resolver } from '../i18n';
export type ItemKind = 'consumivel' | 'material' | 'runa';
export type BuffId =
  | 'aquecido'
  | 'refrescado'
  // Fase 36: efeitos das comidas e poções (ver data/receitas.ts).
  | 'fartura'
  | 'agasalhado'
  | 'folego'
  | 'regenerando'
  | 'fresco'
  | 'furia'
  | 'brasaInterna'
  | 'orvalho'
  | 'coruja'
  | 'casca'
  | 'pluma'
  | 'mente';

export interface ConsumableEffect {
  fome?: number;
  sede?: number;
  hp?: number;
  energia?: number;
  buff?: { id: BuffId; seconds: number };
}

export interface RuneEffect {
  stats?: Partial<Stats>;
  affinity?: Partial<Affinity>;
  /** Degrees added to the cold / heat tolerance. */
  cold?: number;
  heat?: number;
}

export interface ItemDef {
  id: ItemId;
  /** Runes only: family and tier (3 equal runes fuse into the next tier). */
  family?: RuneFamily;
  tier?: RuneTier;
  name: string;
  kind: ItemKind;
  icon: string;
  /** Base price in Brilhos (what the merchant charges). */
  value: number;
  stack: number;
  description: string;
  effect?: ConsumableEffect;
  rune?: RuneEffect;
}

export type RuneFamily = 'runaBrasa' | 'runaMare' | 'runaForca' | 'runaVento' | 'runaMente' | 'runaCasca';
export type RuneTier = 1 | 2 | 3;
export const RUNE_FAMILIES: readonly RuneFamily[] = ['runaBrasa', 'runaMare', 'runaForca', 'runaVento', 'runaMente', 'runaCasca'];
export const RUNE_TIERS: readonly RuneTier[] = [1, 2, 3];
/** Tier 1 keeps the old id, so old saves still hold the same runes. */
export type RuneId = RuneFamily | `${RuneFamily}2` | `${RuneFamily}3`;
export const runeId = (family: RuneFamily, tier: RuneTier): RuneId => (tier === 1 ? family : (`${family}${tier}` as RuneId));
/** Effect multiplier of each tier. */
export const RUNE_TIER_POWER: Record<RuneTier, number> = { 1: 1, 2: 2.2, 3: 3.6 };
const TIER_NAME: Record<RuneTier, string> = { 1: '', 2: L('itens.items.tierName.2'), 3: L('itens.items.tierName.3') };

export type ItemId =
  | 'frutaDoce'
  | 'raizAssada'
  | 'carneTostada'
  | 'cantil'
  | 'sucoGelado'
  | 'chaQuente'
  | 'erva'
  | 'fibra'
  | 'couro'
  | 'cristalGelo'
  | 'escama'
  | 'areiaVitrea'
  | 'pedraFerro'
  | 'ambar'
  // Fase 36: ingredientes, comidas e poções.
  | 'peixe'
  | 'mel'
  | 'cogumeloLume'
  | 'espetoFruta'
  | 'ensopado'
  | 'peixeBrasa'
  | 'tortaMel'
  | 'saladaGelada'
  | 'carnePimenta'
  | 'pocaoBrasa'
  | 'pocaoOrvalho'
  | 'pocaoFolego'
  | 'pocaoCoruja'
  | 'pocaoCasca'
  | 'pocaoPluma'
  | 'tonicoMente'
  | 'musgoBrejo'
  | 'pedraVento'
  | 'minerioEstelar'
  | RuneId;

export const BUFF_LABEL: Record<BuffId, string> = {
  aquecido: L('itens.items.buffLabel.aquecido'),
  refrescado: L('itens.items.buffLabel.refrescado'),
  fartura: L('itens.items.buffLabel.fartura'),
  agasalhado: L('itens.items.buffLabel.agasalhado'),
  folego: L('itens.items.buffLabel.folego'),
  regenerando: L('itens.items.buffLabel.regenerando'),
  fresco: L('itens.items.buffLabel.fresco'),
  furia: L('itens.items.buffLabel.furia'),
  brasaInterna: L('itens.items.buffLabel.brasaInterna'),
  orvalho: L('itens.items.buffLabel.orvalho'),
  coruja: L('itens.items.buffLabel.coruja'),
  casca: L('itens.items.buffLabel.casca'),
  pluma: L('itens.items.buffLabel.pluma'),
  mente: L('itens.items.buffLabel.mente'),
};

/**
 * What each buff does. cold/heat: degrees of tolerance (read by toleranceMods). The rest (fase 36) is read by
 * modificadoresDeEfeito in systems/culinaria: multipliers are shares added to 1 (0.6 = 60% more).
 */
export interface BuffEffect {
  cold?: number;
  heat?: number;
  /** Swim speed. */
  nado?: number;
  /** Sees in the dark (1 = full). */
  visao?: number;
  /** Damage dealt. */
  dano?: number;
  /** Defense. */
  defesa?: number;
  /** Jump height. */
  pulo?: number;
  /** Slow fall (1 = on). */
  quedaLenta?: number;
  /** Hunger drain: negative slows it down (−0.4 = 40% slower). */
  fome?: number;
  /** Energy regeneration. */
  energia?: number;
  /** HP per second. */
  regen?: number;
}

export const BUFF_EFFECT: Record<BuffId, BuffEffect> = {
  aquecido: { cold: 12 },
  refrescado: { heat: 10 },
  fartura: { fome: -0.4 },
  agasalhado: { cold: 20 },
  folego: { nado: 0.6 },
  regenerando: { regen: 1.5 },
  fresco: { heat: 18 },
  furia: { dano: 0.15 },
  brasaInterna: { cold: 30 },
  orvalho: { heat: 30 },
  coruja: { visao: 1 },
  casca: { defesa: 0.2 },
  pluma: { pulo: 0.4, quedaLenta: 1 },
  mente: { energia: 0.5 },
};

const food = (id: ItemId, name: string, icon: string, value: number, description: string, effect: ConsumableEffect): ItemDef => ({
  id,
  name,
  kind: 'consumivel',
  icon,
  value,
  stack: 20,
  description,
  effect,
});
const material = (id: ItemId, name: string, icon: string, value: number, description: string): ItemDef => ({
  id,
  name,
  kind: 'material',
  icon,
  value,
  stack: 50,
  description,
});
const scaled = (e: RuneEffect, k: number): RuneEffect => {
  const out: RuneEffect = {};
  if (e.stats) out.stats = Object.fromEntries(Object.entries(e.stats).map(([st, v]) => [st, Math.round((v ?? 0) * k)]));
  if (e.affinity) out.affinity = Object.fromEntries(Object.entries(e.affinity).map(([el, v]) => [el, Math.round((v ?? 0) * k)]));
  if (e.cold) out.cold = Math.round(e.cold * k);
  if (e.heat) out.heat = Math.round(e.heat * k);
  return out;
};

/** A rune family in its 3 tiers. */
function runeFamily(family: RuneFamily, name: string, icon: string, value: number, description: string, effect: RuneEffect): ItemDef[] {
  return RUNE_TIERS.map((tier) => {
    const e = scaled(effect, RUNE_TIER_POWER[tier]);
    return {
      id: runeId(family, tier),
      family,
      tier,
      // Fase 39: getters, para o nome e a descrição seguirem o idioma atual.
      get name() {
        return resolver(name) + resolver(TIER_NAME[tier]);
      },
      kind: 'runa',
      icon,
      value: Math.round(value * [1, 3.5, 10][tier - 1]),
      stack: 10,
      get description() {
        return tier === 1 ? resolver(description) : t('itens.items.runeFamily.tres_iguais', { efeito: runeText(e) });
      },
      rune: e,
    } satisfies ItemDef;
  });
}

const STAT_SHORT: Record<string, string> = {
  forca: L('itens.items.statShort.forca'),
  velocidade: L('itens.items.statShort.velocidade'),
  defesa: L('itens.items.statShort.defesa'),
  mente: L('itens.items.statShort.mente'),
};
const ELEMENT_SHORT: Record<string, string> = {
  fogo: L('itens.items.elementShort.fogo'),
  agua: L('itens.items.elementShort.agua'),
  vento: L('itens.items.elementShort.vento'),
  terra: L('itens.items.elementShort.terra'),
  luz: L('itens.items.elementShort.luz'),
  sombra: L('itens.items.elementShort.sombra'),
};
/** "+3 de Força, +5 de Fogo, +8° de frio". */
export function runeText(e: RuneEffect): string {
  const parts: string[] = [];
  for (const [st, v] of Object.entries(e.stats ?? {})) if (v) parts.push(t('itens.items.runeText.de', { v, valor: STAT_SHORT[st] }));
  for (const [el, v] of Object.entries(e.affinity ?? {})) if (v) parts.push(t('itens.items.runeText.afinidade', { v, valor: ELEMENT_SHORT[el] }));
  if (e.cold) parts.push(t('itens.items.runeText.aguenta_mais_frio', { cold: e.cold }));
  if (e.heat) parts.push(t('itens.items.runeText.aguenta_mais_calor', { heat: e.heat }));
  return parts.length ? parts.join(', ').replace(/^./, (c) => c.toUpperCase()) + '.' : '';
}

export const ITEMS: Record<ItemId, ItemDef> = {
  frutaDoce: food('frutaDoce', L('itens.items.frutaDoce.name'), '🍑', 6, L('itens.items.frutaDoce.description'), { fome: 18, sede: 4 }),
  raizAssada: food('raizAssada', L('itens.items.raizAssada.name'), '🍠', 12, L('itens.items.raizAssada.description'), { fome: 35 }),
  carneTostada: food('carneTostada', L('itens.items.carneTostada.name'), '🍖', 22, L('itens.items.carneTostada.description'), { fome: 55, hp: 10 }),
  cantil: food('cantil', L('itens.items.cantil.name'), '💧', 8, L('itens.items.cantil.description'), { sede: 45 }),
  sucoGelado: food('sucoGelado', L('itens.items.sucoGelado.name'), '🧃', 18, L('itens.items.sucoGelado.description'), {
    sede: 30,
    buff: { id: 'refrescado', seconds: 120 },
  }),
  chaQuente: food('chaQuente', L('itens.items.chaQuente.name'), '🍵', 18, L('itens.items.chaQuente.description'), {
    sede: 15,
    buff: { id: 'aquecido', seconds: 120 },
  }),
  erva: food('erva', L('itens.items.erva.name'), '🌿', 15, L('itens.items.erva.description'), { hp: 30 }),
  fibra: material('fibra', L('itens.items.fibra.name'), '🌾', 4, L('itens.items.fibra.description')),
  couro: material('couro', L('itens.items.couro.name'), '🟫', 6, L('itens.items.couro.description')),
  cristalGelo: material('cristalGelo', L('itens.items.cristalGelo.name'), '❄️', 9, L('itens.items.cristalGelo.description')),
  escama: material('escama', L('itens.items.escama.name'), '🔶', 9, L('itens.items.escama.description')),
  areiaVitrea: material('areiaVitrea', L('itens.items.areiaVitrea.name'), '✨', 7, L('itens.items.areiaVitrea.description')),
  pedraFerro: material('pedraFerro', L('itens.items.pedraFerro.name'), '🪨', 5, L('itens.items.pedraFerro.description')),
  ambar: material('ambar', L('itens.items.ambar.name'), '🟠', 12, L('itens.items.ambar.description')),
  // ---------- Fase 36: ingredientes ----------
  peixe: food('peixe', L('itens.items.peixe.name'), '🐟', 10, L('itens.items.peixe.description'), { fome: 12 }),
  mel: food('mel', L('itens.items.mel.name'), '🍯', 14, L('itens.items.mel.description'), { fome: 10, hp: 5 }),
  cogumeloLume: material('cogumeloLume', L('itens.items.cogumeloLume.name'), '🍄', 11, L('itens.items.cogumeloLume.description')),
  // ---------- Fase 36: comidas (fogueira) ----------
  espetoFruta: food('espetoFruta', L('itens.items.espetoFruta.name'), '🍢', 20, L('itens.items.espetoFruta.description'), {
    fome: 30,
    buff: { id: 'fartura', seconds: 300 },
  }),
  ensopado: food('ensopado', L('itens.items.ensopado.name'), '🍲', 48, L('itens.items.ensopado.description'), {
    fome: 60,
    sede: 10,
    buff: { id: 'agasalhado', seconds: 360 },
  }),
  peixeBrasa: food('peixeBrasa', L('itens.items.peixeBrasa.name'), '🍣', 26, L('itens.items.peixeBrasa.description'), {
    fome: 40,
    buff: { id: 'folego', seconds: 300 },
  }),
  tortaMel: food('tortaMel', L('itens.items.tortaMel.name'), '🥧', 42, L('itens.items.tortaMel.description'), {
    fome: 45,
    hp: 20,
    buff: { id: 'regenerando', seconds: 180 },
  }),
  saladaGelada: food('saladaGelada', L('itens.items.saladaGelada.name'), '🥗', 24, L('itens.items.saladaGelada.description'), {
    fome: 15,
    sede: 30,
    buff: { id: 'fresco', seconds: 360 },
  }),
  carnePimenta: food('carnePimenta', L('itens.items.carnePimenta.name'), '🌶️', 40, L('itens.items.carnePimenta.description'), {
    fome: 50,
    buff: { id: 'furia', seconds: 240 },
  }),
  // ---------- Fase 36: poções (caldeirão) ----------
  pocaoBrasa: food('pocaoBrasa', L('itens.items.pocaoBrasa.name'), '🧪', 44, L('itens.items.pocaoBrasa.description'), {
    buff: { id: 'brasaInterna', seconds: 480 },
  }),
  pocaoOrvalho: food('pocaoOrvalho', L('itens.items.pocaoOrvalho.name'), '🧪', 44, L('itens.items.pocaoOrvalho.description'), {
    sede: 10,
    buff: { id: 'orvalho', seconds: 480 },
  }),
  pocaoFolego: food('pocaoFolego', L('itens.items.pocaoFolego.name'), '🧪', 40, L('itens.items.pocaoFolego.description'), {
    buff: { id: 'folego', seconds: 480 },
  }),
  pocaoCoruja: food('pocaoCoruja', L('itens.items.pocaoCoruja.name'), '🧪', 46, L('itens.items.pocaoCoruja.description'), {
    buff: { id: 'coruja', seconds: 420 },
  }),
  pocaoCasca: food('pocaoCasca', L('itens.items.pocaoCasca.name'), '🧪', 38, L('itens.items.pocaoCasca.description'), { buff: { id: 'casca', seconds: 240 } }),
  pocaoPluma: food('pocaoPluma', L('itens.items.pocaoPluma.name'), '🧪', 30, L('itens.items.pocaoPluma.description'), { buff: { id: 'pluma', seconds: 240 } }),
  tonicoMente: food('tonicoMente', L('itens.items.tonicoMente.name'), '🧪', 36, L('itens.items.tonicoMente.description'), {
    buff: { id: 'mente', seconds: 240 },
  }),
  musgoBrejo: material('musgoBrejo', L('itens.items.musgoBrejo.name'), '🟢', 10, L('itens.items.musgoBrejo.description')),
  pedraVento: material('pedraVento', L('itens.items.pedraVento.name'), '🪨', 11, L('itens.items.pedraVento.description')),
  minerioEstelar: material('minerioEstelar', L('itens.items.minerioEstelar.name'), '🌠', 60, L('itens.items.minerioEstelar.description')),
  ...(Object.fromEntries(
    [
      ...runeFamily('runaBrasa', L('itens.items.runaBrasa.name'), '🔥', 60, L('itens.items.runaBrasa.description'), { cold: 8, affinity: { fogo: 5 } }),
      ...runeFamily('runaMare', L('itens.items.runaMare.name'), '🌊', 60, L('itens.items.runaMare.description'), { heat: 8, affinity: { agua: 5 } }),
      ...runeFamily('runaForca', L('itens.items.runaForca.name'), '⚔️', 80, L('itens.items.runaForca.description'), { stats: { forca: 3 } }),
      ...runeFamily('runaVento', L('itens.items.runaVento.name'), '🌀', 80, L('itens.items.runaVento.description'), { stats: { velocidade: 3 } }),
      ...runeFamily('runaMente', L('itens.items.runaMente.name'), '🔮', 80, L('itens.items.runaMente.description'), { stats: { mente: 3 } }),
      ...runeFamily('runaCasca', L('itens.items.runaCasca.name'), '🛡️', 80, L('itens.items.runaCasca.description'), { stats: { defesa: 3 } }),
    ].map((d) => [d.id, d]),
  ) as Record<RuneId, ItemDef>),
};

export const ITEM_IDS = Object.keys(ITEMS) as ItemId[];
export const isItemId = (v: unknown): v is ItemId => typeof v === 'string' && v in ITEMS;

/** What the merchant sells. She buys anything. */
export const MERCHANT_STOCK: readonly ItemId[] = [
  'frutaDoce',
  'raizAssada',
  'carneTostada',
  'cantil',
  'sucoGelado',
  'chaQuente',
  'erva',
  'mel',
  'runaBrasa',
  'runaMare',
  'runaForca',
  'runaVento',
  'runaMente',
  'runaCasca',
];

/** Parte do preço-base que a mercadora paga quando você vende. */
export const SELL_SHARE = 0.4;

export const buyPrice = (id: ItemId): number => ITEMS[id].value;
export const sellPrice = (id: ItemId): number => Math.max(1, Math.floor(ITEMS[id].value * SELL_SHARE));

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(
  RUNE_FAMILIES,
  RUNE_TIERS,
  RUNE_TIER_POWER,
  TIER_NAME,
  BUFF_LABEL,
  BUFF_EFFECT,
  STAT_SHORT,
  ELEMENT_SHORT,
  ITEMS,
  ITEM_IDS,
  MERCHANT_STOCK,
  SELL_SHARE,
);
