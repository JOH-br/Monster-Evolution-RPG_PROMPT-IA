import { L, ativarTextos } from '../i18n';
/**
 * Paisagens sonoras (fase 29): o leito em laço e os disparos aleatórios de cada bioma e lugar,
 * mais as camadas por proximidade (água, fogo, chuva e vento forte). Dados puros.
 *
 * Padrão de jogo: um leito contínuo sem detalhe reconhecível (o laço não pode "aparecer") e,
 * por cima, disparos curtos em momentos e posições aleatórias, que mudam com o período do dia
 * (de dia mais pássaros, de noite mais insetos).
 */

export type SoundscapeId = 'verdejante' | 'gelido' | 'brasa' | 'pantano' | 'planalto' | 'caverna' | 'aldeia';
export const SOUNDSCAPE_IDS: readonly SoundscapeId[] = ['verdejante', 'gelido', 'brasa', 'pantano', 'planalto', 'caverna', 'aldeia'];

/** Paisagens ao ar livre (têm ciclo de dia e noite completo). */
export const OPEN_SOUNDSCAPES: readonly SoundscapeId[] = ['verdejante', 'gelido', 'brasa', 'pantano', 'planalto', 'aldeia'];

export type OverlayId = 'agua' | 'fogo' | 'chuva' | 'vento';
export const OVERLAY_IDS: readonly OverlayId[] = ['agua', 'fogo', 'chuva', 'vento'];

export type Periodo = 'amanhecer' | 'dia' | 'entardecer' | 'noite';
export const PERIODOS: readonly Periodo[] = ['amanhecer', 'dia', 'entardecer', 'noite'];

/** Período do dia pela hora (0 a 24). Mesmas bordas da luz do dia (`daylight`). */
export function periodoDe(hora: number): Periodo {
  const h = ((hora % 24) + 24) % 24;
  if (h >= 5 && h < 7) return 'amanhecer';
  if (h >= 7 && h < 17.5) return 'dia';
  if (h >= 17.5 && h < 20) return 'entardecer';
  return 'noite';
}

/** Fração de noite (0 de dia, 1 de noite), com rampas no amanhecer (5h-7h) e no entardecer (17h-20h). */
export function fracaoNoite(hora: number): number {
  const h = ((hora % 24) + 24) % 24;
  const s = (a: number, b: number, x: number) => {
    const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };
  return 1 - s(5, 7, h) * (1 - s(17, 20, h));
}

export type NoiseColorId = 'branco' | 'rosa' | 'marrom';

/** Uma camada do leito: ruído colorido, filtrado, com varredura e pulsação periódicas no laço. */
export interface BedLayer {
  ruido: NoiseColorId;
  filtro: 'lowpass' | 'highpass' | 'bandpass';
  freq: number;
  q: number;
  /** Peso da camada na mistura. */
  ganho: number;
  /** Varredura do filtro: ciclos inteiros por laço e profundidade em oitavas. */
  varredura?: { ciclos: number[]; oitavas: number };
  /** Pulsação do volume: ciclos inteiros por laço e profundidade (0 a 1). */
  pulsar?: { ciclos: number[]; profundidade: number };
}

/** Grãos esparsos dentro do leito (bolhas, estalos, gotas, pingos de chuva). */
export interface BedGrains {
  tipo: 'bolha' | 'estalo' | 'pingo';
  porSegundo: number;
  freq: [number, number];
  ganho: number;
}

export interface BedRecipe {
  camadas: BedLayer[];
  graos?: BedGrains[];
  /** RMS alvo do leito renderizado (antes do volume da categoria). */
  nivel: number;
}

export type EmitterKind =
  | 'passaro'
  | 'grilo'
  | 'coruja'
  | 'gelo'
  | 'rajada'
  | 'corvo'
  | 'estalo'
  | 'areia'
  | 'cigarra'
  | 'sapo'
  | 'bolha'
  | 'mosquito'
  | 'rapina'
  | 'capim'
  | 'gota'
  | 'pedrinha'
  | 'tunel'
  | 'martelo'
  | 'fogueira'
  | 'marola'
  | 'trovao';

export const EMITTER_KINDS: readonly EmitterKind[] = [
  'passaro',
  'grilo',
  'coruja',
  'gelo',
  'rajada',
  'corvo',
  'estalo',
  'areia',
  'cigarra',
  'sapo',
  'bolha',
  'mosquito',
  'rapina',
  'capim',
  'gota',
  'pedrinha',
  'tunel',
  'martelo',
  'fogueira',
  'marola',
  'trovao',
];

export interface Emitter {
  tipo: EmitterKind;
  /** Disparos por minuto em cada período. */
  porMinuto: Record<Periodo, number>;
  /** Faixa de ganho de cada disparo. */
  ganho: [number, number];
  /** Quanto o disparo se espalha no estéreo (0 = centro, 1 = de lado a lado). */
  espalhar: number;
}

export interface Soundscape {
  id: SoundscapeId;
  nome: string;
  leito: BedRecipe;
  emissores: Emitter[];
  /** Envio para a reverberação (0 a 1): caverna alto, aberto baixo. */
  reverb: number;
  /** Rajadas em tempo real sobre o leito: quantas por minuto e quanto sobem o volume. */
  rajadas: { porMinuto: number; profundidade: number };
}

const todo = (n: number): Record<Periodo, number> => ({ amanhecer: n, dia: n, entardecer: n, noite: n });
const periodos = (amanhecer: number, dia: number, entardecer: number, noite: number): Record<Periodo, number> => ({
  amanhecer,
  dia,
  entardecer,
  noite,
});

export const SOUNDSCAPES: Record<SoundscapeId, Soundscape> = {
  verdejante: {
    id: 'verdejante',
    nome: L('mundo.soundscapes.verdejante.nome'),
    leito: {
      camadas: [
        // Brisa: rosa abafado que respira devagar.
        { ruido: 'rosa', filtro: 'lowpass', freq: 650, q: 0.7, ganho: 1, pulsar: { ciclos: [1, 3], profundidade: 0.45 } },
        // Folhas: agudo leve que balança mais rápido.
        { ruido: 'branco', filtro: 'bandpass', freq: 4200, q: 0.8, ganho: 0.22, pulsar: { ciclos: [5, 9, 13], profundidade: 0.7 } },
      ],
      nivel: 0.07,
    },
    emissores: [
      { tipo: 'passaro', porMinuto: periodos(14, 8, 4, 0), ganho: [0.05, 0.12], espalhar: 0.9 },
      { tipo: 'grilo', porMinuto: periodos(0, 0, 8, 24), ganho: [0.03, 0.06], espalhar: 1 },
      { tipo: 'coruja', porMinuto: periodos(0, 0, 0.5, 1.5), ganho: [0.05, 0.08], espalhar: 0.8 },
    ],
    reverb: 0.08,
    rajadas: { porMinuto: 3, profundidade: 0.5 },
  },
  gelido: {
    id: 'gelido',
    nome: L('mundo.soundscapes.gelido.nome'),
    leito: {
      camadas: [
        // Vento uivando: ressonância estreita que anda para cima e para baixo.
        {
          ruido: 'rosa',
          filtro: 'bandpass',
          freq: 520,
          q: 5,
          ganho: 0.8,
          varredura: { ciclos: [1, 2], oitavas: 0.9 },
          pulsar: { ciclos: [2], profundidade: 0.4 },
        },
        { ruido: 'rosa', filtro: 'lowpass', freq: 400, q: 0.7, ganho: 0.7, pulsar: { ciclos: [1, 4], profundidade: 0.35 } },
        { ruido: 'branco', filtro: 'highpass', freq: 5000, q: 0.7, ganho: 0.1, pulsar: { ciclos: [3, 7], profundidade: 0.6 } },
      ],
      nivel: 0.08,
    },
    emissores: [
      { tipo: 'gelo', porMinuto: todo(2), ganho: [0.05, 0.1], espalhar: 0.8 },
      { tipo: 'rajada', porMinuto: todo(3), ganho: [0.06, 0.1], espalhar: 0.6 },
      { tipo: 'corvo', porMinuto: periodos(1.5, 1, 0.5, 0), ganho: [0.04, 0.07], espalhar: 0.9 },
    ],
    reverb: 0.12,
    rajadas: { porMinuto: 5, profundidade: 0.7 },
  },
  brasa: {
    id: 'brasa',
    nome: L('mundo.soundscapes.brasa.nome'),
    leito: {
      camadas: [
        // Vento seco e arenoso.
        { ruido: 'branco', filtro: 'bandpass', freq: 2600, q: 0.6, ganho: 0.35, pulsar: { ciclos: [2, 5], profundidade: 0.5 } },
        // Ronco grave de calor.
        { ruido: 'marrom', filtro: 'lowpass', freq: 180, q: 0.7, ganho: 1 },
      ],
      graos: [{ tipo: 'estalo', porSegundo: 3, freq: [2500, 6000], ganho: 0.35 }],
      nivel: 0.065,
    },
    emissores: [
      { tipo: 'estalo', porMinuto: todo(10), ganho: [0.03, 0.07], espalhar: 1 },
      { tipo: 'areia', porMinuto: todo(4), ganho: [0.04, 0.08], espalhar: 0.8 },
      { tipo: 'cigarra', porMinuto: periodos(1, 3, 1, 0), ganho: [0.03, 0.05], espalhar: 0.9 },
    ],
    reverb: 0.06,
    rajadas: { porMinuto: 4, profundidade: 0.55 },
  },
  pantano: {
    id: 'pantano',
    nome: L('mundo.soundscapes.pantano.nome'),
    leito: {
      camadas: [
        // Ar úmido e parado, grave.
        { ruido: 'marrom', filtro: 'lowpass', freq: 300, q: 0.8, ganho: 1, pulsar: { ciclos: [1], profundidade: 0.25 } },
        // Água parada lambendo as raízes.
        {
          ruido: 'rosa',
          filtro: 'bandpass',
          freq: 900,
          q: 1.5,
          ganho: 0.35,
          varredura: { ciclos: [3, 5], oitavas: 0.5 },
          pulsar: { ciclos: [4, 7], profundidade: 0.6 },
        },
      ],
      graos: [{ tipo: 'bolha', porSegundo: 2.5, freq: [180, 420], ganho: 0.5 }],
      nivel: 0.07,
    },
    emissores: [
      { tipo: 'sapo', porMinuto: periodos(6, 4, 8, 12), ganho: [0.05, 0.1], espalhar: 1 },
      { tipo: 'bolha', porMinuto: todo(8), ganho: [0.04, 0.08], espalhar: 0.8 },
      { tipo: 'mosquito', porMinuto: periodos(3, 2, 4, 3), ganho: [0.015, 0.03], espalhar: 1 },
      { tipo: 'grilo', porMinuto: periodos(0, 0, 4, 10), ganho: [0.02, 0.04], espalhar: 1 },
    ],
    reverb: 0.14,
    rajadas: { porMinuto: 1, profundidade: 0.25 },
  },
  planalto: {
    id: 'planalto',
    nome: L('mundo.soundscapes.planalto.nome'),
    leito: {
      camadas: [
        // Vento forte com duas ressonâncias que andam em sentidos opostos.
        {
          ruido: 'rosa',
          filtro: 'bandpass',
          freq: 380,
          q: 3.5,
          ganho: 0.7,
          varredura: { ciclos: [1, 3], oitavas: 1.1 },
          pulsar: { ciclos: [1, 2], profundidade: 0.5 },
        },
        {
          ruido: 'rosa',
          filtro: 'bandpass',
          freq: 1100,
          q: 2.5,
          ganho: 0.45,
          varredura: { ciclos: [2], oitavas: 0.8 },
          pulsar: { ciclos: [3, 5], profundidade: 0.5 },
        },
        { ruido: 'marrom', filtro: 'lowpass', freq: 150, q: 0.7, ganho: 0.8, pulsar: { ciclos: [1], profundidade: 0.5 } },
      ],
      nivel: 0.09,
    },
    emissores: [
      { tipo: 'rajada', porMinuto: todo(5), ganho: [0.07, 0.12], espalhar: 0.8 },
      { tipo: 'rapina', porMinuto: periodos(1, 1, 0.5, 0), ganho: [0.03, 0.06], espalhar: 1 },
      { tipo: 'capim', porMinuto: todo(6), ganho: [0.03, 0.06], espalhar: 1 },
      { tipo: 'grilo', porMinuto: periodos(0, 0, 3, 8), ganho: [0.02, 0.04], espalhar: 1 },
    ],
    reverb: 0.05,
    rajadas: { porMinuto: 8, profundidade: 0.9 },
  },
  caverna: {
    id: 'caverna',
    nome: L('mundo.soundscapes.caverna.nome'),
    leito: {
      camadas: [
        // Ar parado, quase só grave: o "tom de sala" da caverna.
        { ruido: 'marrom', filtro: 'lowpass', freq: 160, q: 0.9, ganho: 1, pulsar: { ciclos: [1], profundidade: 0.2 } },
        { ruido: 'rosa', filtro: 'bandpass', freq: 240, q: 4, ganho: 0.25, varredura: { ciclos: [1], oitavas: 0.3 } },
      ],
      nivel: 0.045,
    },
    emissores: [
      { tipo: 'gota', porMinuto: todo(10), ganho: [0.05, 0.11], espalhar: 1 },
      { tipo: 'pedrinha', porMinuto: todo(1.5), ganho: [0.04, 0.07], espalhar: 1 },
      { tipo: 'tunel', porMinuto: todo(2), ganho: [0.04, 0.07], espalhar: 0.6 },
    ],
    reverb: 0.55,
    rajadas: { porMinuto: 0, profundidade: 0 },
  },
  aldeia: {
    id: 'aldeia',
    nome: L('mundo.soundscapes.aldeia.nome'),
    leito: {
      camadas: [
        { ruido: 'rosa', filtro: 'lowpass', freq: 550, q: 0.7, ganho: 1, pulsar: { ciclos: [1, 2], profundidade: 0.3 } },
        { ruido: 'branco', filtro: 'bandpass', freq: 3600, q: 0.8, ganho: 0.12, pulsar: { ciclos: [6, 11], profundidade: 0.6 } },
      ],
      nivel: 0.05,
    },
    emissores: [
      { tipo: 'martelo', porMinuto: periodos(0.5, 2, 1, 0), ganho: [0.03, 0.06], espalhar: 0.7 },
      { tipo: 'fogueira', porMinuto: periodos(4, 3, 8, 10), ganho: [0.03, 0.06], espalhar: 0.5 },
      { tipo: 'passaro', porMinuto: periodos(8, 4, 2, 0), ganho: [0.04, 0.08], espalhar: 0.9 },
      { tipo: 'grilo', porMinuto: periodos(0, 0, 4, 12), ganho: [0.02, 0.04], espalhar: 1 },
    ],
    reverb: 0.15,
    rajadas: { porMinuto: 2, profundidade: 0.3 },
  },
};

/** Camadas por proximidade: somam por cima da paisagem, com volume de 0 a 1 vindo do jogo. */
export interface Overlay {
  id: OverlayId;
  leito: BedRecipe;
  emissores: Emitter[];
}

export const OVERLAYS: Record<OverlayId, Overlay> = {
  agua: {
    id: 'agua',
    leito: {
      camadas: [
        {
          ruido: 'rosa',
          filtro: 'bandpass',
          freq: 700,
          q: 0.9,
          ganho: 1,
          varredura: { ciclos: [2, 5], oitavas: 0.6 },
          pulsar: { ciclos: [3, 4, 7], profundidade: 0.55 },
        },
        { ruido: 'branco', filtro: 'bandpass', freq: 2400, q: 1.2, ganho: 0.3, pulsar: { ciclos: [6, 9], profundidade: 0.7 } },
      ],
      graos: [{ tipo: 'bolha', porSegundo: 4, freq: [350, 900], ganho: 0.25 }],
      nivel: 0.08,
    },
    emissores: [{ tipo: 'marola', porMinuto: todo(6), ganho: [0.04, 0.08], espalhar: 0.6 }],
  },
  fogo: {
    id: 'fogo',
    leito: {
      camadas: [
        { ruido: 'marrom', filtro: 'lowpass', freq: 260, q: 0.8, ganho: 1, pulsar: { ciclos: [5, 8, 13], profundidade: 0.5 } },
        { ruido: 'branco', filtro: 'bandpass', freq: 1800, q: 0.9, ganho: 0.2, pulsar: { ciclos: [7, 11], profundidade: 0.7 } },
      ],
      graos: [{ tipo: 'estalo', porSegundo: 9, freq: [1500, 5000], ganho: 0.6 }],
      nivel: 0.08,
    },
    emissores: [{ tipo: 'fogueira', porMinuto: todo(14), ganho: [0.04, 0.08], espalhar: 0.3 }],
  },
  chuva: {
    id: 'chuva',
    leito: {
      camadas: [
        { ruido: 'rosa', filtro: 'highpass', freq: 900, q: 0.7, ganho: 1, pulsar: { ciclos: [1, 2], profundidade: 0.2 } },
        { ruido: 'rosa', filtro: 'lowpass', freq: 500, q: 0.7, ganho: 0.5 },
      ],
      graos: [{ tipo: 'pingo', porSegundo: 40, freq: [2000, 7000], ganho: 0.25 }],
      nivel: 0.09,
    },
    emissores: [{ tipo: 'trovao', porMinuto: todo(0.6), ganho: [0.06, 0.12], espalhar: 0.8 }],
  },
  vento: {
    id: 'vento',
    leito: {
      camadas: [
        {
          ruido: 'rosa',
          filtro: 'bandpass',
          freq: 600,
          q: 2.5,
          ganho: 1,
          varredura: { ciclos: [1, 2, 3], oitavas: 1.2 },
          pulsar: { ciclos: [1, 3], profundidade: 0.6 },
        },
        { ruido: 'branco', filtro: 'highpass', freq: 3000, q: 0.7, ganho: 0.15, pulsar: { ciclos: [4, 7], profundidade: 0.7 } },
      ],
      nivel: 0.09,
    },
    emissores: [{ tipo: 'rajada', porMinuto: todo(6), ganho: [0.06, 0.11], espalhar: 0.9 }],
  },
};

/** Lugares especiais que trocam a paisagem do bioma. */
export type PlaceKind = 'aberto' | 'caverna' | 'masmorra' | 'aldeia' | 'interior';

const stripAccents = (s: string): string =>
  s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

/**
 * Paisagem pelo bioma e pelo lugar. Aceita os ids de bioma do mundo (inclusive os novos da fase
 * 31, com ou sem acento). Caverna e masmorra viram caverna; aldeia e interior viram aldeia.
 * Bioma desconhecido cai em verdejante.
 */
export function soundscapeFor(bioma: string, lugar: PlaceKind = 'aberto'): SoundscapeId {
  if (lugar === 'caverna' || lugar === 'masmorra') return 'caverna';
  if (lugar === 'aldeia' || lugar === 'interior') return 'aldeia';
  const b = stripAccents(bioma);
  if (b.startsWith('pant')) return 'pantano';
  if (b.startsWith('planalt')) return 'planalto';
  if (b.startsWith('gel')) return 'gelido';
  if (b.startsWith('bras')) return 'brasa';
  if (b.startsWith('cavern') || b.startsWith('masmorr')) return 'caverna';
  return 'verdejante';
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(SOUNDSCAPE_IDS, OPEN_SOUNDSCAPES, OVERLAY_IDS, PERIODOS, EMITTER_KINDS, SOUNDSCAPES, OVERLAYS);
