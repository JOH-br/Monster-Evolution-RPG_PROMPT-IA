/**
 * DSP puro (fase 29): números pseudoaleatórios com semente, ruídos coloridos, filtros biquad,
 * laço sem emenda e medidas de sinal. Sem Web Audio: roda igual no navegador, no Node (testes)
 * e na ferramenta `tools/render-sons.ts`. Fórmulas dos biquads: RBJ Audio EQ Cookbook.
 */

/** Gerador mulberry32: rápido, 32 bits, determinístico pela semente. Devolve números em [0, 1). */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Hash FNV-1a de 32 bits de um texto: semente estável a partir de um id. */
export function hashText(text: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Número entre a e b a partir de um sorteio em [0, 1). */
export const between = (r: number, a: number, b: number): number => a + (b - a) * r;

export const clamp = (x: number, a: number, b: number): number => (x < a ? a : x > b ? b : x);

/** Curva suave de 0 a 1 entre a e b (smoothstep). */
export function smoothstep(a: number, b: number, x: number): number {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
}

export type NoiseColor = 'branco' | 'rosa' | 'marrom';

/** Preenche um bloco com ruído da cor pedida. Rosa: filtro de Kellet; marrom: integração com vazamento. */
export function noise(length: number, color: NoiseColor, random: () => number): Float32Array {
  const out = new Float32Array(length);
  if (color === 'branco') {
    for (let i = 0; i < length; i++) out[i] = random() * 2 - 1;
    return out;
  }
  if (color === 'rosa') {
    let b0 = 0,
      b1 = 0,
      b2 = 0,
      b3 = 0,
      b4 = 0,
      b5 = 0,
      b6 = 0;
    for (let i = 0; i < length; i++) {
      const w = random() * 2 - 1;
      b0 = 0.99886 * b0 + w * 0.0555179;
      b1 = 0.99332 * b1 + w * 0.0750759;
      b2 = 0.969 * b2 + w * 0.153852;
      b3 = 0.8665 * b3 + w * 0.3104856;
      b4 = 0.55 * b4 + w * 0.5329522;
      b5 = -0.7616 * b5 - w * 0.016898;
      out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
      b6 = w * 0.115926;
    }
    return out;
  }
  let last = 0;
  for (let i = 0; i < length; i++) {
    last = (last + 0.02 * (random() * 2 - 1)) / 1.02;
    out[i] = last * 3.5;
  }
  return out;
}

export type FilterKind = 'lowpass' | 'highpass' | 'bandpass';

/** Filtro biquad (forma direta I). `set` recalcula os coeficientes sem perder o estado. */
export class Biquad {
  private b0 = 1;
  private b1 = 0;
  private b2 = 0;
  private a1 = 0;
  private a2 = 0;
  private x1 = 0;
  private x2 = 0;
  private y1 = 0;
  private y2 = 0;

  constructor(
    readonly kind: FilterKind,
    freq: number,
    q: number,
    private readonly sampleRate: number,
  ) {
    this.set(freq, q);
  }

  set(freq: number, q: number): void {
    const f = clamp(freq, 10, this.sampleRate * 0.45);
    const w0 = (2 * Math.PI * f) / this.sampleRate;
    const cos = Math.cos(w0);
    const alpha = Math.sin(w0) / (2 * Math.max(0.05, q));
    const a0 = 1 + alpha;
    let b0: number, b1: number, b2: number;
    if (this.kind === 'lowpass') {
      b0 = (1 - cos) / 2;
      b1 = 1 - cos;
      b2 = (1 - cos) / 2;
    } else if (this.kind === 'highpass') {
      b0 = (1 + cos) / 2;
      b1 = -(1 + cos);
      b2 = (1 + cos) / 2;
    } else {
      // Passa-banda com ganho 0 dB no pico.
      b0 = alpha;
      b1 = 0;
      b2 = -alpha;
    }
    this.b0 = b0 / a0;
    this.b1 = b1 / a0;
    this.b2 = b2 / a0;
    this.a1 = (-2 * cos) / a0;
    this.a2 = (1 - alpha) / a0;
  }

  process(x: number): number {
    const y = this.b0 * x + this.b1 * this.x1 + this.b2 * this.x2 - this.a1 * this.y1 - this.a2 * this.y2;
    this.x2 = this.x1;
    this.x1 = x;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }
}

/**
 * Modulação suave e periódica no laço: soma de senos com número inteiro de ciclos no
 * período do laço (`period`, padrão = `length`), então o fim emenda no começo. Valores em ±1.
 */
export function loopLfo(length: number, cycles: readonly number[], random: () => number, period = length, step = 32): Float32Array {
  const out = new Float32Array(length);
  const phases = cycles.map(() => random() * Math.PI * 2);
  const weights = cycles.map((_, i) => 1 / (i + 1));
  const norm = weights.reduce((a, b) => a + b, 0) || 1;
  const at = (i: number) => {
    let v = 0;
    for (let k = 0; k < cycles.length; k++) v += weights[k] * Math.sin((2 * Math.PI * cycles[k] * i) / period + phases[k]);
    return v / norm;
  };
  // A modulação é lentíssima (poucos ciclos em 8 s): calcula a cada `step` amostras e interpola.
  let a = at(0);
  for (let i = 0; i < length; i += step) {
    const b = at(i + step);
    const n = Math.min(step, length - i);
    for (let j = 0; j < n; j++) out[i + j] = a + ((b - a) * j) / step;
    a = b;
  }
  return out;
}

/**
 * Laço sem emenda: recebe `length + fade` amostras e devolve `length`, com a sobra do fim
 * misturada (potência constante) sobre o começo. Assim o último valor emenda no primeiro.
 */
export function makeSeamless(src: Float32Array, length: number): Float32Array {
  const fade = src.length - length;
  const out = src.slice(0, length);
  for (let i = 0; i < fade; i++) {
    const t = (i + 0.5) / fade;
    const gIn = Math.sin((t * Math.PI) / 2);
    const gOut = Math.cos((t * Math.PI) / 2);
    out[i] = src[i] * gIn + src[length + i] * gOut;
  }
  return out;
}

export function rms(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i] * x[i];
  return Math.sqrt(s / Math.max(1, x.length));
}

export function peak(x: Float32Array): number {
  let p = 0;
  for (let i = 0; i < x.length; i++) p = Math.max(p, Math.abs(x[i]));
  return p;
}

export function dcOffset(x: Float32Array): number {
  let s = 0;
  for (let i = 0; i < x.length; i++) s += x[i];
  return s / Math.max(1, x.length);
}

/** Salto na emenda do laço, relativo ao passo típico entre amostras vizinhas (1 = salto normal). */
export function seamJump(x: Float32Array): number {
  let s = 0;
  for (let i = 1; i < x.length; i++) s += Math.abs(x[i] - x[i - 1]);
  const typical = s / Math.max(1, x.length - 1);
  return Math.abs(x[0] - x[x.length - 1]) / Math.max(1e-9, typical);
}

/** Tira o DC e ajusta o sinal para o RMS pedido, sem deixar o pico passar do limite. */
export function normalize(x: Float32Array, targetRms: number, maxPeak = 0.95): Float32Array {
  const dc = dcOffset(x);
  for (let i = 0; i < x.length; i++) x[i] -= dc;
  const r = rms(x);
  if (r <= 0) return x;
  let g = targetRms / r;
  const p = peak(x) * g;
  if (p > maxPeak) g *= maxPeak / p;
  for (let i = 0; i < x.length; i++) x[i] *= g;
  return x;
}

/** Converte MIDI em Hz (69 = Lá 440). */
export const midiToHz = (m: number): number => 440 * Math.pow(2, (m - 69) / 12);

/** Codifica amostras mono ou estéreo em WAV PCM 16 bits (para a ferramenta de audição). */
export function encodeWav(channels: Float32Array[], sampleRate: number): Uint8Array {
  const n = channels[0]?.length ?? 0;
  const ch = channels.length;
  const data = n * ch * 2;
  const buf = new ArrayBuffer(44 + data);
  const v = new DataView(buf);
  const str = (o: number, s: string) => {
    for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i));
  };
  str(0, 'RIFF');
  v.setUint32(4, 36 + data, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true);
  v.setUint16(22, ch, true);
  v.setUint32(24, sampleRate, true);
  v.setUint32(28, sampleRate * ch * 2, true);
  v.setUint16(32, ch * 2, true);
  v.setUint16(34, 16, true);
  str(36, 'data');
  v.setUint32(40, data, true);
  let o = 44;
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < ch; c++) {
      v.setInt16(o, Math.round(clamp(channels[c][i], -1, 1) * 32767), true);
      o += 2;
    }
  }
  return new Uint8Array(buf);
}
