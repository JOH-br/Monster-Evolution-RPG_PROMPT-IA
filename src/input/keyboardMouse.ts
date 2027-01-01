import { DEFAULT_BINDINGS, MOVE_ACTIONS, type Bindings } from './bindings';

/** Radians of camera turn per pixel of mouse movement at sensitivity 1. */
const MOUSE_RAD_PER_PX = 0.0024;

/**
 * Desktop controls: WASD/arrows, Shift, Space, mouse look with pointer lock
 * (or drag to look when pointer lock is unavailable), wheel to zoom.
 */
export class KeyboardMouse {
  enabled = false;
  private readonly keys = new Set<string>();
  private lookX = 0;
  private lookY = 0;
  private zoomDelta = 0;
  private jumpQueued = false;
  private dragging = false;
  private sprintLatch = false;
  /** Bindings in use (settings can change them at any time). */
  bindings: Bindings = DEFAULT_BINDINGS;
  /** Codes owned by a second player on the same keyboard: ignored here. */
  ignored: ReadonlySet<string> = new Set();
  /** Accessibility: tap Shift to toggle running instead of holding it. */
  sprintToggle = false;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly onLockChange: (locked: boolean) => void,
  ) {
    window.addEventListener('keydown', (e) => this.onKey(e, true));
    window.addEventListener('keyup', (e) => this.onKey(e, false));
    window.addEventListener('blur', () => this.keys.clear());
    document.addEventListener('pointerlockchange', () => this.onLockChange(this.locked));
    document.addEventListener('mousemove', (e) => {
      if (!this.enabled) return;
      // Some browsers report a huge jump on the first event after locking: ignore spikes.
      if ((this.locked || this.dragging) && Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) {
        this.lookX += e.movementX;
        this.lookY += e.movementY;
      }
    });
    canvas.addEventListener('mousedown', (e) => {
      if (!this.enabled || e.button !== 0) return;
      if (this.locked) return;
      // Ask for pointer lock; until (or unless) the browser grants it, dragging also turns the camera.
      this.requestLock();
      this.dragging = true;
    });
    window.addEventListener('mouseup', () => {
      this.dragging = false;
    });
    canvas.addEventListener(
      'wheel',
      (e) => {
        if (!this.enabled) return;
        e.preventDefault();
        this.zoomDelta += Math.sign(e.deltaY) * 0.1;
      },
      { passive: false },
    );
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  get locked(): boolean {
    return document.pointerLockElement === this.canvas;
  }

  requestLock(): void {
    try {
      const result = this.canvas.requestPointerLock() as unknown;
      if (result instanceof Promise) result.catch(() => undefined);
    } catch {
      /* pointer lock unavailable: drag-to-look still works */
    }
  }

  releaseLock(): void {
    if (this.locked) document.exitPointerLock();
  }

  private onKey(e: KeyboardEvent, down: boolean): void {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (this.ignored.has(e.code)) return;
    const b = this.bindings;
    if (down) {
      if (this.enabled && b.pular.includes(e.code) && !e.repeat) this.jumpQueued = true;
      if (this.enabled && this.sprintToggle && b.correr.includes(e.code) && !e.repeat) this.sprintLatch = !this.sprintLatch;
      this.keys.add(e.code);
    } else {
      this.keys.delete(e.code);
    }
    if (this.enabled && MOVE_ACTIONS.some((a) => b[a].includes(e.code))) e.preventDefault();
  }

  private any(codes: readonly string[]): boolean {
    return codes.some((c) => this.keys.has(c) && !this.ignored.has(c));
  }

  /** Whether a held key belongs to an action (for hold-to-charge style checks). */
  holding(codes: readonly string[]): boolean {
    return this.any(codes);
  }

  read(sensitivity: number): { moveX: number; moveY: number; lookX: number; lookY: number; zoom: number; sprint: boolean; jump: boolean; fly: boolean } {
    const b = this.bindings;
    const moveX = (this.any(b.direita) ? 1 : 0) - (this.any(b.esquerda) ? 1 : 0);
    const moveY = (this.any(b.frente) ? 1 : 0) - (this.any(b.tras) ? 1 : 0);
    if (this.sprintToggle && moveX === 0 && moveY === 0) this.sprintLatch = false;
    const out = {
      moveX,
      moveY,
      lookX: this.lookX * MOUSE_RAD_PER_PX * sensitivity,
      lookY: this.lookY * MOUSE_RAD_PER_PX * sensitivity,
      zoom: this.zoomDelta,
      sprint: this.sprintToggle ? this.sprintLatch : this.any(b.correr),
      jump: this.jumpQueued,
      // Voar: segurar Voar ou segurar o pulo (o jogador decola a partir de 0,25 s no ar).
      fly: this.any(b.voar) || this.any(b.pular),
    };
    this.lookX = this.lookY = this.zoomDelta = 0;
    this.jumpQueued = false;
    return out;
  }

  reset(): void {
    this.keys.clear();
    this.lookX = this.lookY = this.zoomDelta = 0;
    this.jumpQueued = false;
    this.dragging = false;
    this.sprintLatch = false;
  }
}
