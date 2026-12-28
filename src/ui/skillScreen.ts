import type { Affinity } from '../data/elements';
import type { MonsterState } from '../systems/monster';
import {
  ACTION_SLOTS,
  availablePoints,
  equippedActives,
  KEYSTONE_GATE,
  learnBlock,
  NODE_KIND_LABEL,
  rankOf,
  respecPreview,
  skillTree,
  totalPoints,
  type SkillNode,
} from '../systems/skills';
import { el, Screen } from './dom';

export interface SkillActions {
  get: () => { monster: MonsterState; affinity: Affinity; free: boolean; wallet: number };
  /** Key labels of the four action slots. */
  keys: () => string[];
  learn: (id: string) => void;
  equip: (id: string, slot: number) => void;
  respec: () => void;
  close: () => void;
}

/** Skill tree (K): groups from the body and the elements, the action bar, and a respec with preview. */
export class SkillScreen extends Screen {
  private readonly head: HTMLElement;
  private readonly bar: HTMLElement;
  private readonly groups: HTMLElement;
  private readonly noteEl: HTMLElement;
  private readonly respecBox: HTMLElement;
  private confirming = false;

  constructor(private readonly actions: SkillActions) {
    const head = el('p', { class: 'skill-points' });
    const bar = el('div', { class: 'skill-bar', role: 'group', 'aria-label': 'Barra de ações' });
    const groups = el('div', { class: 'skill-groups' });
    const noteEl = el('p', { class: 'skill-note', role: 'status', 'aria-live': 'polite' });
    const respecBox = el('div', { class: 'respec-box' });
    super(
      'skill-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'skill-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'skill-title' }, 'Habilidades')),
        head,
        el('h3', { class: 'mini-title' }, 'Barra de ações'),
        bar,
        noteEl,
        groups,
        respecBox,
        el(
          'div',
          { class: 'panel-actions' },
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-habilidades', onclick: () => actions.close() }, 'Fechar'),
        ),
      ),
    );
    this.head = head;
    this.bar = bar;
    this.groups = groups;
    this.noteEl = noteEl;
    this.respecBox = respecBox;
  }

  override show(): void {
    this.confirming = false;
    this.noteEl.textContent = '';
    this.render();
    super.show();
  }

  note(text: string): void {
    this.noteEl.textContent = text;
  }

  render(): void {
    const { monster: m, affinity, free, wallet } = this.actions.get();
    const tree = skillTree(m, affinity);
    const pts = availablePoints(m);
    this.head.replaceChildren(
      el('strong', { 'data-points': String(pts) }, `${pts} ponto${pts === 1 ? '' : 's'} livre${pts === 1 ? '' : 's'}`),
      ` de ${totalPoints(m)} (1 por nível; missões e chefes dão mais). A árvore muda quando o corpo muda nas mesclagens.`,
    );
    const keys = this.actions.keys();
    const actives = equippedActives(m, affinity);
    this.bar.replaceChildren(
      ...Array.from({ length: ACTION_SLOTS }, (_, i) => {
        const sp = actives[i];
        return el(
          'div',
          { class: `skill-slot ${sp ? '' : 'empty'}`, 'data-bar-slot': String(i) },
          el('span', { class: 'ab-key' }, keys[i] ?? String(i + 1)),
          el('span', { class: 'skill-slot-icon' }, sp?.icon ?? '·'),
          el('span', {}, sp?.name ?? 'Vazio'),
        );
      }),
    );
    const byGroup = new Map<string, SkillNode[]>();
    for (const n of tree) {
      const list = byGroup.get(n.group) ?? [];
      list.push(n);
      byGroup.set(n.group, list);
    }
    this.groups.replaceChildren(
      ...[...byGroup.values()].map((nodes) =>
        el(
          'section',
          { class: `skill-group ${nodes[0].kind === 'chave' ? 'keystones' : ''}`, 'data-group': nodes[0].group },
          el('h3', {}, nodes[0].groupLabel, nodes[0].kind === 'chave' ? el('small', {}, ` · depois de ${KEYSTONE_GATE} pontos`) : ''),
          ...nodes.map((n) =>
            this.nodeView(
              m,
              n,
              affinity,
              actives.map((a) => a?.id ?? null),
            ),
          ),
        ),
      ),
    );
    this.renderRespec(m, affinity, free, wallet);
  }

  private nodeView(m: MonsterState, n: SkillNode, affinity: Affinity, onBar: Array<string | null>): HTMLElement {
    const rank = n.innate ? 1 : rankOf(m, n.id);
    const block = learnBlock(m, n.id, affinity);
    const known = rank > 0;
    const pips =
      n.maxRank > 1
        ? el('span', { class: 'skill-pips', 'aria-label': `Nível ${rank} de ${n.maxRank}` }, '●'.repeat(rank) + '○'.repeat(n.maxRank - rank))
        : null;
    const btn = el(
      'button',
      {
        type: 'button',
        class: `skill-node kind-${n.kind} ${known ? 'known' : ''} ${n.innate ? 'innate' : ''} ${block && !known ? 'locked' : ''}`,
        'data-node': n.id,
        'aria-disabled': String(!!block),
        title: block ?? 'Aprender',
        onclick: () => {
          if (block) {
            this.note(block);
            return;
          }
          this.actions.learn(n.id);
        },
      },
      el('span', { class: 'skill-icon', 'aria-hidden': 'true' }, n.icon),
      el(
        'span',
        { class: 'skill-text' },
        el('strong', {}, n.name),
        el('small', { class: 'skill-kind' }, n.innate ? 'Ativa · inata' : NODE_KIND_LABEL[n.kind]),
        el('small', {}, n.description),
        n.drawback ? el('small', { class: 'skill-drawback' }, `Custo: ${n.drawback}`) : '',
      ),
      pips ?? '',
    );
    const wrap = el('div', { class: 'skill-node-wrap' }, btn);
    if (n.kind === 'ativa' && known && n.active) {
      const spellId = n.active.id;
      wrap.append(
        el(
          'div',
          { class: 'skill-equip', role: 'group', 'aria-label': `Pôr ${n.name} na barra` },
          ...Array.from({ length: ACTION_SLOTS }, (_, i) =>
            el(
              'button',
              {
                type: 'button',
                class: `equip-btn ${onBar[i] === spellId ? 'on' : ''}`,
                'data-equip': `${n.id}@${i}`,
                title: `Slot ${i + 1}`,
                onclick: () => this.actions.equip(n.id, i),
              },
              String(i + 1),
            ),
          ),
        ),
      );
    }
    return wrap;
  }

  private renderRespec(m: MonsterState, affinity: Affinity, free: boolean, wallet: number): void {
    const prev = respecPreview(m, affinity);
    if (!this.confirming) {
      this.respecBox.replaceChildren(
        el(
          'button',
          {
            type: 'button',
            class: 'btn btn-ghost',
            'data-action': 'redistribuir',
            disabled: prev.refund === 0,
            onclick: () => {
              this.confirming = true;
              this.render();
            },
          },
          'Redistribuir pontos…',
        ),
      );
      return;
    }
    const cost = free ? 0 : prev.cost;
    const can = wallet >= cost;
    this.respecBox.replaceChildren(
      el(
        'div',
        { class: 'respec-preview', role: 'alertdialog', 'aria-label': 'Prévia da redistribuição' },
        el(
          'p',
          {},
          el('strong', {}, `Devolve ${prev.refund} ponto${prev.refund === 1 ? '' : 's'}. `),
          free ? 'Grátis no sandbox.' : `Custa ${cost} Brilhos (você tem ${wallet}).`,
        ),
        el('p', { class: 'muted' }, 'Esquece:'),
        el('ul', {}, ...prev.lose.map((t) => el('li', {}, t))),
        el('p', { class: 'muted' }, 'As magias da afinidade continuam na barra.'),
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            {
              type: 'button',
              class: 'btn',
              onclick: () => {
                this.confirming = false;
                this.render();
              },
            },
            'Cancelar',
          ),
          el(
            'button',
            {
              type: 'button',
              class: 'btn btn-primary',
              'data-action': 'confirmar-redistribuir',
              disabled: !can,
              onclick: () => {
                this.confirming = false;
                this.actions.respec();
              },
            },
            can ? 'Redistribuir' : 'Brilhos insuficientes',
          ),
        ),
      ),
    );
  }
}
