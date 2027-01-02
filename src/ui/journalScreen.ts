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

import { t as tr, L, ativarTextos } from '../i18n';
export type JournalTab = 'missoes' | 'bestiario' | 'conquistas' | 'aldeias';
const TAB_LABEL: Record<JournalTab, string> = {
  missoes: L('interface.journalScreen.tabLabel.missoes'),
  bestiario: L('interface.journalScreen.tabLabel.bestiario'),
  conquistas: L('interface.journalScreen.tabLabel.conquistas'),
  aldeias: L('interface.journalScreen.tabLabel.aldeias'),
};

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

const STATE_LABEL = {
  ativa: L('interface.journalScreen.stateLabel.ativa'),
  concluida: L('interface.journalScreen.stateLabel.concluida'),
  entregue: L('interface.journalScreen.stateLabel.entregue'),
} as const;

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
        el('div', { class: 'panel-head' }, el('h2', { id: 'journal-title' }, L('interface.journalScreen.fixo.diario'))),
        tabsEl,
        bodyEl,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-diario', onclick: () => actions.close() },
            L('interface.journalScreen.fixo.fechar'),
          ),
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
        el(
          'span',
          { class: 'quest-row-text' },
          el('strong', {}, d.title),
          el('small', {}, st ? STATE_LABEL[st.state] : tr('interface.journalScreen.row.disponivel')),
        ),
      );
    };
    const groups: HTMLElement[] = [];
    for (const act of ACT_IDS) {
      const defs = QUESTS.filter((d) => d.act === act && (s.world.quests[d.id] || questBlock(s, d) === null));
      if (defs.length) groups.push(el('h3', { class: 'mini-title' }, ACT_NAMES[act]), ...defs.map(row));
    }
    const side = QUESTS.filter((d) => d.kind === 'lateral' && s.world.quests[d.id]);
    if (side.length) groups.push(el('h3', { class: 'mini-title' }, tr('interface.journalScreen.quests.missoes_laterais')), ...side.map(row));
    const daily = open.filter((x) => x.def.kind === 'diaria').map((x) => x.def);
    if (daily.length) groups.push(el('h3', { class: 'mini-title' }, tr('interface.journalScreen.quests.quadro_avisos_hoje')), ...daily.map(row));
    const avail = QUESTS.filter((d) => d.kind === 'lateral' && !s.world.quests[d.id] && questBlock(s, d) === null);
    const hints = avail.length
      ? el(
          'div',
          { class: 'quest-hints' },
          el('h3', { class: 'mini-title' }, tr('interface.journalScreen.quests.pedidos_por_ai')),
          el('ul', {}, ...avail.map((d) => el('li', {}, tr('interface.journalScreen.quests.fale', { dTitle: d.title, giverName: giverName(d.giver) })))),
        )
      : null;
    return el(
      'div',
      { class: 'journal-cols' },
      el(
        'div',
        { class: 'quest-list' },
        ...(groups.length ? groups : [el('p', { class: 'muted' }, tr('interface.journalScreen.quests.nenhuma_missao_ainda_fale'))]),
        hints,
      ),
      this.questDetail(s),
    );
  }

  private questDetail(s: Session): HTMLElement {
    const d = this.selected ? questDef(this.selected) : null;
    if (!d) return el('div', { class: 'quest-detail muted' }, tr('interface.journalScreen.questDetail.escolha_missao'));
    const st = s.world.quests[d.id];
    const r = d.rewards;
    const rewards = [
      `${r.xp} XP`,
      `${r.brilhos} ✦`,
      ...(r.skillPoints ? [tr('interface.journalScreen.questDetail.ponto_s_habilidade', { n: r.skillPoints })] : []),
      ...(r.items ?? []).map(([id, q]) => `${q}× ${ITEMS[id].name}`),
      ...Object.entries(r.rep ?? {}).map(([v, n]) =>
        tr('interface.journalScreen.questDetail.reputacao', { n, nome: VILLAGES[v as keyof typeof VILLAGES].name }),
      ),
      ...(r.recipe ? [tr('interface.journalScreen.questDetail.molde_forja')] : []),
    ];
    const canAbandon = st && st.state !== 'entregue' && d.kind !== 'campanha';
    return el(
      'div',
      { class: 'quest-detail' },
      el('h3', {}, d.title),
      el(
        'p',
        { class: 'muted' },
        tr('interface.journalScreen.questDetail.entregar', {
          valor:
            d.kind === 'campanha'
              ? tr('interface.journalScreen.questDetail.campanha')
              : d.kind === 'lateral'
                ? tr('interface.journalScreen.questDetail.lateral')
                : tr('interface.journalScreen.questDetail.diaria'),
          giverName: giverName(d.giver),
          giverName2: giverName(turnInOf(d)),
        }),
      ),
      el('p', {}, d.intro),
      el('p', { class: 'quest-progress' }, st ? progressText(s, d) : tr('interface.journalScreen.questDetail.disponivel', { giverName: giverName(d.giver) })),
      el('p', { class: 'muted' }, tr('interface.journalScreen.questDetail.recompensa', { lista: rewards.join(', ') })),
      el(
        'div',
        { class: 'panel-actions' },
        st && st.state !== 'entregue' && s.world.tracked !== d.id
          ? el(
              'button',
              { class: 'btn', type: 'button', 'data-action': 'acompanhar', onclick: () => this.actions.track(d.id) },
              tr('interface.journalScreen.questDetail.acompanhar'),
            )
          : null,
        st && s.world.tracked === d.id ? el('span', { class: 'muted' }, tr('interface.journalScreen.questDetail.acompanhando')) : null,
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
              this.confirmAbandon ? tr('interface.journalScreen.questDetail.confirmar_abandono') : tr('interface.journalScreen.questDetail.abandonar'),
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
        if (!seen)
          return el(
            'div',
            { class: 'beast unknown', 'data-beast': id },
            el('strong', {}, '???'),
            el('small', {}, tr('interface.journalScreen.bestiary.vive', { nome: BIOMAS[d.biome].name })),
          );
        const weak = Object.keys(ELEMENTS).filter((e) => elementMultiplier(e as keyof typeof ELEMENTS, d.element) > 1);
        return el(
          'div',
          { class: 'beast', 'data-beast': id },
          el('strong', {}, d.name),
          el(
            'small',
            {},
            `${BIOMAS[d.biome].name} · ${ELEMENTS[d.element].name} · ${d.temperament === 'agressivo' ? 'agressivo' : tr('interface.journalScreen.bestiary.so_revida')}`,
          ),
          el(
            'small',
            {},
            tr('interface.journalScreen.bestiary.fraco_contra', { valor: weak.map((e) => ELEMENTS[e as keyof typeof ELEMENTS].name).join(', ') || '—' }),
          ),
          el('small', {}, tr('interface.journalScreen.bestiary.derrotados', { kills })),
          kills
            ? el('small', {}, tr('interface.journalScreen.bestiary.deixa', { lista: d.drops.map((x) => ITEMS[x.id].name).join(', ') }))
            : el('small', { class: 'muted' }, tr('interface.journalScreen.bestiary.derrote_saber_deixa')),
        );
      }),
    );
  }

  private achievements(_s: Session): HTMLElement {
    const r = this.actions.recent();
    return el(
      'div',
      { class: 'ach-journal' },
      el('p', {}, el('strong', {}, `${r.count} de ${r.total}`), tr('interface.journalScreen.achievements.conquistas_pontos_valem_todos', { points: r.points })),
      r.last.length
        ? el('ul', { class: 'ach-recent' }, ...r.last.map((a) => el('li', {}, el('span', { 'aria-hidden': 'true' }, a.icon), ` ${a.name}`)))
        : el('p', { class: 'muted' }, tr('interface.journalScreen.achievements.nenhuma_conquista_ainda')),
      el(
        'button',
        { class: 'btn btn-primary', type: 'button', 'data-action': 'abrir-conquistas', onclick: () => this.actions.openAchievements() },
        tr('interface.journalScreen.achievements.ver_todas_conquistas'),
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
          el('strong', {}, known ? v.name : tr('interface.journalScreen.villages.nao_visitada', { nome: v.name })),
          el('small', {}, tr('interface.journalScreen.villages.chefe', { nome: BIOMES[v.biome].name, nome2: NPCS[v.chief].name })),
          el(
            'div',
            {
              class: 'rep-bar',
              role: 'meter',
              'aria-valuemin': '0',
              'aria-valuemax': String(REP_MAX),
              'aria-valuenow': String(rep),
              'aria-label': tr('interface.journalScreen.villages.reputacao', { nome: v.name }),
            },
            el('i', { style: `width:${(rep / REP_MAX) * 100}%` }),
          ),
          el('small', {}, tr('interface.journalScreen.villages.amigo_30_molde_heroi', { repRank: repRank(rep), rep, REP_MAX })),
        );
      }),
    );
  }
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(TAB_LABEL, STATE_LABEL);
