import { describe, expect, it } from 'vitest';
import { SECTOR_SIZE } from '../src/systems/ecologia';
import { FLIGHT, passoVoo, vooInicial } from '../src/systems/flight';
import { derivaDoVento, fatorVentoDeFrente, FORCA_TETO, subidaDoVento, subidaEmPonto, ventoEm } from '../src/world/vento';

const SEED = 20261227;

describe('vento por região', () => {
  it('is the same for the same seed, place and clock', () => {
    expect(ventoEm(SEED, 120, -40, 5000)).toEqual(ventoEm(SEED, 120, -40, 5000));
  });

  it('stays within the force ceiling and has a finite direction everywhere', () => {
    for (let t = 0; t < 4000; t += 97) {
      for (let z = -512; z <= 512; z += 71) {
        for (let x = -512; x <= 512; x += 71) {
          const v = ventoEm(SEED, x, z, t);
          expect(Number.isFinite(v.vx) && Number.isFinite(v.vz)).toBe(true);
          expect(v.forca).toBeGreaterThanOrEqual(0);
          expect(v.forca).toBeLessThanOrEqual(FORCA_TETO + 1e-9);
        }
      }
    }
  });

  it('has no seam at the border of two sectors', () => {
    const edge = SECTOR_SIZE;
    for (const z of [-300, 0, 77, 400]) {
      const a = ventoEm(SEED, edge - 0.01, z, 900);
      const b = ventoEm(SEED, edge + 0.01, z, 900);
      expect(Math.abs(a.vx - b.vx)).toBeLessThan(0.01);
      expect(Math.abs(a.vz - b.vz)).toBeLessThan(0.01);
    }
  });

  it('differs from one region to another', () => {
    const dirs = new Set<string>();
    for (let sx = -2; sx <= 2; sx++) {
      const v = ventoEm(SEED, sx * SECTOR_SIZE + 128, 128, 900);
      dirs.add(`${Math.round(v.vx * 10)},${Math.round(v.vz * 10)}`);
    }
    expect(dirs.size).toBeGreaterThan(2);
  });

  it('blows harder in the afternoon than at night, on average over a day', () => {
    const DAY = 1200; // DAY_SECONDS
    const mean = (hourStart: number): number => {
      let s = 0;
      let n = 0;
      // Cada hora de jogo vale DAY / 24 segundos; 7:00 é o começo do jogo.
      for (let k = 0; k < 40; k++) {
        const clock = ((hourStart - 7 + 24) % 24) * (DAY / 24) + DAY * 3 + k * 7;
        s += ventoEm(SEED, 200, 50, clock).forca;
        n++;
      }
      return s / n;
    };
    expect(mean(15)).toBeGreaterThan(mean(2));
  });

  it('changes gradually in time: a second apart, almost the same wind', () => {
    for (let t = 100; t < 400; t += 13) {
      const a = ventoEm(SEED, 10, 10, t);
      const b = ventoEm(SEED, 10, 10, t + 1);
      expect(Math.abs(a.forca - b.forca)).toBeLessThan(0.2);
    }
  });
});

describe('vento e voo', () => {
  it('moves a body along the wind, and a headwind costs more stamina', () => {
    const vento = { vx: 4, vz: 0, forca: 4 };
    const d = derivaDoVento(vento, 2, 0.5);
    expect(d.dx).toBeCloseTo(4, 9);
    expect(d.dz).toBeCloseTo(0, 9);
    expect(fatorVentoDeFrente(vento, -1, 0)).toBeGreaterThan(1); // voando contra o vento
    expect(fatorVentoDeFrente(vento, 1, 0)).toBeLessThan(1); // com o vento
    expect(fatorVentoDeFrente({ vx: 0, vz: 0, forca: 0 }, 1, 0)).toBe(1);
  });

  it('adds an updraft to the flight, never above the climb limit nor the ceiling', () => {
    const capacidade = 10;
    const voando = { ...vooInicial(10), estado: 'voo' as const };
    const sem = passoVoo(voando, { noChao: false, segurando: true, podeVoar: true, altura: 3 }, 0.1, capacidade);
    const com = passoVoo(voando, { noChao: false, segurando: true, podeVoar: true, altura: 3 }, 0.1, capacidade, 2);
    expect(sem.vz).toBe(FLIGHT.subida);
    // Fase 30: a subida somada nunca passa de 3 m/s; o vento ajuda quem plana.
    expect(com.vz).toBe(FLIGHT.subida);
    const planando = { ...vooInicial(10), estado: 'planando' as const };
    const planaSem = passoVoo(planando, { noChao: false, segurando: false, podeVoar: true, altura: 5 }, 0.1, capacidade);
    const planaCom = passoVoo(planando, { noChao: false, segurando: false, podeVoar: true, altura: 5 }, 0.1, capacidade, 2);
    expect(planaCom.vz!).toBeGreaterThan(planaSem.vz!);
    const topo = passoVoo(voando, { noChao: false, segurando: true, podeVoar: true, altura: FLIGHT.teto - 0.05 }, 0.1, capacidade, 2);
    expect(topo.vz!).toBeLessThanOrEqual(0.5 + 1e-9);
  });

  it('keeps the flight step unchanged when there is no wind', () => {
    const e = { noChao: false, segurando: true, podeVoar: true, altura: 2 };
    expect(passoVoo(vooInicial(6), e, 0.2, 8)).toEqual(passoVoo(vooInicial(6), e, 0.2, 8, 0));
  });

  it('gives an updraft on the slope facing the wind, and none on flat ground', () => {
    const vento = { vx: 3, vz: 0, forca: 3 };
    expect(subidaDoVento(vento, 0)).toBe(0);
    expect(subidaDoVento(vento, 1)).toBeGreaterThan(0);
    expect(subidaDoVento({ vx: 0, vz: 0, forca: 0 }, 1)).toBe(0);
  });
});

describe('subida do vento no terreno', () => {
  it('lifts a body on a slope the wind climbs, and not on one it runs down', () => {
    // Um instante com vento forte; a encosta sobe na direção do vento, e depois desce.
    const t = 700;
    const v = ventoEm(SEED, 0, 0, t);
    expect(v.forca).toBeGreaterThan(0.5);
    const ux = v.vx / v.forca;
    const uz = v.vz / v.forca;
    const subida = { heightAt: (x: number, z: number) => (x * ux + z * uz) * 0.5 };
    const descida = { heightAt: (x: number, z: number) => -(x * ux + z * uz) * 0.5 };
    expect(subidaEmPonto(subida, SEED, 0, 0, t)).toBeGreaterThan(0);
    expect(subidaEmPonto(descida, SEED, 0, 0, t)).toBe(0);
  });

  it('is zero on flat ground', () => {
    expect(subidaEmPonto({ heightAt: () => 4 }, SEED, 0, 0, 500)).toBe(0);
  });
});
