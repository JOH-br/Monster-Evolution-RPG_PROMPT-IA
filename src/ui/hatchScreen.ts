import { BASE_IDS, BASES, type BaseId } from '../data/body';
import { ELEMENTS } from '../data/elements';
import { LINEAGES } from '../data/lineages';
import { PALETTE_LABEL, PALETTE_VARIANTS, paletteOf } from '../systems/body';
import { NAME_MAX, sanitizeName, speciesOf, type MonsterState } from '../systems/monster';
import { el, Screen } from './dom';

import { t, L } from '../i18n';
export interface HatchActions {
  onConfirm: (name: string) => void;
  onBack: () => void;
  /** Base or palette changed: the game redraws the monster at once. */
  onBody: (base: BaseId, palette: number) => void;
}

/** Shows who hatched and asks for a name. */
export class HatchScreen extends Screen {
  private readonly title: HTMLElement;
  private readonly tags: HTMLElement;
  private readonly desc: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly error: HTMLElement;
  private readonly bases: HTMLElement;
  private readonly baseInfo: HTMLElement;
  private readonly palettes: HTMLElement;
  private monster: MonsterState | null = null;

  constructor(private readonly actions: HatchActions) {
    const title = el('h2', { class: 'hatch-title' });
    const tags = el('div', { class: 'hatch-tags' });
    const desc = el('p', { class: 'hatch-desc' });
    const input = el('input', {
      id: 'nome-monstro',
      type: 'text',
      maxlength: NAME_MAX,
      autocomplete: 'off',
      autocapitalize: 'words',
      spellcheck: 'false',
      enterkeyhint: 'done',
    });
    const error = el('p', { class: 'field-error hidden', role: 'alert' });
    const bases = el('div', { class: 'base-pick', role: 'radiogroup', 'aria-label': L('interface.hatchScreen.fixo.base_corpo') });
    const baseInfo = el('p', { class: 'base-info muted' });
    const palettes = el('div', { class: 'palette-pick', role: 'radiogroup', 'aria-label': L('interface.hatchScreen.fixo.cores') });
    const form = el(
      'form',
      { class: 'panel hatch-panel', 'aria-labelledby': 'hatch-title' },
      el('p', { class: 'title-kicker' }, L('interface.hatchScreen.fixo.eclosao')),
      title,
      tags,
      desc,
      el('p', { class: 'name-label' }, L('interface.hatchScreen.fixo.base_corpo')),
      bases,
      baseInfo,
      el('p', { class: 'name-label' }, L('interface.hatchScreen.fixo.cores')),
      palettes,
      el('label', { class: 'name-label', for: 'nome-monstro' }, L('interface.hatchScreen.fixo.como_ele_vai_chamar')),
      input,
      error,
      el(
        'div',
        { class: 'panel-actions' },
        el(
          'button',
          { class: 'btn btn-ghost', type: 'button', 'data-action': 'outro-nucleo', onclick: () => actions.onBack() },
          L('interface.hatchScreen.fixo.outro_nucleo'),
        ),
        el('button', { class: 'btn btn-primary', type: 'submit', 'data-action': 'comecar' }, L('interface.hatchScreen.fixo.comecar')),
      ),
    );
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      this.confirm();
    });
    input.addEventListener('input', () => error.classList.add('hidden'));
    super('hatch-screen', form);
    title.id = 'hatch-title';
    this.title = title;
    this.tags = tags;
    this.desc = desc;
    this.input = input;
    this.error = error;
    this.bases = bases;
    this.baseInfo = baseInfo;
    this.palettes = palettes;
  }

  private setBody(base: BaseId, palette: number): void {
    const m = this.monster;
    if (!m) return;
    m.base = base;
    m.palette = palette;
    this.renderBody();
    this.actions.onBody(base, palette);
  }

  private renderBody(): void {
    const m = this.monster;
    if (!m) return;
    this.bases.replaceChildren(
      ...BASE_IDS.map((id) =>
        el(
          'button',
          {
            type: 'button',
            class: `base-btn ${m.base === id ? 'selected' : ''}`,
            role: 'radio',
            'aria-checked': String(m.base === id),
            'data-base': id,
            onclick: () => this.setBody(id, m.palette),
          },
          el('span', { class: 'base-icon', 'aria-hidden': 'true' }, BASES[id].icon),
          el('span', {}, BASES[id].name),
        ),
      ),
    );
    const b = BASES[m.base];
    this.baseInfo.textContent = `${b.description} ${b.trait}`;
    const look = speciesOf(m).look;
    this.palettes.replaceChildren(
      ...Array.from({ length: PALETTE_VARIANTS }, (_, i) => {
        const p = paletteOf(look, i);
        const hex = (n: number) => `#${n.toString(16).padStart(6, '0')}`;
        return el(
          'button',
          {
            type: 'button',
            class: `palette-btn ${m.palette === i ? 'selected' : ''}`,
            role: 'radio',
            'aria-checked': String(m.palette === i),
            'data-palette': String(i),
            title: PALETTE_LABEL[i],
            style: `--c1:${hex(p.body)};--c2:${hex(p.accent)};--c3:${hex(p.belly)}`,
            onclick: () => this.setBody(m.base, i),
          },
          el('span', { class: 'swatch', 'aria-hidden': 'true' }),
          el('span', {}, PALETTE_LABEL[i]),
        );
      }),
    );
  }

  present(m: MonsterState): void {
    const sp = speciesOf(m);
    const lineage = LINEAGES[m.lineage];
    const element = ELEMENTS[sp.element];
    this.title.textContent = t('interface.hatchScreen.present.nasceu', { nome: sp.name });
    this.tags.replaceChildren(
      el('span', { class: 'tag' }, t('interface.hatchScreen.present.linhagem', { nome: lineage.name })),
      el('span', { class: 'tag', style: `--tag:${element.color}` }, element.name),
    );
    this.desc.textContent = `${sp.description} ${lineage.description}`;
    this.input.value = m.name;
    this.monster = m;
    this.renderBody();
    this.error.classList.add('hidden');
    this.show();
    // On touch screens, do not pop the keyboard over the reveal.
    if (!document.documentElement.classList.contains('is-touch')) this.input.select();
  }

  private confirm(): void {
    const name = sanitizeName(this.input.value);
    if (!name) {
      this.error.textContent = t('interface.hatchScreen.confirm.use_letras_ou_numeros');
      this.error.classList.remove('hidden');
      this.input.focus();
      return;
    }
    this.input.blur();
    this.actions.onConfirm(name);
  }
}
