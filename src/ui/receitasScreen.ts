import '../styles/conteudo.css';
import { ITEMS } from '../data/items';
import { ESTACAO_LABEL, RECEITAS, type EstacaoId, type ReceitaId } from '../data/receitas';
import { livro, type CozinharResult } from '../systems/culinaria';
import type { Session } from '../systems/session';
import { el, Screen } from './dom';
import { abas, textoEfeito } from './v4comum';

/**
 * Livro de receitas (fase 36): o que já se sabe cozinhar, o que falta de ingrediente e onde se aprende o resto.
 * Perto de uma fogueira ou do caldeirão, o botão "Cozinhar" chama o jogo (que usa systems/culinaria.cozinhar).
 */
type Filtro = 'todas' | EstacaoId;
const FILTRO_LABEL: Record<Filtro, string> = { todas: 'Todas', fogueira: '🔥 Fogueira', caldeirao: '⚗️ Caldeirão' };

export interface ReceitasActions {
  /** A sessão e a estação em que o monstro está agora (null = longe de todas). */
  get: () => { s: Session; estacao: EstacaoId | null };
  cozinhar: (id: ReceitaId) => CozinharResult;
  fechar: () => void;
}

export class ReceitasScreen extends Screen {
  private readonly tabsEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  private readonly stationEl: HTMLElement;
  private readonly msgEl: HTMLElement;
  private filtro: Filtro = 'todas';

  constructor(private readonly actions: ReceitasActions) {
    const tabsEl = el('div', { class: 'forge-tabs', role: 'tablist' });
    const bodyEl = el('div', { class: 'v4-body' });
    const stationEl = el('p', { class: 'rec-station' });
    const msgEl = el('p', { class: 'v4-msg', role: 'status' });
    super(
      'v4-screen receitas-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'rec-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'rec-title' }, 'Livro de receitas')),
        stationEl,
        tabsEl,
        bodyEl,
        msgEl,
        el(
          'div',
          { class: 'panel-actions' },
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-receitas', onclick: () => actions.fechar() }, 'Fechar'),
        ),
      ),
    );
    this.tabsEl = tabsEl;
    this.bodyEl = bodyEl;
    this.stationEl = stationEl;
    this.msgEl = msgEl;
  }

  override show(): void {
    const { estacao } = this.actions.get();
    if (estacao) this.filtro = estacao;
    this.msgEl.textContent = '';
    this.render();
    super.show();
  }

  setFiltro(f: Filtro): void {
    this.filtro = f;
    this.render();
  }

  render(): void {
    const { s, estacao } = this.actions.get();
    const lista = livro(s);
    const sabidas = lista.filter((r) => r.conhecida).length;
    this.stationEl.replaceChildren(
      estacao ? el('span', {}, 'Você está perto de: ', el('b', {}, ESTACAO_LABEL[estacao])) : 'Chegue perto de uma fogueira ou do caldeirão para cozinhar.',
      ` · ${sabidas} de ${lista.length} receitas`,
    );
    this.tabsEl.replaceChildren(...abas(FILTRO_LABEL, this.filtro, (f) => this.setFiltro(f)));
    const visiveis = lista.filter((r) => this.filtro === 'todas' || RECEITAS[r.id].estacao === this.filtro);
    this.bodyEl.replaceChildren(el('div', { class: 'v4-grid' }, ...visiveis.map((r) => this.card(r, estacao))));
  }

  private card(r: ReturnType<typeof livro>[number], estacao: EstacaoId | null): HTMLElement {
    const d = RECEITAS[r.id];
    const res = ITEMS[d.resultado];
    if (!r.conhecida)
      return el(
        'article',
        { class: 'v4-card locked', 'data-receita': r.id },
        el('div', { class: 'rec-head' }, el('span', { class: 'rec-icon', 'aria-hidden': 'true' }, '❔'), el('strong', {}, d.nome)),
        el('small', {}, `${ESTACAO_LABEL[d.estacao]} · ${d.ondeAprende ?? 'Receita ainda desconhecida.'}`),
      );
    const faltas = new Map(r.faltas.map((f) => [f.item, f]));
    const pode = r.faltas.length === 0 && estacao === d.estacao;
    return el(
      'article',
      { class: 'v4-card', 'data-receita': r.id },
      el('div', { class: 'rec-head' }, el('span', { class: 'rec-icon', 'aria-hidden': 'true' }, res.icon), el('strong', {}, d.nome)),
      el('small', {}, d.nota),
      el(
        'div',
        { class: 'rec-ing' },
        ...d.ingredientes.map(([item, n]) => {
          const f = faltas.get(item);
          return el('span', { class: f ? 'falta' : '' }, `${ITEMS[item].icon} ${ITEMS[item].name} ${f ? `${f.tem}/${n}` : `×${n}`}`);
        }),
      ),
      el('small', {}, textoEfeito(d.resultado)),
      el(
        'button',
        {
          class: `btn ${pode ? 'btn-primary' : ''}`,
          type: 'button',
          'data-action': 'cozinhar',
          'data-receita-cozinhar': r.id,
          disabled: pode ? undefined : 'true',
          title: pode ? '' : estacao !== d.estacao ? `Precisa de ${ESTACAO_LABEL[d.estacao].toLowerCase()}.` : 'Faltam ingredientes.',
          onclick: () => {
            const out = this.actions.cozinhar(r.id);
            this.msgEl.textContent = out.message;
            this.msgEl.classList.toggle('ok', out.ok);
            this.render();
          },
        },
        d.estacao === 'fogueira' ? 'Cozinhar na fogueira' : 'Preparar no caldeirão',
      ),
    );
  }
}
