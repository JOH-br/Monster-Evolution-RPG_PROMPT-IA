import { ELEMENTS } from '../data/elements';
import { ITEMS } from '../data/items';
import { NPCS } from '../data/npcs';
import { REP_MAX, repRank, VILLAGE_IDS, VILLAGES } from '../data/places';
import { ACT_IDS, ACT_NAMES, QUESTS, type QuestDef } from '../data/quests';
import { WILD_IDS, WILD_SPECIES } from '../data/wild';
import { elementMultiplier } from '../systems/combat';
import { activeQuests, giverName, progressText, questBlock, questDef, turnInOf } from '../systems/quests';
import type { Session } from '../systems/session';
import { BIOMES } from '../world/biomes';
import { BIOMAS } from '../world/regioes';
import { el, Screen } from './dom';

export type JournalTab = 'missoes' | 'bestiario' | 'conquistas' | 'aldeias';
const TAB_LABEL: Record<JournalTab, string> = { missoes: 'Missões', bestiario: 'Bestiário', conquistas: 'Conquistas', aldeias: 'Aldeias' };

export interface JournalActions {
  get: () => Session;
  track: (id: string) => void;
  abandon: (id: string) => void;
  /** Phase 22: the full achievements screen (profile-wide). */
  openAchievements: () => void;
  /** Recent unlocks of the profile, newest first, for the summary. */
  recent: () => { count: number; total: number; points: number; last: Array<{ icon: string; name: string }> };
  close: () => void;
}

const STATE_LABEL = { ativa: 'Ativa', concluida: 'Pronta para entregar', entregue: 'Entregue' } as const;

/** Journal (J): quests by act, bestiary, achievements and village reputation. */
export class JournalScreen extends Screen {
  private readonly tabsEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private tab: JournalTab = 'missoes';
  private selected: string | null = null;
  private confirmAbandon = false;

  constructor(private readonly actions: JournalActions) {
    const tabsEl = el('div', { class: 'forge-tabs', role: 'tablist' });
    const bodyEl = el('div', { class: 'journal-body' });
    super(
      'journal-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'journal-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'journal-title' }, 'Diário')),
        tabsEl,
        bodyEl,
        el(
          'div',
          { class: 'panel-actions' },
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-diario', onclick: () => actions.close() }, 'Fechar'),
        ),
      ),
    );
    this.tabsEl = tabsEl;
    this.bodyEl = bodyEl;
  }

  override show(): void {
    const s = this.actions.get();
    if (!this.selected || !s.world.quests[this.selected]) this.selected = s.world.tracked;
    this.confirmAbandon = false;
    this.render();
    super.show();
  }

  setTab(t: JournalTab): void {
    this.tab = t;
    this.render();
  }

  render(): void {
    const s = this.actions.get();
    this.tabsEl.replaceChildren(
      ...(Object.keys(TAB_LABEL) as JournalTab[]).map((t) =>
        el(
          'button',
          {
            class: `tab ${t === this.tab ? 'active' : ''}`,
            type: 'button',
            role: 'tab',
            'aria-selected': t === this.tab ? 'true' : 'false',
            'data-tab': t,
            onclick: () => this.setTab(t),
          },
          TAB_LABEL[t],
        ),
      ),
    );
    if (this.tab === 'missoes') this.bodyEl.replaceChildren(this.quests(s));
    else if (this.tab === 'bestiario') this.bodyEl.replaceChildren(this.bestiary(s));
    else if (this.tab === 'conquistas') this.bodyEl.replaceChildren(this.achievements(s));
    else this.bodyEl.replaceChildren(this.villages(s));
  }

  private quests(s: Session): HTMLElement {
    const open = activeQuests(s);
    const row = (d: QuestDef) => {
      const st = s.world.quests[d.id];
      return el(
        'button',
        {
          class: `quest-row ${st?.state ?? 'disponivel'} ${this.selected === d.id ? 'selected' : ''}`,
          type: 'button',
          'data-quest': d.id,
          onclick: () => ((this.selected = d.id), (this.confirmAbandon = false), this.render()),
        },
        el(
          'span',
          { class: 'quest-mark', 'aria-hidden': 'true' },
          s.world.tracked === d.id ? '◆' : st?.state === 'concluida' ? '!' : st?.state === 'entregue' ? '✓' : '·',
        ),
        el('span', { class: 'quest-row-text' }, el('strong', {}, d.title), el('small', {}, st ? STATE_LABEL[st.state] : 'Disponível')),
      );
    };
    const groups: HTMLElement[] = [];
    for (const act of ACT_IDS) {
      const defs = QUESTS.filter((d) => d.act === act && (s.world.quests[d.id] || questBlock(s, d) === null));
      if (defs.length) groups.push(el('h3', { class: 'mini-title' }, ACT_NAMES[act]), ...defs.map(row));
    }
    const side = QUESTS.filter((d) => d.kind === 'lateral' && s.world.quests[d.id]);
    if (side.length) groups.push(el('h3', { class: 'mini-title' }, 'Missões laterais'), ...side.map(row));
    const daily = open.filter((x) => x.def.kind === 'diaria').map((x) => x.def);
    if (daily.length) groups.push(el('h3', { class: 'mini-title' }, 'Quadro de avisos (hoje)'), ...daily.map(row));
    const avail = QUESTS.filter((d) => d.kind === 'lateral' && !s.world.quests[d.id] && questBlock(s, d) === null);
    const hints = avail.length
      ? el(
          'div',
          { class: 'quest-hints' },
          el('h3', { class: 'mini-title' }, 'Pedidos por aí'),
          el('ul', {}, ...avail.map((d) => el('li', {}, `${d.title}: fale com ${giverName(d.giver)}.`))),
        )
      : null;
    return el(
      'div',
      { class: 'journal-cols' },
      el('div', { class: 'quest-list' }, ...(groups.length ? groups : [el('p', { class: 'muted' }, 'Nenhuma missão ainda. Fale com o Velho Tomo.')]), hints),
      this.questDetail(s),
    );
  }

  private questDetail(s: Session): HTMLElement {
    const d = this.selected ? questDef(this.selected) : null;
    if (!d) return el('div', { class: 'quest-detail muted' }, 'Escolha uma missão.');
    const st = s.world.quests[d.id];
    const r = d.rewards;
    const rewards = [
      `${r.xp} XP`,
      `${r.brilhos} ✦`,
      ...(r.skillPoints ? [`${r.skillPoints} ponto(s) de habilidade`] : []),
      ...(r.items ?? []).map(([id, q]) => `${q}× ${ITEMS[id].name}`),
      ...Object.entries(r.rep ?? {}).map(([v, n]) => `+${n} reputação (${VILLAGES[v as keyof typeof VILLAGES].name})`),
      ...(r.recipe ? ['um molde da forja'] : []),
    ];
    const canAbandon = st && st.state !== 'entregue' && d.kind !== 'campanha';
    return el(
      'div',
      { class: 'quest-detail' },
      el('h3', {}, d.title),
      el(
        'p',
        { class: 'muted' },
        `${d.kind === 'campanha' ? 'Campanha' : d.kind === 'lateral' ? 'Lateral' : 'Diária'} · de ${giverName(d.giver)} · entregar para ${giverName(turnInOf(d))}`,
      ),
      el('p', {}, d.intro),
      el('p', { class: 'quest-progress' }, st ? progressText(s, d) : `Disponível com ${giverName(d.giver)}.`),
      el('p', { class: 'muted' }, `Recompensa: ${rewards.join(', ')}.`),
      el(
        'div',
        { class: 'panel-actions' },
        st && st.state !== 'entregue' && s.world.tracked !== d.id
          ? el('button', { class: 'btn', type: 'button', 'data-action': 'acompanhar', onclick: () => this.actions.track(d.id) }, 'Acompanhar')
          : null,
        st && s.world.tracked === d.id ? el('span', { class: 'muted' }, '◆ Acompanhando') : null,
        canAbandon
          ? el(
              'button',
              {
                class: `btn btn-ghost ${this.confirmAbandon ? 'btn-danger' : ''}`,
                type: 'button',
                'data-action': 'abandonar',
                onclick: () => {
                  if (this.confirmAbandon) this.actions.abandon(d.id);
                  else {
                    this.confirmAbandon = true;
                    this.render();
                  }
                },
              },
              this.confirmAbandon ? 'Confirmar abandono' : 'Abandonar',
            )
          : null,
      ),
    );
  }

  private bestiary(s: Session): HTMLElement {
    return el(
      'div',
      { class: 'bestiary' },
      ...WILD_IDS.map((id) => {
        const d = WILD_SPECIES[id];
        const seen = s.world.seen.includes(id);
        const kills = s.kills[id] ?? 0;
        if (!seen) return el('div', { class: 'beast unknown', 'data-beast': id }, el('strong', {}, '???'), el('small', {}, `Vive em: ${BIOMAS[d.biome].name}`));
        const weak = Object.keys(ELEMENTS).filter((e) => elementMultiplier(e as keyof typeof ELEMENTS, d.element) > 1);
        return el(
          'div',
          { class: 'beast', 'data-beast': id },
          el('strong', {}, d.name),
          el('small', {}, `${BIOMAS[d.biome].name} · ${ELEMENTS[d.element].name} · ${d.temperament === 'agressivo' ? 'agressivo' : 'só revida'}`),
          el('small', {}, `Fraco contra: ${weak.map((e) => ELEMENTS[e as keyof typeof ELEMENTS].name).join(', ') || '—'}`),
          el('small', {}, `Derrotados: ${kills}`),
          kills
            ? el('small', {}, `Deixa: ${d.drops.map((x) => ITEMS[x.id].name).join(', ')}`)
            : el('small', { class: 'muted' }, 'Derrote um para saber o que deixa.'),
        );
      }),
    );
  }

  private achievements(_s: Session): HTMLElement {
    const r = this.actions.recent();
    return el(
      'div',
      { class: 'ach-journal' },
      el('p', {}, el('strong', {}, `${r.count} de ${r.total}`), ` conquistas · ${r.points} pontos (valem para todos os saves deste aparelho).`),
      r.last.length
        ? el('ul', { class: 'ach-recent' }, ...r.last.map((a) => el('li', {}, el('span', { 'aria-hidden': 'true' }, a.icon), ` ${a.name}`)))
        : el('p', { class: 'muted' }, 'Nenhuma conquista ainda.'),
      el(
        'button',
        { class: 'btn btn-primary', type: 'button', 'data-action': 'abrir-conquistas', onclick: () => this.actions.openAchievements() },
        'Ver todas as conquistas',
      ),
    );
  }

  private villages(s: Session): HTMLElement {
    return el(
      'div',
      { class: 'village-list' },
      ...VILLAGE_IDS.map((id) => {
        const v = VILLAGES[id];
        const rep = s.world.rep[id];
        const known = s.world.villages.includes(id);
        return el(
          'div',
          { class: 'village', 'data-village': id },
          el('strong', {}, known ? v.name : `${v.name} (não visitada)`),
          el('small', {}, `${BIOMES[v.biome].name} · chefe: ${NPCS[v.chief].name}`),
          el(
            'div',
            {
              class: 'rep-bar',
              role: 'meter',
              'aria-valuemin': '0',
              'aria-valuemax': String(REP_MAX),
              'aria-valuenow': String(rep),
              'aria-label': `Reputação em ${v.name}`,
            },
            el('i', { style: `width:${(rep / REP_MAX) * 100}%` }),
          ),
          el('small', {}, `${repRank(rep)} · ${rep}/${REP_MAX}. Amigo (30): um molde. Herói (90): um ponto de habilidade.`),
        );
      }),
    );
  }
}
