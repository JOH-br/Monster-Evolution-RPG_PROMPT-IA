/**
 * Tela de decoração da Toca (fase 31). Mostra a planta da sala (12 × 10 ladrilhos de 1 m), o catálogo
 * de peças com o que falta para cada uma e o conforto. Escolha uma peça, gire se quiser e toque num
 * ladrilho para pôr; sem peça escolhida, tocar numa peça posta guarda a peça (volta de graça depois).
 * As regras (cabe, sobrepõe, porta, tranca, custo) são de `systems/toca.ts`; aqui só há interface.
 */
import { PECAS, type PecaId } from '../data/decoracao';
import { ITEMS } from '../data/items';
import { ocupa, TOCA_H, TOCA_MAX_PECAS, TOCA_PORTA, TOCA_W, type Motivo, type PecaColocada, type TocaState } from '../systems/toca';
import { el, Screen } from './dom';
import '../styles/mapa31.css';

export interface TocaTelaAcoes {
  catalogo(): Array<{ id: PecaId; guardadas: number; falta: string | null }>;
  toca(): TocaState;
  colocar(c: PecaColocada): Motivo | null;
  guardar(n: number): boolean;
  conforto(): number;
  /** Bônus de descanso na Toca (multiplicador). */
  bonus(): number;
  fechar(): void;
}

/** Texto de cada motivo para a peça não entrar. */
export const MOTIVO_TEXTO: Record<Motivo, string> = {
  fora: 'Não cabe aí: passa da parede.',
  sobrepoe: 'Já tem outra peça nesse lugar.',
  parede: 'Peça de parede só encostada numa parede.',
  porta: 'A porta e o caminho dela ficam livres.',
  tranca: 'Assim uma peça ficaria sem acesso.',
  limite: `A Toca já tem ${TOCA_MAX_PECAS} peças.`,
  custo: 'Faltam materiais na bolsa.',
  requisito: 'Ainda não conquistou esta peça.',
  peca: 'Peça desconhecida.',
};

const CAMADA: Record<string, string> = { tapete: 'Tapete', movel: 'Móvel', parede: 'Parede' };

const hex = (c: number) => `#${c.toString(16).padStart(6, '0')}`;

export class TocaScreen extends Screen {
  private escolhida: PecaId | null = null;
  private rot: 0 | 1 = 0;
  private readonly planta: HTMLElement;
  private readonly lista: HTMLElement;
  private readonly info: HTMLElement;
  private readonly aviso: HTMLElement;
  private readonly girar: HTMLButtonElement;

  constructor(private readonly acoes: TocaTelaAcoes) {
    super('toca-screen');
    this.planta = el('div', { class: 'toca-planta', role: 'grid', 'aria-label': 'Planta da Toca' });
    this.lista = el('div', { class: 'toca-lista' });
    this.info = el('p', { class: 'toca-info' });
    this.aviso = el('p', { class: 'toca-aviso', role: 'status' });
    this.girar = el(
      'button',
      {
        class: 'btn',
        type: 'button',
        'data-action': 'girar-peca',
        onclick: () => {
          this.rot = this.rot ? 0 : 1;
          this.render();
        },
      },
      'Girar',
    ) as HTMLButtonElement;
    this.root.append(
      el(
        'div',
        { class: 'panel toca-panel' },
        el('h2', {}, 'Toca do monstro'),
        this.info,
        el(
          'div',
          { class: 'toca-corpo' },
          el('div', { class: 'toca-esq' }, this.planta, el('div', { class: 'toca-linha' }, this.girar, this.aviso)),
          this.lista,
        ),
        el(
          'div',
          { class: 'confirm-row' },
          el('button', { class: 'btn btn-primary', type: 'button', 'data-action': 'fechar-toca', onclick: () => this.acoes.fechar() }, 'Pronto'),
        ),
      ),
    );
  }

  override show(): void {
    this.escolhida = null;
    this.rot = 0;
    this.aviso.textContent = 'Escolha uma peça e toque num lugar da planta. Toque numa peça posta para guardar.';
    this.render();
    super.show();
  }

  /** Redesenha a planta, o catálogo e o conforto. */
  render(): void {
    const t = this.acoes.toca();
    const conforto = this.acoes.conforto();
    this.info.textContent = `Conforto ${conforto} de 100 · descansar aqui cura ${Math.round((this.acoes.bonus() - 1) * 100)}% mais rápido · ${t.pecas.length} de ${TOCA_MAX_PECAS} peças`;
    // Planta: quem ocupa cada ladrilho (o móvel por cima do tapete).
    const dono = new Map<string, number>();
    t.pecas.forEach((c, n) => {
      for (const o of ocupa(c)) {
        const k = `${o.i},${o.j}`;
        const antes = dono.get(k);
        if (antes === undefined || PECAS[t.pecas[antes].peca].camada === 'tapete') dono.set(k, n);
      }
    });
    const cels: HTMLElement[] = [];
    for (let j = 0; j < TOCA_H; j++)
      for (let i = 0; i < TOCA_W; i++) {
        const n = dono.get(`${i},${j}`);
        const porta = i === TOCA_PORTA.i && j === TOCA_PORTA.j;
        const def = n !== undefined ? PECAS[t.pecas[n].peca] : null;
        const b = el(
          'button',
          {
            class: `toca-cel${def ? ` toca-${def.camada}` : ''}${porta ? ' toca-porta' : ''}`,
            type: 'button',
            'data-cel': `${i},${j}`,
            title: def ? `${def.nome} (toque para guardar)` : porta ? 'Porta' : `${i + 1}, ${j + 1}`,
            onclick: () => this.tocar(i, j, n),
          },
          def ? def.nome.slice(0, 2) : porta ? '⇩' : '',
        );
        if (def) b.style.background = hex(def.cor);
        cels.push(b);
      }
    this.planta.replaceChildren(...cels);
    // Catálogo.
    const itens = this.acoes.catalogo().map((c) => {
      const def = PECAS[c.id];
      const w = this.escolhida === c.id && this.rot ? def.d : def.w;
      const d = this.escolhida === c.id && this.rot ? def.w : def.d;
      const custo =
        c.guardadas > 0
          ? `${c.guardadas} guardada${c.guardadas > 1 ? 's' : ''}`
          : def.custo.length
            ? def.custo.map((k) => `${k.qtd} ${ITEMS[k.item].name}`).join(', ')
            : 'troféu';
      return el(
        'button',
        {
          class: `toca-peca${this.escolhida === c.id ? ' ativa' : ''}${c.falta ? ' falta' : ''}`,
          type: 'button',
          'data-peca': c.id,
          'aria-pressed': this.escolhida === c.id ? 'true' : 'false',
          onclick: () => {
            this.escolhida = this.escolhida === c.id ? null : c.id;
            this.aviso.textContent = this.escolhida ? `${def.nome}: toque num lugar da planta.` : '';
            this.render();
          },
        },
        el('span', { class: 'toca-amostra', style: `background:${hex(def.cor)}` }),
        el('strong', {}, def.nome),
        el('small', {}, `${CAMADA[def.camada]} ${w}×${d} · conforto +${def.conforto} · ${custo}`),
        c.falta ? el('small', { class: 'toca-falta' }, c.falta) : null,
      );
    });
    this.lista.replaceChildren(...itens);
    this.girar.disabled = !this.escolhida;
  }

  private tocar(i: number, j: number, n: number | undefined): void {
    if (!this.escolhida) {
      if (n === undefined) return;
      const nome = PECAS[this.acoes.toca().pecas[n].peca].nome;
      if (this.acoes.guardar(n)) this.aviso.textContent = `${nome} guardada. Ela volta de graça quando quiser.`;
      this.render();
      return;
    }
    const motivo = this.acoes.colocar({ peca: this.escolhida, i, j, rot: this.rot });
    this.aviso.textContent = motivo ? MOTIVO_TEXTO[motivo] : `${PECAS[this.escolhida].nome} posta.`;
    if (!motivo) this.escolhida = null;
    this.render();
  }
}
