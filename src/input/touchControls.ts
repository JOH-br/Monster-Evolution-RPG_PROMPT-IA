import { el } from '../ui/dom';

import { t, L } from '../i18n';
/** Radians of camera turn per pixel of finger drag at sensitivity 1. */
const TOUCH_RAD_PER_PX = 0.0065;
const JOYSTICK_RADIUS = 56;
const DEAD_ZONE = 0.12;

/**
 * Mobile controls: a floating joystick on the left half (appears where the thumb lands),
 * drag-to-look on the right half, and action buttons.
 */
export class TouchControls {
  readonly root: HTMLElement;
  private readonly base: HTMLElement;
  private readonly knob: HTMLElement;
  private readonly sprintBtn: HTMLButtonElement;
  private joyId: number | null = null;
  private joyOrigin = { x: 0, y: 0 };
  private move = { x: 0, y: 0 };
  private lookId: number | null = null;
  private lookLast = { x: 0, y: 0 };
  private lookDX = 0;
  private lookDY = 0;
  private jumpQueued = false;
  /** Botão Pular segurado (voo, fase 30). */
  private jumpHeld = false;
  private sprintOn = false;
  private readonly interactBtn: HTMLButtonElement;
  /** Voo (fase 30): o botão Pular vira Voar/Subir, com anel de fôlego e selo de corrente. */
  private readonly jumpBtn: HTMLButtonElement;
  private readonly seloCorrente: HTMLElement;
  private vooChave = '';

  constructor(private readonly onAction: (action: string) => void = () => undefined) {
    const moveZone = el('div', { class: 'tc-zone tc-move' });
    const lookZone = el('div', { class: 'tc-zone tc-look' });
    this.knob = el('div', { class: 'tc-knob' });
    this.base = el('div', { class: 'tc-base' }, this.knob);
    this.seloCorrente = el('span', { class: 'tc-selo hidden', 'aria-hidden': 'true' }, L('sistemas.touchControls.fixo.corrente'));
    const jumpBtn = el(
      'button',
      { class: 'tc-btn tc-jump', type: 'button', 'aria-label': L('sistemas.touchControls.fixo.pular') },
      el('span', { class: 'tc-rotulo' }, L('sistemas.touchControls.fixo.pular')),
      this.seloCorrente,
    );
    this.jumpBtn = jumpBtn;
    this.sprintBtn = el(
      'button',
      { class: 'tc-btn tc-sprint', type: 'button', 'aria-pressed': 'false', 'aria-label': L('sistemas.touchControls.fixo.correr') },
      L('sistemas.touchControls.fixo.correr'),
    );
    this.interactBtn = el(
      'button',
      { class: 'tc-btn tc-interact hidden', type: 'button', 'data-action': 'interagir-toque' },
      L('sistemas.touchControls.fixo.interagir'),
    );
    this.interactBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onAction('interagir');
    });
    this.root = el('div', { class: 'touch-controls hidden' }, moveZone, lookZone, this.base, jumpBtn, this.sprintBtn, this.interactBtn);

    moveZone.addEventListener('pointerdown', (e) => {
      if (this.joyId !== null) return;
      this.joyId = e.pointerId;
      moveZone.setPointerCapture(e.pointerId);
      this.joyOrigin = { x: e.clientX, y: e.clientY };
      this.base.style.left = `${e.clientX}px`;
      this.base.style.top = `${e.clientY}px`;
      this.base.classList.add('active');
      this.setKnob(0, 0);
    });
    moveZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.joyId) return;
      let dx = e.clientX - this.joyOrigin.x;
      let dy = e.clientY - this.joyOrigin.y;
      const len = Math.hypot(dx, dy);
      if (len > JOYSTICK_RADIUS) {
        dx = (dx / len) * JOYSTICK_RADIUS;
        dy = (dy / len) * JOYSTICK_RADIUS;
      }
      this.setKnob(dx, dy);
      const nx = dx / JOYSTICK_RADIUS;
      const ny = -dy / JOYSTICK_RADIUS;
      const mag = Math.hypot(nx, ny);
      if (mag < DEAD_ZONE) this.move = { x: 0, y: 0 };
      else {
        const scaled = (mag - DEAD_ZONE) / (1 - DEAD_ZONE) / mag;
        this.move = { x: nx * scaled, y: ny * scaled };
      }
    });
    const endJoy = (e: PointerEvent) => {
      if (e.pointerId !== this.joyId) return;
      this.joyId = null;
      this.move = { x: 0, y: 0 };
      this.base.classList.remove('active');
    };
    moveZone.addEventListener('pointerup', endJoy);
    moveZone.addEventListener('pointercancel', endJoy);

    lookZone.addEventListener('pointerdown', (e) => {
      if (this.lookId !== null) return;
      this.lookId = e.pointerId;
      lookZone.setPointerCapture(e.pointerId);
      this.lookLast = { x: e.clientX, y: e.clientY };
    });
    lookZone.addEventListener('pointermove', (e) => {
      if (e.pointerId !== this.lookId) return;
      this.lookDX += e.clientX - this.lookLast.x;
      this.lookDY += e.clientY - this.lookLast.y;
      this.lookLast = { x: e.clientX, y: e.clientY };
    });
    const endLook = (e: PointerEvent) => {
      if (e.pointerId === this.lookId) this.lookId = null;
    };
    lookZone.addEventListener('pointerup', endLook);
    lookZone.addEventListener('pointercancel', endLook);

    jumpBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.jumpQueued = true;
      this.jumpHeld = true;
      // Captura o ponteiro para receber o fim do toque mesmo se o dedo sair do botão.
      jumpBtn.setPointerCapture(e.pointerId);
    });
    const releaseJump = () => {
      this.jumpHeld = false;
    };
    jumpBtn.addEventListener('pointerup', releaseJump);
    jumpBtn.addEventListener('pointercancel', releaseJump);
    this.sprintBtn.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.sprintOn = !this.sprintOn;
      this.sprintBtn.setAttribute('aria-pressed', String(this.sprintOn));
    });
  }

  /** Shows the contextual interact button with a label, or hides it. */
  setInteract(label: string | null): void {
    this.interactBtn.classList.toggle('hidden', !label);
    if (label && this.interactBtn.textContent !== label) this.interactBtn.textContent = label;
  }

  /** Adds an extra action button (used by the action bar in phase 4). */
  addButton(className: string, label: string, action: string): HTMLButtonElement {
    const b = el('button', { class: `tc-btn ${className}`, type: 'button', 'data-action': `${action}-toque` }, label);
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      this.onAction(action);
    });
    this.root.append(b);
    return b;
  }

  private setKnob(dx: number, dy: number): void {
    this.knob.style.transform = `translate(${dx}px, ${dy}px)`;
  }

  /**
   * Estado do voo para o botão Pular (fase 30), a cada quadro:
   * `pode` voar agora; `voando`; `folego` de 0 a 1; `corrente` dentro de uma corrente de ar.
   * Rótulo: Pular no chão, Voar (segurar) no ar quando pode, Subir voando. O anel mostra o fôlego.
   */
  setVoo(v: { pode: boolean; voando: boolean; folego: number; corrente: boolean; noChao?: boolean }): void {
    const rotulo = v.voando
      ? t('sistemas.touchControls.setVoo.subir')
      : v.pode && v.noChao === false
        ? t('sistemas.touchControls.setVoo.voar')
        : t('sistemas.touchControls.setVoo.pular');
    const anel = v.voando || (v.pode && v.folego < 0.999);
    const folego = Math.round(Math.max(0, Math.min(1, v.folego)) * 50) / 50;
    const chave = `${rotulo}|${anel}|${folego}|${v.corrente}`;
    if (chave === this.vooChave) return;
    this.vooChave = chave;
    const span = this.jumpBtn.querySelector('.tc-rotulo');
    if (span && span.textContent !== rotulo) span.textContent = rotulo;
    this.jumpBtn.setAttribute(
      'aria-label',
      v.voando
        ? t('sistemas.touchControls.setVoo.subir_segure_solte_planar')
        : rotulo === 'Voar'
          ? t('sistemas.touchControls.setVoo.voar_segure')
          : t('sistemas.touchControls.setVoo.pular'),
    );
    this.jumpBtn.classList.toggle('tc-voo', anel);
    this.jumpBtn.classList.toggle('tc-corrente', v.corrente);
    this.jumpBtn.style.setProperty('--folego', String(folego));
    this.seloCorrente.classList.toggle('hidden', !v.corrente);
  }

  get active(): boolean {
    return this.joyId !== null;
  }

  setVisible(visible: boolean): void {
    this.root.classList.toggle('hidden', !visible);
    if (!visible) this.reset();
  }

  read(sensitivity: number): { moveX: number; moveY: number; lookX: number; lookY: number; sprint: boolean; jump: boolean; fly: boolean } {
    const out = {
      moveX: this.move.x,
      moveY: this.move.y,
      lookX: this.lookDX * TOUCH_RAD_PER_PX * sensitivity,
      lookY: this.lookDY * TOUCH_RAD_PER_PX * sensitivity,
      sprint: this.sprintOn,
      jump: this.jumpQueued,
      fly: this.jumpHeld,
    };
    this.lookDX = this.lookDY = 0;
    this.jumpQueued = false;
    return out;
  }

  reset(): void {
    this.joyId = null;
    this.lookId = null;
    this.move = { x: 0, y: 0 };
    this.lookDX = this.lookDY = 0;
    this.jumpQueued = false;
    this.jumpHeld = false;
    this.base.classList.remove('active');
  }
}
