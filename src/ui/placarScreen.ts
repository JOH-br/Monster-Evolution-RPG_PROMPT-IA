import '../styles/conteudo.css';
import { NOME_MODO, menorMelhor, topo, type Placar } from '../systems/placar';
import { el, Screen } from './dom';
import { abas } from './v4comum';

/**
 * Placar local (fase 38): os dez melhores de cada modo, só deste aparelho. O placar online (fase 33) foi adiado.
 */

export const fmtTempo = (seg: number): string => `${Math.floor(seg / 60)}:${String(Math.floor(seg % 60)).padStart(2, '0')}`;
const fmtData = (ms: number): string => {
  if (!ms) return '';
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()}`;
};

/** Valor de um recorde como texto: tempo na corrida de chefes, andar na Fenda sem fim, pontos no resto. */
export function valorRecorde(modo: string, pontos: number): string {
  if (menorMelhor(modo)) return fmtTempo(pontos);
  if (modo === 'semFim') return `andar ${pontos}`;
  return `${pontos.toLocaleString('pt-BR')} pts`;
}

/** A lista de um modo (usada aqui e na aba Placar da tela de fim de jogo). */
export function placarLista(p: Placar, modo: string, destaque?: { nome: string; em: number }): HTMLElement {
  const lista = topo(p, modo);
  if (!lista.length) return el('p', { class: 'muted', 'data-placar-vazio': modo }, 'Nenhum recorde ainda. O primeiro lugar está livre!');
  return el(
    'ol',
    { class: 'placar-list', 'data-placar': modo },
    ...lista.map((r, i) =>
      el(
        'li',
        { class: destaque && destaque.nome === r.nome && destaque.em === r.em ? 'eu' : '' },
        el('span', { class: 'pos' }, i === 0 ? '🥇' : i === 1 ? '🥈' : i === 2 ? '🥉' : `${i + 1}º`),
        el('span', {}, r.nome),
        el('span', { class: 'pts' }, valorRecorde(modo, r.pontos)),
        el('small', {}, fmtData(r.em)),
      ),
    ),
  );
}

export interface PlacarActions {
  get: () => { placar: Placar; semanaAtual: number };
  fechar: () => void;
}

export class PlacarScreen extends Screen {
  private readonly tabsEl: HTMLElement;
  private readonly bodyEl: HTMLElement;
  /** Vazio: abre na semana atual. */
  private modo = '';

  constructor(private readonly actions: PlacarActions) {
    const tabsEl = el('div', { class: 'forge-tabs', role: 'tablist' });
    const bodyEl = el('div', { class: 'v4-body' });
    super(
      'v4-screen placar-screen',
      el(
        'div',
        { class: 'panel panel-wide', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'placar-title' },
        el('div', { class: 'panel-head' }, el('h2', { id: 'placar-title' }, 'Placar')),
        el('p', { class: 'muted' }, 'Recordes deste aparelho. Apagar ou importar um save não apaga o placar.'),
        tabsEl,
        bodyEl,
        el(
          'div',
          { class: 'panel-actions' },
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-placar', onclick: () => actions.fechar() }, 'Fechar'),
        ),
      ),
    );
    this.tabsEl = tabsEl;
    this.bodyEl = bodyEl;
  }

  override show(): void {
    this.render();
    super.show();
  }

  setModo(m: string): void {
    this.modo = m;
    this.render();
  }

  render(): void {
    const { placar, semanaAtual } = this.actions.get();
    const semana = `semana:${semanaAtual}`;
    const rotulos: Record<string, string> = { [semana]: 'Semana atual', chefes: NOME_MODO('chefes'), semFim: NOME_MODO('semFim') };
    // Semanas passadas com recorde também aparecem (as mais novas primeiro, até quatro).
    const passadas = Object.keys(placar.modos)
      .filter((m) => m.startsWith('semana:') && m !== semana)
      .sort((a, b) => Number(b.slice(7)) - Number(a.slice(7)))
      .slice(0, 4);
    for (const m of passadas) rotulos[m] = `Semana ${m.slice(7)}`;
    if (!(this.modo in rotulos)) this.modo = semana;
    this.tabsEl.replaceChildren(...abas(rotulos, this.modo, (m) => this.setModo(m)));
    this.bodyEl.replaceChildren(el('h3', { class: 'mini-title' }, NOME_MODO(this.modo)), placarLista(placar, this.modo));
  }
}
