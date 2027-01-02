import type { Quality } from './settings';

import { L, ativarTextos } from '../i18n';
export interface QualityPreset {
  /** Upper bound for devicePixelRatio. */
  pixelRatioCap: number;
  shadows: boolean;
  shadowMapSize: number;
  /** Fog end and camera far plane. */
  viewDistance: number;
  terrainSegments: number;
  /** Ground decoration (grass, pebbles) is drawn in this many cells around the player. */
  decorRadiusCells: number;
  antialias: boolean;
  /** Particle pool size (phase 15). */
  particles: number;
  /** Bloom buffer size, as a fraction of the screen. */
  bloomScale: number;
  /** Props closer than this keep full detail and cast shadows; farther ones use a simple shape (m). */
  propDetail: number;
  /** Ondas de calor (fase 28): passe de pós-processamento só no preset Alta. */
  ondasDeCalor: boolean;
}

export const QUALITY_PRESETS: Record<Quality, QualityPreset> = {
  baixa: {
    pixelRatioCap: 1,
    shadows: false,
    shadowMapSize: 512,
    viewDistance: 150,
    terrainSegments: 120,
    decorRadiusCells: 12,
    antialias: false,
    particles: 300,
    bloomScale: 0.4,
    propDetail: 45,
    ondasDeCalor: false,
  },
  media: {
    pixelRatioCap: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    viewDistance: 230,
    terrainSegments: 180,
    decorRadiusCells: 20,
    antialias: true,
    particles: 800,
    bloomScale: 0.5,
    propDetail: 75,
    ondasDeCalor: false,
  },
  alta: {
    pixelRatioCap: 2,
    shadows: true,
    shadowMapSize: 2048,
    viewDistance: 320,
    terrainSegments: 240,
    decorRadiusCells: 30,
    antialias: true,
    particles: 1500,
    bloomScale: 0.6,
    propDetail: 110,
    ondasDeCalor: true,
  },
};

/** Seconds the frame rate must stay low before the quality steps down. */
export const AUTO_LOW_SECONDS = 5;
export const AUTO_LOW_FPS = 30;
/** A frame rate at or above this resets the countdown. */
export const AUTO_OK_FPS = 40;
/** Seconds to wait after a change before judging again (the new preset needs to settle). */
export const AUTO_COOLDOWN = 10;

/**
 * Automatic quality: only ever steps down, one preset at a time, when the game keeps running slow.
 * Feed it once per frame; it answers the preset to switch to, or null.
 */
export class AutoQuality {
  private low = 0;
  private cooldown = AUTO_COOLDOWN;

  update(dt: number, fps: number, current: Quality): Quality | null {
    if (this.cooldown > 0) {
      this.cooldown -= dt;
      return null;
    }
    if (fps >= AUTO_OK_FPS) this.low = 0;
    else if (fps < AUTO_LOW_FPS) this.low += dt;
    if (this.low < AUTO_LOW_SECONDS) return null;
    this.low = 0;
    const i = (['baixa', 'media', 'alta'] as const).indexOf(current);
    if (i <= 0) return null;
    this.cooldown = AUTO_COOLDOWN;
    return (['baixa', 'media', 'alta'] as const)[i - 1];
  }

  reset(): void {
    this.low = 0;
    this.cooldown = AUTO_COOLDOWN;
  }
}

export const QUALITY_LABEL: Record<Quality, string> = {
  baixa: L('sistemas.quality.qualityLabel.baixa'),
  media: L('sistemas.quality.qualityLabel.media'),
  alta: L('sistemas.quality.qualityLabel.alta'),
};

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(QUALITY_PRESETS, AUTO_LOW_SECONDS, AUTO_LOW_FPS, AUTO_OK_FPS, AUTO_COOLDOWN, QUALITY_LABEL);
