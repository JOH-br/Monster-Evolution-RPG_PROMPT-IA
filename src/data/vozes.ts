import type { NpcId } from './npcs';

/**
 * Perfil de voz de cada morador (fase 37). O sintetizador de balbucio é do agente SOM, com a API
 * `voice.say(perfil, texto)`: este arquivo só diz como cada um soa. Nenhuma gravação: tudo é gerado na hora.
 */
export type Timbre = 'seno' | 'triangulo' | 'quadrada' | 'serra' | 'sopro';

export interface PerfilVoz {
  /** Forma da onda do balbucio. */
  timbre: Timbre;
  /** Altura base em Hz (faixa da fala: 80 a 400). */
  altura: number;
  /** Quanto a altura varia entre sílabas, em semitons (0 a 12). */
  variacao: number;
  /** Sílabas por segundo (4 a 14). */
  ritmo: number;
  /** Pausa entre frases, em segundos (0,05 a 0,6). */
  pausa: number;
  /** Brilho do som, de 0 (abafado) a 1 (estridente). */
  brilho: number;
  /** A frase termina subindo (pergunta, animação) ou descendo (calma). */
  final: 'sobe' | 'desce' | 'reto';
}

export const FAIXA_VOZ = {
  altura: [80, 400],
  variacao: [0, 12],
  ritmo: [4, 14],
  pausa: [0.05, 0.6],
  brilho: [0, 1],
} as const;

const v = (timbre: Timbre, altura: number, variacao: number, ritmo: number, pausa: number, brilho: number, final: PerfilVoz['final']): PerfilVoz => ({
  timbre,
  altura,
  variacao,
  ritmo,
  pausa,
  brilho,
  final,
});

export const VOZES: Record<NpcId, PerfilVoz> = {
  /** Velho Tomo: grave, lento, calmo. */
  guia: v('seno', 110, 3, 5.5, 0.45, 0.25, 'desce'),
  /** Dona Fivela: rápida, aguda, vendedora. */
  mercador: v('triangulo', 260, 7, 12, 0.12, 0.6, 'sobe'),
  /** Seu Malho: grave e batido. */
  ferreiro: v('quadrada', 95, 4, 7, 0.25, 0.45, 'reto'),
  /** Mestra Trigal: média, cantada. */
  trigal: v('triangulo', 210, 6, 8, 0.3, 0.4, 'sobe'),
  /** Nevasco: grave, pouca variação, pausas longas. */
  nevasco: v('sopro', 100, 1.5, 4.5, 0.6, 0.2, 'desce'),
  /** Zaira: média-grave, firme. */
  zaira: v('serra', 175, 4.5, 7.5, 0.3, 0.5, 'reto'),
  /** Grão: médio, rápido, falador. */
  moleiro: v('seno', 150, 5, 11, 0.15, 0.35, 'sobe'),
  /** Tita Colmeia: aguda, zumbida. */
  colmeia: v('serra', 300, 8, 10, 0.18, 0.75, 'sobe'),
  /** Bruma: baixo e sussurrado. */
  bruma: v('sopro', 135, 2, 5, 0.5, 0.15, 'reto'),
  /** Vovó Lã: aguda e trêmula, devagar. */
  tecela: v('seno', 240, 9, 6, 0.35, 0.3, 'desce'),
  /** Duna: média, ritmada. */
  duna: v('triangulo', 190, 5.5, 9, 0.22, 0.45, 'reto'),
  /** Ferrolho: grave, medido. */
  ferrolho: v('quadrada', 125, 2.5, 6, 0.4, 0.55, 'reto'),
};

/** Voz do Eco (as falas das cenas): quase sem altura, muito sopro. */
export const VOZ_ECO: PerfilVoz = v('sopro', 85, 11, 4, 0.55, 0.05, 'sobe');
