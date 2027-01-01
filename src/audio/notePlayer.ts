import type { SynthNote } from './synthNotes';

/**
 * Tocador de notas sintetizadas (fase 29): transforma a lista de `SynthNote` dos módulos puros
 * em nós Web Audio, no tempo pedido. Cada chamada vira um grupo com ganho próprio, para poder
 * parar (balbucio interrompido, passo roubado) sem estalo.
 */

export interface PlayHandle {
  /** Fim do som (relógio do AudioContext). */
  end: number;
  /** Para o grupo com uma descida curta. */
  stop(): void;
}

const MIN = 0.0001;

export class NotePlayer {
  private readonly hasPanner: boolean;

  constructor(
    private readonly ctx: BaseAudioContext,
    private readonly noise: AudioBuffer,
  ) {
    this.hasPanner = typeof (ctx as AudioContext).createStereoPanner === 'function';
  }

  /** Toca as notas a partir de `t0`. `pitch` multiplica todas as frequências (variações de ±5%). */
  play(notes: readonly SynthNote[], out: AudioNode, t0: number, pitch = 1): PlayHandle {
    const ctx = this.ctx;
    const group = ctx.createGain();
    group.connect(out);
    const sources: AudioScheduledSourceNode[] = [];
    const stopTimes: number[] = [];
    const panners = new Map<number, AudioNode>();
    const dest = (pan: number | undefined): AudioNode => {
      if (!this.hasPanner || !pan || Math.abs(pan) < 0.02) return group;
      // Notas com pan parecido dividem o mesmo nó (menos nós por passo).
      const key = Math.round(pan * 10);
      let p = panners.get(key);
      if (!p) {
        const sp = (ctx as AudioContext).createStereoPanner();
        sp.pan.value = key / 10;
        sp.connect(group);
        panners.set(key, sp);
        p = sp;
      }
      return p;
    };
    let end = t0;
    for (const n of notes) {
      const start = t0 + n.t;
      const stopAt = start + n.dur + 0.03;
      end = Math.max(end, stopAt);
      const env = ctx.createGain();
      env.gain.setValueAtTime(MIN, start);
      env.gain.exponentialRampToValueAtTime(Math.max(MIN * 2, n.gain), start + Math.max(0.001, n.attack));
      if (n.hold && n.hold > 0) env.gain.setValueAtTime(Math.max(MIN * 2, n.gain), start + Math.max(n.attack, n.dur * n.hold));
      env.gain.exponentialRampToValueAtTime(MIN, start + n.dur);
      env.connect(dest(n.pan));
      if (n.kind === 'tone') {
        const osc = ctx.createOscillator();
        osc.type = n.wave;
        osc.frequency.setValueAtTime(n.freq * pitch, start);
        if (n.endFreq !== n.freq) osc.frequency.exponentialRampToValueAtTime(n.endFreq * pitch, start + n.dur);
        if (n.detune) osc.detune.value = n.detune;
        if (n.lowpass) {
          const lp = ctx.createBiquadFilter();
          lp.type = 'lowpass';
          lp.frequency.value = n.lowpass;
          osc.connect(lp).connect(env);
        } else osc.connect(env);
        osc.start(start);
        osc.stop(stopAt);
        sources.push(osc);
        stopTimes.push(stopAt);
      } else if (n.kind === 'noise') {
        const src = ctx.createBufferSource();
        src.buffer = this.noise;
        src.loop = true;
        const f = ctx.createBiquadFilter();
        f.type = n.filter;
        f.Q.value = n.q;
        f.frequency.setValueAtTime(n.freq * pitch, start);
        if (n.endFreq !== n.freq) f.frequency.exponentialRampToValueAtTime(n.endFreq * pitch, start + n.dur);
        src.connect(f).connect(env);
        src.start(start, Math.random() * 0.8);
        src.stop(stopAt);
        sources.push(src);
        stopTimes.push(stopAt);
      } else {
        // Formantes: fonte -> F1 e F2 em paralelo. O passa-banda perde energia: compensa no ganho.
        const mixA = ctx.createGain();
        const mixB = ctx.createGain();
        mixA.gain.value = 3;
        mixB.gain.value = 1.8;
        const f1 = ctx.createBiquadFilter();
        const f2 = ctx.createBiquadFilter();
        for (const [flt, a, b] of [
          [f1, n.f1, n.f1End],
          [f2, n.f2, n.f2End],
        ] as Array<[BiquadFilterNode, number, number]>) {
          flt.type = 'bandpass';
          flt.Q.value = n.q;
          flt.frequency.setValueAtTime(a, start);
          if (a !== b) flt.frequency.exponentialRampToValueAtTime(b, start + n.dur);
        }
        f1.connect(mixA).connect(env);
        f2.connect(mixB).connect(env);
        const osc = ctx.createOscillator();
        osc.type = n.wave;
        osc.frequency.setValueAtTime(n.f0 * pitch, start);
        if (n.f0End !== n.f0) osc.frequency.exponentialRampToValueAtTime(n.f0End * pitch, start + n.dur);
        const voiced = ctx.createGain();
        voiced.gain.value = 1 - n.breath;
        osc.connect(voiced);
        voiced.connect(f1);
        voiced.connect(f2);
        osc.start(start);
        osc.stop(stopAt);
        sources.push(osc);
        stopTimes.push(stopAt);
        if (n.vibrato && n.vibrato.depth > 0) {
          const lfo = ctx.createOscillator();
          const depth = ctx.createGain();
          lfo.frequency.value = n.vibrato.rate;
          depth.gain.value = n.f0 * pitch * n.vibrato.depth;
          lfo.connect(depth).connect(osc.frequency);
          lfo.start(start);
          lfo.stop(stopAt);
          sources.push(lfo);
          stopTimes.push(stopAt);
        }
        if (n.breath > 0.02) {
          const src = ctx.createBufferSource();
          src.buffer = this.noise;
          src.loop = true;
          const g = ctx.createGain();
          g.gain.value = n.breath * 0.9;
          src.connect(g);
          g.connect(f1);
          g.connect(f2);
          src.start(start, Math.random() * 0.8);
          src.stop(stopAt);
          sources.push(src);
          stopTimes.push(stopAt);
        }
      }
    }
    // Desliga o grupo quando a fonte que acaba por último termina (o navegador recolhe os nós).
    let lastSrc: AudioScheduledSourceNode | null = null;
    let lastEnd = -1;
    for (const [i, s] of sources.entries()) {
      const e = stopTimes[i];
      if (e > lastEnd) {
        lastEnd = e;
        lastSrc = s;
      }
    }
    if (lastSrc) lastSrc.onended = () => group.disconnect();
    let stopped = false;
    return {
      end,
      stop: () => {
        if (stopped) return;
        stopped = true;
        const now = ctx.currentTime;
        group.gain.cancelScheduledValues(now);
        group.gain.setValueAtTime(group.gain.value, now);
        group.gain.linearRampToValueAtTime(0, now + 0.03);
        for (const s of sources) {
          try {
            s.stop(now + 0.05);
          } catch {
            // Já parou.
          }
        }
      },
    };
  }
}

/** Buffer de ruído branco de 1 s (compartilhado por todas as notas de ruído). */
export function makeNoiseBuffer(ctx: BaseAudioContext): AudioBuffer {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  return buf;
}

/** Cria um AudioBuffer a partir de canais Float32 já renderizados. */
export function toAudioBuffer(ctx: BaseAudioContext, channels: Float32Array[], sampleRate: number): AudioBuffer {
  const buf = ctx.createBuffer(channels.length, channels[0].length, sampleRate);
  channels.forEach((ch, i) => buf.getChannelData(i).set(ch));
  return buf;
}
