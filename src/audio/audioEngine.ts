import type { Settings } from '../core/settings';

type Volumes = Settings['audio'];

/** Calm ambient progression (Am, F, C, G), frequencies in Hz. */
const CHORDS: number[][] = [
  [220.0, 261.63, 329.63],
  [174.61, 220.0, 261.63],
  [196.0, 261.63, 329.63],
  [196.0, 246.94, 293.66],
];
const CHORD_SECONDS = 8;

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
      this.sfx.connect(this.master);
      this.master.connect(ctx.destination);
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
  }

  startMusic(): void {
    if (!this.ctx || this.musicTimer !== null) return;
    this.playChord();
    this.musicTimer = window.setInterval(() => this.playChord(), (CHORD_SECONDS - 1) * 1000);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) window.clearInterval(this.musicTimer);
    this.musicTimer = null;
  }

  click(): void {
    this.tone(720, 0.07, 'triangle', 0.18, 540);
  }

  jump(): void {
    this.tone(320, 0.18, 'sine', 0.22, 640);
  }

  step(): void {
    this.burst(0.06, 700, 'lowpass', 0.28);
  }

  splash(): void {
    this.burst(0.35, 1400, 'bandpass', 0.35);
  }

  land(): void {
    this.burst(0.09, 380, 'lowpass', 0.45);
  }

  /** A hit landing on a wild monster. */
  hit(crit = false): void {
    this.burst(0.08, crit ? 2200 : 1200, 'bandpass', crit ? 0.6 : 0.45);
    this.tone(crit ? 260 : 200, 0.1, 'square', 0.08, 90);
  }

  /** The player got bitten. */
  hurt(): void {
    this.tone(180, 0.22, 'sawtooth', 0.12, 70);
  }

  swing(): void {
    this.burst(0.12, 900, 'highpass', 0.18);
  }

  /** Spell cast: pitch per element. */
  cast(element: string): void {
    const f: Record<string, number> = { fogo: 330, agua: 520, vento: 760, terra: 140, luz: 880, sombra: 220 };
    const base = f[element] ?? 440;
    this.tone(base, 0.28, 'triangle', 0.16, base * 1.6);
    if (element === 'terra') this.burst(0.4, 200, 'lowpass', 0.5);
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

  private playChord(): void {
    const ctx = this.ctx;
    if (!ctx || !this.music) return;
    const chord = CHORDS[this.chordIndex % CHORDS.length];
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

  private tone(freq: number, dur: number, type: OscillatorType, gain: number, endFreq = freq): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    osc.frequency.exponentialRampToValueAtTime(endFreq, t + dur);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.sfx);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private burst(dur: number, freq: number, type: BiquadFilterType, gain: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfx || !this.noise) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = this.noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq * (0.9 + Math.random() * 0.2);
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(filter).connect(g).connect(this.sfx);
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
