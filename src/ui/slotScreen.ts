import type { SaveSummary, SlotId } from '../systems/save';
import { el, Screen } from './dom';

import { t as tr, L } from '../i18n';
export interface SlotActions {
  list: () => Array<{ slot: SlotId; summary: SaveSummary | null }>;
  play: (slot: SlotId) => void;
  fresh: (slot: SlotId) => void;
  remove: (slot: SlotId) => void;
  exportSlot: (slot: SlotId) => void;
  importInto: (slot: SlotId, text: string) => boolean;
  back: () => void;
}

const when = (t: number) => new Date(t).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

/** Three save slots: play, start over, delete, export to a file or import one. */
export class SlotScreen extends Screen {
  private readonly list: HTMLElement;
  private readonly msg: HTMLElement;
  private readonly file: HTMLInputElement;
  private importTarget: SlotId = 1;

  constructor(private readonly actions: SlotActions) {
    const list = el('div', { class: 'slot-list' });
    const msg = el('p', { class: 'slot-msg', role: 'status' });
    const file = el('input', { type: 'file', accept: '.json,application/json', class: 'hidden', 'data-action': 'arquivo-save' });
    super(
      'slot-screen',
      el(
        'div',
        { class: 'panel', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'slot-title' },
        el('h2', { id: 'slot-title' }, L('interface.slotScreen.fixo.slots_save')),
        el('p', { class: 'hint' }, L('interface.slotScreen.fixo.cada_slot_guarda_monstro')),
        msg,
        list,
        file,
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'voltar-slots', onclick: () => actions.back() },
            L('interface.slotScreen.fixo.voltar'),
          ),
        ),
      ),
    );
    this.list = list;
    this.msg = msg;
    this.file = file;
    file.addEventListener('change', () => {
      const f = file.files?.[0];
      file.value = '';
      if (!f) return;
      f.text().then((text) => this.finishImport(text));
    });
  }

  override show(): void {
    this.render();
    super.show();
  }

  setMessage(text: string): void {
    this.msg.textContent = text;
  }

  /** Imports text into the chosen slot (also used by automated checks, without a file dialog). */
  finishImport(text: string): void {
    const ok = this.actions.importInto(this.importTarget, text);
    this.setMessage(
      ok
        ? tr('interface.slotScreen.finishImport.save_importado_slot', { importTarget: this.importTarget })
        : tr('interface.slotScreen.finishImport.esse_arquivo_nao_save'),
    );
    this.render();
  }

  render(): void {
    this.list.replaceChildren(
      ...this.actions.list().map(({ slot, summary }) => {
        const confirmRow = el('div', { class: 'slot-confirm hidden' });
        const ask = (text: string, yes: string, go: () => void) => {
          confirmRow.replaceChildren(
            el('span', {}, text),
            el(
              'button',
              { class: 'btn btn-small', type: 'button', 'data-action': 'cancelar', onclick: () => confirmRow.classList.add('hidden') },
              tr('interface.slotScreen.ask.cancelar'),
            ),
            el('button', { class: 'btn btn-small btn-danger', type: 'button', 'data-action': 'confirmar', onclick: go }, yes),
          );
          confirmRow.classList.remove('hidden');
        };
        return el(
          'section',
          { class: `slot-card ${summary ? '' : 'empty'}`, 'data-slot': String(slot) },
          el(
            'div',
            { class: 'slot-head' },
            el('strong', {}, tr('interface.slotScreen.render.slot', { slot })),
            summary
              ? el(
                  'span',
                  {},
                  tr('interface.slotScreen.render.nv', {
                    nome: summary.name,
                    valor: summary.name !== summary.species ? ` (${summary.species})` : '',
                    level: summary.level,
                    when: when(summary.savedAt),
                  }),
                )
              : el('span', { class: 'muted' }, tr('interface.slotScreen.render.vazio')),
          ),
          el(
            'div',
            { class: 'slot-actions' },
            summary
              ? el(
                  'button',
                  { class: 'btn btn-small btn-primary', type: 'button', 'data-action': 'jogar-slot', onclick: () => this.actions.play(slot) },
                  tr('interface.slotScreen.render.jogar'),
                )
              : null,
            el(
              'button',
              {
                class: 'btn btn-small',
                type: 'button',
                'data-action': 'novo-slot',
                onclick: () =>
                  summary
                    ? ask(tr('interface.slotScreen.render.apagar_este_monstro_comecar'), tr('interface.slotScreen.render.comecar_novo'), () =>
                        this.actions.fresh(slot),
                      )
                    : this.actions.fresh(slot),
              },
              tr('interface.slotScreen.render.novo_jogo'),
            ),
            summary
              ? el(
                  'button',
                  { class: 'btn btn-small', type: 'button', 'data-action': 'exportar-slot', onclick: () => this.actions.exportSlot(slot) },
                  tr('interface.slotScreen.render.exportar'),
                )
              : null,
            el(
              'button',
              {
                class: 'btn btn-small',
                type: 'button',
                'data-action': 'importar-slot',
                onclick: () => {
                  this.importTarget = slot;
                  this.file.click();
                },
              },
              tr('interface.slotScreen.render.importar'),
            ),
            summary
              ? el(
                  'button',
                  {
                    class: 'btn btn-small btn-ghost',
                    type: 'button',
                    'data-action': 'apagar-slot',
                    onclick: () =>
                      ask(tr('interface.slotScreen.render.apagar_este_save_sempre'), tr('interface.slotScreen.render.apagar'), () => {
                        this.actions.remove(slot);
                        this.render();
                      }),
                  },
                  tr('interface.slotScreen.render.apagar'),
                )
              : null,
          ),
          confirmRow,
        );
      }),
    );
  }

  /** For tests: pick the slot that the next import goes to. */
  setImportTarget(slot: SlotId): void {
    this.importTarget = slot;
  }
}
