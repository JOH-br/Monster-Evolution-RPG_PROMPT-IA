import type { ActionId } from '../input/bindings';
import type { InputDevice } from '../input/prompts';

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
    title: 'Andar',
    text: (d) =>
      d === 'toque'
        ? 'Ponha o polegar esquerdo em qualquer lugar da tela para andar. {pular} pula e {correr} corre.'
        : 'Ande com {frente}{esquerda}{tras}{direita}, corra com {correr} e pule com {pular}.',
    when: (c) => c.playSeconds > 1.5,
  },
  {
    id: 'camera',
    title: 'Câmera',
    text: (d) =>
      d === 'toque'
        ? 'Arraste o lado direito da tela para girar a câmera.'
        : d === 'controle'
          ? 'O analógico direito gira a câmera.'
          : 'Clique na tela e mova o mouse para girar a câmera; a roda aproxima e afasta.',
    when: (c) => c.playSeconds > 14,
  },
  { id: 'falar', title: 'Conversar', text: () => 'Perto de alguém ou de algo útil, {interagir} fala, colhe, treina e minera.', when: (c) => c.interact },
  {
    id: 'selvagem',
    title: 'Selvagem por perto',
    text: () => 'Ataque com {atacar} e use as ativas com {magia1}{magia2}. {travarAlvo} trava a câmera no alvo.',
    when: (c) => c.wildNear,
  },
  // Fase 32 (integração): a primeira vez que um selvagem vem para cima, antes da primeira mordida. Com o aparo, o
  // jogador novo vence quase todas as primeiras lutas; sem ele, a troca de golpes pura é um risco (de propósito).
  {
    id: 'aparar',
    title: 'Aparar',
    text: () => 'Quando o selvagem se encolher para o bote, apare com {aparar} na hora da mordida: o golpe volta para ele. Ou saia com {esquivar}.',
    when: (c) => c.engaged,
  },
  {
    id: 'esquivar',
    title: 'Esquiva',
    text: () => 'Quando o chão ficar marcado ou o selvagem preparar o bote, esquive com {esquivar}.',
    when: (c) => c.engaged && c.hpRatio < 0.75,
  },
  { id: 'fome', title: 'Fome', text: () => 'A fome está baixando: coma com {comer}. Arbustos dão frutas para a bolsa ({bolsa}).', when: (c) => c.fome < 45 },
  { id: 'sede', title: 'Sede', text: () => 'A sede está baixando: beba com {beber}, ou pare dentro da água.', when: (c) => c.sede < 45 },
  {
    id: 'noite',
    title: 'Noite',
    text: () => 'Anoiteceu. Perto da fogueira o corpo esquenta; {descansar} recupera vida e energia.',
    when: (c) => c.night && c.playSeconds > 40,
  },
  {
    id: 'frio',
    title: 'Frio',
    text: () => 'O corpo está esfriando: procure sol, uma fogueira ou peças que aquecem. A temperatura fica no painel.',
    when: (c) => c.cold,
  },
  { id: 'nivel', title: 'Novo nível', text: () => 'Cada nível dá pontos para a árvore de habilidades ({habilidades}).', when: (c) => c.level >= 2 },
  { id: 'mapa', title: 'Rumo', text: () => '{mapa} abre o mapa; o diário ({diario}) guarda as missões.', when: (c) => c.playSeconds > 150 },
  { id: 'emote', title: 'Emotes', text: () => '{emote} abre os emotes: acene, dance, pule ou tire um cochilo.', when: (c) => c.playSeconds > 240 },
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
