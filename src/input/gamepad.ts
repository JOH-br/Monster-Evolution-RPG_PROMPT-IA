import { GAMEPAD_BUTTONS, type ActionId } from './bindings';

export const STICK_DEAD_ZONE = 0.18;
/** Radians per second of camera turn with the right stick fully pushed, at sensitivity 1. */
const STICK_TURN = 2.6;

export interface PadFrame {
  moveX: number;
  moveY: number;
  lookX: number;
  lookY: number;
  /** Right stick y after the dead zone, -1..1 (menu scrolling). */
  rightY: number;
  sprint: boolean;
  jump: boolean;
  /** Botão A (pulo) segurado: voa no ar (fase 30). */
  fly: boolean;
  /** Actions whose button went down this frame. */
  pressed: ActionId[];
  /** Raw button edges (index), for menu navigation. */
  buttons: number[];
}

/** Applies a radial dead zone and rescales what is left to 0..1. */
export function deadZone(x: number, y: number, dz = STICK_DEAD_ZONE): [number, number] {
  const mag = Math.hypot(x, y);
  if (mag < dz) return [0, 0];
  const scaled = Math.min(1, (mag - dz) / (1 - dz)) / mag;
  return [x * scaled, y * scaled];
}

type PadLike = { buttons: ReadonlyArray<{ pressed: boolean; value: number }>; axes: readonly number[]; connected: boolean };

/**
 * One physical gamepad (by index in navigator.getGamepads()). Polled every frame:
 * sticks give movement and camera, buttons give one-shot actions on the press edge.
 */
export class GamepadSource {
  private prev: boolean[] = [];
  enabled = true;

  constructor(public index: number) {}

  static connected(): number[] {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    const out: number[] = [];
    for (const p of pads) if (p && p.connected) out.push(p.index);
    return out;
  }

  private pad(): PadLike | null {
    if (typeof navigator === 'undefined' || !navigator.getGamepads) return null;
    return (navigator.getGamepads()[this.index] as PadLike | null) ?? null;
  }

  get present(): boolean {
    return !!this.pad()?.connected;
  }

  /** Reads the pad. `dt` scales the stick camera turn so it does not depend on the frame rate. */
  poll(dt: number, sensitivity: number): PadFrame {
    const f = readPad(this.pad(), this.prev, dt, sensitivity, this.enabled);
    // L3 latches the run until the stick goes back to the centre.
    if (f.buttons.includes(10)) this.running = !this.running;
    if (Math.hypot(f.moveX, f.moveY) < 0.1) this.running = false;
    f.sprint = this.running;
    return f;
  }

  private running = false;

  reset(): void {
    this.prev = [];
    this.running = false;
  }
}

/** Pure part of the polling, so it can be tested with a fake pad. Updates `prev` in place. */
export function readPad(pad: PadLike | null, prev: boolean[], dt: number, sensitivity: number, enabled = true): PadFrame {
  const out: PadFrame = { moveX: 0, moveY: 0, lookX: 0, lookY: 0, rightY: 0, sprint: false, jump: false, fly: false, pressed: [], buttons: [] };
  if (!pad || !pad.connected) {
    prev.length = 0;
    return out;
  }
  const [mx, my] = deadZone(pad.axes[0] ?? 0, pad.axes[1] ?? 0);
  const [lx, ly] = deadZone(pad.axes[2] ?? 0, pad.axes[3] ?? 0);
  out.rightY = ly;
  pad.buttons.forEach((b, i) => {
    const down = b.pressed || b.value > 0.5;
    if (down && !prev[i]) {
      out.buttons.push(i);
      const action = GAMEPAD_BUTTONS[i];
      if (action) out.pressed.push(action);
    }
    prev[i] = down;
  });
  if (!enabled) return { ...out, pressed: [] };
  out.moveX = mx;
  out.moveY = -my;
  out.lookX = lx * STICK_TURN * sensitivity * dt;
  out.lookY = ly * STICK_TURN * 0.6 * sensitivity * dt;
  out.sprint = !!pad.buttons[10]?.pressed;
  out.jump = out.pressed.includes('pular');
  out.fly = !!pad.buttons[0] && (pad.buttons[0].pressed || pad.buttons[0].value > 0.5);
  return out;
}
