/**
 * Efeitos de tela (fase 28): vinheta azulada da câmera lenta e clarão curto. Camada HTML por cima do canvas,
 * sem chamada de desenho. Com "Reduzir movimento" a vinheta não aparece e o clarão fica fraco (`CLARAO_REDUZIDO`).
 * Sem `document` (teste no Node) vira só estado, para o teste conferir as regras.
 */
import { CLARAO_REDUZIDO } from '../../data/vfxCombate';

export class TelaFx {
  private vinheta: HTMLDivElement | null = null;
  private clarao: HTMLDivElement | null = null;
  /** Segundos que faltam de câmera lenta (tempo real) e o total dela. */
  private lenta = 0;
  private lentaTotal = 0;
  private flash = 0;
  private flashCor = '#ffffff';
  reduzirMovimento = false;
  /** Opacidade atual (para teste e para a página de efeitos). */
  estado = { vinheta: 0, clarao: 0 };

  constructor(pai?: HTMLElement | null) {
    if (typeof document === 'undefined') return;
    const raiz = pai ?? document.body;
    const base = 'position:fixed;inset:0;pointer-events:none;opacity:0;z-index:4;';
    this.vinheta = document.createElement('div');
    this.vinheta.className = 'fx-vinheta';
    this.vinheta.style.cssText =
      base +
      'background:radial-gradient(ellipse at center, rgba(120,190,255,0) 45%, rgba(60,120,210,0.35) 75%, rgba(20,40,90,0.75) 100%);mix-blend-mode:normal;';
    this.clarao = document.createElement('div');
    this.clarao.className = 'fx-clarao';
    this.clarao.style.cssText = base + 'background:#fff;';
    raiz.append(this.vinheta, this.clarao);
  }

  /** Câmera lenta da esquiva perfeita: `ms` em tempo real. */
  cameraLenta(ms: number): void {
    this.lenta = ms / 1000;
    this.lentaTotal = this.lenta;
  }

  /** Clarão na tela com força 0..1. */
  piscar(forca: number, cor: number): void {
    const f = this.reduzirMovimento ? Math.min(forca, CLARAO_REDUZIDO) : forca;
    if (f <= this.flash) return;
    this.flash = f;
    this.flashCor = `#${cor.toString(16).padStart(6, '0')}`;
    if (this.clarao) this.clarao.style.background = this.flashCor;
  }

  /** `dtReal` em segundos de tempo real (a câmera lenta não desacelera a própria vinheta). */
  update(dtReal: number): void {
    let v = 0;
    if (this.lenta > 0) {
      this.lenta = Math.max(0, this.lenta - dtReal);
      const t = 1 - this.lenta / Math.max(1e-3, this.lentaTotal);
      // Entra rápido (10%), segura e sai nos últimos 35%.
      v = this.reduzirMovimento ? 0 : Math.min(1, t / 0.1) * Math.min(1, (1 - t) / 0.35);
    }
    this.flash = Math.max(0, this.flash - dtReal * 5);
    this.estado.vinheta = v;
    this.estado.clarao = this.flash;
    if (this.vinheta) this.vinheta.style.opacity = v.toFixed(3);
    if (this.clarao) this.clarao.style.opacity = (this.flash * 0.85).toFixed(3);
  }

  limpar(): void {
    this.lenta = 0;
    this.flash = 0;
    this.update(0);
  }

  dispose(): void {
    this.vinheta?.remove();
    this.clarao?.remove();
  }
}
