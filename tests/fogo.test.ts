import { describe, expect, it } from 'vitest';
import { DAY_SECONDS } from '../src/systems/training';
import { DEFAULT_WORLD, WorldField } from '../src/world/worldField';
import { densidadeAgora, densidadeBase, acendeFogo, celulasEmChamas, CINZA, DURACAO_FOGO, EM_CHAMAS, gradeFogo, passoFogo, VERDE, type AmbienteFogo, type GradeFogo } from '../src/world/fogo';
import { LINHA_NEVE, NEVE_MAX, passoNeve, precipitacaoDeNeve } from '../src/world/neve';

const world = new WorldField(DEFAULT_WORLD);

/** Ambiente cheio de floresta, seco e sem água, com vento opcional. */
function ambiente(n: number, o: Partial<AmbienteFogo> = {}): AmbienteFogo {
  return {
    combustivel: new Float32Array(n * n).fill(0.8),
    agua: new Uint8Array(n * n),
    secura: 0.8,
    chuva: false,
    vx: 0,
    vz: 0,
    ...o,
  };
}

/** Roda o fogo até não haver mais chamas; devolve a grade final e quantos passos levou. */
function ateApagar(g0: GradeFogo, amb: AmbienteFogo, seed: number, limite = 5000): { g: GradeFogo; passos: number } {
  let g = g0;
  let passo = 0;
  while (celulasEmChamas(g) > 0 && passo < limite) {
    g = passoFogo(g, amb, seed, passo);
    passo++;
  }
  return { g, passos: passo };
}

describe('densidade da floresta', () => {
  it('is the same for the same seed and point, and always between 0 and 1', () => {
    for (let z = -400; z <= 400; z += 50) {
      for (let x = -400; x <= 400; x += 50) {
        const d = densidadeBase(world, x, z);
        expect(d).toBe(densidadeBase(world, x, z));
        expect(d).toBeGreaterThanOrEqual(0);
        expect(d).toBeLessThanOrEqual(1);
      }
    }
  });

  it('is empty at the spawn clearing, and denser in the temperate fields than in the dunes', () => {
    expect(densidadeBase(world, 0, 0)).toBe(0);
    const media = (bioma: string): number => {
      let soma = 0;
      let k = 0;
      for (let z = -400; z <= 400; z += 16) {
        for (let x = -400; x <= 400; x += 16) {
          if (world.biomeAt(x, z) !== bioma) continue;
          soma += densidadeBase(world, x, z);
          k++;
        }
      }
      return soma / k;
    };
    expect(media('verdejante')).toBeGreaterThan(media('brasa') + 0.1);
  });

  it('comes back to full density over the regrowth days after a fire, and not before', () => {
    const base = 0.6;
    expect(densidadeAgora(base, undefined, 5000)).toBe(base);
    expect(densidadeAgora(base, 1000, 1000)).toBeCloseTo(0, 9);
    expect(densidadeAgora(base, 1000, 1000 + DAY_SECONDS)).toBeGreaterThan(0);
    expect(densidadeAgora(base, 1000, 1000 + 3 * DAY_SECONDS)).toBeCloseTo(base, 9);
    expect(densidadeAgora(base, 1000, 1000 + 10 * DAY_SECONDS)).toBeCloseTo(base, 9);
  });
});

describe('fogo: espalhar e apagar', () => {
  const n = 21;

  it('is deterministic for the same seed and steps', () => {
    const g0 = acendeFogo(gradeFogo(n), 10, 10);
    const a = passoFogo(g0, ambiente(n), 77, 0);
    const b = passoFogo(g0, ambiente(n), 77, 0);
    expect(Array.from(a.estado)).toEqual(Array.from(b.estado));
  });

  it('keeps every cell in one of the three states, and ash never goes back to green', () => {
    let g = acendeFogo(gradeFogo(n), 10, 10);
    const amb = ambiente(n);
    let cinza = 0;
    for (let passo = 0; passo < 200; passo++) {
      g = passoFogo(g, amb, 5, passo);
      let fora = 0;
      for (const s of g.estado) if (s !== VERDE && s !== EM_CHAMAS && s !== CINZA) fora++;
      expect(fora).toBe(0);
      const c = g.estado.filter((s) => s === CINZA).length;
      expect(c).toBeGreaterThanOrEqual(cinza);
      cinza = c;
    }
  });

  it('ends: a fire with no water or rain burns out, and each cell burns only once', () => {
    const total = n * n;
    const { g, passos } = ateApagar(acendeFogo(gradeFogo(n), 10, 10), ambiente(n), 123);
    expect(celulasEmChamas(g)).toBe(0);
    expect(passos).toBeLessThanOrEqual(total * (DURACAO_FOGO + 1));
    expect(g.estado.filter((s) => s === CINZA).length).toBeLessThanOrEqual(total);
  });

  it('spreads through forest and stops at the edge of the forest', () => {
    const amb = ambiente(n, { combustivel: new Float32Array(n * n) });
    const { g } = ateApagar(acendeFogo(gradeFogo(n), 10, 10), amb, 9);
    // Sem combustível, o fogo fica só na célula acesa.
    expect(g.estado.filter((s) => s === CINZA).length).toBe(1);
  });

  it('never enters water, and rain puts out what is burning', () => {
    const agua = new Uint8Array(n * n);
    for (let iz = 0; iz < n; iz++) agua[iz * n + 11] = 1; // rio vertical a leste do foco
    const { g } = ateApagar(acendeFogo(gradeFogo(n), 10, 10), ambiente(n, { agua }), 31);
    for (let iz = 0; iz < n; iz++) expect(g.estado[iz * n + 11]).toBe(VERDE);

    const chovendo = ateApagar(acendeFogo(gradeFogo(n), 10, 10), ambiente(n, { chuva: true }), 31);
    expect(chovendo.passos).toBeLessThanOrEqual(1);
    expect(celulasEmChamas(chovendo.g)).toBe(0);
  });

  it('burns more with dry air than with damp air', () => {
    let seco = 0;
    let umido = 0;
    for (let seed = 1; seed <= 20; seed++) {
      seco += ateApagar(acendeFogo(gradeFogo(n), 10, 10), ambiente(n, { secura: 0.9 }), seed).g.estado.filter((s) => s === CINZA).length;
      umido += ateApagar(acendeFogo(gradeFogo(n), 10, 10), ambiente(n, { secura: 0.2 }), seed).g.estado.filter((s) => s === CINZA).length;
    }
    expect(seco).toBeGreaterThan(umido);
  });

  it('runs further downwind than upwind, on average over seeds', () => {
    let a = 0;
    let b = 0;
    for (let seed = 1; seed <= 30; seed++) {
      const fim = ateApagar(acendeFogo(gradeFogo(n), 10, 10), ambiente(n, { vx: 6, vz: 0, secura: 0.6 }), seed).g;
      for (let iz = 0; iz < n; iz++) {
        for (let ix = 0; ix < n; ix++) {
          if (fim.estado[iz * n + ix] !== CINZA) continue;
          if (ix > 10) a++;
          if (ix < 10) b++;
        }
      }
    }
    expect(a).toBeGreaterThan(b);
  });
});

describe('neve', () => {
  it('does not gather below the snow line, even in frost', () => {
    let n = 0;
    for (let k = 0; k < 600; k++) n = passoNeve(n, LINHA_NEVE - 2, -5, 1, 1);
    expect(n).toBe(0);
  });

  it('gathers above the line when it is cold and snowing, up to the limit', () => {
    let n = 0;
    for (let k = 0; k < 10000; k++) n = passoNeve(n, LINHA_NEVE + 20, -5, 1, 1);
    expect(n).toBeCloseTo(NEVE_MAX, 9);
    expect(passoNeve(0, LINHA_NEVE + 20, -5, 0, 10)).toBe(0); // sem neve caindo, nada junta
  });

  it('melts when it is warm, and never goes below zero', () => {
    let n = NEVE_MAX;
    for (let k = 0; k < 10000; k++) n = passoNeve(n, LINHA_NEVE + 20, 8, 0, 1);
    expect(n).toBe(0);
  });

  it('maps the weather to how much snow falls', () => {
    expect(precipitacaoDeNeve('neve')).toBe(1);
    expect(precipitacaoDeNeve('limpo')).toBe(0);
    expect(precipitacaoDeNeve('chuva')).toBe(0);
  });
});
