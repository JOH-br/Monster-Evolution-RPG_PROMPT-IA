import { el } from './dom';

/** Phase 1 HUD: where you are, the air temperature, FPS and a pause button. Bars arrive in phase 2. */
export class Hud {
  readonly root: HTMLElement;
  private readonly biomeDot: HTMLElement;
  private readonly biomeName: HTMLElement;
  private readonly temp: HTMLElement;
  private readonly fps: HTMLElement;
  private readonly hint: HTMLElement;

  constructor(onPause: () => void) {
    this.biomeDot = el('span', { class: 'hud-dot' });
    this.biomeName = el('span', { class: 'hud-biome-name' });
    this.temp = el('span', { class: 'hud-temp' });
    this.fps = el('span', { class: 'hud-fps hidden' });
    this.hint = el('div', { class: 'hud-hint hidden' });
    this.root = el(
      'div',
      { class: 'hud hidden' },
      el('div', { class: 'hud-location' }, this.biomeDot, this.biomeName, el('span', { class: 'hud-sep' }, '·'), this.temp),
      el(
        'div',
        { class: 'hud-top-right' },
        this.fps,
        el('button', { class: 'hud-pause', type: 'button', 'aria-label': 'Pausar', 'data-action': 'pausar', onclick: () => onPause() }, el('span'), el('span')),
      ),
      this.hint,
    );
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
  }

  setLocation(name: string, color: string, temperatureC: number): void {
    if (this.biomeName.textContent !== name) {
      this.biomeName.textContent = name;
      this.biomeDot.style.background = color;
    }
    this.temp.textContent = `${Math.round(temperatureC)} °C`;
  }

  setFps(value: number | null): void {
    this.fps.classList.toggle('hidden', value === null);
    if (value !== null) this.fps.textContent = `${value} FPS`;
  }

  setHint(text: string | null): void {
    this.hint.classList.toggle('hidden', !text);
    if (text) this.hint.textContent = text;
  }
}
