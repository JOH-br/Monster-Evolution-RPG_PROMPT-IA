import { MUSIC_LAYERS, type MusicLayer, type MusicThemeId } from '../data/musicThemes';
import { fracaoNoite, soundscapeFor, type PlaceKind } from '../data/soundscapes';
import { smoothstep } from './dsp';
import type { StingerKind } from './composer';

/**
 * Diretor da música (fase 29): do estado do jogo (perigo, hora, bioma e lugar, chefe) para o
 * ganho de cada camada (camadas verticais), o tema em uso (troca horizontal, aplicada pelo motor
 * na fronteira do compasso) e os marcadores. Puro e testável.
 */

export interface MusicInput {
  /** Bioma do mundo (aceita ids novos, com ou sem acento). */
  bioma: string;
  lugar?: PlaceKind;
  /** Hora do dia, 0 a 24. */
  hora: number;
  /** Perigo alvo, 0 a 1 (ver `perigoDe`). */
  perigo: number;
  /** Luta de chefe: nota raiz (Hz) e fase. */
  chefe?: { raiz: number; fase: number } | null;
}

export interface MusicOutput {
  tema: MusicThemeId;
  chefe: { raiz: number; fase: number } | null;
  ganhos: Record<MusicLayer, number>;
  /** Marcadores que dispararam nesta atualização. */
  marcadores: StingerKind[];
  /** Perigo suavizado. */
  perigo: number;
}

/** Constantes de tempo da suavização do perigo (s): sobe rápido, desce devagar. */
export const DANGER_RISE = 0.4;
export const DANGER_FALL = 3;
/** O tema desejado precisa ficar estável por este tempo antes de trocar (evita piscar na borda do bioma). */
export const THEME_HOLD = 2;
/** Tempo de entrada e saída das camadas (s). */
export const LAYER_FADE_IN = 1.5;
export const LAYER_FADE_OUT = 4;
/** Recarga dos marcadores (s). */
export const STINGER_COOLDOWN: Record<StingerKind, number> = {
  perigo: 30,
  vitoria: 20,
  amanhecer: 20,
  anoitecer: 20,
  descoberta: 20,
  faseChefe: 5,
};
/** Horas que disparam os marcadores do dia. */
export const DAWN_HOUR = 6;
export const DUSK_HOUR = 18.5;
/** Perigo (suavizado) que conta como "entrou em combate". */
export const COMBAT_STINGER_AT = 0.55;

/** Perigo alvo a partir das ameaças. Chefe é sempre 1. */
export function perigoDe(s: { ameacas: number; distanciaMaisPerto?: number; vidaFracao?: number; chefe?: boolean }): number {
  if (s.chefe) return 1;
  if (s.ameacas <= 0) return 0;
  let p = s.ameacas * 0.35;
  if ((s.distanciaMaisPerto ?? Infinity) <= 8) p += 0.15;
  if ((s.vidaFracao ?? 1) < 0.35) p += 0.2;
  return Math.min(1, p);
}

/** Ganho alvo de cada camada (tabela da seção 4 do plano). */
export function layerTargets(perigo: number, noite: number, tema: MusicThemeId, chefe: boolean): Record<MusicLayer, number> {
  const out = Object.fromEntries(MUSIC_LAYERS.map((l) => [l, 0])) as Record<MusicLayer, number>;
  if (chefe) {
    out.base = 0.35;
    out.combate = 0.6;
    out.chefe = 1;
    return out;
  }
  const cave = tema === 'caverna';
  const p = Math.max(0, Math.min(1, perigo));
  out.base = 1;
  out.baixo = cave ? 0 : 0.8;
  out.melodia = (1 - smoothstep(0.25, 0.6, p)) * (1 - 0.75 * noite) * (cave ? 0.4 : 1);
  out.noite = noite * (1 - smoothstep(0.3, 0.7, p));
  const calmPulse = (1 - noite) * 0.6 * (cave ? 0 : 1) * (1 - smoothstep(0.5, 0.8, p));
  const dangerPulse = smoothstep(0.3, 0.5, p) * (1 - smoothstep(0.7, 0.9, p));
  out.pulso = Math.max(calmPulse, dangerPulse);
  out.tensao = smoothstep(0.25, 0.6, p);
  out.combate = smoothstep(0.55, 0.85, p);
  return out;
}

/** Tema pelo bioma e lugar (chefe manda sobre tudo). */
export function themeFor(bioma: string, lugar: PlaceKind = 'aberto', chefe = false): MusicThemeId {
  if (chefe) return 'chefe';
  return soundscapeFor(bioma, lugar);
}

/** A hora passou por `h` entre `prev` e `cur`, andando para a frente (com a volta da meia-noite). */
export function crossedHour(prev: number, cur: number, h: number): boolean {
  if (prev === cur) return false;
  if (cur >= prev) return prev < h && cur >= h;
  // Virou a meia-noite.
  return prev < h || cur >= h;
}

export class MusicDirector {
  perigo = 0;
  tema: MusicThemeId | null = null;
  private desired: MusicThemeId | null = null;
  private desiredFor = 0;
  private lastHour: number | null = null;
  private clock = 0;
  private readonly lastStinger = new Map<StingerKind, number>();
  private pending: StingerKind[] = [];
  private variant = 0;

  /** Evento externo (vitória, fase do chefe, descoberta). Respeita a recarga. */
  marcador(kind: StingerKind): void {
    this.pending.push(kind);
  }

  update(dt: number, s: MusicInput): MusicOutput {
    this.clock += dt;
    const boss = !!s.chefe;
    // Perigo suavizado.
    const target = boss ? 1 : Math.max(0, Math.min(1, s.perigo));
    const tau = target > this.perigo ? DANGER_RISE : DANGER_FALL;
    const before = this.perigo;
    this.perigo += (target - this.perigo) * (1 - Math.exp(-Math.max(0, dt) / tau));
    if (Math.abs(target - this.perigo) < 1e-4) this.perigo = target;
    const marcadores: StingerKind[] = [];
    const fire = (k: StingerKind) => {
      const last = this.lastStinger.get(k);
      if (last !== undefined && this.clock - last < STINGER_COOLDOWN[k]) return;
      this.lastStinger.set(k, this.clock);
      marcadores.push(k);
    };

    // Tema: troca só depois de ficar estável (borda do bioma não pisca). Chefe troca na hora.
    const want = themeFor(s.bioma, s.lugar, boss);
    if (this.tema === null) {
      this.tema = want;
      this.desired = want;
    } else if (want !== this.tema) {
      if (want !== this.desired) {
        this.desired = want;
        this.desiredFor = 0;
      } else this.desiredFor += dt;
      if (boss || this.tema === 'chefe' || this.desiredFor >= THEME_HOLD) {
        const wasBoss = this.tema === 'chefe';
        this.tema = want;
        // Lugar novo (não a volta do chefe nem a ida para ele) ganha o marcador de descoberta.
        if (!boss && !wasBoss && this.perigo < 0.3) fire('descoberta');
      }
    } else this.desired = want;

    // Marcadores automáticos.
    if (!boss && before < COMBAT_STINGER_AT && this.perigo >= COMBAT_STINGER_AT) fire('perigo');
    if (this.lastHour !== null && this.perigo < 0.3 && !boss) {
      if (crossedHour(this.lastHour, s.hora, DAWN_HOUR)) fire('amanhecer');
      if (crossedHour(this.lastHour, s.hora, DUSK_HOUR)) fire('anoitecer');
    }
    this.lastHour = s.hora;
    for (const k of this.pending) fire(k);
    this.pending = [];

    const noite = fracaoNoite(s.hora);
    return {
      tema: this.tema,
      chefe: s.chefe ?? null,
      ganhos: layerTargets(this.perigo, noite, this.tema, boss),
      marcadores,
      perigo: this.perigo,
    };
  }

  /** Variação do próximo marcador (gira entre as 3). */
  nextVariant(): number {
    return this.variant++ % 3;
  }
}
