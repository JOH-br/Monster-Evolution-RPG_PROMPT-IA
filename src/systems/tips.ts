import type { ActionId } from '../input/bindings';
import type { InputDevice } from '../input/prompts';

import { t as tr, L, ativarTextos } from '../i18n';
/**
 * First-time tips (phase 20). Each one shows once per device profile, when its moment
 * comes, and names the right keys for the device in use: `{acao}` marks a key cap.
 */
export type TipId = 'mover' | 'camera' | 'falar' | 'selvagem' | 'aparar' | 'esquivar' | 'fome' | 'sede' | 'noite' | 'frio' | 'nivel' | 'mapa' | 'emote';

export interface TipContext {
  /** Seconds played this session. */
  playSeconds: number;
  /** A wild within 14 m. */
  wildNear: boolean;
  engaged: boolean;
  hpRatio: number;
  fome: number;
  sede: number;
  night: boolean;
  cold: boolean;
  /** Something to interact with in reach. */
  interact: boolean;
  level: number;
}

export interface Tip {
  id: TipId;
  title: string;
  /** Text per device, with `{acao}` placeholders for key caps. */
  text: (device: InputDevice) => string;
  when: (c: TipContext) => boolean;
}

export const TIPS: readonly Tip[] = [
  {
    id: 'mover',
    title: L('sistemas.tips.mover.title'),
    text: (d) =>
      d === 'toque' ? tr('sistemas.tips.geral.ponha_polegar_esquerdo_qualquer') : tr('sistemas.tips.geral.ande_frenteesquerdatrasdireita_corra_cor'),
    when: (c) => c.playSeconds > 1.5,
  },
  {
    id: 'camera',
    title: L('sistemas.tips.camera.title'),
    text: (d) =>
      d === 'toque'
        ? tr('sistemas.tips.geral.arraste_lado_direito_tela')
        : d === 'controle'
          ? tr('sistemas.tips.geral.analogico_direito_gira_camera')
          : tr('sistemas.tips.geral.clique_tela_mova_mouse'),
    when: (c) => c.playSeconds > 14,
  },
  { id: 'falar', title: L('sistemas.tips.falar.title'), text: () => tr('sistemas.tips.geral.perto_alguem_ou_algo'), when: (c) => c.interact },
  {
    id: 'selvagem',
    title: L('sistemas.tips.selvagem.title'),
    text: () => tr('sistemas.tips.geral.ataque_atacar_use_ativas'),
    when: (c) => c.wildNear,
  },
  // Fase 32 (integração): a primeira vez que um selvagem vem para cima, antes da primeira mordida. Com o aparo, o
  // jogador novo vence quase todas as primeiras lutas; sem ele, a troca de golpes pura é um risco (de propósito).
  {
    id: 'aparar',
    title: L('sistemas.tips.aparar.title'),
    text: () => tr('sistemas.tips.geral.quando_selvagem_encolher_bote'),
    when: (c) => c.engaged,
  },
  {
    id: 'esquivar',
    title: L('sistemas.tips.esquivar.title'),
    text: () => tr('sistemas.tips.geral.quando_chao_ficar_marcado'),
    when: (c) => c.engaged && c.hpRatio < 0.75,
  },
  { id: 'fome', title: L('sistemas.tips.fome.title'), text: () => tr('sistemas.tips.geral.fome_esta_baixando_coma'), when: (c) => c.fome < 45 },
  { id: 'sede', title: L('sistemas.tips.sede.title'), text: () => tr('sistemas.tips.geral.sede_esta_baixando_beba'), when: (c) => c.sede < 45 },
  {
    id: 'noite',
    title: L('sistemas.tips.noite.title'),
    text: () => tr('sistemas.tips.geral.anoiteceu_perto_fogueira_corpo'),
    when: (c) => c.night && c.playSeconds > 40,
  },
  {
    id: 'frio',
    title: L('sistemas.tips.frio.title'),
    text: () => tr('sistemas.tips.geral.corpo_esta_esfriando_procure'),
    when: (c) => c.cold,
  },
  { id: 'nivel', title: L('sistemas.tips.nivel.title'), text: () => tr('sistemas.tips.geral.cada_nivel_pontos_arvore'), when: (c) => c.level >= 2 },
  { id: 'mapa', title: L('sistemas.tips.mapa.title'), text: () => tr('sistemas.tips.geral.mapa_abre_mapa_diario'), when: (c) => c.playSeconds > 150 },
  { id: 'emote', title: L('sistemas.tips.emote.title'), text: () => tr('sistemas.tips.geral.emote_abre_emotes_acene'), when: (c) => c.playSeconds > 240 },
];

export const TIPS_KEY = 'mer.tips.v1';

/** The first tip not seen yet whose moment has come. */
export function nextTip(seen: ReadonlySet<string>, c: TipContext): Tip | null {
  for (const t of TIPS) if (!seen.has(t.id) && t.when(c)) return t;
  return null;
}

/** Splits a tip text into plain parts and action ids ({acao}). */
export function tipParts(text: string): Array<{ text: string } | { action: ActionId }> {
  const out: Array<{ text: string } | { action: ActionId }> = [];
  const re = /\{(\w+)\}/g;
  let last = 0;
  for (let m = re.exec(text); m; m = re.exec(text)) {
    if (m.index > last) out.push({ text: text.slice(last, m.index) });
    out.push({ action: m[1] as ActionId });
    last = m.index + m[0].length;
  }
  if (last < text.length) out.push({ text: text.slice(last) });
  return out;
}

/** Reads the seen list (bad data reads as nothing seen). */
export function parseSeen(raw: string | null): Set<string> {
  if (!raw) return new Set();
  try {
    const v = JSON.parse(raw);
    return new Set(Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string').slice(0, 64) : []);
  } catch {
    return new Set();
  }
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(TIPS, TIPS_KEY);
