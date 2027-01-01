import type { KeyboardMouse } from './keyboardMouse';
import type { TouchControls } from './touchControls';

/** Everything the game needs from the player's hands for one frame. Look values are radians. */
export interface FrameInput {
  moveX: number;
  moveY: number;
  lookX: number;
  lookY: number;
  zoom: number;
  sprint: boolean;
  jump: boolean;
  /** Botão de voo segurado (fase 30). */
  fly: boolean;
}

/** Merges desktop and touch input; whichever is being used drives the frame. */
export class InputManager {
  sensitivity = 1;

  constructor(
    readonly keyboardMouse: KeyboardMouse,
    readonly touch: TouchControls,
  ) {}

  setEnabled(enabled: boolean): void {
    this.keyboardMouse.enabled = enabled;
    if (!enabled) {
      this.keyboardMouse.reset();
      this.touch.reset();
    }
  }

  read(): FrameInput {
    const k = this.keyboardMouse.read(this.sensitivity);
    const t = this.touch.read(this.sensitivity);
    const useTouch = this.touch.active;
    return {
      moveX: useTouch ? t.moveX : k.moveX,
      moveY: useTouch ? t.moveY : k.moveY,
      lookX: k.lookX + t.lookX,
      lookY: k.lookY + t.lookY,
      zoom: k.zoom,
      sprint: k.sprint || t.sprint,
      jump: k.jump || t.jump,
      fly: k.fly || t.fly,
    };
  }
}
