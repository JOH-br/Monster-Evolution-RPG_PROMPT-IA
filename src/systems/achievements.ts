import { ACHIEVEMENTS, type AchievementDef } from '../data/achievements';
import { EXCLUSIVE_PARTS, PART_SLOTS } from '../data/body';
import { REP_FRIEND, REP_HERO, TOTEM_IDS, VILLAGE_IDS } from '../data/places';
import { WILD_IDS } from '../data/wild';
import { allGear } from './gear';
import { exploredShare } from './quests';
import { gearOf, type Session } from './session';

const delivered = (s: Session, id: string) => s.world.quests[id]?.state === 'entregue';
const kills = (s: Session) => Object.values(s.kills).reduce((n, k) => n + (k ?? 0), 0);

const CHECKS: Record<string, (s: Session) => boolean> = {
  primeiraCaca: (s) => kills(s) >= 1,
  cacador: (s) => kills(s) >= 50,
  lenda: (s) => kills(s) >= 200,
  naturalista: (s) => WILD_IDS.every((id) => s.world.seen.includes(id)),
  mesclado: (s) => s.monster.merges >= 1,
  ancestral: (s) => s.monster.merges >= 4,
  nivel10: (s) => s.monster.level >= 10,
  nivel20: (s) => s.monster.level >= 20,
  nivel30: (s) => s.monster.level >= 30,
  forjador: (s) => s.world.stats.forged >= 1,
  lendario: (s) => allGear(s.gear).some((g) => g.rarity === 'lendario'),
  runico: (s) => gearOf(s).runewords.length > 0,
  podio: (s) => Object.values(s.monster.trainingLog.best).filter((m) => m === 3).length >= 3,
  totens: (s) => TOTEM_IDS.every((t) => s.world.totems.includes(t)),
  cartografo: (s) => exploredShare(s.world) >= 0.4,
  amigos: (s) => VILLAGE_IDS.every((v) => s.world.rep[v] >= REP_FRIEND),
  heroi: (s) => VILLAGE_IDS.some((v) => s.world.rep[v] >= REP_HERO),
  prestativo: (s) => s.world.stats.quests >= 15,
  rico: (s) => s.wallet >= 2000,
  ato1: (s) => delivered(s, 'c1_guardiao'),
  ato2: (s) => delivered(s, 'c2_gelo') && delivered(s, 'c2_brasa'),
  ato3: (s) => delivered(s, 'c3_vazio'),
  elites: (s) => s.world.stats.elites >= 10,
  guardioes: (s) => (['guardiaoVale', 'guardiaoGelo', 'guardiaoBrasa'] as const).every((b) => (s.world.bossWins[b] ?? 0) > 0),
  revanche: (s) => Object.values(s.world.bossWins).some((n) => (n ?? 0) >= 2),
  mutante: (s) => PART_SLOTS.some((slot) => EXCLUSIVE_PARTS.includes(s.monster.parts[slot].id)),
};

/** Unlocks what became true. Returns the new ones (for a toast). */
export function checkAchievements(s: Session): AchievementDef[] {
  const out: AchievementDef[] = [];
  for (const d of ACHIEVEMENTS) {
    if (s.world.achievements.includes(d.id)) continue;
    if (CHECKS[d.id]?.(s)) {
      s.world.achievements.push(d.id);
      out.push(d);
    }
  }
  return out;
}

export const hasCheck = (id: string): boolean => id in CHECKS;
