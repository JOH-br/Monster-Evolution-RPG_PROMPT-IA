import type { Emitter, EmitterKind, Periodo } from '../data/soundscapes';
import { between } from './dsp';
import type { NoiseNote, SynthNote, ToneNote } from './synthNotes';

/**
 * Disparos de ambiente (fase 29): o desenho de cada som curto (pássaro, grilo, gota...) e o
 * sorteio de quando ele volta. Puro: recebe o sorteador e devolve notas sintetizadas.
 */

const tone = (wave: OscillatorType, freq: number, endFreq: number, t: number, dur: number, gain: number, attack = 0.005): ToneNote => ({
  kind: 'tone',
  wave,
  freq,
  endFreq,
  t,
  dur,
  gain,
  attack: Math.min(attack, dur * 0.5),
});

const hiss = (filter: BiquadFilterType, freq: number, endFreq: number, t: number, dur: number, gain: number, q = 1, attack = 0.003): NoiseNote => ({
  kind: 'noise',
  filter,
  freq,
  endFreq,
  q,
  t,
  dur,
  gain,
  attack: Math.min(attack, dur * 0.5),
});

type Recipe = (r: () => number, g: number) => SynthNote[];

/** Um desenho por tipo. `g` é o ganho sorteado do disparo. */
const RECIPES: Record<EmitterKind, Recipe> = {
  // Pássaro: 2 a 5 trinados rápidos de seno que sobem ou descem, numa "frase" própria.
  passaro: (r, g) => {
    const base = between(r(), 2200, 3800);
    const n = 2 + Math.floor(r() * 4);
    const up = r() < 0.5;
    const out: SynthNote[] = [];
    let t = 0;
    for (let i = 0; i < n; i++) {
      const f = base * between(r(), 0.9, 1.12);
      const d = between(r(), 0.05, 0.11);
      out.push(tone('sine', up ? f * 0.8 : f * 1.2, up ? f * 1.25 : f * 0.75, t, d, g));
      t += d + between(r(), 0.02, 0.07);
    }
    return out;
  },
  // Grilo: 3 a 5 pulsos agudos e secos, bem juntos.
  grilo: (r, g) => {
    const f = between(r(), 4200, 5200);
    const n = 3 + Math.floor(r() * 3);
    return Array.from({ length: n }, (_, i) => tone('square', f, f, i * 0.045, 0.025, g * 0.5, 0.002));
  },
  // Coruja: dois "uu" graves e suaves, o segundo mais longo.
  coruja: (r, g) => {
    const f = between(r(), 330, 420);
    return [tone('sine', f * 1.05, f, 0, 0.28, g, 0.06), tone('sine', f * 1.08, f * 0.92, 0.42, 0.5, g, 0.08)];
  },
  // Gelo: rangido (ruído estreito que desce) e um estalo.
  gelo: (r, g) => {
    const f = between(r(), 900, 1600);
    return [hiss('bandpass', f, f * 0.5, 0, between(r(), 0.2, 0.45), g, 8, 0.02), hiss('highpass', 4000, 4000, 0.02, 0.03, g * 0.8)];
  },
  // Rajada: sopro que sobe e desce.
  rajada: (r, g) => {
    const f = between(r(), 400, 800);
    return [hiss('bandpass', f, f * between(r(), 1.8, 2.6), 0, between(r(), 1.2, 2.2), g, 1.5, 0.5)];
  },
  // Corvo: "crá" áspero, uma ou duas vezes.
  corvo: (r, g) => {
    const f = between(r(), 600, 800);
    const n = 1 + Math.floor(r() * 2);
    return Array.from({ length: n }, (_, i) => tone('sawtooth', f, f * 0.8, i * 0.32, 0.2, g * 0.6, 0.01));
  },
  // Estalo de calor: ruído agudo curtíssimo.
  estalo: (r, g) => [hiss('highpass', between(r(), 2500, 5000), 3000, 0, 0.02, g)],
  // Areia escorrendo: chiado que vai sumindo.
  areia: (r, g) => [hiss('bandpass', between(r(), 3000, 4500), 2200, 0, between(r(), 0.6, 1.1), g, 0.9, 0.1)],
  // Cigarra: zumbido agudo e pulsado (vários pulsos juntos).
  cigarra: (r, g) => {
    const f = between(r(), 5000, 6500);
    const n = 10 + Math.floor(r() * 10);
    return Array.from({ length: n }, (_, i) => hiss('bandpass', f, f, i * 0.05, 0.04, g * 0.6, 6, 0.005));
  },
  // Sapo: dois ou três coaxos graves e ásperos.
  sapo: (r, g) => {
    const f = between(r(), 140, 240);
    const n = 2 + Math.floor(r() * 2);
    const croaks: SynthNote[] = Array.from({ length: n }, (_, i) => tone('square', f * 1.2, f, i * 0.22, 0.12, g * 0.5, 0.01));
    return [...croaks, hiss('bandpass', f * 4, f * 3, 0, 0.1, g * 0.3, 3)];
  },
  // Bolha de lama: seno grave que sobe rápido.
  bolha: (r, g) => {
    const f = between(r(), 140, 260);
    return [tone('sine', f, f * 2.2, 0, 0.08, g, 0.004)];
  },
  // Mosquito: zumbido fino que passa.
  mosquito: (r, g) => {
    const f = between(r(), 520, 700);
    return [tone('sawtooth', f, f * 1.1, 0, between(r(), 0.8, 1.6), g * 0.3, 0.3)];
  },
  // Ave de rapina: grito longo que desce.
  rapina: (r, g) => {
    const f = between(r(), 1900, 2500);
    return [tone('triangle', f, f * 0.6, 0, 0.7, g, 0.04), hiss('bandpass', f, f * 0.6, 0, 0.6, g * 0.3, 4, 0.04)];
  },
  // Capim batendo: chiado rápido.
  capim: (r, g) => [hiss('highpass', between(r(), 3000, 5000), 2500, 0, between(r(), 0.2, 0.4), g, 0.7, 0.05)],
  // Gota: seno agudo que sobe muito rápido (a "ploc") e um eco mais fraco.
  gota: (r, g) => {
    const f = between(r(), 900, 1600);
    return [tone('sine', f, f * 2.4, 0, 0.05, g, 0.002), tone('sine', f * 1.3, f * 2.6, 0.18, 0.04, g * 0.3, 0.002)];
  },
  // Pedrinha: dois ou três toques curtos, cada vez mais rápidos.
  pedrinha: (r, g) => {
    const n = 2 + Math.floor(r() * 2);
    const out: SynthNote[] = [];
    let t = 0;
    for (let i = 0; i < n; i++) {
      out.push(hiss('bandpass', between(r(), 1800, 3200), 1500, t, 0.03, g * Math.pow(0.7, i), 3));
      t += 0.12 * Math.pow(0.6, i);
    }
    return out;
  },
  // Sopro de túnel: ressonância grave que passa.
  tunel: (r, g) => {
    const f = between(r(), 180, 320);
    return [hiss('bandpass', f, f * 1.5, 0, between(r(), 1.5, 2.5), g, 4, 0.6)];
  },
  // Martelo distante: dois toques metálicos abafados.
  martelo: (r, g) => {
    const f = between(r(), 700, 1000);
    return [0, 0.42].flatMap((t) => [tone('triangle', f, f * 0.97, t, 0.18, g * 0.6, 0.002), hiss('bandpass', 2400, 2000, t, 0.04, g * 0.6, 2)]);
  },
  // Fogueira: estouro de lenha (ruído médio com corpo).
  fogueira: (r, g) => [hiss('bandpass', between(r(), 900, 1800), 600, 0, 0.06, g, 1.2), hiss('highpass', 4000, 4000, 0.01, 0.02, g * 0.5)],
  // Marola: onda pequena que chega e volta.
  marola: (r, g) => [hiss('bandpass', between(r(), 500, 800), 1400, 0, between(r(), 0.9, 1.4), g, 1, 0.35)],
  // Trovão distante: ronco grave longo.
  trovao: (r, g) => [hiss('lowpass', 220, 90, 0, between(r(), 2.2, 3.5), g, 0.7, 0.15), hiss('lowpass', 500, 120, 0.05, 0.6, g * 0.6, 0.7, 0.02)],
};

/** As notas de um disparo, com o ganho sorteado da faixa do emissor e o pan pelo espalhamento. */
export function emitterNotes(e: Pick<Emitter, 'tipo' | 'ganho' | 'espalhar'>, r: () => number): SynthNote[] {
  const g = between(r(), e.ganho[0], e.ganho[1]);
  const pan = (r() * 2 - 1) * e.espalhar;
  return RECIPES[e.tipo](r, g).map((n) => ({ ...n, pan }));
}

/**
 * Segundos até o próximo disparo: processo de Poisson (intervalo exponencial) com a taxa do
 * período. Taxa zero devolve Infinity (o emissor fica calado nesse período).
 */
export function nextEmitterDelay(porMinuto: number, r: () => number): number {
  if (porMinuto <= 0) return Infinity;
  const u = Math.max(1e-6, r());
  return (-Math.log(u) * 60) / porMinuto;
}

/** Taxa de um emissor num período. */
export const emitterRate = (e: Emitter, p: Periodo): number => e.porMinuto[p];
