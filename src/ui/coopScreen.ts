import { MAX_PLAYERS, OFFICIAL_PLAYERS } from '../systems/coop';
import { el, Screen } from './dom';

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
        el('div', { class: 'panel-head' }, el('h2', { id: 'coop-title' }, 'Co-op local')),
        body,
        note,
        el(
          'div',
          { class: 'panel-actions' },
          el('button', { class: 'btn', type: 'button', 'data-action': 'fechar-coop', onclick: () => actions.close() }, 'Fechar'),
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
          el('h3', {}, 'Rede local (experimental)'),
          el('p', { class: 'muted' }, 'Outro computador ou celular na mesma rede, cada um na sua tela.'),
          el('button', { class: 'btn', type: 'button', 'data-action': 'convidar-rede', onclick: () => this.actions.lan() }, 'Convidar pela rede'),
        )
      : null;
    if (v.touch) {
      this.body.replaceChildren(
        el('p', {}, 'A tela dividida é só para computador, com controles. No celular cada um joga no seu aparelho.'),
        ...(lanBtn ? [lanBtn] : []),
      );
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
          el('span', {}, `${p.name} · Nv ${p.level}`),
          el('small', { class: 'muted' }, `${p.input} · ${p.slot}`),
          p.index > 0
            ? el('button', { class: 'btn btn-ghost', type: 'button', 'data-action': `sair-${p.index}`, onclick: () => this.leave(p.index) }, 'Sair (salva)')
            : null,
        ),
      ),
    );
    const sources = [
      ...v.slots.map((s) =>
        el(
          'button',
          {
            class: `btn coop-pick${this.source === s.slot ? ' selected' : ''}`,
            type: 'button',
            'data-source': String(s.slot),
            'aria-pressed': this.source === s.slot ? 'true' : 'false',
            onclick: () => this.pick('source', s.slot),
          },
          `Slot ${s.slot}: ${s.label}`,
        ),
      ),
      v.sandbox
        ? el(
            'button',
            {
              class: `btn coop-pick${this.source === 'teste' ? ' selected' : ''}`,
              type: 'button',
              'data-source': 'teste',
              'aria-pressed': this.source === 'teste' ? 'true' : 'false',
              onclick: () => this.pick('source', 'teste'),
            },
            'Monstro de teste (não salva)',
          )
        : null,
    ];
    const pads = v.pads.length
      ? v.pads.map((p) =>
          el(
            'button',
            {
              class: `btn coop-pick${this.pad === p.index ? ' selected' : ''}`,
              type: 'button',
              'data-pad': String(p.index),
              'aria-pressed': this.pad === p.index ? 'true' : 'false',
              onclick: () => this.pick('pad', p.index),
            },
            p.label,
          ),
        )
      : [el('p', { class: 'muted' }, 'Conecte um controle e aperte qualquer botão nele.')];
    const ready = this.source !== null && this.pad !== null && !full;
    this.body.replaceChildren(
      el('p', { class: 'muted' }, `Tela dividida no mesmo computador. ${OFFICIAL_PLAYERS} jogadores é o modo oficial; 3 e 4 são experimentais.`),
      list,
      full
        ? el('p', { class: 'muted' }, 'O jogo está cheio.')
        : el(
            'div',
            { class: 'coop-add' },
            el('h3', {}, 'Novo jogador: monstro'),
            el('div', { class: 'coop-row' }, ...sources),
            el('h3', {}, 'Controle'),
            el('div', { class: 'coop-row' }, ...pads),
            el(
              'button',
              { class: 'btn btn-primary', type: 'button', 'data-action': 'entrar-coop', disabled: !ready, onclick: () => this.join() },
              'Entrar no jogo',
            ),
          ),
      el(
        'p',
        { class: 'muted coop-help' },
        'Cada um joga com o próprio save e fica com o próprio saque. O mundo, as missões e a hora são do J1; as mortes de selvagens contam para as missões de todos. Quem cai pode ser reerguido: fique perto por 3 s. Chefes ganham +60% de vida por jogador a mais. Combos que um prepara e o outro fecha batem mais forte. Duelo: o ringue a leste da clareira.',
      ),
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
    this.note.textContent = err ?? 'Entrou! Feche esta tela para jogar.';
  }

  private leave(index: number): void {
    this.actions.leave(index);
    this.render();
    this.note.textContent = `J${index + 1} saiu. O save dele foi gravado.`;
  }
}
