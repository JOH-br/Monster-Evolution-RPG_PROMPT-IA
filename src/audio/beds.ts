import { OVERLAYS, SOUNDSCAPES, type BedGrains, type BedRecipe, type OverlayId, type SoundscapeId } from '../data/soundscapes';
import { Biquad, between, hashText, loopLfo, makeSeamless, noise, normalize, rng } from './dsp';

/**
 * Amostras geradas pelo projeto (fase 29): os leitos de ambiente e a resposta de impulso da
 * caverna são renderizados aqui, offline, em TypeScript puro. O navegador faz isso uma vez por
 * leito (em ocioso) e toca o resultado como amostra em laço; o teste e a ferramenta de audição
 * rodam exatamente o mesmo código.
 */

/** Taxa de amostragem dos leitos: 16 kHz basta (o leito fica abaixo de 8 kHz) e economiza memória. */
export const BED_RATE = 16000;
/** Duração do laço (s). As rajadas em tempo real por cima escondem a repetição. */
export const BED_SECONDS = 8;
/** Mistura na emenda do laço (s). */
export const BED_FADE = 0.5;
/** Leitos guardados ao mesmo tempo (os menos usados saem). */
export const BED_CACHE = 5;

/**
 * Resposta de impulso da caverna: PC e celular (mais curta, convolução mais barata). A taxa real
 * é a do AudioContext (o ConvolverNode exige a mesma); aqui fica o pior caso comum, 48 kHz.
 */
export const IR_SPEC = {
  pc: { seconds: 2.6, rt60: 2.2, rate: 48000 },
  celular: { seconds: 1.6, rt60: 1.4, rate: 48000 },
} as const;

/** Memória máxima das amostras geradas (cache de leitos + IR), em bytes de Float32. */
export const GENERATED_MEMORY_BUDGET = 4 * 1024 * 1024;

export interface RenderOpts {
  sampleRate?: number;
  seconds?: number;
  seed?: number;
}

/** Renderiza um leito em laço (mono). Determinístico pela semente. */
export function renderBed(recipe: BedRecipe, opts: RenderOpts = {}): Float32Array {
  const sr = opts.sampleRate ?? BED_RATE;
  const n = Math.round((opts.seconds ?? BED_SECONDS) * sr);
  const total = n + Math.round(BED_FADE * sr);
  const random = rng(opts.seed ?? 1);
  const mix = new Float32Array(total);
  for (const layer of recipe.camadas) {
    const src = noise(total, layer.ruido, random);
    const filter = new Biquad(layer.filtro, layer.freq, layer.q, sr);
    const sweep = layer.varredura ? loopLfo(total, layer.varredura.ciclos, random, n) : null;
    const pulse = layer.pulsar ? loopLfo(total, layer.pulsar.ciclos, random, n) : null;
    // O passa-banda tem ganho 0 dB só no pico: compensa a energia perdida com o Q.
    const comp = layer.filtro === 'bandpass' ? Math.sqrt(layer.q) * 1.5 : 1;
    for (let i = 0; i < total; i++) {
      if (sweep && (i & 31) === 0) filter.set(layer.freq * Math.pow(2, layer.varredura!.oitavas * sweep[i]), layer.q);
      const amp = pulse ? 1 - layer.pulsar!.profundidade * (0.5 - 0.5 * pulse[i]) : 1;
      mix[i] += filter.process(src[i]) * layer.ganho * comp * amp;
    }
  }
  for (const g of recipe.graos ?? []) addGrains(mix, g, sr, random);
  return normalize(makeSeamless(mix, n), recipe.nivel);
}

/** Espalha grãos curtos pelo leito: bolhas (seno que sobe), estalos e pingos (ruído filtrado curtíssimo). */
function addGrains(out: Float32Array, g: BedGrains, sr: number, random: () => number): void {
  const count = Math.round((g.porSegundo * out.length) / sr);
  // Nível de referência do leito antes dos grãos, para os grãos ficarem proporcionais.
  let ref = 0;
  for (let i = 0; i < out.length; i += 64) ref = Math.max(ref, Math.abs(out[i]));
  ref = Math.max(ref, 0.05);
  for (let k = 0; k < count; k++) {
    const start = Math.floor(random() * out.length);
    const f = between(random(), g.freq[0], g.freq[1]);
    const amp = g.ganho * ref * between(random(), 0.4, 1);
    if (g.tipo === 'bolha') {
      const len = Math.floor(sr * between(random(), 0.02, 0.05));
      let phase = 0;
      for (let i = 0; i < len && start + i < out.length; i++) {
        const t = i / len;
        phase += (2 * Math.PI * f * (1 + 0.8 * t)) / sr;
        out[start + i] += Math.sin(phase) * amp * Math.exp(-5 * t) * Math.min(1, i / 16);
      }
    } else {
      const len = Math.floor(sr * (g.tipo === 'pingo' ? between(random(), 0.002, 0.006) : between(random(), 0.001, 0.004)));
      const bp = new Biquad('bandpass', f, g.tipo === 'pingo' ? 2 : 0.8, sr);
      const ring = len * 4;
      for (let i = 0; i < ring && start + i < out.length; i++) {
        const x = i < len ? (random() * 2 - 1) * (1 - i / len) : 0;
        out[start + i] += bp.process(x) * amp * 3;
      }
    }
  }
}

/** Leito de uma paisagem (semente estável pelo id). */
export const renderSoundscapeBed = (id: SoundscapeId, opts: RenderOpts = {}): Float32Array =>
  renderBed(SOUNDSCAPES[id].leito, { seed: hashText(`leito:${id}`), ...opts });

/** Leito de uma camada de proximidade. */
export const renderOverlayBed = (id: OverlayId, opts: RenderOpts = {}): Float32Array =>
  renderBed(OVERLAYS[id].leito, { seed: hashText(`camada:${id}`), ...opts });

/**
 * Resposta de impulso estéreo da caverna: reflexões iniciais separadas em L e R e uma cauda de
 * ruído com queda exponencial (RT60) que escurece com o tempo (a rocha absorve os agudos antes).
 */
export function impulseResponse(spec: { seconds: number; rt60: number; rate: number }, seed = 7): [Float32Array, Float32Array] {
  const n = Math.round(spec.seconds * spec.rate);
  const random = rng(seed);
  const channels: [Float32Array, Float32Array] = [new Float32Array(n), new Float32Array(n)];
  for (const [c, ch] of channels.entries()) {
    // Reflexões iniciais: 7 ecos entre 9 e 80 ms, mais fracos quanto mais longe.
    for (let k = 0; k < 7; k++) {
      const ms = 9 + k * 10 + random() * 8 + c * 3;
      const i = Math.floor((ms / 1000) * spec.rate);
      if (i < n) ch[i] += (random() < 0.5 ? -1 : 1) * 0.5 * Math.pow(0.78, k);
    }
    let lp = 0;
    for (let i = 0; i < n; i++) {
      const t = i / spec.rate;
      const env = Math.exp((-6.91 * t) / spec.rt60);
      // Coeficiente do passa-baixas sobe com o tempo: a cauda fica mais escura.
      const a = 0.25 + 0.7 * Math.min(1, t / spec.rt60);
      lp = lp * a + (random() * 2 - 1) * (1 - a);
      const fadeIn = Math.min(1, t / 0.02);
      ch[i] += lp * env * fadeIn * 0.6;
    }
  }
  // Normaliza pela energia: a reverberação não fica mais alta só porque a cauda é longa.
  let e = 0;
  for (const ch of channels) for (let i = 0; i < n; i++) e += ch[i] * ch[i];
  const g = 1 / Math.sqrt(Math.max(1e-9, e / 2));
  for (const ch of channels) for (let i = 0; i < n; i++) ch[i] *= g;
  return channels;
}

/** Bytes de Float32 de um leito e da IR, para o orçamento de memória. */
export const bedBytes = (): number => Math.round(BED_SECONDS * BED_RATE) * 4;
export const irBytes = (spec: { seconds: number; rate: number }): number => Math.round(spec.seconds * spec.rate) * 2 * 4;

/** Cache LRU pequeno (usado pelo motor de ambiente para os leitos). */
export class LruCache<K, V> {
  private readonly map = new Map<K, V>();
  constructor(readonly capacity: number) {}

  get(key: K): V | undefined {
    const v = this.map.get(key);
    if (v !== undefined) {
      this.map.delete(key);
      this.map.set(key, v);
    }
    return v;
  }

  set(key: K, value: V): void {
    this.map.delete(key);
    this.map.set(key, value);
    while (this.map.size > this.capacity) {
      const oldest = this.map.keys().next().value as K;
      this.map.delete(oldest);
    }
  }

  has(key: K): boolean {
    return this.map.has(key);
  }

  get size(): number {
    return this.map.size;
  }

  keys(): K[] {
    return [...this.map.keys()];
  }
}
