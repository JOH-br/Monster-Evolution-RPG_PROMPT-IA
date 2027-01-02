import { L, ativarTextos } from '../i18n';
/**
 * Gamepad navigation of menus (phase 20): the d-pad or the left stick moves the focus to the
 * nearest control in that direction, A presses, B goes back, LB/RB switch tabs, the right stick
 * scrolls, and left/right change sliders and lists in place.
 */
export type NavDir = 'up' | 'down' | 'left' | 'right';

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

/**
 * Index of the best candidate from `from` in `dir`, or -1. Candidates must lie ahead in that
 * direction; the score weighs distance along the axis plus twice the sideways offset, with a
 * bonus for boxes that overlap on the other axis (same row or column).
 */
export function pickSpatial(from: Box, cands: readonly Box[], dir: NavDir): number {
  const cx = from.x + from.w / 2;
  const cy = from.y + from.h / 2;
  let best = -1;
  let bestScore = Infinity;
  cands.forEach((b, i) => {
    const bx = b.x + b.w / 2;
    const by = b.y + b.h / 2;
    let along: number;
    let side: number;
    let overlap: boolean;
    if (dir === 'up' || dir === 'down') {
      along = dir === 'down' ? b.y - (from.y + from.h) : from.y - (b.y + b.h);
      if ((dir === 'down' ? by - cy : cy - by) <= 1) return;
      side = Math.abs(bx - cx);
      overlap = b.x < from.x + from.w && b.x + b.w > from.x;
    } else {
      along = dir === 'right' ? b.x - (from.x + from.w) : from.x - (b.x + b.w);
      if ((dir === 'right' ? bx - cx : cx - bx) <= 1) return;
      side = Math.abs(by - cy);
      overlap = b.y < from.y + from.h && b.y + b.h > from.y;
    }
    const score = Math.max(0, along) + side * (overlap ? 0.5 : 2) + (overlap ? 0 : 40);
    if (score < bestScore) {
      bestScore = score;
      best = i;
    }
  });
  return best;
}

const FOCUSABLE = L('interface.padNav.focusable');

const visible = (n: HTMLElement) => n.getClientRects().length > 0 && getComputedStyle(n).visibility !== 'hidden';

const boxOf = (n: HTMLElement): Box => {
  const r = n.getBoundingClientRect();
  return { x: r.left, y: r.top, w: r.width, h: r.height };
};

export class PadNavigator {
  private repeat = 0;
  private held: NavDir | null = null;

  constructor(private readonly onBack: () => void) {}

  /** The open screen on top, or null. */
  top(): HTMLElement | null {
    const screens = [...document.querySelectorAll<HTMLElement>('#ui .screen:not(.hidden)')];
    return screens[screens.length - 1] ?? null;
  }

  items(root: HTMLElement): HTMLElement[] {
    return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);
  }

  /** Focus inside the top screen, or its first control (the primary one if any). */
  current(root: HTMLElement): HTMLElement | null {
    const a = document.activeElement as HTMLElement | null;
    if (a && root.contains(a) && a !== root && visible(a)) return a;
    const items = this.items(root);
    const first = items.find((n) => n.classList.contains('btn-primary')) ?? items[0] ?? null;
    first?.focus({ preventScroll: true });
    return null;
  }

  /** One button pressed (standard mapping index). */
  button(b: number): void {
    if (b === 1 || b === 9) {
      this.onBack();
      return;
    }
    const root = this.top();
    if (!root) return;
    if (b === 4 || b === 5) {
      this.tab(root, b === 4 ? -1 : 1);
      return;
    }
    const dir: NavDir | null = b === 12 ? 'up' : b === 13 ? 'down' : b === 14 ? 'left' : b === 15 ? 'right' : null;
    if (dir) {
      this.move(dir);
      return;
    }
    if (b === 0) {
      const cur = this.current(root);
      if (cur) cur.click();
      else this.current(root)?.click();
    }
  }

  /** Left stick: moves with auto-repeat. Right stick y: scrolls. */
  sticks(x: number, y: number, scrollY: number, dt: number): void {
    const root = this.top();
    if (!root) {
      this.held = null;
      return;
    }
    const mag = Math.hypot(x, y);
    const dir: NavDir | null = mag < 0.5 ? null : Math.abs(x) > Math.abs(y) ? (x > 0 ? 'right' : 'left') : y > 0 ? 'up' : 'down';
    if (dir !== this.held) {
      this.held = dir;
      this.repeat = 0.38;
      if (dir) this.move(dir);
    } else if (dir) {
      this.repeat -= dt;
      if (this.repeat <= 0) {
        this.repeat = 0.12;
        this.move(dir);
      }
    }
    if (Math.abs(scrollY) > 0.25) {
      const host = this.scrollHost(root);
      host?.scrollBy({ top: scrollY * 900 * dt });
    }
  }

  move(dir: NavDir): void {
    const root = this.top();
    if (!root) return;
    const cur = this.current(root);
    if (!cur) return;
    // Sliders and lists change in place with left and right.
    if ((dir === 'left' || dir === 'right') && cur instanceof HTMLInputElement && cur.type === 'range') {
      const step = Number(cur.step) || 1;
      const v = Number(cur.value) + (dir === 'right' ? step : -step);
      cur.value = String(Math.min(Number(cur.max), Math.max(Number(cur.min), v)));
      cur.dispatchEvent(new Event('input', { bubbles: true }));
      cur.dispatchEvent(new Event('change', { bubbles: true }));
      return;
    }
    if ((dir === 'left' || dir === 'right') && cur instanceof HTMLSelectElement) {
      const i = Math.min(cur.options.length - 1, Math.max(0, cur.selectedIndex + (dir === 'right' ? 1 : -1)));
      if (i !== cur.selectedIndex) {
        cur.selectedIndex = i;
        cur.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return;
    }
    const items = this.items(root).filter((n) => n !== cur);
    const i = pickSpatial(boxOf(cur), items.map(boxOf), dir);
    if (i < 0) return;
    items[i].focus({ preventScroll: true });
    items[i].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  /** LB/RB: the previous or next tab of the screen's tab list. */
  private tab(root: HTMLElement, step: number): void {
    const tabs = [...root.querySelectorAll<HTMLElement>('[role=tab]')].filter(visible);
    if (!tabs.length) return;
    let i = tabs.findIndex((t) => t.classList.contains('active') || t.getAttribute('aria-selected') === 'true');
    if (i < 0) i = 0;
    const next = tabs[(i + step + tabs.length) % tabs.length];
    next.click();
    // The click may rebuild the list: focus the tab that is active now.
    const again = [...root.querySelectorAll<HTMLElement>('[role=tab]')].find(
      (t) => t.classList.contains('active') || t.getAttribute('aria-selected') === 'true',
    );
    (again ?? next).focus({ preventScroll: true });
  }

  private scrollHost(root: HTMLElement): HTMLElement | null {
    let n: HTMLElement | null = (document.activeElement as HTMLElement | null) ?? null;
    while (n && n !== root) {
      if (n.scrollHeight > n.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n;
      n = n.parentElement;
    }
    const all = [root, ...root.querySelectorAll<HTMLElement>('*')];
    return all.find((x) => x.scrollHeight > x.clientHeight + 4 && /(auto|scroll)/.test(getComputedStyle(x).overflowY)) ?? null;
  }
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(FOCUSABLE);
