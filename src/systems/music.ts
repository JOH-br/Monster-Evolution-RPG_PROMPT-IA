import type { BiomeId } from '../world/biomes';

/**
 * Dynamic music (phase 15): which layer plays, decided from what is happening.
 * Exploration follows the biome and the night; combat comes in when wilds hunt a player
 * and leaves after a calm moment; a boss fight has its own theme.
 */
export type Mood = 'explorar' | 'combate' | 'chefe';

/** Seconds without a threat before the combat layer leaves. */
export const COMBAT_HOLD = 5;
/** A hunting wild this close to a player counts as a threat (m). */
export const THREAT_RADIUS = 32;

export function threatCount(
  wilds: ReadonlyArray<{ x: number; z: number; mode: string }>,
  players: ReadonlyArray<{ x: number; z: number }>,
  radius = THREAT_RADIUS,
): number {
  let n = 0;
  for (const w of wilds) {
    if (w.mode !== 'perseguir' && w.mode !== 'preparar') continue;
    if (players.some((p) => Math.hypot(p.x - w.x, p.z - w.z) <= radius)) n++;
  }
  return n;
}

export class MoodTracker {
  mood: Mood = 'explorar';
  private calm = 0;

  update(dt: number, input: { boss: boolean; threats: number }): Mood {
    if (input.boss) {
      this.mood = 'chefe';
      this.calm = 0;
      return this.mood;
    }
    if (input.threats > 0) {
      this.mood = 'combate';
      this.calm = 0;
      return this.mood;
    }
    if (this.mood === 'chefe') this.mood = 'combate';
    if (this.mood === 'combate') {
      this.calm += dt;
      if (this.calm >= COMBAT_HOLD) this.mood = 'explorar';
    }
    return this.mood;
  }
}

export interface Ambience {
  key: string;
  /** Chords in Hz, lowest note first. */
  chords: number[][];
  /** Seconds per chord. */
  seconds: number;
  /** Lowpass on the music bus (Hz). */
  cutoff: number;
  /** Combat layer tempo: seconds per sixteenth. */
  pulse: number;
}

const note = (semitonesFromA3: number): number => 220 * Math.pow(2, semitonesFromA3 / 12);
const chord = (...st: number[]): number[] => st.map(note);

/** Original progressions per biome (simple triads, nothing borrowed). */
const DAY: Record<BiomeId, number[][]> = {
  // A minor, F, C, G: open fields.
  verdejante: [chord(0, 3, 7), chord(-4, 0, 3), chord(-2, 3, 7), chord(-2, 2, 5)],
  // D minor, B flat, F, C, one octave up: thin air.
  gelido: [chord(5, 8, 12), chord(1, 5, 8), chord(8, 12, 15), chord(3, 7, 10)],
  // E minor, F, E minor, D: a dry, uneasy turn.
  brasa: [chord(-5, -2, 2), chord(-4, 0, 3), chord(-5, -2, 2), chord(-7, -3, 0)],
};

export function ambienceFor(biome: BiomeId, night: boolean): Ambience {
  const base = DAY[biome];
  const chords = night ? base.map((c) => c.map((f) => f / 2)) : base;
  return {
    key: `${biome}-${night ? 'noite' : 'dia'}`,
    chords,
    seconds: night ? 10 : 8,
    cutoff: night ? 900 : biome === 'gelido' ? 2400 : 1600,
    pulse: biome === 'brasa' ? 0.14 : 0.16,
  };
}
