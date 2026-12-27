import { clamp } from './math';
import type { KeyValueStore } from './storage';

export type Quality = 'baixa' | 'media' | 'alta';
export type TouchMode = 'auto' | 'sempre' | 'nunca';

export const QUALITIES: readonly Quality[] = ['baixa', 'media', 'alta'];
export const TOUCH_MODES: readonly TouchMode[] = ['auto', 'sempre', 'nunca'];

export interface Settings {
  audio: { master: number; music: number; sfx: number };
  graphics: { quality: Quality; showFps: boolean };
  controls: { sensitivity: number; invertY: boolean; touchControls: TouchMode };
}

export const SETTINGS_KEY = 'mer.settings.v1';
export const SENSITIVITY_MIN = 0.2;
export const SENSITIVITY_MAX = 3;

export interface DeviceInfo {
  touch: boolean;
}

export function defaultSettings(device: DeviceInfo): Settings {
  return {
    audio: { master: 0.8, music: 0.5, sfx: 0.8 },
    graphics: { quality: device.touch ? 'baixa' : 'media', showFps: false },
    controls: { sensitivity: 1, invertY: false, touchControls: 'auto' },
  };
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;

function volume(v: unknown, fallback: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? clamp(v, 0, 1) : fallback;
}

function oneOf<T extends string>(v: unknown, options: readonly T[], fallback: T): T {
  return typeof v === 'string' && (options as readonly string[]).includes(v) ? (v as T) : fallback;
}

const bool = (v: unknown, fallback: boolean): boolean => (typeof v === 'boolean' ? v : fallback);

/** Accepts anything (old saves, hand-edited storage) and returns valid settings. */
export function sanitizeSettings(raw: unknown, fallback: Settings): Settings {
  const r = isRecord(raw) ? raw : {};
  const a = isRecord(r.audio) ? r.audio : {};
  const g = isRecord(r.graphics) ? r.graphics : {};
  const c = isRecord(r.controls) ? r.controls : {};
  const sens =
    typeof c.sensitivity === 'number' && Number.isFinite(c.sensitivity)
      ? Math.round(clamp(c.sensitivity, SENSITIVITY_MIN, SENSITIVITY_MAX) * 20) / 20
      : fallback.controls.sensitivity;
  return {
    audio: {
      master: volume(a.master, fallback.audio.master),
      music: volume(a.music, fallback.audio.music),
      sfx: volume(a.sfx, fallback.audio.sfx),
    },
    graphics: {
      quality: oneOf(g.quality, QUALITIES, fallback.graphics.quality),
      showFps: bool(g.showFps, fallback.graphics.showFps),
    },
    controls: {
      sensitivity: sens,
      invertY: bool(c.invertY, fallback.controls.invertY),
      touchControls: oneOf(c.touchControls, TOUCH_MODES, fallback.controls.touchControls),
    },
  };
}

export function loadSettings(store: KeyValueStore, device: DeviceInfo): Settings {
  const fallback = defaultSettings(device);
  const text = store.get(SETTINGS_KEY);
  if (!text) return fallback;
  try {
    return sanitizeSettings(JSON.parse(text), fallback);
  } catch {
    return fallback;
  }
}

export function saveSettings(store: KeyValueStore, settings: Settings): void {
  store.set(SETTINGS_KEY, JSON.stringify(settings));
}

/** Whether the virtual joystick and buttons should be shown. */
export function touchControlsVisible(settings: Settings, device: DeviceInfo): boolean {
  const mode = settings.controls.touchControls;
  return mode === 'sempre' || (mode === 'auto' && device.touch);
}
