import { describe, expect, it } from 'vitest';
import { acendeFogo, gradeFogo } from '../src/world/fogo';
import { BRASA, fontesDoFogo, LUZ_MIN_NOITE, luzEm, sombraDaCopa, TOCHA } from '../src/world/luz';
import { daylight } from '../src/systems/worldtime';

describe('luz por célula', () => {
  it('stays between 0 and 1 for any mix of day, shade and sources', () => {
    const fontes = [
      { x: 0, z: 0, ...TOCHA },
      { x: 3, z: 1, ...BRASA },
    ];
    for (const dia of [0, 0.5, 1]) {
      for (const sombra of [0, 0.5, 1]) {
        for (let z = -10; z <= 10; z += 2) {
          for (let x = -10; x <= 10; x += 2) {
            const l = luzEm({ luzDoDia: dia, sombra, fontes, x, z });
            expect(l).toBeGreaterThanOrEqual(0);
            expect(l).toBeLessThanOrEqual(1);
          }
        }
      }
    }
  });

  it('is bright at noon and dark at midnight, with a floor of night light', () => {
    const noon = luzEm({ luzDoDia: daylight(12), sombra: 0, fontes: [], x: 0, z: 0 });
    const midnight = luzEm({ luzDoDia: daylight(0), sombra: 0, fontes: [], x: 0, z: 0 });
    expect(noon).toBeCloseTo(1, 9);
    expect(midnight).toBeCloseTo(LUZ_MIN_NOITE, 9);
  });

  it('is darker under dense canopy in the day, and the canopy changes nothing at night', () => {
    const dia = luzEm({ luzDoDia: 1, sombra: 0, fontes: [], x: 0, z: 0 });
    const mata = luzEm({ luzDoDia: 1, sombra: 1, fontes: [], x: 0, z: 0 });
    expect(mata).toBeLessThan(dia);
    const noite0 = luzEm({ luzDoDia: 0, sombra: 0, fontes: [], x: 0, z: 0 });
    const noite1 = luzEm({ luzDoDia: 0, sombra: 1, fontes: [], x: 0, z: 0 });
    expect(noite1).toBe(noite0);
  });

  it('is lit by torches and fire close by, and falls to nothing past their range', () => {
    const fonte = { x: 0, z: 0, ...TOCHA };
    const perto = luzEm({ luzDoDia: 0, sombra: 0, fontes: [fonte], x: 1, z: 0 });
    const longe = luzEm({ luzDoDia: 0, sombra: 0, fontes: [fonte], x: TOCHA.raio + 1, z: 0 });
    expect(perto).toBeGreaterThan(LUZ_MIN_NOITE);
    expect(longe).toBeCloseTo(LUZ_MIN_NOITE, 9);
  });
});

describe('sombra da copa e fogo como fonte', () => {
  it('averages the canopy around a cell, inside the grid only', () => {
    const n = 9;
    const densidade = new Float32Array(n * n).fill(1);
    expect(sombraDaCopa(densidade, n, 4, 4)).toBeCloseTo(1, 9);
    expect(sombraDaCopa(densidade, n, 0, 0)).toBeCloseTo(1, 9); // canto: só as células dentro contam
    expect(sombraDaCopa(new Float32Array(n * n), n, 4, 4)).toBe(0);
  });

  it('lights the burning cells of a fire grid, and nothing else', () => {
    const n = 5;
    const g = acendeFogo(gradeFogo(n), 2, 3);
    const fontes = fontesDoFogo(g, 100, 200, 4);
    expect(fontes.length).toBe(1);
    expect(fontes[0].x).toBeCloseTo(100 + 2.5 * 4, 9);
    expect(fontes[0].z).toBeCloseTo(200 + 3.5 * 4, 9);
  });
});
