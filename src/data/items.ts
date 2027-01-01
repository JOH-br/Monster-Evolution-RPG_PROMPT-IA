import type { Affinity, Stats } from './elements';

export type ItemKind = 'consumivel' | 'material' | 'runa';
export type BuffId = 'aquecido' | 'refrescado';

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
const TIER_NAME: Record<RuneTier, string> = { 1: '', 2: ' II', 3: ' III' };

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
  | 'musgoBrejo'
  | 'pedraVento'
  | 'minerioEstelar'
  | RuneId;

export const BUFF_LABEL: Record<BuffId, string> = { aquecido: 'Aquecido', refrescado: 'Refrescado' };
/** Tolerance bonus of each buff (degrees). */
export const BUFF_EFFECT: Record<BuffId, { cold?: number; heat?: number }> = {
  aquecido: { cold: 12 },
  refrescado: { heat: 10 },
};

const food = (
  id: ItemId,
  name: string,
  icon: string,
  value: number,
  description: string,
  effect: ConsumableEffect,
): ItemDef => ({ id, name, kind: 'consumivel', icon, value, stack: 20, description, effect });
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
      name: name + TIER_NAME[tier],
      kind: 'runa',
      icon,
      value: Math.round(value * [1, 3.5, 10][tier - 1]),
      stack: 10,
      description: tier === 1 ? description : `${runeText(e)} Três iguais viram a próxima.`,
      rune: e,
    } satisfies ItemDef;
  });
}

const STAT_SHORT: Record<string, string> = { forca: 'Força', velocidade: 'Velocidade', defesa: 'Defesa', mente: 'Mente' };
const ELEMENT_SHORT: Record<string, string> = { fogo: 'Fogo', agua: 'Água', vento: 'Vento', terra: 'Terra', luz: 'Luz', sombra: 'Sombra' };
/** "+3 de Força, +5 de Fogo, +8° de frio". */
export function runeText(e: RuneEffect): string {
  const parts: string[] = [];
  for (const [st, v] of Object.entries(e.stats ?? {})) if (v) parts.push(`+${v} de ${STAT_SHORT[st]}`);
  for (const [el, v] of Object.entries(e.affinity ?? {})) if (v) parts.push(`+${v} de afinidade com ${ELEMENT_SHORT[el]}`);
  if (e.cold) parts.push(`aguenta ${e.cold}° a mais de frio`);
  if (e.heat) parts.push(`aguenta ${e.heat}° a mais de calor`);
  return parts.length ? parts.join(', ').replace(/^./, (c) => c.toUpperCase()) + '.' : '';
}

export const ITEMS: Record<ItemId, ItemDef> = {
  frutaDoce: food('frutaDoce', 'Fruta-doce', '🍑', 6, 'Cresce nos arbustos dos campos. Mata um pouco da fome.', { fome: 18, sede: 4 }),
  raizAssada: food('raizAssada', 'Raiz assada', '🍠', 12, 'Simples e sustenta.', { fome: 35 }),
  carneTostada: food('carneTostada', 'Carne tostada', '🍖', 22, 'Enche a barriga e recupera um pouco de vida.', { fome: 55, hp: 10 }),
  cantil: food('cantil', "Cantil d'água", '💧', 8, 'Água fresca para a viagem.', { sede: 45 }),
  sucoGelado: food('sucoGelado', 'Suco gelado', '🧃', 18, 'Mata a sede e protege do calor por 2 minutos.', {
    sede: 30,
    buff: { id: 'refrescado', seconds: 120 },
  }),
  chaQuente: food('chaQuente', 'Chá quente', '🍵', 18, 'Esquenta por dentro e protege do frio por 2 minutos.', {
    sede: 15,
    buff: { id: 'aquecido', seconds: 120 },
  }),
  erva: food('erva', 'Erva curativa', '🌿', 15, 'Fecha feridas. Recupera 30 de vida.', { hp: 30 }),
  fibra: material('fibra', 'Fibra vegetal', '🌾', 4, 'Material comum dos campos.'),
  couro: material('couro', 'Couro leve', '🟫', 6, 'Resistente e fácil de vender.'),
  cristalGelo: material('cristalGelo', 'Cristal de gelo', '❄️', 9, 'Nunca derrete. O mercador paga bem.'),
  escama: material('escama', 'Escama quente', '🔶', 9, 'Ainda morna ao toque.'),
  areiaVitrea: material('areiaVitrea', 'Areia vítrea', '✨', 7, 'Brilha como vidro sob o sol.'),
  pedraFerro: material('pedraFerro', 'Pedra-ferro', '🪨', 5, 'Pesada e firme. Sai dos veios de pedra dos campos.'),
  ambar: material('ambar', 'Âmbar de brasa', '🟠', 12, 'Guarda o calor das dunas. Sai dos veios do sul.'),
  musgoBrejo: material('musgoBrejo', 'Musgo do Brejo', '🟢', 10, 'Fibroso e úmido. Sai dos veios do Brejo das Brumas.'),
  pedraVento: material('pedraVento', 'Pedra-Vento', '🪨', 11, 'Leve e furada pelo vento. Sai dos veios do Planalto dos Ventos.'),
  minerioEstelar: material('minerioEstelar', 'Minério Estelar', '🌠', 60, 'Caiu do céu numa chuva de meteoros. Raro e brilhante.'),
  ...(Object.fromEntries(
    [
      ...runeFamily('runaBrasa', 'Runa de Brasa', '🔥', 60, 'Aguenta mais frio e fortalece o Fogo.', { cold: 8, affinity: { fogo: 5 } }),
      ...runeFamily('runaMare', 'Runa de Maré', '🌊', 60, 'Aguenta mais calor e fortalece a Água.', { heat: 8, affinity: { agua: 5 } }),
      ...runeFamily('runaForca', 'Runa da Força', '⚔️', 80, '+3 de Força.', { stats: { forca: 3 } }),
      ...runeFamily('runaVento', 'Runa do Vento', '🌀', 80, '+3 de Velocidade.', { stats: { velocidade: 3 } }),
      ...runeFamily('runaMente', 'Runa da Mente', '🔮', 80, '+3 de Mente.', { stats: { mente: 3 } }),
      ...runeFamily('runaCasca', 'Runa da Casca', '🛡️', 80, '+3 de Defesa.', { stats: { defesa: 3 } }),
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
