import { el } from './dom';

import { t, L } from '../i18n';
export interface CompassMarker {
  x: number;
  z: number;
  icon: string;
  label: string;
  /** The tracked quest's marker is bigger. */
  main?: boolean;
}

export interface TrackerView {
  title: string;
  line: string;
  /** Metres to the target, if it has one. */
  distance: number | null;
}

const HALF_FOV = Math.PI / 2;
const CARDINALS: Array<[string, number, number]> = [
  ['N', 0, -1],
  ['L', 1, 0],
  ['S', 0, 1],
  ['O', -1, 0],
];

/** Compass strip (top centre), quest tracker (right) and the clock/weather chip. */
export class QuestHud {
  readonly root: HTMLElement;
  private readonly strip: HTMLElement;
  private readonly tracker: HTMLElement;
  private readonly trackTitle: HTMLElement;
  private readonly trackLine: HTMLElement;
  private readonly trackDist: HTMLElement;
  private readonly clock: HTMLElement;
  private readonly marks = new Map<string, HTMLElement>();
  private readonly cards = new Map<string, HTMLElement>();

  constructor(onTracker: () => void) {
    this.strip = el('div', { class: 'compass-strip', 'aria-hidden': 'true' });
    this.trackTitle = el('strong', { class: 'tracker-title' });
    this.trackLine = el('span', { class: 'tracker-line' });
    this.trackDist = el('span', { class: 'tracker-dist' });
    this.tracker = el(
      'button',
      {
        class: 'quest-tracker hidden',
        type: 'button',
        'data-action': 'abrir-diario',
        title: L('interface.questHud.fixo.abrir_diario'),
        onclick: () => onTracker(),
      },
      this.trackTitle,
      this.trackLine,
      this.trackDist,
    );
    this.clock = el('div', { class: 'world-clock', role: 'status' });
    this.root = el(
      'div',
      { class: 'quest-hud' },
      el('div', { class: 'compass', role: 'img', 'aria-label': L('interface.questHud.fixo.bussola') }, this.strip),
      this.clock,
      this.tracker,
    );
    for (const [k] of CARDINALS) {
      const c = el('span', { class: `compass-card ${k === 'N' ? 'north' : ''}` }, k);
      this.cards.set(k, c);
      this.strip.append(c);
    }
  }

  setVisible(on: boolean): void {
    this.root.classList.toggle('hidden', !on);
  }

  /** Places cardinals and markers for the camera yaw (forward = (−sin yaw, −cos yaw)). */
  updateCompass(yaw: number, px: number, pz: number, markers: CompassMarker[]): void {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);
    const place = (node: HTMLElement, dx: number, dz: number) => {
      const rel = Math.atan2(dx * rx + dz * rz, dx * fx + dz * fz);
      const on = Math.abs(rel) < HALF_FOV;
      node.style.display = on ? '' : 'none';
      if (on) node.style.left = `${50 + (rel / HALF_FOV) * 50}%`;
    };
    for (const [k, dx, dz] of CARDINALS) place(this.cards.get(k)!, dx, dz);
    const keep = new Set<string>();
    for (const m of markers) {
      const key = `${m.icon}${m.label}`;
      keep.add(key);
      let node = this.marks.get(key);
      if (!node) {
        node = el('span', { class: `compass-mark ${m.main ? 'main' : ''}`, title: m.label }, m.icon);
        this.marks.set(key, node);
        this.strip.append(node);
      }
      node.classList.toggle('main', !!m.main);
      place(node, m.x - px, m.z - pz);
    }
    for (const [k, node] of this.marks) {
      if (keep.has(k)) continue;
      node.remove();
      this.marks.delete(k);
    }
  }

  setTracker(v: TrackerView | null): void {
    this.tracker.classList.toggle('hidden', !v);
    if (!v) return;
    if (this.trackTitle.textContent !== v.title) this.trackTitle.textContent = v.title;
    if (this.trackLine.textContent !== v.line) this.trackLine.textContent = v.line;
    const d = v.distance === null ? '' : v.distance < 15 ? t('interface.questHud.setTracker.aqui_perto') : `${Math.round(v.distance)} m`;
    if (this.trackDist.textContent !== d) this.trackDist.textContent = d;
  }

  setClock(text: string): void {
    if (this.clock.textContent !== text) this.clock.textContent = text;
  }

  markerCount(): number {
    return this.marks.size;
  }
}
