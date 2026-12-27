import { ELEMENTS } from '../data/elements';
import { LINEAGES } from '../data/lineages';
import { NAME_MAX, sanitizeName, speciesOf, type MonsterState } from '../systems/monster';
import { el, Screen } from './dom';

export interface HatchActions {
  onConfirm: (name: string) => void;
  onBack: () => void;
}

/** Shows who hatched and asks for a name. */
export class HatchScreen extends Screen {
  private readonly title: HTMLElement;
  private readonly tags: HTMLElement;
  private readonly desc: HTMLElement;
  private readonly input: HTMLInputElement;
  private readonly error: HTMLElement;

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
    const form = el(
      'form',
      { class: 'panel hatch-panel', 'aria-labelledby': 'hatch-title' },
      el('p', { class: 'title-kicker' }, 'Eclosão'),
      title,
      tags,
      desc,
      el('label', { class: 'name-label', for: 'nome-monstro' }, 'Como ele vai se chamar?'),
      input,
      error,
      el(
        'div',
        { class: 'panel-actions' },
        el('button', { class: 'btn btn-ghost', type: 'button', 'data-action': 'outro-nucleo', onclick: () => actions.onBack() }, 'Outro núcleo'),
        el('button', { class: 'btn btn-primary', type: 'submit', 'data-action': 'comecar' }, 'Começar'),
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
  }

  present(m: MonsterState): void {
    const sp = speciesOf(m);
    const lineage = LINEAGES[m.lineage];
    const element = ELEMENTS[sp.element];
    this.title.textContent = `Nasceu um ${sp.name}!`;
    this.tags.replaceChildren(
      el('span', { class: 'tag' }, `Linhagem ${lineage.name}`),
      el('span', { class: 'tag', style: `--tag:${element.color}` }, element.name),
    );
    this.desc.textContent = `${sp.description} ${lineage.description}`;
    this.input.value = m.name;
    this.error.classList.add('hidden');
    this.show();
    // On touch screens, do not pop the keyboard over the reveal.
    if (!document.documentElement.classList.contains('is-touch')) this.input.select();
  }

  private confirm(): void {
    const name = sanitizeName(this.input.value);
    if (!name) {
      this.error.textContent = 'Use letras ou números (até 16).';
      this.error.classList.remove('hidden');
      this.input.focus();
      return;
    }
    this.input.blur();
    this.actions.onConfirm(name);
  }
}
