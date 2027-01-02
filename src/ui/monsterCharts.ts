import { ELEMENT_IDS, ELEMENTS, STAT_IDS, STAT_LABEL } from '../data/elements';
import { AFFINITY_ELEMENTAL, affinityWord } from '../systems/evolution';
import type { MonsterState } from '../systems/monster';
import { effectiveStats, type Session } from '../systems/session';
import { radarChart } from './radar';

import { t } from '../i18n';
/** Affinity scale: the chart edge is a little past the cross-lineage line, so both thresholds show. */
const AFFINITY_EDGE = 60;

/** Elemental tendencies. Numbers stay hidden: the shape and the words tell the story. */
export function affinityRadar(m: MonsterState, size?: number): HTMLElement {
  return radarChart(
    ELEMENT_IDS.map((e) => ({
      label: ELEMENTS[e].name,
      value: m.affinity[e] / AFFINITY_EDGE,
      detail: affinityWord(m.affinity[e]),
      color: ELEMENTS[e].color,
    })),
    {
      title: t('interface.monsterCharts.affinityRadar.afinidade_elemental'),
      reference: { value: AFFINITY_ELEMENTAL / AFFINITY_EDGE, label: t('interface.monsterCharts.affinityRadar.linha_tracejada_partir_daqui') },
      size,
    },
  );
}

/** Stats with runes; the edge follows the strongest stat so the shape reads at any level. */
export function statsRadar(s: Session, size?: number): HTMLElement {
  const eff = effectiveStats(s);
  const edge = Math.max(20, ...STAT_IDS.map((k) => eff[k])) * 1.1;
  return radarChart(
    STAT_IDS.map((k) => {
      const bonus = eff[k] - s.monster.stats[k];
      return { label: STAT_LABEL[k], value: eff[k] / edge, detail: bonus ? `${eff[k]} (+${bonus})` : String(eff[k]) };
    }),
    { title: t('interface.monsterCharts.statsRadar.status_runas'), size },
  );
}
