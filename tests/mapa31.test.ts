import { describe, expect, it } from 'vitest';
import { lerp, smoothstep } from '../src/core/math';
import { ARENAS_31, ENTRADAS_MASMORRA, lugaresFase31, MASMORRA_IDS, NINHOS, TOCA_ENTRADA } from '../src/data/lugares31';
import { BOSS_ARENAS, TOTEMS, VILLAGE_IDS, VILLAGES } from '../src/data/places';
import { ITEMS } from '../src/data/items';
import { diferencaDeRosto, selvagensDaRegiao, WILD31, WILD31_IDS } from '../src/data/wild31';
import { biomaMigratorioEm, VIZINHOS } from '../src/systems/ecologia';
import { entradaPerto, abrirCasa, abrirMasmorra, abrirToca, todasAsEntradas } from '../src/systems/entradas';
import {
  bandoAgora,
  chuvaDoDia,
  eventosAtivos,
  METEORO_DURACAO,
  METEORO_LONGE,
  ninhoAgora,
  NINHO_CICLO_DIAS,
  relogioDe,
  veiosDeMeteoro,
} from '../src/systems/eventosMundo';
import { criarMundo } from '../src/systems/mundo';
import { DAY_SECONDS } from '../src/systems/training';
import { atmosferaEm } from '../src/world/atmosfera';
import { BIOMES } from '../src/world/biomes';
import { alcancavel, casasDaAldeia, interiorDaCasa, INTERIOR_N } from '../src/world/casas';
import { chunkOf } from '../src/world/chunks';
import { buildChunkTerrain } from '../src/world/chunkTerrain';
import { Noise2D } from '../src/world/noise';
import { chunkProps, decorAt, DECOR_CELL } from '../src/world/props';
import { BIOMA_IDS, ILHAS_PANTANO } from '../src/world/regioes';
import { reservadoFase31 } from '../src/world/reservas';
import { chunkVeins } from '../src/world/veins';
import { DEFAULT_WORLD, LEGACY_HALF, SPAWN_HEIGHT, WorldField } from '../src/world/worldField';

const world = new WorldField(DEFAULT_WORLD);

/** O campo da v3, copiado de propósito (referência de ouro), só para a borda dos 240 m. */
function v3(seed: number) {
  const relief = new Noise2D(seed);
  const detail = new Noise2D((seed ^ 0x9e3779b9) >>> 0);
  const cn = new Noise2D(seed + 7919);
  const climate = (x: number, z: number) => (z / 240) * 1.15 + cn.fbm(x * 0.005, z * 0.005, 3) * 0.35;
  const weights = (c: number) => {
    const gelido = 1 - smoothstep(-0.5, -0.2, c);
    const brasa = smoothstep(0.2, 0.5, c);
    return { gelido, brasa, verdejante: Math.max(0, 1 - gelido - brasa) };
  };
  const height = (x: number, z: number) => {
    const w = weights(climate(x, z));
    let h = relief.fbm(x * 0.0075, z * 0.0075, 5) * 18 + 3.5;
    if (w.gelido > 0) h += w.gelido * (Math.abs(detail.fbm(x * 0.02, z * 0.02, 3)) * 14 + 2);
    if (w.brasa > 0) h += w.brasa * ((Math.sin(x * 0.07 + z * 0.02 + detail.noise(x * 0.03, z * 0.03) * 2.5) * 0.5 + 0.5) * 2.4 + 1.8);
    h = lerp(SPAWN_HEIGHT, h, smoothstep(14, 46, Math.hypot(x, z)));
    return h + smoothstep(0.8, 1, Math.max(Math.abs(x), Math.abs(z)) / 240) * 46;
  };
  const temperature = (x: number, z: number) => {
    const w = weights(climate(x, z));
    const base = w.gelido * BIOMES.gelido.baseTempC + w.verdejante * BIOMES.verdejante.baseTempC + w.brasa * BIOMES.brasa.baseTempC;
    return base - Math.max(0, height(x, z) - 6) * 0.35 + detail.noise(x * 0.01 + 50, z * 0.01) * 2.5;
  };
  const biome = (x: number, z: number) => {
    const c = climate(x, z);
    return c < -0.35 ? 'gelido' : c > 0.35 ? 'brasa' : 'verdejante';
  };
  return { height, temperature, biome };
}

describe('fase 31: o centro da v3 não muda', () => {
  it('matches v3 on a 1 m walk along the whole 480 m border and the new biome API agrees in the core', () => {
    const ref = v3(DEFAULT_WORLD.seed);
    for (let t = -LEGACY_HALF; t <= LEGACY_HALF; t += 1) {
      for (const [x, z] of [
        [t, -LEGACY_HALF],
        [t, LEGACY_HALF],
        [-LEGACY_HALF, t],
        [LEGACY_HALF, t],
      ]) {
        expect(world.heightAt(x, z)).toBeCloseTo(ref.height(x, z), 9);
        expect(world.temperatureAt(x, z)).toBeCloseTo(ref.temperature(x, z), 9);
        expect(world.biomaAt(x, z)).toBe(ref.biome(x, z));
        expect(world.regiaoAt(x, z)).toEqual({ pantano: 0, planalto: 0 });
      }
    }
  });

  it('keeps the atmosphere of the core as before (no region colour)', () => {
    for (let k = 0; k < 200; k++) {
      const x = ((k * 97) % 480) - 240;
      const z = ((k * 53) % 480) - 240;
      expect(atmosferaEm(world, x, z, 300).pesoCor).toBe(0);
    }
  });
});

describe('fase 31: biomas novos', () => {
  const area: Record<string, number> = {};
  let agua = 0;
  let pantano = 0;
  let ingreme = 0;
  let planalto = 0;
  for (let z = -500; z < 500; z += 4)
    for (let x = -500; x < 500; x += 4) {
      const b = world.biomaAt(x, z);
      area[b] = (area[b] ?? 0) + 16;
      if (b === 'pantano') {
        pantano++;
        if (world.heightAt(x, z) < world.waterLevel) agua++;
      }
      if (b === 'planalto') {
        planalto++;
        if (world.slopeAt(x, z) > 1.5) ingreme++;
      }
    }

  it('has the swamp and the plateau, each with at least 2 hectares, beyond the v3 map', () => {
    expect(area.pantano).toBeGreaterThan(20000);
    expect(area.planalto).toBeGreaterThan(20000);
    expect(BIOMA_IDS.length).toBe(5);
  });

  it('floods about a third of the swamp and keeps the plateau walkable', () => {
    expect(agua / pantano).toBeGreaterThan(0.2);
    expect(agua / pantano).toBeLessThan(0.4);
    expect(ingreme / planalto).toBeLessThan(0.02);
    let alto = 0;
    let n = 0;
    for (let z = -140; z <= 20; z += 8)
      for (let x = -460; x <= -360; x += 8) {
        if (world.biomaAt(x, z) !== 'planalto') continue;
        n++;
        if (world.heightAt(x, z) > 18) alto++;
      }
    expect(alto / n).toBeGreaterThan(0.9);
  });

  it('keeps dry islands in the swamp', () => {
    for (const i of ILHAS_PANTANO) expect(world.heightAt(i.x, i.z)).toBeGreaterThanOrEqual(1.5);
  });

  it('shows the old code the parent biome, and the new API the real one', () => {
    expect(world.biomaAt(420, -60)).toBe('pantano');
    expect(world.biomeAt(420, -60)).toBe('verdejante');
    expect(world.biomaAt(-400, -60)).toBe('planalto');
    expect(world.biomeAt(-400, -60)).toBe('verdejante');
    expect(world.temperatureAt(-400, -60)).toBeLessThan(world.temperatureAt(420, -60));
  });

  it('gives the swamp mist and the plateau strong wind', () => {
    const p = atmosferaEm(world, 420, -60, 300);
    const a = atmosferaEm(world, -400, -60, 300);
    const c = atmosferaEm(world, 0, 60, 300);
    expect(p.nevoa).toBeGreaterThan(0.5);
    expect(a.nevoa).toBeLessThan(0.1);
    expect(a.vento).toBeGreaterThan(c.vento);
    // A névoa do pântano sobe à noite.
    expect(atmosferaEm(world, 420, -60, 300, 1).nevoa).toBeGreaterThan(p.nevoa);
  });

  it('colours the terrain of the new biomes and keeps chunk borders seamless there', () => {
    for (const [x, z] of [
      [420, -60],
      [-400, -60],
    ]) {
      const c = chunkOf(x, z);
      const a = buildChunkTerrain(world, c.cx, c.cz, 16);
      const b = buildChunkTerrain(world, c.cx + 1, c.cz, 16);
      const n = 17;
      for (let k = 0; k < n; k++) {
        const ia = k * n + (n - 1);
        const ib = k * n;
        expect(a.positions[ia * 3 + 1]).toBeCloseTo(b.positions[ib * 3 + 1], 5);
      }
    }
  });

  it('grows the new props and decor in the new biomes', () => {
    const kinds = new Set<string>();
    for (let cz = -3; cz <= 0; cz++) for (let cx = 5; cx <= 7; cx++) for (const p of chunkProps(world, cx, cz)) kinds.add(p.kind);
    for (let cz = -3; cz <= 0; cz++) for (let cx = -8; cx <= -6; cx++) for (const p of chunkProps(world, cx, cz)) kinds.add(p.kind);
    expect(kinds.has('arvoreMorta')).toBe(true);
    expect(kinds.has('cogumelo')).toBe(true);
    expect(kinds.has('pilarVento')).toBe(true);
    const decor = new Set<string>();
    for (let k = 0; k < 400; k++) {
      const d1 = decorAt(world, Math.round(420 / DECOR_CELL) + (k % 20), Math.round(-60 / DECOR_CELL) + Math.floor(k / 20));
      const d2 = decorAt(world, Math.round(-400 / DECOR_CELL) + (k % 20), Math.round(-60 / DECOR_CELL) + Math.floor(k / 20));
      if (d1) decor.add(d1.kind);
      if (d2) decor.add(d2.kind);
    }
    expect(decor.has('junco')).toBe(true);
    expect(decor.has('capim')).toBe(true);
  });

  it('gives the new veins their own material', () => {
    const mats = new Set<string>();
    for (let cz = -4; cz <= 1; cz++) for (const cx of [5, 6, 7, -8, -7, -6]) for (const v of chunkVeins(world, cx, cz)) if (v.material) mats.add(v.material);
    expect(mats.has('musgoBrejo')).toBe(true);
    expect(mats.has('pedraVento')).toBe(true);
  });
});

describe('fase 31: lugares novos', () => {
  const margem = 20;
  const dentro = (x: number, z: number) => Math.abs(x) <= world.limit - margem && Math.abs(z) <= world.limit - margem;
  const todos = [
    ...lugaresFase31(),
    { id: 'brejo', tipo: 'totem', x: TOTEMS.brejo.x, z: TOTEMS.brejo.z, raio: 3.5 },
    { id: 'planaltoVento', tipo: 'totem', x: TOTEMS.planaltoVento.x, z: TOTEMS.planaltoVento.z, raio: 3.5 },
  ];

  it('keeps every new place inside the map with a border margin, on dry, gentle ground', () => {
    for (const l of todos) {
      expect(dentro(l.x, l.z), l.id).toBe(true);
      for (let a = 0; a < 8; a++) {
        const x = l.x + Math.cos((a / 8) * Math.PI * 2) * l.raio * 0.8;
        const z = l.z + Math.sin((a / 8) * Math.PI * 2) * l.raio * 0.8;
        expect(world.heightAt(x, z), l.id).toBeGreaterThan(world.waterLevel + 0.5);
      }
      expect(world.slopeAt(l.x, l.z), l.id).toBeLessThan(0.9);
    }
  });

  it('puts each place in its biome and keeps places apart', () => {
    for (const id of MASMORRA_IDS) expect(world.biomaAt(ENTRADAS_MASMORRA[id].x, ENTRADAS_MASMORRA[id].z)).toBe(ENTRADAS_MASMORRA[id].bioma);
    for (const n of NINHOS) expect(world.biomaAt(n.x, n.z), n.id).toBe(n.bioma);
    for (const a of Object.values(ARENAS_31)) if (a.onde === 'mundo') expect(world.biomaAt(a.x, a.z)).toBe(a.bioma);
    expect(world.biomaAt(TOTEMS.brejo.x, TOTEMS.brejo.z)).toBe('pantano');
    expect(world.biomaAt(TOTEMS.planaltoVento.x, TOTEMS.planaltoVento.z)).toBe('planalto');
    // Os totens da passada anterior continuam no bioma do nome.
    expect(world.biomaAt(TOTEMS.dunasLeste.x, TOTEMS.dunasLeste.z)).toBe('brasa');
    expect(world.biomaAt(TOTEMS.cumeNorte.x, TOTEMS.cumeNorte.z)).toBe('gelido');
    const antigos = [...Object.values(TOTEMS), ...Object.values(VILLAGES), ...Object.values(BOSS_ARENAS)];
    for (const l of lugaresFase31()) {
      for (const o of antigos) expect(Math.hypot(o.x - l.x, o.z - l.z), `${l.id}`).toBeGreaterThan(25);
      for (const o of lugaresFase31()) if (o.id !== l.id) expect(Math.hypot(o.x - l.x, o.z - l.z), `${l.id}~${o.id}`).toBeGreaterThan(25);
    }
  });

  it('keeps the world arenas flat enough for a boss fight', () => {
    for (const a of Object.values(ARENAS_31)) {
      if (a.onde !== 'mundo') continue;
      let lo = Infinity;
      let hi = -Infinity;
      for (let r = 0; r <= a.raio; r += 3)
        for (let k = 0; k < 16; k++) {
          const h = world.heightAt(a.x + Math.cos((k / 16) * Math.PI * 2) * r, a.z + Math.sin((k / 16) * Math.PI * 2) * r);
          lo = Math.min(lo, h);
          hi = Math.max(hi, h);
        }
      expect(lo).toBeGreaterThan(world.waterLevel);
      expect(hi - lo).toBeLessThan(6);
    }
  });

  it('keeps chunk props out of the reserved circles', () => {
    for (const l of lugaresFase31()) {
      if (Math.max(Math.abs(l.x), Math.abs(l.z)) < 200) continue;
      const c = chunkOf(l.x, l.z);
      for (let dz = -1; dz <= 1; dz++)
        for (let dx = -1; dx <= 1; dx++)
          for (const p of chunkProps(world, c.cx + dx, c.cz + dz)) expect(Math.hypot(p.x - l.x, p.z - l.z)).toBeGreaterThan(l.raio);
    }
    expect(reservadoFase31(TOCA_ENTRADA.x, TOCA_ENTRADA.z)).toBe(true);
    expect(reservadoFase31(0, 0)).toBe(false);
  });

  it('keeps the ring dense: from any dry point beyond the v3 map, a place is at most 30 s of running away', () => {
    const lugares = [...todos, ...Object.values(TOTEMS), ...Object.values(VILLAGES), ...Object.values(BOSS_ARENAS)];
    let pior = 0;
    for (let z = -world.limit + 30; z <= world.limit - 30; z += 16)
      for (let x = -world.limit + 30; x <= world.limit - 30; x += 16) {
        if (Math.max(Math.abs(x), Math.abs(z)) <= LEGACY_HALF + 40) continue;
        if (world.heightAt(x, z) < world.waterLevel) continue;
        pior = Math.max(pior, Math.min(...lugares.map((l) => Math.hypot(l.x - x, l.z - z))));
      }
    expect(pior).toBeLessThan(306); // 30 s a 10,2 m/s
  });

  it('offers the right door near each entrance, house and the den', () => {
    const e = ENTRADAS_MASMORRA.fornoAntigo;
    expect(entradaPerto(e.x + 1, e.z)).toEqual({ tipo: 'masmorra', id: 'fornoAntigo', x: e.x, z: e.z });
    expect(entradaPerto(TOCA_ENTRADA.x, TOCA_ENTRADA.z + 1)?.tipo).toBe('toca');
    const casa = casasDaAldeia(VILLAGES.vale)[2];
    expect(entradaPerto(casa.porta.x, casa.porta.z)).toEqual({ tipo: 'casa', id: casa.id, x: casa.porta.x, z: casa.porta.z });
    expect(entradaPerto(0, 0)).toBeNull();
    expect(todasAsEntradas().length).toBe(6 + 12 + 1);
  });

  it('opens each space with a ground the player can stand on', () => {
    const m = criarMundo();
    for (const id of MASMORRA_IDS) {
      let j: number | null = null;
      const a = abrirMasmorra(id, m, () => j);
      j = a.inicio;
      expect(a.chao.limit).toBeGreaterThan(10);
    }
    expect(abrirCasa('geada-1')?.interior.bioma).toBe('gelido');
    expect(abrirCasa('nada-9')).toBeNull();
    const t = abrirToca(m);
    expect(t.chao.heightAt(t.inicio.x, t.inicio.z)).toBe(0);
    const r = t.chao.resolve(t.inicio.x, t.inicio.z, 0.4);
    expect(Math.hypot(r.x - t.inicio.x, r.z - t.inicio.z)).toBeLessThan(0.01);
  });
});

describe('fase 31: interior das casas', () => {
  it('builds the same interior for the same house, with a bed, a heat source and reachable furniture', () => {
    for (const v of VILLAGE_IDS) {
      for (const casa of casasDaAldeia(VILLAGES[v])) {
        const a = interiorDaCasa(casa, VILLAGES[v].biome);
        expect(interiorDaCasa(casa, VILLAGES[v].biome).moveis).toEqual(a.moveis);
        expect(a.moveis.some((m) => m.tipo === 'cama')).toBe(true);
        expect(a.moveis.some((m) => m.tipo === { gelido: 'lareira', verdejante: 'fogao', brasa: 'jarro' }[VILLAGES[v].biome])).toBe(true);
        expect(a.moveis.filter((m) => m.solido).length).toBeGreaterThanOrEqual(4);
        expect(alcancavel(a.moveis)).toBe(true);
        expect(a.grade.solido(4, INTERIOR_N)).toBe(false);
      }
    }
    const [x, y] = casasDaAldeia(VILLAGES.vale);
    expect(interiorDaCasa(x, 'verdejante').moveis).not.toEqual(interiorDaCasa(y, 'verdejante').moveis);
  });

  it('places the house doors facing the village centre, like the 3D model', () => {
    for (const v of VILLAGE_IDS) {
      for (const c of casasDaAldeia(VILLAGES[v])) {
        const dc = Math.hypot(c.x - VILLAGES[v].x, c.z - VILLAGES[v].z);
        const dp = Math.hypot(c.porta.x - VILLAGES[v].x, c.porta.z - VILLAGES[v].z);
        expect(dp).toBeCloseTo(dc - 1.72, 5);
      }
    }
  });
});

describe('fase 31: ecologia com cinco biomas', () => {
  it('declares a symmetric neighbour table that matches the map', () => {
    for (const a of BIOMA_IDS) for (const b of VIZINHOS[a]) expect(VIZINHOS[b]).toContain(a);
    const toca = new Set<string>();
    const S = 4;
    for (let z = -world.limit; z < world.limit; z += S)
      for (let x = -world.limit; x < world.limit; x += S) {
        const a = world.biomaAt(x, z);
        for (const [dx, dz] of [
          [S, 0],
          [0, S],
        ]) {
          const b = world.biomaAt(x + dx, z + dz);
          if (a !== b) toca.add([a, b].sort().join('-'));
        }
      }
    const declarados = new Set<string>();
    for (const a of BIOMA_IDS) for (const b of VIZINHOS[a]) declarados.add([a, b].sort().join('-'));
    expect([...toca].sort()).toEqual([...declarados].sort());
  });

  it('is deterministic and migrates only to a neighbour biome, at night, near the edges', () => {
    let trocou = 0;
    for (let k = 0; k < 3000; k++) {
      const x = ((k * 7919) % (2 * world.limit)) - world.limit;
      const z = ((k * 104729) % (2 * world.limit)) - world.limit;
      const casa = world.biomaAt(x, z);
      expect(biomaMigratorioEm(world, x, z, 300)).toBe(biomaMigratorioEm(world, x, z, 300));
      for (const clock of [300, 900, 1100]) {
        const m = biomaMigratorioEm(world, x, z, clock);
        if (m !== casa) {
          trocou++;
          expect(VIZINHOS[casa]).toContain(m);
        }
      }
    }
    expect(trocou).toBeGreaterThan(0);
  });
});

describe('fase 31: eventos do mundo', () => {
  it('drops meteor showers on about one day in four, deterministically, on dry land away from villages', () => {
    let dias = 0;
    for (let d = 0; d < 200; d++) {
      const c = chuvaDoDia(world, d);
      expect(JSON.stringify(chuvaDoDia(world, d))).toBe(JSON.stringify(c));
      if (!c) continue;
      dias++;
      expect(c.meteoros.length).toBeGreaterThanOrEqual(3);
      expect(c.meteoros.length).toBeLessThanOrEqual(5);
      for (const m of c.meteoros) {
        expect(Math.abs(m.x)).toBeLessThanOrEqual(world.limit - 20);
        expect(Math.abs(m.z)).toBeLessThanOrEqual(world.limit - 20);
        expect(world.heightAt(m.x, m.z)).toBeGreaterThan(world.waterLevel + 0.7);
        for (const v of Object.values(VILLAGES)) expect(Math.hypot(v.x - m.x, v.z - m.z)).toBeGreaterThanOrEqual(METEORO_LONGE);
        expect(m.cai).toBeGreaterThanOrEqual(c.inicio);
        expect(m.cai).toBeLessThanOrEqual(c.fim);
      }
    }
    expect(chuvaDoDia(world, 0)).toBeNull();
    expect(dias).toBeGreaterThan(30);
    expect(dias).toBeLessThan(70);
  });

  it('leaves a rare ore vein that lasts two days after it falls', () => {
    let d = 1;
    while (!chuvaDoDia(world, d)) d++;
    const m = chuvaDoDia(world, d)!.meteoros[0];
    expect(veiosDeMeteoro(world, m.cai - 1).some((v) => v.id === m.id)).toBe(false);
    const v = veiosDeMeteoro(world, m.cai + 1).find((x) => x.id === m.id)!;
    expect(v.material).toBe('minerioEstelar');
    expect(ITEMS.minerioEstelar).toBeDefined();
    expect(veiosDeMeteoro(world, m.cai + METEORO_DURACAO - 1).some((x) => x.id === m.id)).toBe(true);
    expect(veiosDeMeteoro(world, m.cai + METEORO_DURACAO + 1).some((x) => x.id === m.id)).toBe(false);
    expect(m.id.length).toBeLessThan(40);
  });

  it('moves a herd from a biome to a neighbour along the day, every three days', () => {
    let vistos = 0;
    for (let d = 0; d < 60; d++) {
      const manha = bandoAgora(world, relogioDe(d, 7.5));
      const tarde = bandoAgora(world, relogioDe(d, 19));
      const noite = bandoAgora(world, relogioDe(d, 23));
      expect(noite).toBeNull();
      if (d % 3 !== 0 || d === 0) {
        expect(manha).toBeNull();
        continue;
      }
      vistos++;
      expect(manha).not.toBeNull();
      expect(VIZINHOS[manha!.origem]).toContain(manha!.destino);
      expect(tarde!.progresso).toBeGreaterThan(manha!.progresso);
      expect(manha!.quantos).toBeGreaterThanOrEqual(4);
      expect(manha!.quantos).toBeLessThanOrEqual(6);
    }
    expect(vistos).toBeGreaterThan(15);
  });

  it('keeps a nest with eggs 3 days in 5, guarded only while it has eggs, and the egg taken once per cycle', () => {
    for (const n of NINHOS) {
      let ativos = 0;
      for (let d = 0; d < NINHO_CICLO_DIAS * 4; d++) {
        const a = ninhoAgora(world, n, d * DAY_SECONDS + 10);
        if (a.ativo) {
          ativos++;
          expect(a.guardiao).not.toBeNull();
        } else expect(a.guardiao).toBeNull();
      }
      expect(ativos).toBe(12);
    }
    const clock = 10;
    const ev = eventosAtivos(world, clock);
    const um = ev.ninhos[0];
    expect(um).toBeDefined();
    const depois = eventosAtivos(world, clock, { [um.chaveOvo]: clock });
    expect(depois.ninhos.some((n) => n.ninho.id === um.ninho.id)).toBe(false);
  });
});

describe('fase 31: selvagens novos', () => {
  it('has two species per new biome, each with its own face', () => {
    expect(selvagensDaRegiao('pantano').length).toBe(2);
    expect(selvagensDaRegiao('planalto').length).toBe(2);
    for (const a of WILD31_IDS)
      for (const b of WILD31_IDS) if (a < b) expect(diferencaDeRosto(WILD31[a].rosto, WILD31[b].rosto), `${a}~${b}`).toBeGreaterThanOrEqual(5);
  });

  it('drops only items that exist and has sane numbers', () => {
    for (const id of WILD31_IDS) {
      const w = WILD31[id];
      for (const d of w.drops) expect(ITEMS[d.id]).toBeDefined();
      expect(w.hp).toBeGreaterThan(20);
      expect(w.brilhos[1]).toBeGreaterThan(w.brilhos[0]);
      if (w.temperament === 'passivo') expect(w.aggroRadius).toBe(0);
    }
  });
});
