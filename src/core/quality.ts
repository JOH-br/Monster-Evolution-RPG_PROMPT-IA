import type { Quality } from './settings';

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
  },
  media: {
    pixelRatioCap: 1.5,
    shadows: true,
    shadowMapSize: 1024,
    viewDistance: 230,
    terrainSegments: 180,
    decorRadiusCells: 20,
    antialias: true,
  },
  alta: {
    pixelRatioCap: 2,
    shadows: true,
    shadowMapSize: 2048,
    viewDistance: 320,
    terrainSegments: 240,
    decorRadiusCells: 30,
    antialias: true,
  },
};

export const QUALITY_LABEL: Record<Quality, string> = { baixa: 'Baixa', media: 'Média', alta: 'Alta' };
