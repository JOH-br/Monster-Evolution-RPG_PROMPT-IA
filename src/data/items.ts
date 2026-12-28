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
  | 'runaBrasa'
  | 'runaMare'
  | 'runaForca'
  | 'runaVento'
  | 'runaMente'
  | 'runaCasca';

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
const rune = (id: ItemId, name: string, icon: string, value: number, description: string, effect: RuneEffect): ItemDef => ({
  id,
  name,
  kind: 'runa',
  icon,
  value,
  stack: 1,
  description,
  rune: effect,
});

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
  runaBrasa: rune('runaBrasa', 'Runa de Brasa', '🔥', 60, 'Aguenta mais frio e fortalece o Fogo.', { cold: 8, affinity: { fogo: 5 } }),
  runaMare: rune('runaMare', 'Runa de Maré', '🌊', 60, 'Aguenta mais calor e fortalece a Água.', { heat: 8, affinity: { agua: 5 } }),
  runaForca: rune('runaForca', 'Runa da Força', '⚔️', 80, '+3 de Força.', { stats: { forca: 3 } }),
  runaVento: rune('runaVento', 'Runa do Vento', '🌀', 80, '+3 de Velocidade.', { stats: { velocidade: 3 } }),
  runaMente: rune('runaMente', 'Runa da Mente', '🔮', 80, '+3 de Mente.', { stats: { mente: 3 } }),
  runaCasca: rune('runaCasca', 'Runa da Casca', '🛡️', 80, '+3 de Defesa.', { stats: { defesa: 3 } }),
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

export const buyPrice = (id: ItemId): number => ITEMS[id].value;
export const sellPrice = (id: ItemId): number => Math.max(1, Math.floor(ITEMS[id].value * 0.4));
