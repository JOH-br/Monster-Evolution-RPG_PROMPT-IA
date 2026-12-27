const FORWARD = ['KeyW', 'ArrowUp'];
const BACK = ['KeyS', 'ArrowDown'];
const LEFT = ['KeyA', 'ArrowLeft'];
const RIGHT = ['KeyD', 'ArrowRight'];
const SPRINT = ['ShiftLeft', 'ShiftRight'];
const JUMP = ['Space'];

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
    if (down) {
      if (this.enabled && JUMP.includes(e.code) && !e.repeat) this.jumpQueued = true;
      this.keys.add(e.code);
    } else {
      this.keys.delete(e.code);
    }
    if (this.enabled && [...FORWARD, ...BACK, ...LEFT, ...RIGHT, ...JUMP].includes(e.code)) e.preventDefault();
  }

  private any(codes: string[]): boolean {
    return codes.some((c) => this.keys.has(c));
  }

  read(sensitivity: number): { moveX: number; moveY: number; lookX: number; lookY: number; zoom: number; sprint: boolean; jump: boolean } {
    const out = {
      moveX: (this.any(RIGHT) ? 1 : 0) - (this.any(LEFT) ? 1 : 0),
      moveY: (this.any(FORWARD) ? 1 : 0) - (this.any(BACK) ? 1 : 0),
      lookX: this.lookX * MOUSE_RAD_PER_PX * sensitivity,
      lookY: this.lookY * MOUSE_RAD_PER_PX * sensitivity,
      zoom: this.zoomDelta,
      sprint: this.any(SPRINT),
      jump: this.jumpQueued,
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
  }
}
