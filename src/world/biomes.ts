import { L, ativarTextos } from '../i18n';
export type BiomeId = 'gelido' | 'verdejante' | 'brasa';

export const BIOME_IDS: readonly BiomeId[] = ['gelido', 'verdejante', 'brasa'];

export interface BiomeDef {
  id: BiomeId;
  name: string;
  /** Average air temperature in degrees Celsius at low altitude. */
  baseTempC: number;
  /** Ground colours (sRGB hex): main and variation. */
  ground: number;
  groundAlt: number;
  /** Sky gradient (sRGB hex): zenith and horizon (the horizon is also the fog colour). */
  skyTop: number;
  skyHorizon: number;
  /** Colour used for the biome tag in the HUD. */
  uiColor: string;
}

export const BIOMES: Record<BiomeId, BiomeDef> = {
  gelido: {
    id: 'gelido',
    name: L('sistemas.biomes.gelido.name'),
    baseTempC: -8,
    ground: 0xe6eef5,
    groundAlt: 0xb9cbd9,
    skyTop: 0x5a7fa8,
    skyHorizon: 0xc9d8e6,
    uiColor: '#9fd3ff',
  },
  verdejante: {
    id: 'verdejante',
    name: L('sistemas.biomes.verdejante.name'),
    baseTempC: 22,
    ground: 0x6fa64a,
    groundAlt: 0x8bbf55,
    skyTop: 0x3f86d6,
    skyHorizon: 0xbfe3f2,
    uiColor: '#9be27a',
  },
  brasa: {
    id: 'brasa',
    name: L('sistemas.biomes.brasa.name'),
    baseTempC: 41,
    ground: 0xe0b46e,
    groundAlt: 0xcf955a,
    skyTop: 0x6f9fcf,
    skyHorizon: 0xf2d9b0,
    uiColor: '#ffb867',
  },
};

export interface BiomeWeights {
  gelido: number;
  verdejante: number;
  brasa: number;
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(BIOME_IDS, BIOMES);
