import { describe, expect, it } from 'vitest';
import { lerp, smoothstep } from '../src/core/math';
import { mulberry32 } from '../src/core/rng';
import { BOARD, BOSS_ARENAS, TOTEM_IDS, TOTEMS, VILLAGES } from '../src/data/places';
import { hatch } from '../src/systems/monster';
import { biomaMigratorio, climaDoSetor, EVENTO_JANELA, recursoPronto, setorDe, type Setor } from '../src/systems/ecologia';
import { exploredFromSave, exploredShare, fogIndex, FOG_N, isExplored } from '../src/systems/quests';
import { createSession } from '../src/systems/session';
import { makeSave, parseSave } from '../src/systems/save';
import { BIOMES, type BiomeId } from '../src/world/biomes';
import { Noise2D } from '../src/world/noise';
import { biomeFromClimate, DEFAULT_WORLD, LEGACY_HALF, SPAWN_HEIGHT, WorldField } from '../src/world/worldField';

const world = new WorldField(DEFAULT_WORLD);

/** The v3 field (480 m), copied from the v3 code on purpose: the golden reference for the core. */
function v3Field(seed: number) {
  const relief = new Noise2D(seed);
  const detail = new Noise2D((seed ^ 0x9e3779b9) >>> 0);
  const climateNoise = new Noise2D(seed + 7919);
  const climate = (x: number, z: number) => (z / 240) * 1.15 + climateNoise.fbm(x * 0.005, z * 0.005, 3) * 0.35;
  const weights = (c: number) => {
    const gelido = 1 - smoothstep(-0.5, -0.2, c);
    const brasa = smoothstep(0.2, 0.5, c);
    return { gelido, brasa, verdejante: Math.max(0, 1 - gelido - brasa) };
  };
  const height = (x: number, z: number) => {
    const w = weights(climate(x, z));
    let h = relief.fbm(x * 0.0075, z * 0.0075, 5) * 18 + 3.5;
    if (w.gelido > 0) h += w.gelido * (Math.abs(detail.fbm(x * 0.02, z * 0.02, 3)) * 14 + 2);
    if (w.brasa > 0) {
      const warp = detail.noise(x * 0.03, z * 0.03);
      h += w.brasa * ((Math.sin(x * 0.07 + z * 0.02 + warp * 2.5) * 0.5 + 0.5) * 2.4 + 1.8);
    }
    const r = Math.hypot(x, z);
    h = lerp(SPAWN_HEIGHT, h, smoothstep(14, 46, r));
    const edge = Math.max(Math.abs(x), Math.abs(z)) / 240;
    h += smoothstep(0.8, 1, edge) * 46;
    return h;
  };
  const biome = (x: number, z: number): BiomeId => {
    const c = climate(x, z);
    return c < -0.35 ? 'gelido' : c > 0.35 ? 'brasa' : 'verdejante';
  };
  const temperature = (x: number, z: number) => {
    const w = weights(climate(x, z));
    const base = w.gelido * BIOMES.gelido.baseTempC + w.verdejante * BIOMES.verdejante.baseTempC + w.brasa * BIOMES.brasa.baseTempC;
    const altitude = Math.max(0, height(x, z) - 6) * 0.35;
    return base - altitude + detail.noise(x * 0.01 + 50, z * 0.01) * 2.5;
  };
  return { height, biome, temperature };
}

describe('mapa de 1024 m: centro da v3', () => {
  it('has the map size of the contract and the v3 core', () => {
    expect(DEFAULT_WORLD.size).toBe(1024);
    expect(LEGACY_HALF).toBe(240);
  });

  it('keeps height, biome and temperature of the 480 m core identical to v3', () => {
    const v3 = v3Field(DEFAULT_WORLD.seed);
    let n = 0;
    for (let z = -LEGACY_HALF; z <= LEGACY_HALF; z += 5) {
      for (let x = -LEGACY_HALF; x <= LEGACY_HALF; x += 5) {
        expect(world.heightAt(x, z)).toBeCloseTo(v3.height(x, z), 9);
        expect(world.biomeAt(x, z)).toBe(v3.biome(x, z));
        expect(world.temperatureAt(x, z)).toBeCloseTo(v3.temperature(x, z), 9);
        n++;
      }
    }
    expect(n).toBeGreaterThan(9000);
  });

  it('keeps the v3 border ridge inside the core and lets the land beyond it descend', () => {
    expect(world.heightAt(0, LEGACY_HALF - 2)).toBeGreaterThan(30);
    // Beyond the ridge the ground goes down again, so the new land can be walked to.
    expect(world.heightAt(0, LEGACY_HALF + 120)).toBeLessThan(world.heightAt(0, LEGACY_HALF - 2));
  });
});

describe('lugares dentro do mapa', () => {
  const margin = 20;
  const inside = (x: number, z: number) => Math.abs(x) <= world.limit - margin && Math.abs(z) <= world.limit - margin;

  it('keeps every village, totem, board and arena inside the map with a border margin', () => {
    for (const v of Object.values(VILLAGES)) expect(inside(v.x, v.z)).toBe(true);
    for (const t of Object.values(TOTEMS)) expect(inside(t.x, t.z)).toBe(true);
    expect(inside(BOARD.x, BOARD.z)).toBe(true);
    for (const a of Object.values(BOSS_ARENAS)) expect(inside(a.x, a.z)).toBe(true);
  });

  it('has the four new totems on dry land, beyond the v3 map', () => {
    const novos = ['cumeNorte', 'dunasLeste', 'ruinaSul', 'margemOeste'] as const;
    expect(TOTEM_IDS.length).toBe(10);
    for (const id of novos) {
      const t = TOTEMS[id];
      expect(Math.max(Math.abs(t.x), Math.abs(t.z))).toBeGreaterThan(LEGACY_HALF);
      expect(world.heightAt(t.x, t.z)).toBeGreaterThan(world.waterLevel + 0.5);
    }
    expect(new Set(TOTEM_IDS).size).toBe(TOTEM_IDS.length);
  });
});

describe('ecologia', () => {
  const seed = DEFAULT_WORLD.seed;
  const order: BiomeId[] = ['gelido', 'verdejante', 'brasa'];

  it('is deterministic for the same seed, sector and clock', () => {
    const s: Setor = { sx: 1, sz: -2 };
    for (let clock = 0; clock < 20000; clock += 997) {
      expect(climaDoSetor(seed, 'brasa', s, clock)).toBe(climaDoSetor(seed, 'brasa', s, clock));
      expect(biomaMigratorio(seed, 0.3, s, clock)).toBe(biomaMigratorio(seed, 0.3, s, clock));
    }
  });

  it('starts every sector clear, then gives regional events to some sectors and not others', () => {
    const sectors: Setor[] = [];
    for (let sz = -2; sz < 2; sz++) for (let sx = -2; sx < 2; sx++) sectors.push({ sx, sz });
    for (const s of sectors) expect(climaDoSetor(seed, 'gelido', s, 0)).toBe('limpo');
    let events = 0;
    let total = 0;
    for (let w = 1; w <= 40; w++) {
      for (const s of sectors) {
        total++;
        if (climaDoSetor(seed, 'verdejante', s, w * EVENTO_JANELA) === 'chuva') events++;
      }
    }
    expect(events).toBeGreaterThan(0);
    expect(events / total).toBeLessThan(0.5);
  });

  it('moves wild species only between neighbouring biomes, and only at the edges of the day', () => {
    const rng = mulberry32(3);
    const s: Setor = { sx: 0, sz: 1 };
    let shifted = 0;
    for (let i = 0; i < 300; i++) {
      const climate = rng() * 3 - 1.5;
      const home = biomeFromClimate(climate);
      // Clock 300 is 13:00 (1200 s a day, starting at 07:00): full daylight.
      expect(biomaMigratorio(seed, climate, s, 300)).toBe(home);
      for (const clock of [0, 300, 900, 1100]) {
        const m = biomaMigratorio(seed, climate, s, clock);
        expect(Math.abs(order.indexOf(m) - order.indexOf(home))).toBeLessThanOrEqual(1);
        if (m !== home) shifted++;
      }
    }
    expect(shifted).toBeGreaterThan(0);
  });

  it('brings a harvested resource back after its interval only', () => {
    expect(recursoPronto(undefined, 10, 90)).toBe(true);
    expect(recursoPronto(100, 150, 90)).toBe(false);
    expect(recursoPronto(100, 190, 90)).toBe(true);
  });

  it('maps sectors by 256 m, with negative coordinates floored', () => {
    expect(setorDe(0, 0)).toEqual({ sx: 0, sz: 0 });
    expect(setorDe(-1, 255)).toEqual({ sx: -1, sz: 0 });
    expect(setorDe(-257, 300)).toEqual({ sx: -2, sz: 1 });
  });
});

describe('save v3 e exploração', () => {
  it('opens a v3 save at the same place and keeps the explored land', () => {
    const s = createSession(hatch('rubro', 4, 'bipede'));
    s.harvested['arbusto-clareira'] = 42;
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 30, z: -12, facing: 1 }, 5)));
    // The v3 grid: 40 × 40 cells of 12 m from (-240, -240). Cell (20, 20) holds (6, 6).
    const bits = new Array<number>(400).fill(0);
    bits[(20 * 40 + 20) >> 2] |= 1 << ((20 * 40 + 20) & 3);
    raw.session.world.explored = bits.map((v) => v.toString(16)).join('');
    const parsed = parseSave(JSON.stringify(raw));
    expect(parsed).not.toBeNull();
    expect(parsed!.player).toEqual({ x: 30, z: -12, facing: 1 });
    expect(isExplored(parsed!.session.world, fogIndex(6, 6))).toBe(true);
    expect(isExplored(parsed!.session.world, fogIndex(-200, -200))).toBe(false);
    expect(exploredShare(parsed!.session.world)).toBeGreaterThan(0);
    expect(parsed!.session.harvested['arbusto-clareira']).toBe(42);
    expect(parsed!.session.world.explored.length).toBe(Math.ceil((FOG_N * FOG_N) / 4));
  });

  it('turns a bad or unknown explored string into an empty map', () => {
    expect(exploredFromSave('xyz')).toBe('0'.repeat(Math.ceil((FOG_N * FOG_N) / 4)));
  });
});
