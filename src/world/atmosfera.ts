/**
 * Atmosfera por ponto (fase 31): névoa, cor do céu e vento, com os biomas novos. Para o renderizador
 * (`GameRenderer.setRegiao`) e para o som (agente SOM).
 */
import { clamp } from '../core/math';
import { BIOMAS, type BiomaId } from './regioes';
import { ventoEm } from './vento';
import type { WorldField } from './worldField';

export interface Atmosfera {
  bioma: BiomaId;
  /** 0 a 1: quanto a neblina fecha (o renderizador aproxima a distância da névoa). */
  nevoa: number;
  /** Força do vento no ponto (m/s), já com o multiplicador da região. */
  vento: number;
  /** Direção do vento (vetor unitário no plano). */
  ventoDir: { x: number; z: number };
  /** Cores (sRGB) do céu e do horizonte da região, e o peso com que elas entram (0 fora das regiões). */
  ceu: number;
  horizonte: number;
  pesoCor: number;
}

/**
 * Atmosfera de um ponto, para o renderizador e o som: névoa e cor da região, vento com o
 * multiplicador dela. Pura: mesmo mundo, ponto e relógio, mesma resposta. À noite, a névoa do
 * pântano sobe (mais 25%).
 */
export function atmosferaEm(world: WorldField, x: number, z: number, clock: number, noite = 0): Atmosfera {
  const r = world.regiaoAt(x, z);
  const bioma = world.biomaAt(x, z);
  const clima = world.biomeAt(x, z);
  const base = BIOMAS[clima];
  const peso = clamp(r.pantano + r.planalto, 0, 1);
  let nevoa = base.nevoa * (1 - peso) + BIOMAS.pantano.nevoa * r.pantano + BIOMAS.planalto.nevoa * r.planalto;
  nevoa = clamp(nevoa * (1 + 0.25 * r.pantano * clamp(noite, 0, 1)), 0, 1);
  const mult = 1 * (1 - peso) + BIOMAS.pantano.vento * r.pantano + BIOMAS.planalto.vento * r.planalto;
  const v = ventoEm(world.config.seed, x, z, clock);
  const len = Math.hypot(v.vx, v.vz) || 1;
  const def = r.pantano >= r.planalto ? BIOMAS.pantano : BIOMAS.planalto;
  return {
    bioma,
    nevoa,
    vento: v.forca * mult,
    ventoDir: { x: v.vx / len, z: v.vz / len },
    ceu: def.skyTop,
    horizonte: def.skyHorizon,
    pesoCor: peso,
  };
}
