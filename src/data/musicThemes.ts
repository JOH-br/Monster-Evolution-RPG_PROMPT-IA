/**
 * Temas de música (fase 29): tonalidade, modo, andamento, acordes e timbres de cada lugar.
 * Tudo original: só escalas, andamentos e progressões simples, nada tirado de outra obra.
 */

export type MusicThemeId = 'verdejante' | 'gelido' | 'brasa' | 'pantano' | 'planalto' | 'caverna' | 'aldeia' | 'chefe';
export const MUSIC_THEME_IDS: readonly MusicThemeId[] = ['verdejante', 'gelido', 'brasa', 'pantano', 'planalto', 'caverna', 'aldeia', 'chefe'];

export type MusicLayer = 'base' | 'baixo' | 'melodia' | 'noite' | 'pulso' | 'tensao' | 'combate' | 'chefe';
export const MUSIC_LAYERS: readonly MusicLayer[] = ['base', 'baixo', 'melodia', 'noite', 'pulso', 'tensao', 'combate', 'chefe'];

/** Modos como intervalos (semitons) a partir da tônica. */
export const MODES = {
  jonio: [0, 2, 4, 5, 7, 9, 11],
  dorico: [0, 2, 3, 5, 7, 9, 10],
  frigio: [0, 1, 3, 5, 7, 8, 10],
  mixolidio: [0, 2, 4, 5, 7, 9, 10],
  eolio: [0, 2, 3, 5, 7, 8, 10],
  menorHarmonico: [0, 2, 3, 5, 7, 8, 11],
} as const;

export interface MusicTheme {
  id: MusicThemeId;
  /** Tônica em MIDI (57 = Lá 3). */
  tonica: number;
  modo: readonly number[];
  bpm: number;
  /** Graus do modo (0 a 6) da fundamental de cada acorde; tríades formadas no próprio modo. */
  acordes: number[];
  compassosPorAcorde: number;
  timbres: { pad: OscillatorType; melodia: OscillatorType; pulso: OscillatorType; baixo: OscillatorType };
  /** Passa-baixas da melodia e do pad (Hz): brilho do tema. */
  brilho: number;
  /** Chance de cada lugar do ritmo da melodia ter nota (0 a 1). */
  densidade: number;
}

const t = (
  id: MusicThemeId,
  tonica: number,
  modo: readonly number[],
  bpm: number,
  acordes: number[],
  timbres: MusicTheme['timbres'],
  brilho: number,
  densidade: number,
  compassosPorAcorde = 2,
): MusicTheme => ({ id, tonica, modo, bpm, acordes, compassosPorAcorde, timbres, brilho, densidade });

export const MUSIC_THEMES: Record<MusicThemeId, MusicTheme> = {
  // Campos abertos: Lá dórico, dedilhado e flauta de seno.
  verdejante: t('verdejante', 57, MODES.dorico, 84, [0, 6, 2, 3], { pad: 'triangle', melodia: 'sine', pulso: 'triangle', baixo: 'triangle' }, 2400, 0.55),
  // Gelo: Ré menor natural, lento, sininhos de vidro.
  gelido: t('gelido', 62, MODES.eolio, 70, [0, 5, 2, 6], { pad: 'sine', melodia: 'triangle', pulso: 'sine', baixo: 'sine' }, 3200, 0.4),
  // Dunas: Mi frígio sobre bordão, dedilhado áspero.
  brasa: t('brasa', 52, MODES.frigio, 96, [0, 1, 0, 6], { pad: 'sawtooth', melodia: 'square', pulso: 'sawtooth', baixo: 'triangle' }, 1700, 0.6),
  // Pântano: Dó menor harmônico, arrastado, clarinete abafado.
  pantano: t('pantano', 48, MODES.menorHarmonico, 64, [0, 5, 3, 4], { pad: 'triangle', melodia: 'square', pulso: 'triangle', baixo: 'sine' }, 1100, 0.35),
  // Planalto: Sol mixolídio, quintas abertas e flauta de ar.
  planalto: t('planalto', 55, MODES.mixolidio, 90, [0, 6, 3, 0], { pad: 'triangle', melodia: 'sine', pulso: 'triangle', baixo: 'triangle' }, 2800, 0.5),
  // Caverna: Si menor, esparsa (muito espaço para o eco).
  caverna: t('caverna', 47, MODES.eolio, 58, [0, 5, 0, 3], { pad: 'sine', melodia: 'triangle', pulso: 'sine', baixo: 'sine' }, 1400, 0.25, 4),
  // Aldeia: Fá maior, dedilhado quente.
  aldeia: t('aldeia', 53, MODES.jonio, 100, [0, 3, 4, 0], { pad: 'triangle', melodia: 'triangle', pulso: 'triangle', baixo: 'triangle' }, 2600, 0.6),
  // Chefe: a tônica vem do chefe (`BossDef.music`); menor natural, andamento sobe por fase.
  chefe: t('chefe', 45, MODES.eolio, 124, [0, 5, 6, 4], { pad: 'sawtooth', melodia: 'square', pulso: 'square', baixo: 'sawtooth' }, 2000, 0.5, 1),
};

/** Andamento do tema do chefe por fase (0 = primeira). */
export const bossBpm = (fase: number): number => 124 + Math.max(0, Math.min(3, fase)) * 14;

/** Tônica MIDI a partir da nota raiz do chefe em Hz (perto da oitava 2-3). */
export function bossTonic(raizHz: number): number {
  const m = 69 + 12 * Math.log2(Math.max(20, raizHz) / 440);
  let r = Math.round(m);
  while (r < 40) r += 12;
  while (r > 52) r -= 12;
  return r;
}
