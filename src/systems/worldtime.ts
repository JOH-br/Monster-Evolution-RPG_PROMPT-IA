/**
 * Day/night and weather (phase 11). Pure functions of the session clock, so nothing extra is saved
 * and every player in a shared world sees the same sky.
 */
import { hashCell } from '../core/rng';
import type { ElementId } from '../data/elements';
import type { BiomeId } from '../world/biomes';
import { DAY_SECONDS } from './training';

import { L, ativarTextos } from '../i18n';
/** The game starts at 7:00. */
export const START_HOUR = 7;

export function hourOf(clock: number): number {
  return (START_HOUR + (clock / DAY_SECONDS) * 24) % 24;
}

const smooth = (a: number, b: number, x: number) => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** 1 at day, 0 at night, smooth at dawn (5:00-7:00) and dusk (18:00-20:00). */
export function daylight(hour: number): number {
  return smooth(5, 7, hour) * (1 - smooth(18, 20, hour));
}

export const isNight = (clock: number): boolean => daylight(hourOf(clock)) < 0.3;

export function clockText(clock: number): string {
  const h = hourOf(clock);
  const hh = Math.floor(h);
  const mm = Math.floor((h - hh) * 60);
  return `${String(hh).padStart(2, '0')}:${String(mm - (mm % 10)).padStart(2, '0')}`;
}

export type WeatherId = 'limpo' | 'nublado' | 'chuva' | 'neve' | 'areia';

export interface WeatherDef {
  name: string;
  icon: string;
  /** Air temperature change (°C). */
  temp: number;
  /** Fog distance multiplier (< 1 = closer fog). */
  fog: number;
  /** Light multiplier. */
  light: number;
  /** Thirst refilled per second while outside (rain). */
  thirst: number;
  /** Element damage changes while it lasts. */
  element: Partial<Record<ElementId, number>>;
}

export const WEATHER: Record<WeatherId, WeatherDef> = {
  limpo: { name: L('sistemas.worldtime.weather.limpo.name'), icon: '☀️', temp: 0, fog: 1, light: 1, thirst: 0, element: {} },
  nublado: { name: L('sistemas.worldtime.weather.nublado.name'), icon: '☁️', temp: -2, fog: 0.85, light: 0.75, thirst: 0, element: {} },
  chuva: { name: L('sistemas.worldtime.weather.chuva.name'), icon: '🌧️', temp: -4, fog: 0.6, light: 0.6, thirst: 0.25, element: { agua: 0.2, fogo: -0.2 } },
  neve: { name: L('sistemas.worldtime.weather.neve.name'), icon: '🌨️', temp: -7, fog: 0.5, light: 0.75, thirst: 0, element: { agua: 0.1, vento: 0.1 } },
  areia: { name: L('sistemas.worldtime.weather.areia.name'), icon: '🌪️', temp: 4, fog: 0.4, light: 0.7, thirst: 0, element: { terra: 0.2, vento: 0.1 } },
};

const WEATHER_TABLE: Record<BiomeId, Array<[WeatherId, number]>> = {
  verdejante: [
    ['limpo', 55],
    ['nublado', 25],
    ['chuva', 20],
  ],
  gelido: [
    ['limpo', 40],
    ['nublado', 25],
    ['neve', 35],
  ],
  brasa: [
    ['limpo', 60],
    ['nublado', 10],
    ['areia', 30],
  ],
};

/** Each biome changes weather every 4 minutes of play. */
export const WEATHER_PERIOD = 240;
const BIOME_SALT: Record<BiomeId, number> = { verdejante: 11, gelido: 23, brasa: 37 };

/** `sector` (fase 31) gives a sector its own roll; 0 is the map-wide weather of the biome. */
export function weatherAt(biome: BiomeId, clock: number, sector = 0): WeatherId {
  const window = Math.floor(clock / WEATHER_PERIOD);
  // The first window of a new game is always clear.
  if (window === 0) return 'limpo';
  const roll = (hashCell(window, BIOME_SALT[biome] + sector, 0x5eed) % 1000) / 1000;
  const table = WEATHER_TABLE[biome];
  const total = table.reduce((n, [, w]) => n + w, 0);
  let x = roll * total;
  for (const [id, w] of table) {
    x -= w;
    if (x < 0) return id;
  }
  return 'limpo';
}

/** Night is colder: up to −5 °C at midnight. */
export function nightChill(clock: number): number {
  return -5 * (1 - daylight(hourOf(clock)));
}

/** Everything the renderer needs for the sky at this moment. */
export interface SkyLook {
  daylight: number;
  /** Unit vector toward the sun (or the moon at night). */
  sunDir: [number, number, number];
  sunIntensity: number;
  sunColor: number;
  hemiIntensity: number;
  /** Multiplies the sky and fog colours. */
  tint: [number, number, number];
  fog: number;
}

export function skyLook(clock: number, weather: WeatherId): SkyLook {
  const hour = hourOf(clock);
  const d = daylight(hour);
  const w = WEATHER[weather];
  // Sun goes east → west over the day; at night a dim moon takes the other side.
  const a = ((hour - 6) / 12) * Math.PI;
  const day = d > 0.05;
  const el = day ? Math.max(0.15, Math.sin(a)) : 0.6;
  const az = day ? Math.cos(a) : -Math.cos(a);
  const len = Math.hypot(az, el, 0.35);
  const dusk = Math.max(0, 1 - Math.abs(d - 0.5) * 2) * (day ? 1 : 0);
  const sunColor = day ? (dusk > 0.4 ? 0xffb37a : 0xfff0d8) : 0x9fb4ff;
  const tint: [number, number, number] = [0.14 + 0.86 * d + dusk * 0.12, 0.17 + 0.83 * d, 0.32 + 0.68 * d];
  return {
    daylight: d,
    sunDir: [az / len, el / len, 0.35 / len],
    sunIntensity: (day ? 0.4 + 2.0 * d : 0.22) * w.light,
    sunColor,
    hemiIntensity: (0.3 + 1.3 * d) * (0.7 + 0.3 * w.light),
    tint: tint.map((c) => c * (0.75 + 0.25 * w.light)) as [number, number, number],
    fog: w.fog,
  };
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(START_HOUR, WEATHER, WEATHER_TABLE, WEATHER_PERIOD, BIOME_SALT);
