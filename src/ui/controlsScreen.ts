import type { ActionId, Bindings } from '../input/bindings';
import { DEVICE_LABEL, INPUT_DEVICES, promptFor, type InputDevice, type Prompt } from '../input/prompts';
import { el, Screen } from './dom';
import { keyChip } from './keyChip';

import { t, L, ativarTextos } from '../i18n';
type Row = { label: string; actions?: ActionId[]; fixed?: Record<InputDevice, string> };

const GROUPS: Array<{ title: string; rows: Row[] }> = [
  {
    title: L('interface.controlsScreen.groups.0.title'),
    rows: [
      { label: L('interface.controlsScreen.groups.0.rows.0.label'), actions: ['frente', 'esquerda', 'tras', 'direita'] },
      { label: L('interface.controlsScreen.groups.0.rows.1.label'), actions: ['correr'] },
      { label: L('interface.controlsScreen.groups.0.rows.2.label'), actions: ['pular'] },
      {
        label: L('interface.controlsScreen.groups.0.rows.3.label'),
        fixed: {
          teclado: L('interface.controlsScreen.groups.0.rows.3.fixed.teclado'),
          controle: L('interface.controlsScreen.groups.0.rows.3.fixed.controle'),
          toque: L('interface.controlsScreen.groups.0.rows.3.fixed.toque'),
        },
      },
      {
        label: L('interface.controlsScreen.groups.0.rows.4.label'),
        fixed: { teclado: L('interface.controlsScreen.groups.0.rows.4.fixed.teclado'), controle: '—', toque: '—' },
      },
    ],
  },
  {
    title: L('interface.controlsScreen.groups.1.title'),
    rows: [
      { label: L('interface.controlsScreen.groups.1.rows.0.label'), actions: ['atacar'] },
      { label: L('interface.controlsScreen.groups.1.rows.1.label'), actions: ['golpePesado'] },
      { label: L('interface.controlsScreen.groups.1.rows.2.label'), actions: ['magia1', 'magia2', 'habilidade1', 'habilidade2'] },
      { label: L('interface.controlsScreen.groups.1.rows.3.label'), actions: ['esquivar'] },
      { label: L('interface.controlsScreen.groups.1.rows.4.label'), actions: ['aparar'] },
      { label: L('interface.controlsScreen.groups.1.rows.5.label'), actions: ['travarAlvo'] },
    ],
  },
  {
    title: L('interface.controlsScreen.groups.2.title'),
    rows: [
      { label: L('interface.controlsScreen.groups.2.rows.0.label'), actions: ['interagir'] },
      { label: L('interface.controlsScreen.groups.2.rows.1.label'), actions: ['descansar'] },
      { label: L('interface.controlsScreen.groups.2.rows.2.label'), actions: ['comer', 'beber'] },
      { label: L('interface.controlsScreen.groups.2.rows.3.label'), actions: ['emote'] },
      { label: L('interface.controlsScreen.groups.2.rows.4.label'), actions: ['foto'] },
    ],
  },
  {
    title: L('interface.controlsScreen.groups.3.title'),
    rows: [
      { label: L('interface.controlsScreen.groups.3.rows.0.label'), actions: ['bolsa'] },
      { label: L('interface.controlsScreen.groups.3.rows.1.label'), actions: ['equipamento'] },
      { label: L('interface.controlsScreen.groups.3.rows.2.label'), actions: ['habilidades'] },
      { label: L('interface.controlsScreen.groups.3.rows.3.label'), actions: ['mapa'] },
      { label: L('interface.controlsScreen.groups.3.rows.4.label'), actions: ['diario'] },
      { label: L('interface.controlsScreen.groups.3.rows.5.label'), actions: ['pausar'] },
      {
        label: L('interface.controlsScreen.groups.3.rows.6.label'),
        fixed: {
          teclado: L('interface.controlsScreen.groups.3.rows.6.fixed.teclado'),
          controle: L('interface.controlsScreen.groups.3.rows.6.fixed.controle'),
          toque: L('interface.controlsScreen.groups.3.rows.6.fixed.toque'),
        },
      },
    ],
  },
];

export interface ControlsActions {
  bindings: () => Bindings;
  device: () => InputDevice;
  onRemap: () => void;
  close: () => void;
}

/** Every control on the three devices (phase 20), opening on the one in use. */
export class ControlsScreen extends Screen {
  private shown: InputDevice = 'teclado';
  private readonly tabs: HTMLElement;
  private readonly body: HTMLElement;

  constructor(private readonly actions: ControlsActions) {
    const tabs = el('div', { class: 'forge-tabs controls-tabs', role: 'tablist' });
    const body = el('div', { class: 'controls-body' });
    super(
      'controls-screen',
      el(
        'div',
        { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'controls-title' },
        el('h2', { id: 'controls-title' }, L('interface.controlsScreen.fixo.controles')),
        tabs,
        body,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-ghost', type: 'button', 'data-action': 'remapear', onclick: () => actions.onRemap() },
            L('interface.controlsScreen.fixo.trocar_teclas'),
          ),
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar', onclick: () => actions.close() },
            L('interface.controlsScreen.fixo.fechar'),
          ),
        ),
      ),
    );
    this.tabs = tabs;
    this.body = body;
  }

  override show(): void {
    this.shown = this.actions.device();
    this.render();
    super.show();
  }

  get device(): InputDevice {
    return this.shown;
  }

  render(): void {
    const b = this.actions.bindings();
    const using = this.actions.device();
    this.tabs.replaceChildren(
      ...INPUT_DEVICES.map((d) =>
        el(
          'button',
          {
            class: `tab ${d === this.shown ? 'active' : ''}`,
            type: 'button',
            role: 'tab',
            'aria-selected': String(d === this.shown),
            'data-device': d,
            onclick: () => {
              this.shown = d;
              this.render();
            },
          },
          DEVICE_LABEL[d],
          d === using ? el('small', { class: 'tab-badge' }, t('interface.controlsScreen.render.uso')) : null,
        ),
      ),
    );
    const caps = (row: Row): HTMLElement[] => {
      if (row.fixed) return [el('span', { class: 'controls-text' }, row.fixed[this.shown])];
      const seen = new Set<string>();
      const out: HTMLElement[] = [];
      for (const a of row.actions ?? []) {
        const p: Prompt = promptFor(this.shown, b, a);
        if (seen.has(p.text)) continue;
        seen.add(p.text);
        out.push(p.kind === 'route' || (p.kind === 'touch' && p.text.length > 3) ? el('span', { class: 'controls-text' }, p.text) : keyChip(p));
        if (p.nota) out.push(el('span', { class: 'controls-text' }, ` (${p.nota})`));
      }
      return out;
    };
    this.body.replaceChildren(
      ...GROUPS.map((g) =>
        el(
          'section',
          { class: 'controls-group' },
          el('h3', {}, g.title),
          ...g.rows.map((r) =>
            el('div', { class: 'controls-row' }, el('span', { class: 'controls-label' }, r.label), el('span', { class: 'controls-caps' }, ...caps(r))),
          ),
        ),
      ),
    );
  }
}

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(GROUPS);
