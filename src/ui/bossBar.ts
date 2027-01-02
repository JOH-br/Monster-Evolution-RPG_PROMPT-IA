import { el } from './dom';

import { t } from '../i18n';
export interface BossBarView {
  name: string;
  title: string;
  level: number;
  hp: number;
  maxHp: number;
  /** HP shares where each phase after the first begins (e.g. 0.66, 0.33). */
  marks: number[];
  phase: number;
  phaseName: string;
  /** Roaring between phases: cannot be hurt. */
  immune: boolean;
}

/** Big boss HP bar at the top of the screen, with a notch at each phase threshold. */
export class BossBar {
  readonly root: HTMLElement;
  private readonly name: HTMLElement;
  private readonly sub: HTMLElement;
  private readonly fill: HTMLElement;
  private readonly lag: HTMLElement;
  private readonly notches: HTMLElement;
  private shownMarks = '';
  private lagShare = 1;

  constructor() {
    this.name = el('strong', { class: 'boss-name' });
    this.sub = el('span', { class: 'boss-sub' });
    this.lag = el('div', { class: 'boss-lag' });
    this.fill = el('div', { class: 'boss-fill' });
    this.notches = el('div', { class: 'boss-notches' });
    const bar = el('div', { class: 'boss-track', role: 'progressbar', 'aria-valuemin': '0', 'aria-valuemax': '100' }, this.lag, this.fill, this.notches);
    this.root = el('div', { class: 'boss-bar hidden', 'aria-live': 'polite' }, el('div', { class: 'boss-head' }, this.name, this.sub), bar);
  }

  show(v: BossBarView | null, dt = 0): void {
    this.root.classList.toggle('hidden', !v);
    document.body.classList.toggle('boss-on', !!v);
    if (!v) {
      this.lagShare = 1;
      return;
    }
    const share = Math.max(0, Math.min(1, v.hp / v.maxHp));
    this.name.textContent = t('interface.bossBar.show.nv', { nome: v.name, level: v.level });
    this.sub.textContent = v.phaseName
      ? t('interface.bossBar.show.fase', {
          vTitle: v.title,
          valor: v.phase + 1,
          phaseName: v.phaseName,
          valor2: v.immune ? t('interface.bossBar.show.imune') : '',
        })
      : v.title;
    this.fill.style.width = `${(share * 100).toFixed(2)}%`;
    // The pale "lag" part trails behind so big hits read clearly.
    this.lagShare = this.lagShare <= share ? share : Math.max(share, this.lagShare - dt * 0.35);
    this.lag.style.width = `${(this.lagShare * 100).toFixed(2)}%`;
    this.root.classList.toggle('immune', v.immune);
    this.root.querySelector('.boss-track')?.setAttribute('aria-valuenow', String(Math.round(share * 100)));
    const key = v.marks.join(',');
    if (key !== this.shownMarks) {
      this.shownMarks = key;
      this.notches.replaceChildren(...v.marks.map((m) => el('i', { style: `left:${(m * 100).toFixed(1)}%` })));
    }
  }
}
