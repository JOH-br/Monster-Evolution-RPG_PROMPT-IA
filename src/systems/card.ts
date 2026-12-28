import { BASES } from '../data/body';
import { ELEMENT_IDS, ELEMENTS, STAT_IDS, STAT_LABEL, type ElementId } from '../data/elements';
import { LINEAGES } from '../data/lineages';
import { speciesOf } from './monster';
import { effectiveAffinity, effectiveStats, type Session } from './session';

/** What the monster card shows (phase 15): everything comes from the save, nothing is invented. */
export interface CardInfo {
  name: string;
  title: string;
  level: number;
  lineage: string;
  base: string;
  element: ElementId;
  elementName: string;
  color: string;
  stats: { id: string; label: string; value: number; share: number }[];
  /** The three strongest affinities, strongest first. */
  affinity: { id: ElementId; name: string; color: string; value: number }[];
  merges: number;
  kills: number;
  bosses: number;
  achievements: number;
  /** Novo Jogo+ cycle and best Fenda (0 when not reached). */
  cycle: number;
  rift: number;
  /** Phase 22: the title chosen among the achievement rewards (empty for none). */
  honor: string;
}

export function cardInfo(s: Session, extra: { cycle?: number; rift?: number; honor?: string } = {}): CardInfo {
  const m = s.monster;
  const sp = speciesOf(m);
  const stats = effectiveStats(s);
  const top = Math.max(30, ...STAT_IDS.map((id) => stats[id]));
  const aff = effectiveAffinity(s);
  return {
    name: m.name,
    title: sp.name,
    level: m.level,
    lineage: LINEAGES[m.lineage].name,
    base: BASES[m.base].name,
    element: sp.element,
    elementName: ELEMENTS[sp.element].name,
    color: ELEMENTS[sp.element].color,
    stats: STAT_IDS.map((id) => ({ id, label: STAT_LABEL[id], value: Math.round(stats[id]), share: Math.min(1, stats[id] / top) })),
    affinity: [...ELEMENT_IDS]
      .sort((a, b) => aff[b] - aff[a])
      .slice(0, 3)
      .map((id) => ({ id, name: ELEMENTS[id].name, color: ELEMENTS[id].color, value: Math.round(aff[id]) })),
    merges: m.merges,
    kills: Object.values(s.kills).reduce((a: number, n) => a + (n ?? 0), 0),
    bosses: s.world.stats.bosses.length,
    achievements: s.world.achievements.length,
    cycle: extra.cycle ?? 0,
    rift: extra.rift ?? 0,
    honor: extra.honor ?? '',
  };
}

/** File name for a picture: letters and digits only, never empty. */
export function pictureName(kind: 'foto' | 'cartao', name: string, when: Date): string {
  const clean =
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'monstro';
  const pad = (n: number) => String(n).padStart(2, '0');
  const stamp = `${when.getFullYear()}${pad(when.getMonth() + 1)}${pad(when.getDate())}-${pad(when.getHours())}${pad(when.getMinutes())}${pad(when.getSeconds())}`;
  return `${clean}-${kind}-${stamp}.png`;
}
