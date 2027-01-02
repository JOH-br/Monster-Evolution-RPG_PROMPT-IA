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

import { t, L, ativarTextos, IDIOMAS, NOME_DO_IDIOMA } from '../i18n';
import { MODOS_DALTONISMO, type ModoDaltonismo } from '../core/daltonismo';
const TOUCH_LABEL: Record<TouchMode, string> = {
  auto: L('interface.settingsPanel.touchLabel.auto'),
  sempre: L('interface.settingsPanel.touchLabel.sempre'),
  nunca: L('interface.settingsPanel.touchLabel.nunca'),
};

export interface SettingsActions {
  get: () => Settings;
  /** Receives a full new settings object; the caller saves and applies it. */
  change: (next: Settings) => void;
  reset: () => void;
  close: () => void;
  /** Phase 20: the controls screen and showing the tips again. */
  openControls?: () => void;
  resetTips?: () => void;
  /** Fase 39: arrastar os botões de toque e voltar à posição padrão. */
  arrangeTouch?: () => void;
  resetTouch?: () => void;
}

function rotuloDaltonismo(m: ModoDaltonismo): string {
  return t(`interface.settingsPanel.acesso.modo.${m}`);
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
        el('h2', { id: 'settings-title' }, L('interface.settingsPanel.fixo.configuracoes')),
        body,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-ghost', type: 'button', 'data-action': 'restaurar', onclick: () => actions.reset() },
            L('interface.settingsPanel.fixo.restaurar_padrao'),
          ),
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar', onclick: () => actions.close() },
            L('interface.settingsPanel.fixo.fechar'),
          ),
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
        el('h3', {}, t('interface.settingsPanel.render.audio')),
        this.slider(t('interface.settingsPanel.render.volume_geral'), 'vol-geral', s.audio.master, (v) => this.update((n) => (n.audio.master = v))),
        this.slider(t('interface.settingsPanel.render.musica'), 'vol-musica', s.audio.music, (v) => this.update((n) => (n.audio.music = v))),
        this.slider(t('interface.settingsPanel.render.efeitos'), 'vol-efeitos', s.audio.sfx, (v) => this.update((n) => (n.audio.sfx = v))),
        this.slider(t('interface.settingsPanel.render.ambiente'), 'vol-ambiente', s.audio.ambience, (v) => this.update((n) => (n.audio.ambience = v))),
        this.slider(t('interface.settingsPanel.render.vozes'), 'vol-vozes', s.audio.voice, (v) => this.update((n) => (n.audio.voice = v))),
        this.slider(t('interface.settingsPanel.render.interface'), 'vol-interface', s.audio.ui, (v) => this.update((n) => (n.audio.ui = v))),
        this.segmented(
          t('interface.settingsPanel.render.saida'),
          'saida-som',
          SAIDAS_DE_SOM.map((o) => ({ value: o, label: SAIDA_DE_SOM_LABEL[o] })),
          s.audio.saida,
          (v) => this.update((n) => (n.audio.saida = v)),
        ),
        el('p', { class: 'hint' }, t('interface.settingsPanel.render.celular_menos_graves_mais')),
      ),
      el(
        'section',
        { class: 'settings-group' },
        el('h3', {}, t('interface.settingsPanel.render.graficos')),
        this.segmented(
          t('interface.settingsPanel.render.qualidade'),
          'qualidade',
          QUALITIES.map((q) => ({ value: q, label: QUALITY_LABEL[q] })),
          s.graphics.quality,
          (v) => this.update((n) => (n.graphics.quality = v)),
        ),
        el('p', { class: 'hint' }, t('interface.settingsPanel.render.baixa_recomendada_celular_sem')),
        this.toggle(t('interface.settingsPanel.render.mostrar_fps'), 'mostrar-fps', s.graphics.showFps, (v) => this.update((n) => (n.graphics.showFps = v))),
      ),
      el(
        'section',
        { class: 'settings-group' },
        el('h3', {}, t('interface.settingsPanel.render.interface')),
        // Fase 39: o nome de cada idioma fica escrito nele mesmo, para quem não lê o idioma atual.
        this.segmented(
          t('interface.settingsPanel.idioma.rotulo'),
          'idioma',
          IDIOMAS.map((i) => ({ value: i, label: NOME_DO_IDIOMA[i] })),
          s.ui.idioma,
          (v) => this.update((n) => (n.ui.idioma = v)),
        ),
        this.segmented(
          'HUD',
          'hud',
          HUD_MODES.map((m) => ({ value: m, label: HUD_MODE_LABEL[m] })),
          s.ui.hud,
          (v) => this.update((n) => (n.ui.hud = v)),
        ),
        el('p', { class: 'hint' }, t('interface.settingsPanel.render.compacto_painel_menor_so')),
        this.toggle(t('interface.settingsPanel.render.dicas_primeira_vez'), 'dicas', s.ui.tips, (v) => this.update((n) => (n.ui.tips = v))),
        el(
          'div',
          { class: 'panel-actions settings-inline' },
          this.actions.resetTips
            ? el(
                'button',
                { class: 'btn btn-small btn-ghost', type: 'button', 'data-action': 'rever-dicas', onclick: () => this.actions.resetTips?.() },
                t('interface.settingsPanel.render.rever_dicas'),
              )
            : null,
          this.actions.openControls
            ? el(
                'button',
                { class: 'btn btn-small', type: 'button', 'data-action': 'ver-controles', onclick: () => this.actions.openControls?.() },
                t('interface.settingsPanel.render.ver_controles'),
              )
            : null,
        ),
      ),
      el(
        'section',
        { class: 'settings-group' },
        el('h3', {}, t('interface.settingsPanel.render.controles')),
        this.range(
          t('interface.settingsPanel.render.sensibilidade_camera'),
          'sensibilidade',
          s.controls.sensitivity,
          SENSITIVITY_MIN,
          SENSITIVITY_MAX,
          0.05,
          (v) => `${v.toFixed(2)}×`,
          (v) => this.update((n) => (n.controls.sensitivity = v)),
        ),
        this.toggle(t('interface.settingsPanel.render.inverter_eixo_vertical'), 'inverter-y', s.controls.invertY, (v) =>
          this.update((n) => (n.controls.invertY = v)),
        ),
        this.segmented(
          t('interface.settingsPanel.render.controles_toque'),
          'toque',
          TOUCH_MODES.map((m) => ({ value: m, label: TOUCH_LABEL[m] })),
          s.controls.touchControls,
          (v) => this.update((n) => (n.controls.touchControls = v)),
        ),
        this.toggle(t('interface.settingsPanel.render.correr_toque_vez_segurar'), 'correr-alternar', s.controls.sprintToggle, (v) =>
          this.update((n) => (n.controls.sprintToggle = v)),
        ),
        this.toggle(t('interface.settingsPanel.render.travar_alvo_so_enquanto'), 'travar-segurando', s.controls.lockHold, (v) =>
          this.update((n) => (n.controls.lockHold = v)),
        ),
        this.toggle(t('interface.settingsPanel.render.segurar_ataque_ou_ativa'), 'segurar-repete', s.controls.holdRepeat, (v) =>
          this.update((n) => (n.controls.holdRepeat = v)),
        ),
      ),
      el(
        'section',
        { class: 'settings-group' },
        el('h3', {}, t('interface.settingsPanel.render.jogo_acessibilidade')),
        this.segmented(
          t('interface.settingsPanel.render.dificuldade'),
          'dificuldade',
          DIFFICULTIES.map((d) => ({ value: d, label: DIFFICULTY_LABEL[d] })),
          s.game.difficulty,
          (v) => this.update((n) => (n.game.difficulty = v)),
        ),
        el('p', { class: 'hint' }, t('interface.settingsPanel.render.pode_trocar_qualquer_hora')),
        this.toggle(t('interface.settingsPanel.render.alto_contraste_paineis_escuros'), 'alto-contraste', s.access.highContrast, (v) =>
          this.update((n) => (n.access.highContrast = v)),
        ),
        this.toggle(t('interface.settingsPanel.render.modo_assistido_metade_dano'), 'assistido', s.access.assist, (v) =>
          this.update((n) => (n.access.assist = v)),
        ),
        this.range(
          t('interface.settingsPanel.render.tamanho_texto'),
          'tamanho-texto',
          s.access.textScale,
          TEXT_SCALE_MIN,
          TEXT_SCALE_MAX,
          0.05,
          (v) => `${Math.round(v * 100)}%`,
          (v) => this.update((n) => (n.access.textScale = v)),
        ),
        this.toggle(t('interface.settingsPanel.render.reduzir_movimento_sem_giros'), 'reduzir-movimento', s.access.reduceMotion, (v) =>
          this.update((n) => (n.access.reduceMotion = v)),
        ),
        this.segmented(
          t('interface.settingsPanel.acesso.daltonismo'),
          'daltonismo',
          MODOS_DALTONISMO.map((m) => ({ value: m, label: rotuloDaltonismo(m) })),
          s.access.daltonismo,
          (v) => this.update((n) => (n.access.daltonismo = v)),
        ),
        el('p', { class: 'hint' }, t('interface.settingsPanel.acesso.daltonismoDica')),
        this.toggle(t('interface.settingsPanel.acesso.legendas'), 'legendas', s.access.legendas, (v) => this.update((n) => (n.access.legendas = v))),
        this.toggle(t('interface.settingsPanel.acesso.vibracao'), 'vibracao', s.access.vibracao, (v) => this.update((n) => (n.access.vibracao = v))),
        this.actions.arrangeTouch
          ? el(
              'div',
              { class: 'panel-actions settings-inline' },
              el(
                'button',
                { class: 'btn btn-small', type: 'button', 'data-action': 'organizar-toque', onclick: () => this.actions.arrangeTouch?.() },
                t('interface.settingsPanel.acesso.organizarToque'),
              ),
              el(
                'button',
                { class: 'btn btn-small btn-ghost', type: 'button', 'data-action': 'toque-padrao', onclick: () => this.actions.resetTouch?.() },
                t('interface.settingsPanel.acesso.toquePadrao'),
              ),
            )
          : null,
        this.toggle(t('interface.settingsPanel.render.tremor_camera_impactos'), 'tremor', s.access.screenShake, (v) =>
          this.update((n) => (n.access.screenShake = v)),
        ),
        this.toggle(t('interface.settingsPanel.render.brilho_nas_magias_bloom'), 'bloom', s.graphics.bloom, (v) => this.update((n) => (n.graphics.bloom = v))),
        this.toggle(t('interface.settingsPanel.render.qualidade_automatica_baixa_sozinha'), 'qualidade-auto', s.graphics.autoQuality, (v) =>
          this.update((n) => (n.graphics.autoQuality = v)),
        ),
      ),
      this.keysGroup(s),
      el(
        'section',
        { class: 'settings-group' },
        el('h3', {}, t('interface.settingsPanel.render.controle_gamepad')),
        el('p', { class: 'hint' }, t('interface.settingsPanel.render.analogico_esquerdo_move_direito')),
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
          waiting ? t('interface.settingsPanel.keysGroup.pressione_tecla') : keys.map(keyName).join(' / '),
        ),
      );
    });
    return el(
      'section',
      { class: 'settings-group' },
      el('h3', {}, t('interface.settingsPanel.keysGroup.teclas')),
      el('p', { class: 'hint' }, t('interface.settingsPanel.keysGroup.clique_numa_acao_aperte')),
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
        t('interface.settingsPanel.keysGroup.teclas_padrao'),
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

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(TOUCH_LABEL);
