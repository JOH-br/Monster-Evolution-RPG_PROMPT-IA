import { QUALITY_LABEL } from '../core/quality';
import {
  DIFFICULTIES,
  DIFFICULTY_LABEL,
  HUD_MODES,
  HUD_MODE_LABEL,
  QUALITIES,
  SAIDAS_DE_SOM,
  SAIDA_DE_SOM_LABEL,
  SENSITIVITY_MAX,
  SENSITIVITY_MIN,
  TEXT_SCALE_MAX,
  TEXT_SCALE_MIN,
  TOUCH_MODES,
  type Settings,
  type TouchMode,
} from '../core/settings';
import { ACTION_IDS, ACTION_LABEL, DEFAULT_BINDINGS, GAMEPAD_BUTTONS, GAMEPAD_LABEL, keyName, rebind, type ActionId } from '../input/bindings';
import { el, Screen } from './dom';

const TOUCH_LABEL: Record<TouchMode, string> = { auto: 'Automático', sempre: 'Sempre', nunca: 'Nunca' };

export interface SettingsActions {
  get: () => Settings;
  /** Receives a full new settings object; the caller saves and applies it. */
  change: (next: Settings) => void;
  reset: () => void;
  close: () => void;
  /** Phase 20: the controls screen and showing the tips again. */
  openControls?: () => void;
  resetTips?: () => void;
}

/** Settings modal: audio, graphics and controls. Every change applies at once and is saved. */
export class SettingsPanel extends Screen {
  private readonly body: HTMLElement;
  /** Action waiting for its new key. */
  private capturing: ActionId | null = null;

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
    // Key capture for remapping runs before the game's own key handling.
    window.addEventListener(
      'keydown',
      (e) => {
        if (!this.capturing || !this.visible) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        const action = this.capturing;
        this.capturing = null;
        if (e.code !== 'Escape') this.update((n) => (n.controls.bindings = rebind(n.controls.bindings, action, e.code)));
        this.render();
      },
      true,
    );
  }

  override hide(): void {
    this.capturing = null;
    super.hide();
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
        this.slider('Ambiente', 'vol-ambiente', s.audio.ambience, (v) => this.update((n) => (n.audio.ambience = v))),
        this.slider('Vozes', 'vol-vozes', s.audio.voice, (v) => this.update((n) => (n.audio.voice = v))),
        this.slider('Interface', 'vol-interface', s.audio.ui, (v) => this.update((n) => (n.audio.ui = v))),
        this.segmented(
          'Saída',
          'saida-som',
          SAIDAS_DE_SOM.map((o) => ({ value: o, label: SAIDA_DE_SOM_LABEL[o] })),
          s.audio.saida,
          (v) => this.update((n) => (n.audio.saida = v)),
        ),
        el('p', { class: 'hint' }, 'Celular: menos graves e mais compressão, para ouvir bem no alto-falante. Automática escolhe pelo aparelho.'),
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
        el('h3', {}, 'Interface'),
        this.segmented(
          'HUD',
          'hud',
          HUD_MODES.map((m) => ({ value: m, label: HUD_MODE_LABEL[m] })),
          s.ui.hud,
          (v) => this.update((n) => (n.ui.hud = v)),
        ),
        el('p', { class: 'hint' }, 'Compacto: painel menor, só ícones. Mínimo: só vida e energia, e a barra de ações some fora de combate.'),
        this.toggle('Dicas na primeira vez', 'dicas', s.ui.tips, (v) => this.update((n) => (n.ui.tips = v))),
        el(
          'div',
          { class: 'panel-actions settings-inline' },
          this.actions.resetTips
            ? el(
                'button',
                { class: 'btn btn-small btn-ghost', type: 'button', 'data-action': 'rever-dicas', onclick: () => this.actions.resetTips?.() },
                'Rever as dicas',
              )
            : null,
          this.actions.openControls
            ? el(
                'button',
                { class: 'btn btn-small', type: 'button', 'data-action': 'ver-controles', onclick: () => this.actions.openControls?.() },
                'Ver controles',
              )
            : null,
        ),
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
        this.toggle('Correr com um toque (em vez de segurar)', 'correr-alternar', s.controls.sprintToggle, (v) =>
          this.update((n) => (n.controls.sprintToggle = v)),
        ),
        this.toggle('Travar alvo só enquanto segura a tecla', 'travar-segurando', s.controls.lockHold, (v) => this.update((n) => (n.controls.lockHold = v))),
        this.toggle('Segurar ataque ou ativa repete o golpe', 'segurar-repete', s.controls.holdRepeat, (v) => this.update((n) => (n.controls.holdRepeat = v))),
      ),
      el(
        'section',
        { class: 'settings-group' },
        el('h3', {}, 'Jogo e acessibilidade'),
        this.segmented(
          'Dificuldade',
          'dificuldade',
          DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] })),
          s.game.difficulty,
          (v) => this.update((n) => (n.game.difficulty = v)),
        ),
        el('p', { class: 'hint' }, 'Pode trocar a qualquer hora. Fácil: inimigos mais frágeis e menos dano recebido.'),
        this.toggle('Alto contraste (painéis escuros e bordas brancas)', 'alto-contraste', s.access.highContrast, (v) =>
          this.update((n) => (n.access.highContrast = v)),
        ),
        this.toggle('Modo assistido (metade do dano e da fome e sede, mira mais ampla)', 'assistido', s.access.assist, (v) =>
          this.update((n) => (n.access.assist = v)),
        ),
        this.range(
          'Tamanho do texto',
          'tamanho-texto',
          s.access.textScale,
          TEXT_SCALE_MIN,
          TEXT_SCALE_MAX,
          0.05,
          (v) => `${Math.round(v * 100)}%`,
          (v) => this.update((n) => (n.access.textScale = v)),
        ),
        this.toggle('Reduzir movimento (sem giros e animações fortes)', 'reduzir-movimento', s.access.reduceMotion, (v) =>
          this.update((n) => (n.access.reduceMotion = v)),
        ),
        this.toggle('Tremor de câmera em impactos', 'tremor', s.access.screenShake, (v) => this.update((n) => (n.access.screenShake = v))),
        this.toggle('Brilho nas magias (bloom)', 'bloom', s.graphics.bloom, (v) => this.update((n) => (n.graphics.bloom = v))),
        this.toggle('Qualidade automática (baixa sozinha se o jogo ficar lento)', 'qualidade-auto', s.graphics.autoQuality, (v) =>
          this.update((n) => (n.graphics.autoQuality = v)),
        ),
      ),
      this.keysGroup(s),
      el(
        'section',
        { class: 'settings-group' },
        el('h3', {}, 'Controle (gamepad)'),
        el(
          'p',
          { class: 'hint' },
          'Analógico esquerdo move, direito gira a câmera. L3 alterna correr. Nos menus: direcional ou analógico navega, A confirma, B volta, LB/RB trocam de aba.',
        ),
        el(
          'ul',
          { class: 'pad-map' },
          ...Object.entries(GAMEPAD_BUTTONS).map(([i, a]) => el('li', {}, el('b', {}, GAMEPAD_LABEL[Number(i)]), ` ${ACTION_LABEL[a as ActionId]}`)),
        ),
      ),
    );
  }

  /** Remapping: click an action, then press the new key. A key already in use swaps places. */
  private keysGroup(s: Settings): HTMLElement {
    const rows = ACTION_IDS.map((id) => {
      const keys = s.controls.bindings[id];
      const waiting = this.capturing === id;
      return el(
        'div',
        { class: 'key-row' },
        el('span', { class: 'field-label' }, ACTION_LABEL[id]),
        el(
          'button',
          {
            class: `btn btn-small key-btn ${waiting ? 'waiting' : ''}`,
            type: 'button',
            'data-key-action': id,
            onclick: () => {
              this.capturing = id;
              this.render();
            },
          },
          waiting ? 'Pressione uma tecla…' : keys.map(keyName).join(' / '),
        ),
      );
    });
    return el(
      'section',
      { class: 'settings-group' },
      el('h3', {}, 'Teclas'),
      el('p', { class: 'hint' }, 'Clique numa ação e aperte a nova tecla (Esc cancela). Esc sempre pausa.'),
      el('div', { class: 'key-list' }, ...rows),
      el(
        'button',
        {
          class: 'btn btn-small btn-ghost',
          type: 'button',
          'data-action': 'teclas-padrao',
          onclick: () => {
            this.update((n) => (n.controls.bindings = structuredClone(DEFAULT_BINDINGS)));
            this.render();
          },
        },
        'Teclas padrão',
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
      const btn = el('button', { type: 'button', role: 'radio', 'aria-checked': String(opt.value === current), 'data-value': opt.value }, opt.label);
      btn.addEventListener('click', () => {
        for (const b of group.querySelectorAll('button')) b.setAttribute('aria-checked', String(b === btn));
        onChange(opt.value);
      });
      group.append(btn);
    }
    return el('div', { class: 'field' }, el('span', { class: 'field-label' }, label), group);
  }
}
