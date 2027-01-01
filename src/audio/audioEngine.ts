import type { Settings } from '../core/settings';
import type { ElementId } from '../data/elements';
import type { SpellKind } from '../data/spells';
import { ambienceFor, type Ambience } from '../systems/music';
import {
  ATTACK_SOUNDS,
  canStartEffect,
  ELEMENT_SOUNDS,
  pickPitch,
  SOUND,
  soundForSkill,
  type SoundProfile,
  type SoundVoice,
} from './soundProfiles';

type Volumes = Settings['audio'];
type Bus = 'sfx' | 'music' | 'combat';

/** Ganho da música enquanto um golpe pesado toca (ducking). */
const DUCK_LEVEL = 0.35;

/** Boss bass line: multiples of the root per sixteenth (0 = rest). Natural minor, original pattern. */
const BATTLE_BASS = [1, 0, 1, 1.2, 0, 1, 1.5, 0, 1, 0, 1, 1.33, 0, 1.2, 0.9, 0];

/**
 * Procedural audio with Web Audio: no sound files. Three buses (master, music, sfx)
 * follow the volume settings. The context starts on the first user gesture (browser rule).
 */
export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private music: GainNode | null = null;
  private sfx: GainNode | null = null;
  private noise: AudioBuffer | null = null;
  private volumes: Volumes = { master: 0.8, music: 0.5, sfx: 0.8 };
  private musicTimer: number | null = null;
  private chordIndex = 0;
  private battleRoot: number | null = null;
  private battleTimer: number | null = null;
  private battleBeat = 0;
  /** Dynamic music (phase 15): the biome's chords, and a combat layer over them. */
  private ambience: Ambience = ambienceFor('verdejante', false);
  private lowpass: BiquadFilterNode | null = null;
  private combatBus: GainNode | null = null;
  private combatTimer: number | null = null;
  private combatBeat = 0;
  private combatWanted = false;
  /** Efeitos de `playProfile` ainda tocando (limite de simultâneos). */
  private activeEffects = 0;

  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      const ctx = new Ctor();
      this.ctx = ctx;
      this.master = ctx.createGain();
      this.music = ctx.createGain();
      this.sfx = ctx.createGain();
      const lowpass = ctx.createBiquadFilter();
      lowpass.type = 'lowpass';
      lowpass.frequency.value = 1600;
      this.music.connect(lowpass).connect(this.master);
      this.lowpass = lowpass;
      // The combat layer skips the lowpass (it should cut through), but follows the music volume.
      this.combatBus = ctx.createGain();
      this.combatBus.gain.value = 0;
      this.combatBus.connect(this.master);
      this.sfx.connect(this.master);
      // Compressor no mestre: muitos efeitos juntos não estouram o volume.
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 4;
      comp.attack.value = 0.003;
      comp.release.value = 0.15;
      this.master.connect(comp).connect(ctx.destination);
      this.noise = this.makeNoise(ctx);
      this.setVolumes(this.volumes);
    }
    if (this.ctx.state === 'suspended') void this.ctx.resume();
  }

  setVolumes(v: Volumes): void {
    this.volumes = { ...v };
    if (!this.ctx || !this.master || !this.music || !this.sfx) return;
    const t = this.ctx.currentTime;
    this.master.gain.setTargetAtTime(v.master, t, 0.05);
    this.music.gain.setTargetAtTime(v.music, t, 0.05);
    this.sfx.gain.setTargetAtTime(v.sfx, t, 0.05);
    if (this.combatBus && this.combatWanted) this.combatBus.gain.setTargetAtTime(v.music, t, 0.3);
  }

  /** The exploration chords and colour for where the player is (biome, day or night). */
  setAmbience(a: Ambience): void {
    this.ambience = a;
    if (this.ctx && this.lowpass) this.lowpass.frequency.setTargetAtTime(a.cutoff, this.ctx.currentTime, 1.5);
  }

  get ambienceKey(): string {
    return this.ambience.key;
  }

  /** Combat layer: a pulse and an arpeggio of the current chord, faded in and out. */
  setCombat(on: boolean): void {
    if (on === this.combatWanted) return;
    this.combatWanted = on;
    const ctx = this.ctx;
    if (!ctx || !this.combatBus) return;
    const t = ctx.currentTime;
    this.combatBus.gain.cancelScheduledValues(t);
    this.combatBus.gain.setTargetAtTime(on ? this.volumes.music : 0, t, on ? 0.35 : 1.2);
    if (on && this.combatTimer === null) {
      this.combatBeat = 0;
      this.combatTimer = window.setInterval(() => this.combatStep(), this.ambience.pulse * 1000);
    }
    if (!on && this.combatTimer !== null) {
      const id = this.combatTimer;
      this.combatTimer = null;
      // Let the fade finish before the notes stop.
      window.setTimeout(() => window.clearInterval(id), 4000);
    }
  }

  get combatOn(): boolean {
    return this.combatWanted;
  }

  private combatStep(): void {
    if (!this.ctx || this.battleRoot !== null) return;
    const b = this.combatBeat++ % 16;
    const chords = this.ambience.chords;
    const chord = chords[(this.chordIndex + chords.length - 1) % chords.length];
    if (b % 4 === 0) this.burst(0.12, 160, 'lowpass', 0.4, 'combat');
    if (b % 2 === 1) this.burst(0.04, 6000, 'highpass', 0.08, 'combat');
    const arp = [0, 1, 2, 1, 0, 2, 1, 2];
    if (b % 2 === 0) {
      const f = chord[arp[(b / 2) % arp.length]] * 2;
      this.tone(f, 0.16, 'square', 0.025, f, 'combat');
    }
    if (b === 0 || b === 8) this.tone(chord[0] / 2, 0.5, 'sawtooth', 0.04, chord[0] / 2, 'combat');
  }

  startMusic(): void {
    if (!this.ctx || this.musicTimer !== null) return;
    const next = () => {
      this.playChord();
      this.musicTimer = window.setTimeout(next, (this.ambience.seconds - 1) * 1000);
    };
    next();
  }

  stopMusic(): void {
    if (this.musicTimer !== null) window.clearTimeout(this.musicTimer);
    this.musicTimer = null;
    this.setBattle(null);
    this.setCombat(false);
  }

  /** Boss theme (phase 12): a driving minor pattern on the boss's root note; null goes back to the calm music. */
  setBattle(root: number | null, phase = 0): void {
    const tempo = Math.max(170, 260 - phase * 35);
    if (root === this.battleRoot && (root === null || this.battleTempo === tempo)) return;
    this.battleRoot = root;
    this.battleTempo = tempo;
    if (this.battleTimer !== null) window.clearInterval(this.battleTimer);
    this.battleTimer = null;
    if (root === null || !this.ctx) return;
    this.battleBeat = 0;
    this.battleTimer = window.setInterval(() => this.battleStep(), tempo);
  }

  get inBattle(): boolean {
    return this.battleRoot !== null;
  }

  private battleTempo = 260;

  /** One sixteenth of the boss theme: kick, bass line and a pad every bar. */
  private battleStep(): void {
    const root = this.battleRoot;
    if (!this.ctx || root === null) return;
    const b = this.battleBeat++ % 16;
    if (b % 4 === 0) this.burst(0.14, 150, 'lowpass', 0.55, 'music');
    if (b % 4 === 2) this.burst(0.05, 5200, 'highpass', 0.12, 'music');
    const k = BATTLE_BASS[b];
    if (k) this.tone(root * k, 0.22, 'sawtooth', 0.07, root * k * 0.98, 'music');
    if (b === 0) for (const f of [2, 2.4, 3]) this.tone(root * f, 1.6, 'triangle', 0.035, root * f, 'music');
  }

  click(): void {
    this.playProfile(SOUND.clique);
  }

  jump(): void {
    this.tone(320, 0.18, 'sine', 0.22, 640);
  }

  /** Passo no chão. */
  step(): void {
    this.playProfile(SOUND.passo);
  }

  /** Bater de asas (o pulo de um monstro com asas). */
  flap(): void {
    this.playProfile(SOUND.asas);
  }

  splash(): void {
    this.burst(0.35, 1400, 'bandpass', 0.35);
  }

  land(): void {
    this.burst(0.09, 380, 'lowpass', 0.45);
  }

  /** A hit landing on a wild monster. */
  hit(crit = false): void {
    this.playProfile(crit ? SOUND.critico : SOUND.acerto);
  }

  /** The player got bitten. */
  hurt(): void {
    this.tone(180, 0.22, 'sawtooth', 0.12, 70);
  }

  /** Golpe corpo a corpo (ataque básico e mineração). */
  swing(): void {
    this.playProfile(ATTACK_SOUNDS.golpe);
  }

  /** Cura (o tipo de ataque `cura`). */
  heal(): void {
    this.playProfile(ATTACK_SOUNDS.cura);
  }

  /** Magia com elemento: o timbre do elemento. Nome desconhecido cai em `terra`. */
  cast(element: string): void {
    this.playProfile(ELEMENT_SOUNDS[element as ElementId] ?? ELEMENT_SOUNDS.terra);
  }

  /** Qualquer habilidade (magia ou ramo do corpo): elemento se tiver, senão o tipo de ataque. */
  skill(spell: { element: ElementId | null; kind: SpellKind }): void {
    this.playProfile(soundForSkill(spell));
  }

  /** Início de uma evolução: arpejo que sobe com brilho. */
  evolve(): void {
    this.playProfile(SOUND.evolucao);
  }

  /** A wild monster is about to bite. */
  growl(): void {
    this.tone(110, 0.3, 'sawtooth', 0.06, 80);
  }

  defeat(): void {
    this.tone(520, 0.12, 'triangle', 0.14, 780);
    window.setTimeout(() => this.tone(780, 0.18, 'triangle', 0.12, 1040), 90);
  }

  /** Not enough energy / still recharging. */
  denied(): void {
    this.tone(160, 0.12, 'square', 0.06, 140);
  }

  // ---------- Phase 23: cues of their own for the big moments ----------

  private later(ms: number, fn: () => void): void {
    if (this.ctx) window.setTimeout(fn, ms);
  }

  /** A new level: a rising arpeggio. */
  levelUp(): void {
    [523, 659, 784, 1047].forEach((f, i) => this.later(i * 70, () => this.tone(f, 0.22, 'triangle', 0.13, f)));
  }

  /** An achievement: two notes for bronze, three for silver, four and a sparkle for gold. */
  achievement(tier: 'bronze' | 'prata' | 'ouro'): void {
    const notes = tier === 'ouro' ? [784, 988, 1175, 1568] : tier === 'prata' ? [659, 880, 1109] : [587, 880];
    notes.forEach((f, i) =>
      this.later(i * 90, () => {
        this.tone(f, 0.3, 'sine', 0.12, f);
        this.tone(f * 2, 0.18, 'triangle', 0.035, f * 2);
      }),
    );
    if (tier === 'ouro') this.later(380, () => this.burst(0.5, 6000, 'highpass', 0.12));
  }

  /** A quest handed in: a short fanfare ending on a chord. */
  fanfare(): void {
    [392, 523, 659].forEach((f, i) => this.later(i * 100, () => this.tone(f, 0.14, 'triangle', 0.12, f)));
    this.later(320, () => {
      for (const f of [523, 659, 784]) this.tone(f, 0.45, 'triangle', 0.07, f);
    });
  }

  /** A village under attack: a low horn. */
  horn(): void {
    this.tone(146, 0.9, 'sawtooth', 0.07, 138);
    this.tone(220, 0.9, 'triangle', 0.06, 207);
  }

  /** A building done: three hammer knocks and a bright end. */
  build(): void {
    for (let i = 0; i < 3; i++)
      this.later(i * 160, () => {
        this.burst(0.07, 900, 'bandpass', 0.5);
        this.tone(240, 0.06, 'square', 0.05, 180);
      });
    this.later(520, () => this.defeat());
  }

  /** Eating or drinking. */
  gulp(): void {
    this.tone(300, 0.08, 'sine', 0.14, 520);
    this.later(110, () => this.tone(340, 0.08, 'sine', 0.12, 600));
  }

  /** A menu or a conversation opens. */
  open(): void {
    this.tone(440, 0.09, 'sine', 0.07, 660);
  }

  private playChord(): void {
    const ctx = this.ctx;
    if (!ctx || !this.music || this.battleRoot !== null) return;
    const CHORD_SECONDS = this.ambience.seconds;
    const chord = this.ambience.chords[this.chordIndex % this.ambience.chords.length];
    this.chordIndex++;
    const t0 = ctx.currentTime + 0.05;
    const notes = [chord[0] / 2, ...chord];
    for (const [i, f] of notes.entries()) {
      for (const type of ['sine', 'triangle'] as OscillatorType[]) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = type;
        osc.frequency.value = f;
        osc.detune.value = type === 'triangle' ? 6 : -4;
        const peak = (i === 0 ? 0.05 : 0.032) * (type === 'triangle' ? 0.6 : 1);
        g.gain.setValueAtTime(0, t0);
        g.gain.linearRampToValueAtTime(peak, t0 + 2.2);
        g.gain.setValueAtTime(peak, t0 + CHORD_SECONDS - 2.5);
        g.gain.linearRampToValueAtTime(0, t0 + CHORD_SECONDS);
        osc.connect(g).connect(this.music);
        osc.start(t0);
        osc.stop(t0 + CHORD_SECONDS + 0.1);
      }
    }
  }

  /**
   * Toca um perfil de som: cada voz no seu atraso, com uma das 3 variações de tom (±5%).
   * Descarta o efeito se já houver o máximo tocando, e abaixa a música se o perfil pedir ducking.
   */
  private playProfile(profile: SoundProfile, bus: Bus = 'sfx'): void {
    const ctx = this.ctx;
    const out = this.bus(bus);
    if (!ctx || !out || !this.noise || !canStartEffect(this.activeEffects)) return;
    const pitch = pickPitch(Math.random());
    const t0 = ctx.currentTime;
    let length = 0;
    for (const layer of profile.layers) {
      for (const v of layer.voices) {
        this.voice(v, t0 + v.delay, pitch, out);
        length = Math.max(length, v.delay + v.dur);
      }
    }
    this.activeEffects++;
    window.setTimeout(() => this.activeEffects--, (length + 0.05) * 1000);
    if (profile.duck) this.duckMusic(profile.duck);
  }

  /** Uma voz de perfil: oscilador ou ruído filtrado, com ataque curto e queda exponencial. */
  private voice(v: SoundVoice, start: number, pitch: number, out: GainNode): void {
    const ctx = this.ctx;
    if (!ctx || !this.noise) return;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, start);
    g.gain.exponentialRampToValueAtTime(v.gain, start + Math.max(v.attack, 0.002));
    g.gain.exponentialRampToValueAtTime(0.0001, start + v.dur);
    g.connect(out);
    if (v.kind === 'tone') {
      const osc = ctx.createOscillator();
      osc.type = v.wave;
      osc.frequency.setValueAtTime(v.freq * pitch, start);
      osc.frequency.exponentialRampToValueAtTime(v.endFreq * pitch, start + v.dur);
      osc.connect(g);
      osc.start(start);
      osc.stop(start + v.dur + 0.02);
    } else {
      const src = ctx.createBufferSource();
      src.buffer = this.noise;
      const filter = ctx.createBiquadFilter();
      filter.type = v.filter;
      filter.Q.value = v.q;
      filter.frequency.setValueAtTime(v.freq * pitch, start);
      filter.frequency.exponentialRampToValueAtTime(v.endFreq * pitch, start + v.dur);
      src.connect(filter).connect(g);
      src.start(start, Math.random() * 0.5);
      src.stop(start + v.dur + 0.02);
    }
  }

  /** Ducking: a música cai por alguns segundos e volta devagar (golpe pesado). */
  private duckMusic(seconds: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.music) return;
    const t = ctx.currentTime;
    const gain = this.music.gain;
    gain.cancelScheduledValues(t);
    gain.setValueAtTime(gain.value, t);
    gain.setTargetAtTime(this.volumes.music * DUCK_LEVEL, t, 0.03);
    gain.setTargetAtTime(this.volumes.music, t + seconds, 0.4);
  }

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, endFreq = freq, bus: Bus = 'sfx'): void {
    const ctx = this.ctx;
    const out = this.bus(bus);
    if (!ctx || !out) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(out);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private bus(b: Bus): GainNode | null {
    return b === 'music' ? this.music : b === 'combat' ? this.combatBus : this.sfx;
  }

  private burst(dur: number, freq: number, type: BiquadFilterType, gain: number, bus: Bus = 'sfx'): void {
    const ctx = this.ctx;
    const out = this.bus(bus);
    if (!ctx || !out || !this.noise) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq * (0.9 + Math.random() * 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(out);
    src.start(t, Math.random() * 0.5);
    src.stop(t + dur + 0.02);
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }
}
