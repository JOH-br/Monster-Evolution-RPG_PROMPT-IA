import { ACHIEVEMENTS, TIER_POINTS, type AchievementDef, type AchTier } from '../data/achievements';
import type { Reward } from '../data/cosmetics';
import { EXCLUSIVE_PARTS, PART_SLOTS } from '../data/body';
import { RARITY_IDS } from '../data/gear';
import { REP_FRIEND, REP_HERO, TOTEM_IDS, VILLAGE_IDS } from '../data/places';
import { WILD_IDS } from '../data/wild';
import { allGear } from './gear';
import { counter, setSize, type Profile } from './profile';
import { exploredShare } from './quests';
import { gearOf, type Session } from './session';
import { dayOf } from './training';
import { MORADOR_IDS, PONTOS_POR_CORACAO } from '../data/moradores';
import { bestiarioCompleto } from './fimDeJogo';

const delivered = (s: Session, id: string) => s.world.quests[id]?.state === 'entregue';
const kills = (s: Session) => Object.values(s.kills).reduce((n, k) => n + (k ?? 0), 0);
const yes = (b: boolean) => (b ? 1 : 0);
const rarityAtLeast = (s: Session, r: (typeof RARITY_IDS)[number]) => allGear(s.gear).some((g) => RARITY_IDS.indexOf(g.rarity) >= RARITY_IDS.indexOf(r));
const golds = (s: Session) => Object.values(s.monster.trainingLog.best).filter((m) => m === 3).length;
const bossBeaten = (s: Session) => (['guardiaoVale', 'guardiaoGelo', 'guardiaoBrasa'] as const).filter((b) => (s.world.bossWins[b] ?? 0) > 0).length;
const skillRanks = (s: Session) => Object.values(s.monster.skills.ranks).reduce((n, r) => n + (r ?? 0), 0);
const villageCount = (s: Session, min: number) => VILLAGE_IDS.filter((v) => s.world.rep[v] >= min).length;
const hearts = (s: Session, n: (typeof MORADOR_IDS)[number]) => Math.min(5, Math.floor((s.extras.afinidade[n]?.pontos ?? 0) / PONTOS_POR_CORACAO));
const builds = (s: Session) => Object.values(s.world.builds ?? {}).reduce((n, list) => n + (list?.length ?? 0), 0);

/**
 * How far each achievement is, from the current save and the profile. The value is compared
 * with the def's goal; counters "somando todos os saves" live in the profile.
 */
const VALUE: Record<string, (s: Session, p: Profile) => number> = {
  nivel10: (s) => s.monster.level,
  nivel20: (s) => s.monster.level,
  nivel30: (s) => s.monster.level,
  ato1: (s) => yes(delivered(s, 'c1_guardiao')),
  ato2: (s) => yes(delivered(s, 'c2_gelo') && delivered(s, 'c2_brasa')),
  ato3: (s) => yes(delivered(s, 'c3_vazio')),
  missoes5: (s) => s.world.stats.quests,
  prestativo: (s) => s.world.stats.quests,
  missoes40: (_s, p) => counter(p, 'missoes'),
  diarias: (_s, p) => counter(p, 'diarias'),
  ngPlus: (s) => yes(s.world.ng >= 1),
  ng3: (s) => s.world.ng,
  chocados3: (_s, p) => counter(p, 'chocados'),
  conquistas40: (_s, p) => Object.keys(p.unlocked).length,
  platina: (_s, p) => Object.keys(p.unlocked).filter((id) => id !== 'platina').length,

  primeiraCaca: (s) => yes(kills(s) >= 1),
  cacador20: (s) => kills(s),
  cacador: (s) => kills(s),
  lenda: (s) => kills(s),
  especies: (s) => yes(WILD_IDS.every((id) => (s.kills[id] ?? 0) > 0)),
  elite1: (s) => yes(s.world.stats.elites >= 1),
  elites: (s) => s.world.stats.elites,
  elites40: (s) => s.world.stats.elites,
  chefe1: (s) => yes(Object.values(s.world.bossWins).some((n) => (n ?? 0) > 0)),
  guardioes: (s) => bossBeaten(s),
  vazio: (s) => yes((s.world.bossWins.vazio ?? 0) > 0),
  revanche: (s) => yes(Object.values(s.world.bossWins).some((n) => (n ?? 0) >= 2)),
  esquivas: (_s, p) => counter(p, 'esquivas'),
  esquivas500: (_s, p) => counter(p, 'esquivas'),
  fenda1: (s) => yes(s.world.rift.runs >= 1),
  fendas5: (s) => s.world.rift.best,
  fendas10: (s) => s.world.rift.best,

  comidas: (_s, p) => counter(p, 'comidas'),
  bebidas: (_s, p) => counter(p, 'bebidas'),
  descanso: (_s, p) => counter(p, 'descansos'),
  dias7: (s) => dayOf(s.clock),
  dias30: (s) => dayOf(s.clock),
  dias100: (s) => dayOf(s.clock),
  desmaio: (s, p) => yes(s.monster.care.desmaios > 0 || counter(p, 'desmaios') > 0),
  hipotermia: (_s, p) => yes(counter(p, 'hipotermia') > 0),
  hipertermia: (_s, p) => yes(counter(p, 'hipertermia') > 0),
  brilhos200: (s) => s.wallet,
  rico: (s) => s.wallet,
  rico10k: (s) => s.wallet,

  mesclado: (s) => yes(s.monster.merges >= 1),
  mescla2: (s) => s.monster.merges,
  ancestral: (s) => s.monster.merges,
  mutante: (s) => yes(PART_SLOTS.some((slot) => EXCLUSIVE_PARTS.includes(s.monster.parts[slot].id))),
  habilidades10: (s) => skillRanks(s),
  medalha: (s) => yes(Object.values(s.monster.trainingLog.best).some((m) => (m ?? 0) > 0)),
  podio: (s) => golds(s),
  podioTodos: (s) => golds(s),
  nucleos: (_s, p) => setSize(p, 'nucleos'),
  bases: (_s, p) => setSize(p, 'bases'),

  forjador: (s) => yes(s.world.stats.forged >= 1),
  forja10: (s) => s.world.stats.forged,
  epico: (s) => yes(rarityAtLeast(s, 'epico')),
  lendario: (s) => yes(rarityAtLeast(s, 'lendario')),
  runico: (s) => yes(gearOf(s).runewords.length > 0),
  mineiro: (s) => s.world.stats.mined,
  mineiro50: (s) => s.world.stats.mined,

  aldeias: (s) => s.world.villages.length,
  naturalista: (s) => yes(WILD_IDS.every((id) => s.world.seen.includes(id))),
  totens: (s) => TOTEM_IDS.filter((t) => s.world.totems.includes(t)).length,
  cartografo: (s) => Math.floor(exploredShare(s.world) * 100),
  cartografo80: (s) => Math.floor(exploredShare(s.world) * 100),
  amigos: (s) => villageCount(s, REP_FRIEND),
  heroi: (s) => yes(villageCount(s, REP_HERO) >= 1),
  herois: (s) => villageCount(s, REP_HERO),
  vizinhos: (_s, p) => setSize(p, 'vizinhos'),
  construtor: (s) => yes(builds(s) >= 1),
  construtor6: (s) => builds(s),
  defensor: (s) => yes((s.world.defended ?? []).length >= 1),
  defensor3: (s) => (s.world.defended ?? []).length,
  festa: (s) => VILLAGE_IDS.filter((v) => (s.world.builds?.[v] ?? []).includes('festa')).length,
  pedidos: (_s, p) => counter(p, 'pedidos'),
  escolhas: (_s, p) => counter(p, 'escolhas'),

  emote1: (_s, p) => yes(counter(p, 'emotes') >= 1),
  dancarino: (_s, p) => counter(p, 'emotes'),
  fotografo: (_s, p) => yes(counter(p, 'fotos') >= 1),
  fotos20: (_s, p) => counter(p, 'fotos'),
  cartao: (_s, p) => yes(counter(p, 'cartoes') >= 1),
  titulo: (_s, p) => yes(!!p.title),
  coop: (_s, p) => yes(counter(p, 'coop') >= 1),
  duelo: (_s, p) => yes(counter(p, 'duelos') >= 1),
  rede: (_s, p) => yes(counter(p, 'rede') >= 1),
  festaFrame: (s) => yes(VILLAGE_IDS.some((v) => (s.world.builds?.[v] ?? []).includes('festa'))),

  // Fases 36 a 38.
  ato4: (s) => yes(['c4_vale', 'c4_geada', 'c4_oasis', 'c4_eco'].every((id) => delivered(s, id))),
  ato5: (s) => yes(s.extras.historia.vistos.length > 0),
  finais2: (s) => s.extras.historia.vistos.length,
  finaisTodos: (s) => s.extras.historia.vistos.length,
  companheiro1: (s) => yes(!!s.extras.companheiro),
  ajudante: (s) => s.extras.ajudadosTotal,
  cozinheiro: (s) => s.extras.cozinhados,
  alquimista: (s) => s.extras.receitas.length,
  confidente: (s) => Math.max(0, ...MORADOR_IDS.map((n) => hearts(s, n))),
  querido: (s) => MORADOR_IDS.filter((n) => hearts(s, n) >= 2).length,
  lore10: (s) => s.extras.lore.length,
  loreTodo: (s) => s.extras.lore.length,
  desafio1: (s) => yes(Object.keys(s.extras.fim.tentativas).length > 0),
  corrida: (s) => yes(s.extras.fim.corrida.melhor !== null),
  semFim20: (s) => s.extras.fim.semFim.melhor,
  bestiarioCompleto: (s) => yes(bestiarioCompleto(s)),
};

export const hasCheck = (id: string): boolean => id in VALUE;

/** Current value and goal (for the progress bar), capped at the goal. */
export function achievementProgress(d: AchievementDef, s: Session | null, p: Profile): { cur: number; goal: number } {
  if (p.unlocked[d.id]) return { cur: d.goal, goal: d.goal };
  const v = s ? (VALUE[d.id]?.(s, p) ?? 0) : 0;
  return { cur: Math.max(0, Math.min(d.goal, Math.floor(v))), goal: d.goal };
}

/**
 * Unlocks what became true, in the profile (and in the save, for old readers). Returns the new
 * ones, in list order. Runs again until nothing changes, so "unlock N" chains in one call.
 */
export function checkAchievements(s: Session, p: Profile, now = Date.now()): AchievementDef[] {
  const out: AchievementDef[] = [];
  for (let pass = 0; pass < 3; pass++) {
    let changed = false;
    for (const d of ACHIEVEMENTS) {
      if (p.unlocked[d.id]) continue;
      if ((VALUE[d.id]?.(s, p) ?? 0) >= d.goal) {
        p.unlocked[d.id] = { at: now, monster: s.monster.name };
        if (!s.world.achievements.includes(d.id)) s.world.achievements.push(d.id);
        out.push(d);
        changed = true;
      }
    }
    if (!changed) break;
  }
  return out;
}

/** Cosmetics earned so far. */
export function earnedRewards(p: Profile): Reward[] {
  return ACHIEVEMENTS.filter((d) => d.reward && p.unlocked[d.id]).map((d) => d.reward!);
}

export const hasReward = (p: Profile, kind: Reward['kind'], id: string): boolean => earnedRewards(p).some((r) => r.kind === kind && r.id === id);

export function profileSummary(p: Profile): { count: number; total: number; points: number; tiers: Record<AchTier, number> } {
  const tiers: Record<AchTier, number> = { bronze: 0, prata: 0, ouro: 0 };
  let points = 0;
  for (const d of ACHIEVEMENTS)
    if (p.unlocked[d.id]) {
      tiers[d.tier]++;
      points += TIER_POINTS[d.tier];
    }
  return { count: Object.keys(p.unlocked).filter((id) => ACHIEVEMENTS.some((d) => d.id === id)).length, total: ACHIEVEMENTS.length, points, tiers };
}

/** Unlocks in time order (oldest first; ones imported from old saves come first). */
export function timeline(p: Profile): Array<{ def: AchievementDef; at: number; monster: string }> {
  return ACHIEVEMENTS.filter((d) => p.unlocked[d.id])
    .map((d) => ({ def: d, ...p.unlocked[d.id] }))
    .sort((a, b) => a.at - b.at);
}
