/**
 * Equilíbrio (fase 32): 1000 combates com semente fixa, do monstro contra o selvagem do bioma, e 1000 contra
 * cada guardião. As lutas rodam com as regras puras de verdade (acerto, elemento, resistências, estados, a IA
 * do selvagem e do chefe, marcas no chão, poças, adaptação e fúria), passo a passo de 0,1 s. Sem equipamento
 * e sem itens; o jogador só se mexe para sair de uma marca. É uma medida do número base, não da partida inteira.
 */
import { describe, expect, it } from 'vitest';
import { mulberry32, type Rng } from '../src/core/rng';
import { BOSSES, BOSS_IDS, CREATURES, rematchHp, type BossId } from '../src/data/bosses';
import { ELEMENT_IDS, type ElementId } from '../src/data/elements';
import { SPECIES } from '../src/data/species';
import { INVESTIDA, SPELLS, type SpellDef } from '../src/data/spells';
import { wildOfBiome } from '../src/data/wild';
import type { BiomeId } from '../src/world/biomes';
import {
  critChance,
  ENERGY_REGEN,
  elementMultiplier,
  maxEnergyFor,
  meleePower,
  mitigate,
  rollHit,
  spellPower,
  STRONG,
  topElements,
  wildLevelAt,
} from '../src/systems/combat';
import { bossLevel, bossSkillMult, insideTelegraph, noteBossSkill, PLAYER_RADIUS, setupBoss, startFight, stepBoss, type BossFight } from '../src/systems/boss';
import { hatch, speciesOf, type MonsterState } from '../src/systems/monster';
import { addXp, xpToNext } from '../src/systems/progression';
import { monsterResists, resistMult, wildResists } from '../src/systems/resistance';
import { elementCombo } from '../src/systems/status';
import { passoDe } from '../src/data/combate2';
import { duracao } from '../src/systems/combate2';
import { novoRegistro, reacaoOuCombo } from '../src/systems/reacoes';
import { createWild, damageWild, stepWild, type WildContext, type WildGround, type WildState } from '../src/systems/wild';

/** Distance from the clearing to the middle of each biome (the wild level follows it: wildLevelAt). */
const BIOME_DIST: Record<BiomeId, number> = { verdejante: 54, brasa: 100, gelido: 125 };

const DT = 0.1;
const MELEE_CD = INVESTIDA.cooldown;
const LIMIT_S = 120;

const flatGround: WildGround = {
  heightAt: () => 5,
  waterLevel: 0,
  limit: 1e4,
  resolve: (x, z) => ({ x, z }),
};

/** One fight: the monster (at the wild's level) against one wild of the biome. Returns true if the monster wins. */
function fight(seed: number, biome: BiomeId, forceLevel = 0): boolean {
  const rng: Rng = mulberry32(seed);
  const level = forceLevel || wildLevelAt(BIOME_DIST[biome], rng);
  const m: MonsterState = hatch('rubro', seed, 'bipede');
  while (m.level < level) addXp(m, xpToNext(m.level));
  m.hp = m.maxHp;
  const species = wildOfBiome(biome).id;
  const w: WildState = createWild(1, species, level, 0, 3, rng);
  const wildEl = CREATURES[species].element;
  const spell = SPELLS[topElements(m.affinity, 1)[0]];
  const stats = m.stats;
  const myResist = resistMult(monsterResists(m)[wildEl]);
  const wResist = wildResists(species);
  const ctx: WildContext = { px: 0, pz: 0, playerTargetable: true, safeX: 1e4, safeZ: 1e4, dt: DT, rng };
  let energy = maxEnergyFor(stats);
  let spellCd = 0;
  let meleeCd = 0;
  let hp = m.maxHp;
  const steps = Math.round(LIMIT_S / DT);
  for (let i = 0; i < steps; i++) {
    energy = Math.min(maxEnergyFor(stats), energy + ENERGY_REGEN * DT);
    spellCd = Math.max(0, spellCd - DT);
    meleeCd = Math.max(0, meleeCd - DT);
    if (spellCd <= 0 && energy >= spell.cost) {
      energy -= spell.cost;
      spellCd = spell.cooldown;
      let mult = elementMultiplier(spell.element, CREATURES[species].element) * resistMult(wResist[spell.element!]);
      const combo = elementCombo(w, spell.element);
      if (combo) mult *= combo.mult;
      const hit = rollHit(spellPower(stats, level) * spell.power, w.defense, mult, critChance(stats), rng);
      damageWild(w, hit.amount, { effect: spell.effect, power: spell.power * 20 });
    } else if (meleeCd <= 0) {
      meleeCd = MELEE_CD;
      const hit = rollHit(meleePower(stats, level), w.defense, 1, critChance(stats), rng);
      damageWild(w, hit.amount, {});
    }
    const step = stepWild(w, ctx, flatGround);
    if (step.bite !== undefined) {
      const bite = rollHit(step.bite, stats.defesa, elementMultiplier(wildEl, SPECIES[m.speciesId].element) * myResist, 0.05, rng);
      hp -= bite.amount;
    }
    if (step.died || w.mode === 'morto') return true;
    if (hp <= 0) return false;
  }
  return false;
}

// ---------- Boss fights: o jogador contra o guardião, com as regras de luta de verdade ----------

/**
 * Jogador atento: sai da marca antes do golpe cair em 70% dos casos. A reação é uma premissa da medição,
 * não do build; por isso a faixa de vitória depende dela (ver docs/QA.md, seção de chefes).
 */
const DODGE = 0.7;
/** Numa poça de chefe (gelo, lava, sombra) o jogador sai em 20% dos passos de 0,1 s. */
const HAZARD_REACT = 0.2;
/** Luta sem fim: passado este tempo, conta como derrota do monstro. */
const BOSS_LIMIT_S = 240;
const PLAYER_START = 6;

/** O elemento que vence o do chefe, pela tabela de systems/combat. */
const counterOf = (el: ElementId): ElementId => ELEMENT_IDS.find((e) => elementMultiplier(e, el) === STRONG) as ElementId;

export interface BossBuild {
  /** Nível do monstro: o recomendado do chefe, ou menos. */
  level: number;
  /** Preparado: o elemento que vence o do chefe é a afinidade maior do monstro (treinada usando-o). */
  preparado: boolean;
  /** 'rodizio': troca de habilidade quando pode. 'spam': repete a primeira habilidade escolhida. */
  policy: 'rodizio' | 'spam';
  /**
   * Fase 32 (integração): o corpo a corpo é a corrente de golpes leves (Patada, Patada dupla, Rodopio) no lugar
   * da Investida, e as ativas disparam reações por marca elemental (a primeira marca, a segunda reage).
   */
  combate2?: boolean;
}

interface Option {
  key: string;
  /** Dano esperado por segundo desta habilidade agora (o jogador vê a resistência atual do chefe). */
  dps: number;
  spell: SpellDef | null;
}

/**
 * Uma luta contra o chefe, do primeiro passo ao fim. Uma vida só para o monstro: o ponto de controle (que o jogo
 * dá depois de um desmaio) não conta. Devolve true se o monstro vence.
 */
export function bossFight(boss: BossId, build: BossBuild, seed: number): boolean {
  const rng = mulberry32(seed);
  const creature = CREATURES[boss];
  const arena = BOSSES[boss].arena;
  const m: MonsterState = hatch('rubro', seed, 'bipede');
  while (m.level < build.level) addXp(m, xpToNext(m.level));
  if (build.preparado) m.affinity[counterOf(creature.element)] = 60;
  m.hp = m.maxHp;
  const w = setupBoss(createWild(1, boss, bossLevel(boss, 0), 0, 0, rng), boss, 0, rematchHp(0));
  const f = startFight(boss, w.id, 0, 0, 0);
  const stats = m.stats;
  const level = m.level;
  const bossResist = wildResists(boss);
  const myResist = monsterResists(m);
  const playerEl = speciesOf(m).element;
  const spells = topElements(m.affinity, 2).map((e) => SPELLS[e]);
  const meleeReach = INVESTIDA.range + creature.size * 0.5;
  const dodged = new Set<number>();
  const cd: Record<string, number> = {};
  let meleeCd = 0;
  let energy = maxEnergyFor(stats);
  let hp = m.maxHp;
  let p = { x: PLAYER_START, z: 0 };
  // Combate 2.0: a corrente leve e o registro de marcas (relógio em ms).
  const corrente = ['L', 'LL', 'LLL'].map((c) => passoDe(c)!);
  let elo = 0;
  const marcas = novoRegistro();
  let relogio = 0;
  const golpeDoCombo = () => (build.combate2 ? corrente[elo] : null);
  let last: string | null = null;
  let fixed: string | null = null;
  /** Um golpe no monstro: defesa, depois o elemento do chefe contra a resistência do monstro. False quando desmaia. */
  const takeHit = (raw: number): boolean => {
    const mult = elementMultiplier(creature.element, playerEl) * resistMult(myResist[creature.element]);
    hp -= rollHit(raw, stats.defesa, mult, 0.05, rng).amount;
    return hp > 0;
  };

  const steps = Math.round(BOSS_LIMIT_S / DT);
  for (let i = 0; i < steps; i++) {
    relogio += DT * 1000;
    energy = Math.min(maxEnergyFor(stats), energy + ENERGY_REGEN * DT);
    meleeCd = Math.max(0, meleeCd - DT);
    for (const k of Object.keys(cd)) cd[k] = Math.max(0, cd[k] - DT);

    // 1. O jogador age. 'rodizio' pega a melhor habilidade pronta que não seja a última; 'spam' mantém a primeira.
    const d = Math.hypot(p.x - w.x, p.z - w.z);
    const options: Option[] = [];
    if (meleeCd <= 0 && d <= meleeReach) {
      const pc = golpeDoCombo();
      const dmg = mitigate(meleePower(stats, level) * (pc ? pc.dano : 1), w.defense) * bossSkillMult(f, 'investida');
      options.push({ key: 'investida', dps: dmg / (pc ? duracao(pc) / 1000 : INVESTIDA.cooldown), spell: null });
    }
    for (const sp of spells) {
      const reach = sp.kind === 'area' || sp.kind === 'cura' ? sp.radius : sp.range;
      if ((cd[sp.id] ?? 0) > 0 || energy < sp.cost || d > reach + creature.size * 0.5) continue;
      const mult = elementMultiplier(sp.element, creature.element) * resistMult(bossResist[sp.element as ElementId]) * bossSkillMult(f, sp.id);
      const dmg = mitigate(spellPower(stats, level) * sp.power, w.defense) * mult;
      options.push({ key: sp.id, dps: dmg / Math.max(0.5, sp.cooldown), spell: sp });
    }
    if (fixed === null && options.length) fixed = options.reduce((a, b) => (b.dps > a.dps ? b : a)).key;
    let pick: Option | undefined;
    if (build.policy === 'spam') pick = options.find((o) => o.key === fixed);
    else {
      const other = options.filter((o) => o.key !== last);
      const pool = other.length ? other : options;
      pick = pool.length ? pool.reduce((a, b) => (b.dps > a.dps ? b : a)) : undefined;
    }
    if (pick) {
      if (pick.spell) {
        const sp = pick.spell;
        energy -= sp.cost;
        cd[sp.id] = sp.cooldown;
        noteBossSkill(f, sp.id);
        let mult = elementMultiplier(sp.element, creature.element) * resistMult(bossResist[sp.element as ElementId]) * bossSkillMult(f, sp.id);
        if (build.combate2) {
          const rc = reacaoOuCombo(marcas, w, sp.element ?? null, relogio);
          if (rc.reacao) mult *= rc.reacao.mult;
          else if (rc.combo) mult *= rc.combo.mult;
        } else {
          const combo = elementCombo(w, sp.element);
          if (combo) mult *= combo.mult;
        }
        const hit = rollHit(spellPower(stats, level) * sp.power, w.defense, mult, critChance(stats), rng);
        damageWild(w, hit.amount, { effect: sp.effect, power: sp.power * 20 });
        if (sp.kind === 'dreno') hp = Math.min(m.maxHp, hp + hit.amount * (sp.heal ?? 0));
        if (sp.kind === 'cura') hp = Math.min(m.maxHp, hp + m.maxHp * (sp.heal ?? 0));
      } else {
        const pc = golpeDoCombo();
        meleeCd = pc ? duracao(pc) / 1000 : INVESTIDA.cooldown;
        noteBossSkill(f, 'investida');
        const hit = rollHit(meleePower(stats, level) * (pc ? pc.dano : 1), w.defense, bossSkillMult(f, 'investida'), critChance(stats), rng);
        damageWild(w, hit.amount, {});
        if (pc) elo = (elo + 1) % corrente.length;
      }
      last = pick.key;
    }
    if (w.mode === 'morto') return true;

    // 2. O jogador sai das marcas que decidiu esquivar, e às vezes de uma poça.
    const inMark = f.telegraphs.some((t) => dodged.has(t.id) && insideTelegraph(t, p.x, p.z));
    const inPuddle = f.hazards.some((h) => Math.hypot(p.x - h.x, p.z - h.z) < h.r + PLAYER_RADIUS) && rng() < HAZARD_REACT;
    if (inMark || inPuddle) p = escape(p, f, w, arena);

    // 3. O chefe: especiais, poças e fases; depois a IA própria (perseguir e morder), salvo se estiver preso.
    const st = stepBoss(f, w, { px: p.x, pz: p.z, dt: DT, rng, targetable: true });
    for (const t of st.started) if (rng() < DODGE) dodged.add(t.id);
    for (const h of st.hits) if (!takeHit(h.raw)) return false;
    if (!st.rooted) {
      const r = stepWild(w, { px: p.x, pz: p.z, playerTargetable: true, safeX: 1e4, safeZ: 1e4, dt: DT, rng }, flatGround);
      if (r.died) return true;
      if (r.bite !== undefined && !takeHit(r.bite)) return false;
    }
  }
  return false;
}

/** O ponto mais próximo, primeiro para longe do chefe, fora de qualquer marca ou poça e dentro da arena. */
function escape(p: { x: number; z: number }, f: BossFight, w: WildState, arena: number): { x: number; z: number } {
  const bad = (x: number, z: number) =>
    f.telegraphs.some((t) => insideTelegraph(t, x, z)) || f.hazards.some((h) => Math.hypot(x - h.x, z - h.z) < h.r + PLAYER_RADIUS);
  const away = Math.atan2(p.z - w.z, p.x - w.x);
  for (let r = 0.5; r <= 12; r += 0.5)
    for (const k of [0, 1, -1, 2, -2, 3, -3, 4, -4, 5, -5, 6, -6, 7, -7, 8]) {
      const a = away + (k * Math.PI) / 8;
      const x = p.x + Math.cos(a) * r;
      const z = p.z + Math.sin(a) * r;
      if (Math.hypot(x - f.cx, z - f.cz) <= arena && !bad(x, z)) return { x, z };
    }
  return p;
}

function bossWinRate(boss: BossId, build: BossBuild, fights = 1000, seedBase = 20330101): number {
  let wins = 0;
  for (let i = 0; i < fights; i++) if (bossFight(boss, build, seedBase + i * 7919)) wins++;
  return wins / fights;
}

function winRate(biome: BiomeId, fights = 1000, seedBase = 20270101, level = 0): number {
  let wins = 0;
  for (let i = 0; i < fights; i++) if (fight(seedBase + i * 7919, biome, level)) wins++;
  return wins / fights;
}

describe('balance: 1000 fights per biome, fixed seed (phase 32 acceptance)', () => {
  it('a fixed seed gives the same fights every time (the simulation is a measurement)', () => {
    const a = Array.from({ length: 50 }, (_, i) => fight(20270101 + i * 7919, 'brasa'));
    const b = Array.from({ length: 50 }, (_, i) => fight(20270101 + i * 7919, 'brasa'));
    expect(a).toEqual(b);
  });

  // Fase 32: cumprido com a dureza dos selvagens (WILD_TUNING e WILD_GROWTH em src/data/wild.ts).
  it('the monster wins between 40% and 70% of the fights against the biome wild', () => {
    const rates = Object.fromEntries((Object.keys(BIOME_DIST) as BiomeId[]).map((b) => [b, winRate(b)]));
    if (process.env.MER_MEDIR) console.log(JSON.stringify(rates));
    for (const [biome, rate] of Object.entries(rates)) {
      expect(rate, biome).toBeGreaterThanOrEqual(0.4);
      expect(rate, biome).toBeLessThanOrEqual(0.7);
    }
  });

  // Fase 32 (meu critério): a dureza vale longe do centro do bioma também. Monstro e selvagem no mesmo nível,
  // do 1 ao 20, 500 lutas por ponto: a troca de golpes fica entre 40% e 70% em todos.
  it('same level from 1 to 20: every species stays between 40% and 70%', () => {
    const rates: string[] = [];
    for (const biome of Object.keys(BIOME_DIST) as BiomeId[])
      for (const level of [1, 3, 5, 8, 12, 16, 20]) {
        const rate = winRate(biome, 500, 20270301, level);
        rates.push(`${biome}:${level}=${rate}`);
        expect(rate, `${biome} nível ${level}`).toBeGreaterThanOrEqual(0.4);
        expect(rate, `${biome} nível ${level}`).toBeLessThanOrEqual(0.7);
      }
    if (process.env.MER_MEDIR) console.log(rates.join(' '));
  }, 60_000);
});

describe('balance: boss fights, 1000 fights per guardian, fixed seed', () => {
  it('a fixed seed gives the same boss fights every time', () => {
    const build = { level: BOSSES.guardiaoVale.level, preparado: true, policy: 'rodizio' as const };
    const a = Array.from({ length: 50 }, (_, i) => bossFight('guardiaoVale', build, 20330101 + i * 7919));
    const b = Array.from({ length: 50 }, (_, i) => bossFight('guardiaoVale', build, 20330101 + i * 7919));
    expect(a).toEqual(b);
  });

  it('a prepared build (recommended level, counter element) wins between 55% and 75% of the 1000 fights against each guardian', () => {
    for (const id of BOSS_IDS) {
      const rate = bossWinRate(id, { level: BOSSES[id].level, preparado: true, policy: 'rodizio' });
      expect(rate, id).toBeGreaterThanOrEqual(0.55);
      expect(rate, id).toBeLessThanOrEqual(0.75);
    }
  }, 120_000);

  it('an unprepared build (3 levels under, no counter element) wins 45% or less of the 1000 fights: it loses most', () => {
    for (const id of BOSS_IDS) {
      const rate = bossWinRate(id, { level: BOSSES[id].level - 3, preparado: false, policy: 'rodizio' });
      expect(rate, id).toBeLessThanOrEqual(0.45);
    }
  }, 120_000);

  it('a spamming build (the same skill again and again, at the recommended level) wins 10% or less of the 1000 fights', () => {
    for (const id of BOSS_IDS) {
      const rate = bossWinRate(id, { level: BOSSES[id].level, preparado: true, policy: 'spam' });
      expect(rate, id).toBeLessThanOrEqual(0.1);
    }
  }, 120_000);
});

// Fase 32 (integração): os guardiões antigos foram medidos com a Investida. Com a corrente leve no lugar dela e as
// reações por marca ligadas, a mesma medida tem de continuar na faixa (a pendência do relatório da fase 32).
describe('balance: guardians again with the Combat 2.0 light chain and elemental reactions', () => {
  it('prepared build with combos and reactions: 55% to 75% against each guardian', () => {
    const rates: string[] = [];
    for (const id of BOSS_IDS) {
      const rate = bossWinRate(id, { level: BOSSES[id].level, preparado: true, policy: 'rodizio', combate2: true });
      rates.push(`${id}=${rate}`);
      expect(rate, id).toBeGreaterThanOrEqual(0.55);
      expect(rate, id).toBeLessThanOrEqual(0.75);
    }
    if (process.env.MER_MEDIR) console.log('combate2', rates.join(' '));
  }, 180_000);

  it('unprepared (3 levels under) still loses most, and spamming one skill still fails, with combos and reactions', () => {
    const rates: string[] = [];
    for (const id of BOSS_IDS) {
      const fraco = bossWinRate(id, { level: BOSSES[id].level - 3, preparado: false, policy: 'rodizio', combate2: true });
      const spam = bossWinRate(id, { level: BOSSES[id].level, preparado: true, policy: 'spam', combate2: true });
      rates.push(`${id}: fraco=${fraco} spam=${spam}`);
      expect(fraco, id).toBeLessThanOrEqual(0.45);
      expect(spam, id).toBeLessThanOrEqual(0.1);
    }
    if (process.env.MER_MEDIR) console.log('combate2', rates.join(' | '));
  }, 240_000);
});

// Fase 32 (integração): o começo do jogo. O monstro novo (nível 1, sem nada) contra o primeiro Rasteiro (nível 1),
// com a corrente leve e a ativa mais forte, como no jogo. `defende` é a fração das mordidas aparadas ou esquivadas.
function primeiraLuta(seed: number, defende: number): { venceu: boolean; segundos: number } {
  const rng = mulberry32(seed);
  const m = hatch('rubro', seed, 'bipede');
  const w = createWild(1, 'rasteiro', 1, 0, 3, rng);
  const spell = SPELLS[topElements(m.affinity, 1)[0]];
  const stats = m.stats;
  const wildEl = CREATURES.rasteiro.element;
  const myResist = resistMult(monsterResists(m)[wildEl]);
  const wResist = wildResists('rasteiro');
  const ctx: WildContext = { px: 0, pz: 0, playerTargetable: true, safeX: 1e4, safeZ: 1e4, dt: DT, rng };
  const corrente = ['L', 'LL', 'LLL'].map((c) => passoDe(c)!);
  let elo = 0;
  let energy = maxEnergyFor(stats);
  let spellCd = 0;
  let meleeCd = 0;
  let hp = m.maxHp;
  for (let i = 0; i < LIMIT_S / DT; i++) {
    energy = Math.min(maxEnergyFor(stats), energy + ENERGY_REGEN * DT);
    spellCd = Math.max(0, spellCd - DT);
    meleeCd = Math.max(0, meleeCd - DT);
    if (spellCd <= 0 && energy >= spell.cost) {
      energy -= spell.cost;
      spellCd = spell.cooldown;
      const mult = elementMultiplier(spell.element, wildEl) * resistMult(wResist[spell.element!]);
      damageWild(w, rollHit(spellPower(stats, 1) * spell.power, w.defense, mult, critChance(stats), rng).amount, {
        effect: spell.effect,
        power: spell.power * 20,
      });
    } else if (meleeCd <= 0) {
      const pc = corrente[elo];
      elo = (elo + 1) % corrente.length;
      meleeCd = duracao(pc) / 1000;
      damageWild(w, rollHit(meleePower(stats, 1) * pc.dano, w.defense, 1, critChance(stats), rng).amount, {});
    }
    const st = stepWild(w, ctx, flatGround);
    if (st.bite !== undefined && rng() >= defende)
      hp -= rollHit(st.bite, stats.defesa, elementMultiplier(wildEl, SPECIES[m.speciesId].element) * myResist, 0.05, rng).amount;
    if (w.mode === 'morto') return { venceu: true, segundos: i * DT };
    if (hp <= 0) return { venceu: false, segundos: i * DT };
  }
  return { venceu: false, segundos: LIMIT_S };
}

describe('balance: the first fight of a new player (level 1 against the first Rasteiro)', () => {
  const medir = (defende: number) => {
    const rs = Array.from({ length: 1000 }, (_, i) => primeiraLuta(20270401 + i * 7919, defende));
    const tempos = rs
      .filter((r) => r.venceu)
      .map((r) => r.segundos)
      .sort((a, b) => a - b);
    return { taxa: rs.filter((r) => r.venceu).length / rs.length, mediana: tempos[tempos.length >> 1] };
  };

  it('trading blows without defending wins most (60%+), and the fight is short (median under 6 s)', () => {
    const r = medir(0);
    if (process.env.MER_MEDIR) console.log('primeira luta, sem defesa', JSON.stringify(r));
    expect(r.taxa).toBeGreaterThanOrEqual(0.6);
    expect(r.mediana).toBeLessThan(6);
  });

  it('parrying or dodging a quarter of the bites wins three in four (75%+)', () => {
    const r = medir(0.25);
    if (process.env.MER_MEDIR) console.log('primeira luta, 25% defendidas', JSON.stringify(r));
    expect(r.taxa).toBeGreaterThanOrEqual(0.75);
  });
});
