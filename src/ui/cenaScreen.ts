import '../styles/conteudo.css';
import { el, Screen } from './dom';

import { L } from '../i18n';
/**
 * Cena de câmera (fase 37): faixas de cinema em cima e embaixo, a fala da tomada e o botão de pular.
 * A câmera quem move é o sistema de cenas; esta tela só mostra o texto.
 */
export class CenaScreen extends Screen {
  private readonly nomeEl: HTMLElement;
  private readonly quemEl: HTMLElement;
  private readonly falaEl: HTMLElement;
  private readonly veuEl: HTMLElement;

  constructor(pular: () => void) {
    const nomeEl = el('p', { class: 'cena-nome' });
    const quemEl = el('strong', { class: 'cena-quem' });
    const falaEl = el('span', { class: 'cena-texto' });
    const veuEl = el('div', { class: 'cena-veu' });
    super(
      'cena-screen',
      veuEl,
      el('div', { class: 'cena-faixa cena-cima' }, nomeEl),
      el(
        'div',
        { class: 'cena-faixa cena-baixo' },
        el('p', { class: 'cena-fala', role: 'status', 'aria-live': 'polite' }, quemEl, falaEl),
        el(
          'button',
          { class: 'btn btn-ghost cena-pular', type: 'button', 'data-action': 'pular-cena', onclick: () => pular() },
          L('interface.cenaScreen.fixo.pular'),
        ),
      ),
    );
    this.nomeEl = nomeEl;
    this.quemEl = quemEl;
    this.falaEl = falaEl;
    this.veuEl = veuEl;
  }

  abrir(nome: string): void {
    this.nomeEl.textContent = nome;
    this.mostrarFala(null, '');
    this.efeito(null, 0);
    this.show();
  }

  mostrarFala(quem: string | null, texto: string): void {
    this.quemEl.textContent = quem ? `${quem}: ` : '';
    this.falaEl.textContent = texto;
  }

  /** Véu de cor por cima da cena: escurecer, clarão e aurora (0 a 1). */
  efeito(tipo: 'escurecer' | 'clarao' | 'aurora' | 'tremor' | null, forca: number): void {
    const cor = tipo === 'escurecer' ? '6, 8, 16' : tipo === 'clarao' ? '255, 250, 235' : tipo === 'aurora' ? '120, 255, 200' : '0, 0, 0';
    const a = tipo === 'tremor' || !tipo ? 0 : Math.max(0, Math.min(1, forca)) * (tipo === 'aurora' ? 0.22 : 0.55);
    this.veuEl.style.background = `rgba(${cor}, ${a.toFixed(3)})`;
  }
}
