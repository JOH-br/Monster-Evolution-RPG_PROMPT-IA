import { MAX_PLAYERS, OFFICIAL_PLAYERS } from '../systems/coop';
import { el, Screen } from './dom';

import { t, L } from '../i18n';
export type GuestSource = 1 | 2 | 3 | 'teste';

export interface CoopPlayerView {
  index: number;
  name: string;
  level: number;
  /** "teclado e mouse" for P1, "controle 2" for a guest. */
  input: string;
  slot: string;
}

export interface CoopView {
  /** Phones and tablets: no split screen. */
  touch: boolean;
  sandbox: boolean;
  players: CoopPlayerView[];
  /** Save slots a guest can bring (not the host's, not one already in the game). */
  slots: Array<{ slot: 1 | 2 | 3; label: string; free: boolean }>;
  /** Gamepads connected and not driving a guest. */
  pads: Array<{ index: number; label: string }>;
  /** LAN (phase 14): invitations are possible (not in the sandbox, room not full). */
  lan: boolean;
}

export interface CoopActions {
  get: () => CoopView;
  join: (source: GuestSource, pad: number) => string | null;
  leave: (index: number) => void;
  /** Opens the LAN invitation (another device on the same network). */
  lan: () => void;
  close: () => void;
}

/** Pause › Co-op local: add a player on a gamepad with their own save, or send one home. */
export class CoopScreen extends Screen {
  private readonly body: HTMLElement;
  private readonly note: HTMLElement;
  private source: GuestSource | null = null;
  private pad: number | null = null;

  constructor(private readonly actions: CoopActions) {
    const body = el('div', { class: 'coop-body' });
    const note = el('p', { class: 'coop-note', role: 'status', 'aria-live': 'polite' });
    super(
      'coop-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'coop-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'coop-title' }, L('interface.coopScreen.fixo.co_op_local'))),
        body,
        note,
        el(
          'div',
          { class: 'panel-actions' },
          el('button', { class: 'btn', type: 'button', 'data-action': 'fechar-coop', onclick: () => actions.close() }, L('interface.coopScreen.fixo.fechar')),
        ),
      ),
    );
    this.body = body;
    this.note = note;
  }

  override show(): void {
    this.source = null;
    this.pad = null;
    this.note.textContent = '';
    this.render();
    super.show();
  }

  /** Redraws (pads come and go while the screen is open). */
  render(): void {
    const v = this.actions.get();
    const lanBtn = v.lan
      ? el(
          'div',
          { class: 'coop-lan' },
          el('h3', {}, t('interface.coopScreen.render.rede_local_experimental')),
          el('p', { class: 'muted' }, t('interface.coopScreen.render.outro_computador_ou_celular')),
          el(
            'button',
            { class: 'btn', type: 'button', 'data-action': 'convidar-rede', onclick: () => this.actions.lan() },
            t('interface.coopScreen.render.convidar_pela_rede'),
          ),
        )
      : null;
    if (v.touch) {
      this.body.replaceChildren(el('p', {}, t('interface.coopScreen.render.tela_dividida_so_computador')), ...(lanBtn ? [lanBtn] : []));
      return;
    }
    const full = v.players.length >= MAX_PLAYERS;
    const list = el(
      'ul',
      { class: 'coop-players' },
      ...v.players.map((p) =>
        el(
          'li',
          { class: 'coop-player', 'data-player': String(p.index) },
          el('strong', {}, `J${p.index + 1}`),
          el('span', {}, t('interface.coopScreen.render.nv', { nome: p.name, level: p.level })),
          el('small', { class: 'muted' }, `${p.input} · ${p.slot}`),
          p.index > 0
            ? el(
                'button',
                { class: 'btn btn-ghost', type: 'button', 'data-action': `sair-${p.index}`, onclick: () => this.leave(p.index) },
                t('interface.coopScreen.render.sair_salva'),
              )
            : null,
        ),
      ),
    );
    const sources = [
      ...v.slots.map((s) =>
        el(
          'button',
          {
            class: `btn coop-pick${this.source === s.slot ? t('interface.coopScreen.render.selected') : ''}`,
            type: 'button',
            'data-source': String(s.slot),
            'aria-pressed': this.source === s.slot ? 'true' : 'false',
            onclick: () => this.pick('source', s.slot),
          },
          t('interface.coopScreen.render.slot', { slot: s.slot, sLabel: s.label }),
        ),
      ),
      v.sandbox
        ? el(
            'button',
            {
              class: `btn coop-pick${this.source === 'teste' ? t('interface.coopScreen.render.selected') : ''}`,
              type: 'button',
              'data-source': 'teste',
              'aria-pressed': this.source === 'teste' ? 'true' : 'false',
              onclick: () => this.pick('source', 'teste'),
            },
            t('interface.coopScreen.render.monstro_teste_nao_salva'),
          )
        : null,
    ];
    const pads = v.pads.length
      ? v.pads.map((p) =>
          el(
            'button',
            {
              class: `btn coop-pick${this.pad === p.index ? t('interface.coopScreen.render.selected') : ''}`,
              type: 'button',
              'data-pad': String(p.index),
              'aria-pressed': this.pad === p.index ? 'true' : 'false',
              onclick: () => this.pick('pad', p.index),
            },
            p.label,
          ),
        )
      : [el('p', { class: 'muted' }, t('interface.coopScreen.render.conecte_controle_aperte_qualquer'))];
    const ready = this.source !== null && this.pad !== null && !full;
    this.body.replaceChildren(
      el('p', { class: 'muted' }, t('interface.coopScreen.render.tela_dividida_mesmo_computador', { OFFICIAL_PLAYERS })),
      list,
      full
        ? el('p', { class: 'muted' }, t('interface.coopScreen.render.jogo_esta_cheio'))
        : el(
            'div',
            { class: 'coop-add' },
            el('h3', {}, t('interface.coopScreen.render.novo_jogador_monstro')),
            el('div', { class: 'coop-row' }, ...sources),
            el('h3', {}, t('interface.coopScreen.render.controle')),
            el('div', { class: 'coop-row' }, ...pads),
            el(
              'button',
              { class: 'btn btn-primary', type: 'button', 'data-action': 'entrar-coop', disabled: !ready, onclick: () => this.join() },
              t('interface.coopScreen.render.entrar_jogo'),
            ),
          ),
      el('p', { class: 'muted coop-help' }, t('interface.coopScreen.render.cada_joga_proprio_save')),
      ...(lanBtn ? [lanBtn] : []),
    );
  }

  private pick(kind: 'source' | 'pad', value: GuestSource | number): void {
    if (kind === 'source') this.source = value as GuestSource;
    else this.pad = value as number;
    this.render();
  }

  private join(): void {
    if (this.source === null || this.pad === null) return;
    const err = this.actions.join(this.source, this.pad);
    this.source = null;
    this.pad = null;
    this.render();
    this.note.textContent = err ?? t('interface.coopScreen.join.entrou_feche_esta_tela');
  }

  private leave(index: number): void {
    this.actions.leave(index);
    this.render();
    this.note.textContent = t('interface.coopScreen.leave.j_saiu_save_dele', { valor: index + 1 });
  }
}
