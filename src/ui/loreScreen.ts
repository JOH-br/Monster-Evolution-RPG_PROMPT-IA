import '../styles/conteudo.css';
import { CAPITULOS, type CapituloLore } from '../data/lore';
import { RECEITAS } from '../data/receitas';
import { diario, loreTotal } from '../systems/lore';
import type { Session } from '../systems/session';
import { el, Screen } from './dom';
import { medidor } from './v4comum';

import { t, L } from '../i18n';
/**
 * Diário de lore (fase 37): as páginas por capítulo. As abertas mostram o texto; as fechadas, só "???" e a
 * pista de onde achar. O jogo abre páginas com systems/lore (loreCheck a cada evento, desbloquearLore nas masmorras).
 */
export interface LoreActions {
  get: () => { s: Session };
  fechar: () => void;
}

export class LoreScreen extends Screen {
  private readonly capsEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly sumEl: HTMLElement;
  private capitulo: CapituloLore = 'criaturas';

  constructor(private readonly actions: LoreActions) {
    const capsEl = el('nav', { class: 'lore-caps', 'aria-label': L('interface.loreScreen.fixo.capitulos') });
    const bodyEl = el('div', { class: 'v4-body' });
    const sumEl = el('div', { class: 'lore-sum' });
    super(
      L('interface.loreScreen.fixo.v4_screen_lore_screen'),
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lore-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'lore-title' }, L('interface.loreScreen.fixo.diario_verdelume'))),
        sumEl,
        el('div', { class: 'v4-cols' }, capsEl, bodyEl),
        el(
          'div',
          { class: 'panel-actions' },
          el(
            'button',
            { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-lore', onclick: () => actions.fechar() },
            L('interface.loreScreen.fixo.fechar'),
          ),
        ),
      ),
    );
    this.capsEl = capsEl;
    this.bodyEl = bodyEl;
    this.sumEl = sumEl;
  }

  override show(): void {
    this.render();
    super.show();
  }

  abrirCapitulo(c: CapituloLore): void {
    this.capitulo = c;
    this.render();
  }

  render(): void {
    const { s } = this.actions.get();
    const caps = diario(s);
    const abertas = caps.reduce((n, c) => n + c.paginas.filter((p) => p.aberta).length, 0);
    this.sumEl.replaceChildren(
      el('small', {}, t('interface.loreScreen.render.paginas_encontradas', { abertas, loreTotal: loreTotal() })),
      medidor(abertas / loreTotal()),
    );
    this.capsEl.replaceChildren(
      ...caps.map((c) => {
        const n = c.paginas.filter((p) => p.aberta).length;
        return el(
          'button',
          {
            class: `lore-cap ${c.capitulo === this.capitulo ? 'active' : ''}`,
            type: 'button',
            'data-capitulo': c.capitulo,
            onclick: () => this.abrirCapitulo(c.capitulo),
          },
          el('span', {}, CAPITULOS[c.capitulo]),
          el('small', {}, `${n}/${c.paginas.length}`),
        );
      }),
    );
    const atual = caps.find((c) => c.capitulo === this.capitulo) ?? caps[0];
    this.bodyEl.replaceChildren(
      el('h3', { class: 'mini-title' }, atual ? atual.nome : ''),
      ...(atual?.paginas ?? []).map(({ def, aberta }) =>
        aberta
          ? el(
              'article',
              { class: 'lore-page', 'data-lore': def.id },
              el('h4', {}, def.titulo),
              el('p', {}, def.texto),
              def.receita ? el('small', { class: 'muted' }, t('interface.loreScreen.render.ensina_receita', { nome: RECEITAS[def.receita].nome })) : null,
            )
          : el('article', { class: 'lore-page locked', 'data-lore': def.id }, el('h4', {}, '???'), el('p', {}, def.pista)),
      ),
    );
  }
}
