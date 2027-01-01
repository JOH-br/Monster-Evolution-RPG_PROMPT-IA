/**
 * Vento por região (fase 31, "dinâmica de ar"). Função pura de (semente, x, z, relógio):
 * - cada setor de 256 m tem uma direção e uma força próprias, da semente;
 * - a força sobe e desce com o dia (mais forte à tarde, fraco de noite);
 * - rajadas: cada setor oscila no tempo (uma janela de 60 s), então o vento muda sem saltos;
 * - entre dois setores, o vento é interpolado (bilinear), então não há costura visível na divisa.
 * Nada disso é salvo: sai da semente e do relógio, como o clima.
 */
import { hashCell } from '../core/rng';
import { clamp, smoothstep } from '../core/math';
import { SECTOR_SIZE } from '../systems/ecologia';
import { daylight, hourOf } from '../systems/worldtime';

export interface Vento {
  /** Velocidade do ar (m/s), na direção em que sopra. */
  vx: number;
  vz: number;
  /** Força (m/s). */
  forca: number;
}

/** Força de base do vento de um setor (m/s), antes do dia e das rajadas. */
const FORCA_MIN = 1.5;
const FORCA_MAX = 5;
/** Janela de uma rajada, em segundos de jogo. */
export const RAJADA_JANELA = 60;
/** Força máxima possível (base máxima com a rajada mais forte). */
export const FORCA_TETO = FORCA_MAX * 1.4;

/** Vetor de um setor no relógio: direção e força da semente, vezes o dia e a rajada. */
function vetorDoSetor(seed: number, sx: number, sz: number, clock: number): { vx: number; vz: number } {
  const h = hashCell(sx, sz, seed ^ 0x77f1);
  const angulo = (h / 4294967296) * Math.PI * 2;
  const forcaBase = FORCA_MIN + ((hashCell(sx, sz, seed ^ 0x1f1f) % 1000) / 1000) * (FORCA_MAX - FORCA_MIN);
  // Rajada: valor aleatório por janela, interpolado entre janelas vizinhas (sem degrau).
  const k = Math.floor(clock / RAJADA_JANELA);
  const t = smoothstep(0, 1, clock / RAJADA_JANELA - k);
  const r0 = (hashCell(k, sx * 31 + sz, seed ^ 0x9a57) % 1000) / 1000;
  const r1 = (hashCell(k + 1, sx * 31 + sz, seed ^ 0x9a57) % 1000) / 1000;
  const rajada = 0.6 + 0.8 * (r0 + (r1 - r0) * t);
  // Dia: vento fraco de madrugada e forte à tarde (60% a 100% da força).
  const dia = 0.6 + 0.4 * daylight(hourOf(clock));
  const forca = forcaBase * rajada * dia;
  return { vx: Math.cos(angulo) * forca, vz: Math.sin(angulo) * forca };
}

/** Vento em (x, z) no relógio da sessão. Pura: mesma semente, mesmo ponto e mesmo instante, mesmo vento. */
export function ventoEm(seed: number, x: number, z: number, clock: number): Vento {
  // Centros dos setores ficam no meio de cada um. Entre dois centros, a interpolação é linear.
  const u = (x - SECTOR_SIZE / 2) / SECTOR_SIZE;
  const v = (z - SECTOR_SIZE / 2) / SECTOR_SIZE;
  const ix = Math.floor(u);
  const iz = Math.floor(v);
  const tx = u - ix;
  const tz = v - iz;
  let vx = 0;
  let vz = 0;
  for (let dz = 0; dz <= 1; dz++) {
    for (let dx = 0; dx <= 1; dx++) {
      const w = (dx === 0 ? 1 - tx : tx) * (dz === 0 ? 1 - tz : tz);
      const s = vetorDoSetor(seed, ix + dx, iz + dz, clock);
      vx += s.vx * w;
      vz += s.vz * w;
    }
  }
  return { vx, vz, forca: Math.hypot(vx, vz) };
}

/** Deslocamento (m) que o vento empurra um corpo leve em `dt` segundos, com o fator de arraste (0 a 1). */
export function derivaDoVento(vento: Vento, dt: number, arraste = 0.5): { dx: number; dz: number } {
  return { dx: vento.vx * dt * arraste, dz: vento.vz * dt * arraste };
}

/** Força do vento pela direção do voo: de frente gasta mais fôlego (fator > 1), de costas gasta menos (fator < 1). */
export function fatorVentoDeFrente(vento: Vento, dirX: number, dirZ: number): number {
  const comprimento = Math.hypot(dirX, dirZ);
  if (comprimento === 0 || vento.forca === 0) return 1;
  // Componente do vento contra o voo, em m/s (positivo = contra).
  const contra = -(vento.vx * dirX + vento.vz * dirZ) / comprimento;
  return clamp(1 + contra / 10, 0.6, 1.5);
}

/** Vento de subida (m/s) de uma região: só sobe quando o vento bate em encosta de frente (ar subindo). */
export function subidaDoVento(vento: Vento, inclinacao: number): number {
  return clamp(inclinacao, 0, 1) * Math.max(0, vento.forca) * 0.15;
}

/**
 * Ar subindo num ponto do terreno (fase 31): o vento que sopra morro acima, numa encosta, sobe. Usa o
 * gradiente da altura em volta do ponto; com vento de lado ou morro abaixo, não há subida.
 */
export function subidaEmPonto(terreno: { heightAt(x: number, z: number): number }, seed: number, x: number, z: number, clock: number): number {
  const v = ventoEm(seed, x, z, clock);
  if (v.forca === 0) return 0;
  const gx = (terreno.heightAt(x + 1, z) - terreno.heightAt(x - 1, z)) / 2;
  const gz = (terreno.heightAt(x, z + 1) - terreno.heightAt(x, z - 1)) / 2;
  const gm = Math.hypot(gx, gz);
  if (gm === 0) return 0;
  // Cosseno entre o vento e a subida da encosta, vezes a inclinação: 1 = vento de frente numa parede.
  const deFrente = (v.vx * gx + v.vz * gz) / (v.forca * gm);
  return subidaDoVento(v, clamp(deFrente * gm, 0, 1));
}
