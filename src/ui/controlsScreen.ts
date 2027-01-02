import type { ActionId, Bindings } from '../input/bindings';
import { DEVICE_LABEL, INPUT_DEVICES, promptFor, type InputDevice, type Prompt } from '../input/prompts';
import { el, Screen } from './dom';
import { keyChip } from './keyChip';

type Row = { label: string; actions?: ActionId[]; fixed?: Record<InputDevice, string> };

const GROUPS: Array<{ title: string; rows: Row[] }> = [
  {
    title: 'Movimento',
    rows: [
      { label: 'Andar', actions: ['frente', 'esquerda', 'tras', 'direita'] },
      { label: 'Correr', actions: ['correr'] },
      { label: 'Pular', actions: ['pular'] },
      { label: 'Câmera', fixed: { teclado: 'Mouse (clique na tela)', controle: 'Analógico dir.', toque: 'Arraste à direita' } },
      { label: 'Zoom', fixed: { teclado: 'Roda do mouse', controle: '—', toque: '—' } },
    ],
  },
  {
    title: 'Combate',
    rows: [
      { label: 'Golpe leve (combo)', actions: ['atacar'] },
      { label: 'Golpe pesado', actions: ['golpePesado'] },
      { label: 'Ativas 1 a 4', actions: ['magia1', 'magia2', 'habilidade1', 'habilidade2'] },
      { label: 'Esquivar', actions: ['esquivar'] },
      { label: 'Aparar', actions: ['aparar'] },
      { label: 'Travar alvo', actions: ['travarAlvo'] },
    ],
  },
  {
    title: 'Sobreviver e explorar',
    rows: [
      { label: 'Interagir', actions: ['interagir'] },
      { label: 'Descansar', actions: ['descansar'] },
      { label: 'Comer e beber', actions: ['comer', 'beber'] },
      { label: 'Emotes', actions: ['emote'] },
      { label: 'Modo foto', actions: ['foto'] },
    ],
  },
  {
    title: 'Menus',
    rows: [
      { label: 'Bolsa', actions: ['bolsa'] },
      { label: 'Equipamento', actions: ['equipamento'] },
      { label: 'Habilidades', actions: ['habilidades'] },
      { label: 'Mapa', actions: ['mapa'] },
      { label: 'Diário', actions: ['diario'] },
      { label: 'Pausar', actions: ['pausar'] },
      {
        label: 'Nos menus',
        fixed: {
          teclado: 'Mouse, Tab e Enter · Esc volta',
          controle: 'Direcional ou analógico · A confirma · B volta · LB/RB abas',
          toque: 'Toque · ✕ ou Voltar fecha',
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
        el('h2', { id: 'controls-title' }, 'Controles'),
        tabs,
        body,
        el(
          'div',
          { class: 'panel-actions' },
          el('button', { class: 'btn btn-ghost', type: 'button', 'data-action': 'remapear', onclick: () => actions.onRemap() }, 'Trocar teclas'),
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar', onclick: () => actions.close() }, 'Fechar'),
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
          d === using ? el('small', { class: 'tab-badge' }, 'em uso') : null,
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
