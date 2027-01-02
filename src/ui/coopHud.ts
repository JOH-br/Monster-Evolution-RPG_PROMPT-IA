import { REVIVE_TIME, type ViewRect } from '../systems/coop';
import { el } from './dom';

import { t } from '../i18n';
export interface CoopCardView {
  index: number;
  name: string;
  level: number;
  hp: number;
  maxHp: number;
  energy: number;
  maxEnergy: number;
  /** Seconds left while downed (0 = standing). */
  down: number;
  revive: number;
  /** Duel HP share (null outside a duel). */
  duel: number | null;
  rect: ViewRect;
}

/**
 * Split screen: a small card in each guest's corner (name, HP, energy), and for anyone downed a
 * banner in their own view with the revive bar. P1 keeps the full HUD.
 */
export class CoopHud {
  readonly root = el('div', { class: 'coop-hud', 'aria-hidden': 'true' });
  private readonly cards = new Map<
    number,
    { card: HTMLElement; name: HTMLElement; hp: HTMLElement; en: HTMLElement; duel: HTMLElement; down: HTMLElement; bar: HTMLElement }
  >();

  update(views: CoopCardView[]): void {
    const seen = new Set<number>();
    for (const v of views) {
      seen.add(v.index);
      const c = this.cards.get(v.index) ?? this.make(v.index);
      // Guests get the card top-left of their view; P1 only the banner (its HUD shows the rest).
      c.card.classList.toggle('coop-host', v.index === 0);
      c.card.style.left = `${v.rect.x}px`;
      c.card.style.top = `${v.rect.y}px`;
      c.card.style.width = `${v.rect.w}px`;
      c.card.style.height = `${v.rect.h}px`;
      c.name.textContent = t('interface.coopHud.update.j_nv', { valor: v.index + 1, nome: v.name, level: v.level });
      c.hp.style.width = `${Math.max(0, Math.min(100, (v.hp / Math.max(1, v.maxHp)) * 100)).toFixed(1)}%`;
      c.en.style.width = `${Math.max(0, Math.min(100, (v.energy / Math.max(1, v.maxEnergy)) * 100)).toFixed(1)}%`;
      c.duel.classList.toggle('hidden', v.duel === null);
      if (v.duel !== null) c.duel.style.setProperty('--duel', `${(v.duel * 100).toFixed(1)}%`);
      c.down.classList.toggle('hidden', v.down <= 0);
      if (v.down > 0) {
        c.down.firstChild!.textContent =
          v.revive > 0 ? t('interface.coopHud.update.reerguendo') : t('interface.coopHud.update.caido_s_parceiro_perto', { n: Math.ceil(v.down) });
        c.bar.style.width = `${((v.revive / REVIVE_TIME) * 100).toFixed(1)}%`;
      }
    }
    for (const [i, c] of this.cards) {
      if (seen.has(i)) continue;
      c.card.remove();
      this.cards.delete(i);
    }
  }

  clear(): void {
    this.update([]);
  }

  private make(index: number) {
    const name = el('span', { class: 'coop-name' });
    const hp = el('i', { class: 'coop-hp' });
    const en = el('i', { class: 'coop-en' });
    const duel = el('div', { class: 'coop-duel hidden' }, el('span', {}, t('interface.coopHud.make.duelo')));
    const bar = el('i', { class: 'coop-revive-fill' });
    const down = el('div', { class: 'coop-down hidden' }, el('span', {}), el('b', { class: 'coop-revive' }, bar));
    const card = el(
      'div',
      { class: 'coop-view', 'data-hero': String(index) },
      el('div', { class: 'coop-card' }, name, el('b', { class: 'coop-bar' }, hp), el('b', { class: 'coop-bar energy' }, en), duel),
      down,
    );
    this.root.append(card);
    const c = { card, name, hp, en, duel, down, bar };
    this.cards.set(index, c);
    return c;
  }
}
