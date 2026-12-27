import { QUALITY_LABEL } from '../core/quality';
import {
  QUALITIES,
  SENSITIVITY_MAX,
  SENSITIVITY_MIN,
  TOUCH_MODES,
  type Settings,
  type TouchMode,
} from '../core/settings';
import { el, Screen } from './dom';

const TOUCH_LABEL: Record<TouchMode, string> = { auto: 'Automático', sempre: 'Sempre', nunca: 'Nunca' };

export interface SettingsActions {
  get: () => Settings;
  /** Receives a full new settings object; the caller saves and applies it. */
  change: (next: Settings) => void;
  reset: () => void;
  close: () => void;
}

/** Settings modal: audio, graphics and controls. Every change applies at once and is saved. */
export class SettingsPanel extends Screen {
  private readonly body: HTMLElement;

  constructor(private readonly actions: SettingsActions) {
    const body = el('div', { class: 'settings-body' });
    super(
      'settings-screen',
      el(
        'div',
        { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'settings-title' },
        el('h2', { id: 'settings-title' }, 'Configurações'),
        body,
        el(
          'div',
          { class: 'panel-actions' },
          el('button', { class: 'btn btn-ghost', type: 'button', 'data-action': 'restaurar', onclick: () => actions.reset() }, 'Restaurar padrão'),
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar', onclick: () => actions.close() }, 'Fechar'),
        ),
      ),
    );
    this.body = body;
  }

  override show(): void {
    this.render();
    super.show();
  }

  private update(mutate: (s: Settings) => void): void {
    const next = structuredClone(this.actions.get());
    mutate(next);
    this.actions.change(next);
  }

  render(): void {
    const s = this.actions.get();
    this.body.replaceChildren(
      el(
        'section',
        { class: 'settings-group' },
        el('h3', {}, 'Áudio'),
        this.slider('Volume geral', 'vol-geral', s.audio.master, (v) => this.update((n) => (n.audio.master = v))),
        this.slider('Música', 'vol-musica', s.audio.music, (v) => this.update((n) => (n.audio.music = v))),
        this.slider('Efeitos', 'vol-efeitos', s.audio.sfx, (v) => this.update((n) => (n.audio.sfx = v))),
      ),
      el(
        'section',
        { class: 'settings-group' },
        el('h3', {}, 'Gráficos'),
        this.segmented(
          'Qualidade',
          'qualidade',
          QUALITIES.map((q) => ({ value: q, label: QUALITY_LABEL[q] })),
          s.graphics.quality,
          (v) => this.update((n) => (n.graphics.quality = v)),
        ),
        el('p', { class: 'hint' }, 'Baixa é a recomendada para celular: sem sombras e menos vegetação.'),
        this.toggle('Mostrar FPS', 'mostrar-fps', s.graphics.showFps, (v) => this.update((n) => (n.graphics.showFps = v))),
      ),
      el(
        'section',
        { class: 'settings-group' },
        el('h3', {}, 'Controles'),
        this.range(
          'Sensibilidade da câmera',
          'sensibilidade',
          s.controls.sensitivity,
          SENSITIVITY_MIN,
          SENSITIVITY_MAX,
          0.05,
          (v) => `${v.toFixed(2)}×`,
          (v) => this.update((n) => (n.controls.sensitivity = v)),
        ),
        this.toggle('Inverter eixo vertical', 'inverter-y', s.controls.invertY, (v) => this.update((n) => (n.controls.invertY = v))),
        this.segmented(
          'Controles de toque',
          'toque',
          TOUCH_MODES.map((m) => ({ value: m, label: TOUCH_LABEL[m] })),
          s.controls.touchControls,
          (v) => this.update((n) => (n.controls.touchControls = v)),
        ),
        el('p', { class: 'hint' }, 'Teclado: WASD move, mouse gira a câmera, Shift corre, Espaço pula, Esc pausa.'),
      ),
    );
  }

  private slider(label: string, id: string, value: number, onInput: (v: number) => void): HTMLElement {
    return this.range(label, id, value, 0, 1, 0.01, (v) => `${Math.round(v * 100)}%`, onInput);
  }

  private range(
    label: string,
    id: string,
    value: number,
    min: number,
    max: number,
    step: number,
    format: (v: number) => string,
    onInput: (v: number) => void,
  ): HTMLElement {
    const out = el('output', { for: id }, format(value));
    const input = el('input', { id, type: 'range', min, max, step, value: String(value) });
    input.addEventListener('input', () => {
      const v = Number(input.value);
      out.textContent = format(v);
      onInput(v);
    });
    return el('label', { class: 'field', for: id }, el('span', { class: 'field-label' }, label), input, out);
  }

  private toggle(label: string, id: string, checked: boolean, onChange: (v: boolean) => void): HTMLElement {
    const input = el('input', { id, type: 'checkbox', role: 'switch', checked });
    input.addEventListener('change', () => onChange(input.checked));
    return el('label', { class: 'field field-toggle', for: id }, el('span', { class: 'field-label' }, label), input, el('span', { class: 'switch' }));
  }

  private segmented<T extends string>(
    label: string,
    id: string,
    options: Array<{ value: T; label: string }>,
    current: T,
    onChange: (v: T) => void,
  ): HTMLElement {
    const group = el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label, 'data-field': id });
    for (const opt of options) {
      const btn = el(
        'button',
        { type: 'button', role: 'radio', 'aria-checked': String(opt.value === current), 'data-value': opt.value },
        opt.label,
      );
      btn.addEventListener('click', () => {
        for (const b of group.querySelectorAll('button')) b.setAttribute('aria-checked', String(b === btn));
        onChange(opt.value);
      });
      group.append(btn);
    }
    return el('div', { class: 'field' }, el('span', { class: 'field-label' }, label), group);
  }
}
