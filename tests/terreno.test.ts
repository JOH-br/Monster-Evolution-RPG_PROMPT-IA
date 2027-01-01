import { describe, expect, it } from 'vitest';
import { DEFAULT_WORLD, WorldField } from '../src/world/worldField';
import { buildChunkTerrain, volumeBaseDoBloco } from '../src/world/chunkTerrain';
import { aguaBloqueia, enchePoca, erosaoTermica, escoamento, PROFUNDIDADE_BLOQUEIO, volumeAposChuva } from '../src/world/terreno';

const world = new WorldField(DEFAULT_WORLD);

/** Grade n × n com um pico no centro e chão plano em volta. */
function picoNoCentro(n: number, alto: number): Float64Array {
  const h = new Float64Array(n * n);
  h[Math.floor(n / 2) * n + Math.floor(n / 2)] = alto;
  return h;
}

/** Maior queda entre dois vértices vizinhos do interior (altura por metro de distância). */
function maxInclinacao(h: Float64Array, n: number, step: number): number {
  let m = 0;
  for (let iz = 1; iz < n - 1; iz++) {
    for (let ix = 1; ix < n - 1; ix++) {
      const y = h[iz * n + ix];
      m = Math.max(m, Math.abs(y - h[iz * n + ix + 1]) / step, Math.abs(y - h[(iz + 1) * n + ix]) / step);
    }
  }
  return m;
}

describe('erosão térmica', () => {
  it('leaves the border fixed and conserves the height of the interior', () => {
    const n = 9;
    const step = 4;
    const h = picoNoCentro(n, 12);
    for (let k = 0; k < n; k++) h[k] = k * 0.3; // uma borda inclinada qualquer
    const out = erosaoTermica(h, n, step, 20);
    for (let k = 0; k < n; k++) {
      expect(out[k]).toBe(h[k]);
      expect(out[(n - 1) * n + k]).toBe(h[(n - 1) * n + k]);
      expect(out[k * n]).toBe(h[k * n]);
      expect(out[k * n + n - 1]).toBe(h[k * n + n - 1]);
    }
    let before = 0;
    let after = 0;
    for (let iz = 1; iz < n - 1; iz++) {
      for (let ix = 1; ix < n - 1; ix++) {
        before += h[iz * n + ix];
        after += out[iz * n + ix];
      }
    }
    expect(after).toBeCloseTo(before, 9);
  });

  it('softens a steep spike and does not make the slope steeper', () => {
    const n = 9;
    const step = 4;
    const h = picoNoCentro(n, 12);
    const out = erosaoTermica(h, n, step, 30);
    expect(out[4 * n + 4]).toBeLessThan(12);
    expect(maxInclinacao(out, n, step)).toBeLessThan(maxInclinacao(h, n, step));
    expect(out.every((v) => v >= -1e-9)).toBe(true);
  });

  it('does nothing on ground already under the talus', () => {
    const n = 9;
    const h = new Float64Array(n * n);
    for (let iz = 0; iz < n; iz++) for (let ix = 0; ix < n; ix++) h[iz * n + ix] = ix * 0.1;
    expect(Array.from(erosaoTermica(h, n, 4, 10))).toEqual(Array.from(h));
  });
});

describe('escoamento', () => {
  it('sends water to the lowest neighbour and stops in a hollow', () => {
    const n = 5;
    const h = new Float64Array(n * n).fill(5);
    h[2 * n + 2] = 3; // poço no centro
    h[2 * n + 3] = 4; // vizinho a leste, mais baixo que o resto
    expect(escoamento(h, n, 1, 2)).toBe(2 * n + 2);
    expect(escoamento(h, n, 2, 2)).toBe(-1);
  });
});

describe('poças', () => {
  const n = 17;
  const area = 16;
  const bacia = (): Float64Array => {
    const h = new Float64Array(n * n);
    for (let iz = 0; iz < n; iz++) {
      for (let ix = 0; ix < n; ix++) {
        const d = Math.hypot(ix - 8, iz - 8);
        h[iz * n + ix] = 2 + d * 0.5;
      }
    }
    return h;
  };

  it('holds no water without volume', () => {
    expect(enchePoca(bacia(), n, 0, area).preenchido).toBe(0);
    expect(enchePoca(bacia(), n, 0, area).agua.every((v) => v === 0)).toBe(true);
  });

  it('keeps every m³ of water it is given, in the lowest cells, with a flat surface', () => {
    const h = bacia();
    const poca = enchePoca(h, n, 120, area);
    expect(poca.transbordo).toBe(0);
    expect(poca.preenchido).toBeCloseTo(120, 3);
    let sum = 0;
    for (let i = 0; i < n * n; i++) {
      if (!poca.agua[i]) continue;
      expect(h[i]).toBeLessThan(poca.nivel);
      sum += (poca.nivel - h[i]) * area;
    }
    expect(sum).toBeCloseTo(120, 3);
  });

  it('never reaches the border, so no pool makes a step at the block edge', () => {
    const h = bacia();
    const poca = enchePoca(h, n, 1e6, area);
    for (let k = 0; k < n; k++) {
      expect(poca.agua[k]).toBe(0);
      expect(poca.agua[(n - 1) * n + k]).toBe(0);
      expect(poca.agua[k * n]).toBe(0);
      expect(poca.agua[k * n + n - 1]).toBe(0);
    }
    // Nível no máximo da borda mais baixa, e o resto do volume sai pelo transbordo.
    const borda: number[] = [];
    for (let k = 0; k < n; k++) borda.push(h[k], h[(n - 1) * n + k], h[k * n], h[k * n + n - 1]);
    expect(poca.nivel).toBeLessThanOrEqual(Math.min(...borda) + 1e-9);
    expect(poca.preenchido + poca.transbordo).toBeCloseTo(1e6, 3);
  });

  it('is deterministic', () => {
    expect(Array.from(enchePoca(bacia(), n, 80, area).agua)).toEqual(Array.from(enchePoca(bacia(), n, 80, area).agua));
  });
});

describe('chuva e evaporação', () => {
  it('adds the rain that falls and takes away only the evaporation', () => {
    // 2 mm/s sobre 100 m² por 5 s = 0,001 m³ × 100 × 5 = 1 m³ de chuva.
    expect(volumeAposChuva(0, 2, 5, 100, 0)).toBeCloseTo(1, 9);
    expect(volumeAposChuva(10, 0, 5, 100, 0)).toBe(10);
    expect(volumeAposChuva(10, 0, 10, 100, 0.1)).toBeCloseTo(10 * Math.exp(-1), 9);
  });

  it('never goes negative and ignores negative rain', () => {
    expect(volumeAposChuva(1, 0, 100, 10, 1)).toBeGreaterThanOrEqual(0);
    expect(volumeAposChuva(5, -3, 1, 10, 0)).toBe(5);
  });

  it('blocks the walk only in water deeper than the limit', () => {
    expect(aguaBloqueia(0)).toBe(false);
    expect(aguaBloqueia(PROFUNDIDADE_BLOQUEIO * 0.5)).toBe(false);
    expect(aguaBloqueia(PROFUNDIDADE_BLOQUEIO * 2)).toBe(true);
  });
});

describe('dinâmica do bloco (buildChunkTerrain com dinamica)', () => {
  it('is deterministic for the same seed and block', () => {
    const a = buildChunkTerrain(world, -4, 2, 16, true);
    const b = buildChunkTerrain(world, -4, 2, 16, true);
    expect(Array.from(a.positions)).toEqual(Array.from(b.positions));
    expect(Array.from(a.colors)).toEqual(Array.from(b.colors));
    expect(a.agua).toEqual(b.agua);
  });

  it('keeps the border equal to the field, so neighbouring blocks still meet', () => {
    const seg = 16;
    const n = seg + 1;
    const a = buildChunkTerrain(world, 0, 0, seg, true);
    const east = buildChunkTerrain(world, 1, 0, seg, true);
    for (let iz = 0; iz < n; iz++) {
      const ia = (iz * n + seg) * 3;
      const ib = (iz * n) * 3;
      expect(a.positions[ia + 1]).toBeCloseTo(east.positions[ib + 1], 6);
    }
  });

  it('moves the surface a little from the field, and never far', () => {
    const t = buildChunkTerrain(world, 3, -2, 16, true);
    const base = buildChunkTerrain(world, 3, -2, 16, false);
    let worst = 0;
    for (let i = 0; i < 17 * 17; i++) worst = Math.max(worst, Math.abs(t.positions[i * 3 + 1] - base.positions[i * 3 + 1]));
    expect(worst).toBeLessThan(1.2);
    expect(worst).toBeGreaterThan(0);
  });

  it('has water only inside the block, and only where the seed gives a pool', () => {
    for (let cz = -3; cz <= 3; cz++) {
      for (let cx = -3; cx <= 3; cx++) {
        const t = buildChunkTerrain(world, cx, cz, 16, true);
        expect(t.agua).toBeDefined();
        if (volumeBaseDoBloco(world.config.seed, cx, cz) === 0) {
          expect(t.agua!.every((v) => v === 0)).toBe(true);
        }
        const n = 17;
        for (let k = 0; k < n; k++) {
          expect(t.agua![k]).toBe(0);
          expect(t.agua![(n - 1) * n + k]).toBe(0);
        }
      }
    }
  });

  it('is off by default, so the field heights stay as the tests of the core expect', () => {
    const t = buildChunkTerrain(world, 0, 0, 16);
    expect(t.agua).toBeUndefined();
    // Vértice (ix 9, iz 5) do bloco (0, 0) fica em x = 36, z = 20.
    expect(t.positions[(5 * 17 + 9) * 3 + 1]).toBeCloseTo(world.heightAt(36, 20), 3);
  });
});
