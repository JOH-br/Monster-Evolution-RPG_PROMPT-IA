import { BOSSES, type BossId } from '../data/bosses';
import type { ElementId } from '../data/elements';
import type { LineageId } from '../data/lineages';
import { SPECIES, type SpeciesId } from '../data/species';
import { WILD_SPECIES, type WildSpeciesId } from '../data/wild';
import { between, clamp, hashText, rng } from './dsp';
import type { FormantNote, NoiseNote, SynthNote } from './synthNotes';

/**
 * Voz por espécie (fase 29). Cada espécie, selvagem e chefe tem um perfil de voz próprio:
 * a linhagem dá a família do timbre (fonte e "vogal"), o elemento dá a cor (aspereza, sopro,
 * vibrato), o estágio e o tamanho dão o tom e o tamanho do "trato" (formantes), e um desvio
 * estável tirado do id garante que duas espécies nunca soam iguais.
 */

export type CreatureCall = 'ocioso' | 'alerta' | 'ataque' | 'dor' | 'desmaio' | 'feliz';
export const CREATURE_CALLS: readonly CreatureCall[] = ['ocioso', 'alerta', 'ataque', 'dor', 'desmaio', 'feliz'];

export interface CreatureVoiceProfile {
  id: string;
  /** Tom base (Hz). */
  f0: number;
  wave: OscillatorType;
  /** Formantes base F1 e F2 (Hz): a "vogal" da criatura. */
  f1: number;
  f2: number;
  q: number;
  /** 0 a 1: sopro misturado na voz. */
  sopro: number;
  /** 0 a 1: aspereza (rosnado por baixo da voz). */
  aspereza: number;
  vibrato: { rate: number; depth: number };
  /** Multiplicador de velocidade dos chamados (filhote é rápido, gigante é lento). */
  ritmo: number;
}

/** Faixas que o teste confere. */
export const VOICE_RANGES = { f0: [40, 1100], f1: [200, 1400], f2: [500, 4200] } as const;

interface Family {
  wave: OscillatorType;
  f0: number;
  f1: number;
  f2: number;
  q: number;
  sopro: number;
  aspereza: number;
  vib: number;
}

/** Família de timbre por linhagem. Valores para uma forma de estágio 2 de tamanho 1. */
const FAMILY: Record<LineageId, Family> = {
  // Fera: rosnado aberto ("á").
  fera: { wave: 'sawtooth', f0: 190, f1: 720, f2: 1200, q: 5, sopro: 0.1, aspereza: 0.35, vib: 0.01 },
  // Aurora: canto claro ("i").
  aurora: { wave: 'triangle', f0: 360, f1: 380, f2: 2300, q: 7, sopro: 0.1, aspereza: 0, vib: 0.02 },
  // Maré: borbulho redondo ("u") com vibrato largo.
  mare: { wave: 'triangle', f0: 260, f1: 340, f2: 820, q: 6, sopro: 0.15, aspereza: 0, vib: 0.05 },
  // Umbra: sussurro escuro ("ó").
  umbra: { wave: 'sawtooth', f0: 170, f1: 520, f2: 900, q: 5, sopro: 0.4, aspereza: 0.1, vib: 0.015 },
  // Ventania: assobio ("i" fino) com muito sopro.
  ventania: { wave: 'triangle', f0: 420, f1: 320, f2: 2600, q: 8, sopro: 0.35, aspereza: 0, vib: 0.025 },
  // Rochedo: ronco grave e quadrado ("ô").
  rochedo: { wave: 'square', f0: 120, f1: 560, f2: 980, q: 4, sopro: 0.05, aspereza: 0.25, vib: 0.008 },
};

/** Cor do elemento: multiplicadores e somas sobre a família. */
const ELEMENT_COLOR: Record<ElementId, { f0: number; f2: number; sopro: number; aspereza: number; vib: number }> = {
  fogo: { f0: 1, f2: 1.05, sopro: 0, aspereza: 0.25, vib: 0 },
  agua: { f0: 0.95, f2: 0.9, sopro: 0.05, aspereza: 0, vib: 0.03 },
  vento: { f0: 1.15, f2: 1.1, sopro: 0.25, aspereza: 0, vib: 0.01 },
  terra: { f0: 0.82, f2: 0.92, sopro: 0, aspereza: 0.15, vib: 0 },
  luz: { f0: 1.22, f2: 1.15, sopro: 0.05, aspereza: 0, vib: 0.01 },
  sombra: { f0: 0.9, f2: 0.85, sopro: 0.2, aspereza: 0.05, vib: 0.005 },
};

/** Tom e trato por estágio: filhote agudo e pequeno, forma final grave e grande. */
const STAGE: Record<1 | 2 | 3, { f0: number; trato: number; ritmo: number }> = {
  1: { f0: 1.55, trato: 1.22, ritmo: 1.25 },
  2: { f0: 1, trato: 1, ritmo: 1 },
  3: { f0: 0.72, trato: 0.88, ritmo: 0.85 },
};

const WILD_LINEAGE: Record<WildSpeciesId, LineageId> = {
  rasteiro: 'fera',
  geadinho: 'mare',
  escaldante: 'rochedo',
  // Fase 31: selvagens do pântano e do planalto.
  lodoso: 'mare',
  brumeiro: 'umbra',
  ventania: 'ventania',
  rochedo: 'rochedo',
};

function build(id: string, fam: Family, element: ElementId, stage: 1 | 2 | 3, size: number, extra = { f0: 1, aspereza: 0 }): CreatureVoiceProfile {
  const r = rng(hashText(`voz:${id}`));
  const col = ELEMENT_COLOR[element];
  const st = STAGE[stage];
  // Tamanho: criatura maior tem tom mais grave e trato maior (formantes mais baixos).
  const sz = clamp(size, 0.5, 3);
  const f0 = fam.f0 * col.f0 * st.f0 * extra.f0 * Math.pow(sz, -0.8) * between(r(), 0.88, 1.12);
  const trato = st.trato * Math.pow(sz, -0.3);
  return {
    id,
    f0: clamp(f0, VOICE_RANGES.f0[0], VOICE_RANGES.f0[1]),
    wave: fam.wave,
    f1: clamp(fam.f1 * trato * between(r(), 0.9, 1.1), VOICE_RANGES.f1[0], VOICE_RANGES.f1[1]),
    f2: clamp(fam.f2 * col.f2 * trato * between(r(), 0.9, 1.1), VOICE_RANGES.f2[0], VOICE_RANGES.f2[1]),
    q: fam.q * between(r(), 0.85, 1.15),
    sopro: clamp(fam.sopro + col.sopro, 0, 0.8),
    aspereza: clamp(fam.aspereza + col.aspereza + extra.aspereza, 0, 1),
    vibrato: { rate: between(r(), 4, 8), depth: clamp(fam.vib + col.vib, 0, 0.08) },
    ritmo: st.ritmo * Math.pow(sz, -0.25) * between(r(), 0.92, 1.08),
  };
}

const cache = new Map<string, CreatureVoiceProfile>();

/**
 * Perfil de voz de qualquer criatura: espécie do jogador (42), selvagem (3), chefe (4) ou id
 * desconhecido (perfil estável tirado do hash, para criaturas novas de outras fases).
 */
export function creatureVoiceFor(id: string): CreatureVoiceProfile {
  const hit = cache.get(id);
  if (hit) return hit;
  let p: CreatureVoiceProfile;
  if (id in SPECIES) {
    const s = SPECIES[id as SpeciesId];
    const [x, y, z] = s.look.bodyScale;
    p = build(id, FAMILY[s.lineage], s.element, s.stage, (x + y + z) / 3);
  } else if (id in WILD_SPECIES) {
    const w = WILD_SPECIES[id as WildSpeciesId];
    p = build(id, FAMILY[WILD_LINEAGE[w.id]], w.element, 2, w.size * 1.2);
  } else if (id in BOSSES) {
    const b = BOSSES[id as BossId];
    const fam = b.element === 'sombra' ? FAMILY.umbra : b.element === 'agua' ? FAMILY.mare : b.element === 'fogo' ? FAMILY.fera : FAMILY.rochedo;
    // Chefe: gigante, grave e áspero.
    p = build(id, fam, b.element, 3, 2.6, { f0: 0.9, aspereza: 0.3 });
  } else {
    const r = rng(hashText(`familia:${id}`));
    const lineages = Object.keys(FAMILY) as LineageId[];
    const elements = Object.keys(ELEMENT_COLOR) as ElementId[];
    p = build(id, FAMILY[lineages[Math.floor(r() * lineages.length)]], elements[Math.floor(r() * elements.length)], 2, between(r(), 0.7, 1.4));
  }
  cache.set(id, p);
  return p;
}

interface CallShape {
  /** Sílabas: [início relativo do tom, fim relativo, duração (s), ganho]. */
  silabas: Array<[number, number, number, number]>;
  /** Pausa entre sílabas (s). */
  gap: number;
  /** Abre (>1) ou fecha (<1) a vogal ao longo da sílaba. */
  abre: number;
  /** Aspereza extra do chamado. */
  aspereza: number;
}

/** O desenho de cada chamado, antes do perfil. */
function shapeOf(call: CreatureCall, r: () => number): CallShape {
  switch (call) {
    case 'ocioso': {
      const n = 1 + Math.floor(r() * 3);
      return {
        silabas: Array.from(
          { length: n },
          () => [between(r(), 0.95, 1.1), between(r(), 1.05, 1.3), between(r(), 0.09, 0.16), 0.11] as [number, number, number, number],
        ),
        gap: 0.05,
        abre: 1.1,
        aspereza: 0,
      };
    }
    case 'alerta':
      return { silabas: [[0.9, 1.5, 0.32, 0.2]], gap: 0, abre: 1.25, aspereza: 0.1 };
    case 'ataque':
      return { silabas: [[1.3, 0.8, 0.16, 0.24]], gap: 0, abre: 0.85, aspereza: 0.35 };
    case 'dor':
      return { silabas: [[1.7, 0.95, 0.24, 0.2]], gap: 0, abre: 0.8, aspereza: 0.15 };
    case 'desmaio':
      return {
        silabas: [
          [1.1, 0.95, 0.18, 0.16],
          [1, 0.5, 0.7, 0.14],
        ],
        gap: 0.06,
        abre: 0.7,
        aspereza: 0.05,
      };
    case 'feliz': {
      const n = 3 + Math.floor(r() * 2);
      return {
        silabas: Array.from({ length: n }, (_, i) => [1 + i * 0.12, 1.15 + i * 0.14, 0.08, 0.13] as [number, number, number, number]),
        gap: 0.035,
        abre: 1.15,
        aspereza: 0,
      };
    }
  }
}

/** As notas de um chamado da criatura. `r` sorteia as pequenas variações de cada vez. */
export function creatureCallNotes(
  profile: CreatureVoiceProfile,
  call: CreatureCall,
  r: () => number,
  opts: { volume?: number; pan?: number } = {},
): SynthNote[] {
  const shape = shapeOf(call, r);
  const vol = opts.volume ?? 1;
  const pan = clamp(opts.pan ?? 0, -1, 1);
  const out: SynthNote[] = [];
  let t = 0;
  const jitter = between(r(), 0.96, 1.04);
  for (const [a, b, d0, g] of shape.silabas) {
    const dur = d0 / profile.ritmo;
    const f0 = clamp(profile.f0 * a * jitter, VOICE_RANGES.f0[0], 2000);
    const f0End = clamp(profile.f0 * b * jitter, VOICE_RANGES.f0[0], 2000);
    const note: FormantNote = {
      kind: 'formant',
      wave: profile.wave,
      f0,
      f0End,
      f1: profile.f1,
      f1End: clamp(profile.f1 * shape.abre, 150, 2000),
      f2: profile.f2,
      f2End: clamp(profile.f2 * (0.5 + shape.abre / 2), 400, 5000),
      q: profile.q,
      breath: clamp(profile.sopro, 0, 1),
      t,
      dur,
      gain: g * vol,
      attack: Math.min(0.02, dur * 0.3),
      hold: 0.4,
      pan,
      ...(profile.vibrato.depth > 0 ? { vibrato: profile.vibrato } : {}),
    };
    out.push(note);
    const rough = profile.aspereza + shape.aspereza;
    if (rough > 0.05) {
      // Rosnado: ruído grave filtrado no primeiro formante, junto com a voz.
      const growl: NoiseNote = {
        kind: 'noise',
        filter: 'bandpass',
        freq: clamp(profile.f1 * 0.8, 100, 3000),
        endFreq: clamp(profile.f1 * 0.6, 80, 3000),
        q: 1.5,
        t,
        dur,
        gain: clamp(g * vol * rough * 0.9, 0.001, 0.5),
        attack: Math.min(0.015, dur * 0.3),
        hold: 0.3,
        pan,
      };
      out.push(growl);
    }
    t += dur + shape.gap;
  }
  return out;
}
