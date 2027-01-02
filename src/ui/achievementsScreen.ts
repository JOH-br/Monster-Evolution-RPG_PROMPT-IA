import { ACHIEVEMENTS, CATEGORY_LABEL, TIER_LABEL, TIER_POINTS, type AchCategory, type AchievementDef } from '../data/achievements';
import { COSMETIC_PALETTES, FRAMES, rewardLabel, TITLES, type RewardKind } from '../data/cosmetics';
import { achievementProgress, hasReward, profileSummary, timeline } from '../systems/achievements';
import type { Profile } from '../systems/profile';
import type { Session } from '../systems/session';
import { el, Screen } from './dom';

import { t as tr, L, ativarTextos } from '../i18n';
/**
 * Achievements screen (phase 22): the profile's summary (count, points, tiers), every
 * achievement as a card with its progress bar, secrets as "???", the rewards to choose
 * (title on the card, photo frame, colours) and the timeline of unlocks.
 */
export type AchTab = 'lista' | 'recompensas' | 'linha';
const TAB_LABEL: Record<AchTab, string> = {
  lista: L('interface.achievementsScreen.tabLabel.lista'),
  recompensas: L('interface.achievementsScreen.tabLabel.recompensas'),
  linha: L('interface.achievementsScreen.tabLabel.linha'),
};
type Filter = 'todas' | 'faltam' | AchCategory;

export type ChoosableKind = Exclude<RewardKind, 'emote'>;

export interface AchievementsActions {
  get: () => { s: Session | null; p: Profile };
  choose: (kind: ChoosableKind, id: string | null) => void;
  close: () => void;
}

const fmtDate = (at: number): string => {
  if (!at) return tr('interface.achievementsScreen.fmtDate.antes_v3');
  const d = new Date(at);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}`;
};

export class AchievementsScreen extends Screen {
  private readonly tabsEl: HTMLElement;
  private readonly sumEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private tab: AchTab = 'lista';
  private filter: Filter = 'todas';

  constructor(private readonly actions: AchievementsActions) {
    const tabsEl = el('div', { class: 'forge-tabs', role: 'tablist' });
    const sumEl = el('div', { class: 'ach-summary' });
    const bodyEl = el('div', { class: 'ach-body' });
    super(
      'achievements-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'ach-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'ach-title' }, L('interface.achievementsScreen.fixo.conquistas'))),
        sumEl,
        tabsEl,
        bodyEl,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-conquistas', onclick: () => actions.close() },
            L('interface.achievementsScreen.fixo.fechar'),
          ),
        ),
      ),
    );
    this.tabsEl = tabsEl;
    this.sumEl = sumEl;
    this.bodyEl = bodyEl;
  }

  override show(): void {
    this.render();
    super.show();
  }

  setTab(t: AchTab): void {
    this.tab = t;
    this.render();
  }

  render(): void {
    const { s, p } = this.actions.get();
    const sum = profileSummary(p);
    const pct = Math.round((sum.count / sum.total) * 100);
    this.sumEl.replaceChildren(
      el('div', { class: 'ach-total' }, el('strong', {}, `${sum.count}/${sum.total}`), el('small', {}, tr('interface.achievementsScreen.render.conquistas'))),
      el('div', { class: 'ach-total' }, el('strong', {}, String(sum.points)), el('small', {}, tr('interface.achievementsScreen.render.pontos'))),
      ...(['bronze', 'prata', 'ouro'] as const).map((t) =>
        el('div', { class: `ach-total tier-${t}` }, el('strong', {}, String(sum.tiers[t])), el('small', {}, TIER_LABEL[t])),
      ),
      el(
        'div',
        {
          class: 'ach-meter',
          role: 'meter',
          'aria-valuemin': '0',
          'aria-valuemax': '100',
          'aria-valuenow': String(pct),
          'aria-label': tr('interface.achievementsScreen.render.progresso_total'),
        },
        el('span', { style: `width:${pct}%` }),
      ),
    );
    this.tabsEl.replaceChildren(
      ...(Object.keys(TAB_LABEL) as AchTab[]).map((t) =>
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
    if (this.tab === 'lista') this.bodyEl.replaceChildren(this.list(s, p));
    else if (this.tab === 'recompensas') this.bodyEl.replaceChildren(this.rewards(p));
    else this.bodyEl.replaceChildren(this.line(p));
  }

  private list(s: Session | null, p: Profile): HTMLElement {
    const filters: Filter[] = ['todas', 'faltam', ...(Object.keys(CATEGORY_LABEL) as AchCategory[])];
    const shown = ACHIEVEMENTS.filter((d) => (this.filter === 'todas' ? true : this.filter === 'faltam' ? !p.unlocked[d.id] : d.cat === this.filter));
    return el(
      'div',
      {},
      el(
        'div',
        { class: 'ach-filters' },
        ...filters.map((f) =>
          el(
            'button',
            {
              class: `chip ${f === this.filter ? 'active' : ''}`,
              type: 'button',
              'data-filter': f,
              onclick: () => {
                this.filter = f;
                this.render();
              },
            },
            f === 'todas' ? tr('interface.achievementsScreen.list.todas') : f === 'faltam' ? tr('interface.achievementsScreen.list.faltam') : CATEGORY_LABEL[f],
          ),
        ),
      ),
      el('div', { class: 'achievements ach-grid' }, ...shown.map((d) => this.card(d, s, p))),
    );
  }

  private card(d: AchievementDef, s: Session | null, p: Profile): HTMLElement {
    const got = p.unlocked[d.id];
    const hidden = d.secret && !got;
    const { cur, goal } = achievementProgress(d, s, p);
    const share = Math.min(1, cur / goal);
    return el(
      'div',
      { class: `ach tier-${d.tier} ${got ? 'got' : ''} ${hidden ? 'secret' : ''}`, 'data-ach': d.id },
      el('span', { class: 'ach-icon', 'aria-hidden': 'true' }, got ? d.icon : hidden ? '❓' : '🔒'),
      el('strong', {}, hidden ? '???' : d.name),
      el('small', {}, hidden ? tr('interface.achievementsScreen.card.conquista_secreta_continue_jogando') : d.description),
      el('span', { class: 'ach-tier' }, `${TIER_LABEL[d.tier]} · ${TIER_POINTS[d.tier]}`),
      !got && !hidden && goal > 1
        ? el(
            'div',
            { class: 'ach-progress', role: 'meter', 'aria-valuemin': '0', 'aria-valuemax': String(goal), 'aria-valuenow': String(Math.min(cur, goal)) },
            el('span', { style: `width:${Math.round(share * 100)}%` }),
            el('em', {}, `${Math.min(cur, goal)}/${goal}`),
          )
        : null,
      got ? el('span', { class: 'ach-when' }, `${fmtDate(got.at)} · ${got.monster}`) : null,
      d.reward && !hidden ? el('span', { class: `ach-reward ${got ? 'got' : ''}` }, `🎁 ${rewardLabel(d.reward)}`) : null,
    );
  }

  private rewards(p: Profile): HTMLElement {
    const section = (
      kind: ChoosableKind,
      title: string,
      ids: string[],
      label: (id: string) => string,
      current: string | null,
      preview?: (id: string) => HTMLElement,
    ) =>
      el(
        'section',
        { class: 'reward-group', 'data-kind': kind },
        el('h3', {}, title),
        el(
          'div',
          { class: 'reward-row' },
          el(
            'button',
            { class: `chip ${current === null ? 'active' : ''}`, type: 'button', 'data-reward': `${kind}:nenhum`, onclick: () => this.pick(kind, null) },
            tr('interface.achievementsScreen.section.nenhum'),
          ),
          ...ids.map((id) => {
            const own = hasReward(p, kind, id);
            const src = ACHIEVEMENTS.find((d) => d.reward?.kind === kind && d.reward.id === id);
            return el(
              'button',
              {
                class: `chip reward ${current === id ? 'active' : ''} ${own ? '' : 'locked'}`,
                type: 'button',
                'data-reward': `${kind}:${id}`,
                disabled: own ? undefined : 'true',
                title: own ? label(id) : tr('interface.achievementsScreen.section.ganhe', { valor: src && !src.secret ? src.name : '???' }),
                onclick: () => own && this.pick(kind, id),
              },
              preview ? preview(id) : null,
              own ? label(id) : `🔒 ${label(id)}`,
            );
          }),
        ),
      );
    const emotes = (['rugir', 'girar'] as const).map(
      (id) =>
        `${hasReward(p, 'emote', id) ? '✅' : '🔒'} ${id === 'rugir' ? tr('interface.achievementsScreen.rewards.rugir') : tr('interface.achievementsScreen.rewards.girar')}`,
    );
    return el(
      'div',
      { class: 'reward-list' },
      section('titulo', tr('interface.achievementsScreen.rewards.titulo_cartao'), Object.keys(TITLES), (id) => TITLES[id], p.title),
      section(
        'moldura',
        tr('interface.achievementsScreen.rewards.moldura_fotos_cartao'),
        Object.keys(FRAMES),
        (id) => FRAMES[id].name,
        p.frame,
        (id) => el('span', { class: 'frame-swatch', style: `border-color:${FRAMES[id].colors[0]};outline-color:${FRAMES[id].colors[1]}` }),
      ),
      section(
        'paleta',
        tr('interface.achievementsScreen.rewards.cores_monstro'),
        Object.keys(COSMETIC_PALETTES),
        (id) => COSMETIC_PALETTES[id].name,
        p.palette,
        (id) => {
          const pal = COSMETIC_PALETTES[id].palette;
          const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
          return el('span', { class: 'pal-swatch', style: `background:linear-gradient(90deg,${hex(pal.body)} 50%,${hex(pal.accent)} 50%)` });
        },
      ),
      el(
        'section',
        { class: 'reward-group' },
        el('h3', {}, tr('interface.achievementsScreen.rewards.emotes_extras')),
        el('p', { class: 'muted' }, tr('interface.achievementsScreen.rewards.aparecem_roda_emotes', { lista: emotes.join(' · ') })),
      ),
      el('p', { class: 'muted' }, tr('interface.achievementsScreen.rewards.recompensas_mudam_so_aparencia')),
    );
  }

  private pick(kind: ChoosableKind, id: string | null): void {
    this.actions.choose(kind, id);
    this.render();
  }

  private line(p: Profile): HTMLElement {
    const list = timeline(p).reverse();
    if (!list.length) return el('p', { class: 'muted' }, tr('interface.achievementsScreen.line.nenhuma_conquista_ainda_primeira'));
    return el(
      'ol',
      { class: 'ach-timeline' },
      ...list.map((e) =>
        el(
          'li',
          { class: `tier-${e.def.tier}`, 'data-ach': e.def.id },
          el('span', { class: 'ach-icon', 'aria-hidden': 'true' }, e.def.icon),
          el(
            'div',
            {},
            el('strong', {}, e.def.name),
            el('small', {}, tr('interface.achievementsScreen.line.com', { date: fmtDate(e.at), monster: e.monster })),
          ),
        ),
      ),
    );
  }
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(TAB_LABEL);
