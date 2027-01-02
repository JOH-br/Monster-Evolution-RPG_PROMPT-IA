import { describe, expect, it } from 'vitest';
import {
  defaultSettings,
  loadSettings,
  sanitizeSettings,
  saveSettings,
  SETTINGS_KEY,
  touchControlsVisible,
} from '../src/core/settings';
import { memoryStore } from '../src/core/storage';
import { QUALITY_PRESETS } from '../src/core/quality';

describe('settings', () => {
  it('defaults to low quality on touch devices and medium on desktop', () => {
    expect(defaultSettings({ touch: true }).graphics.quality).toBe('baixa');
    expect(defaultSettings({ touch: false }).graphics.quality).toBe('media');
  });

  it('round-trips through the store', () => {
    const store = memoryStore();
    const s = defaultSettings({ touch: false });
    s.audio.music = 0.25;
    s.graphics.quality = 'alta';
    s.controls.invertY = true;
    s.controls.sensitivity = 1.75;
    saveSettings(store, s);
    expect(loadSettings(store, { touch: false })).toEqual(s);
  });

  it('falls back to defaults on corrupted storage', () => {
    const store = memoryStore({ [SETTINGS_KEY]: '{not json' });
    expect(loadSettings(store, { touch: true })).toEqual(defaultSettings({ touch: true }));
  });

  it('clamps and validates every field', () => {
    const fallback = defaultSettings({ touch: false });
    const s = sanitizeSettings(
      {
        audio: { master: 5, music: -1, sfx: 'alto' },
        graphics: { quality: 'ultra', showFps: 'sim' },
        controls: { sensitivity: 99, invertY: 1, touchControls: 'sempre' },
      },
      fallback,
    );
    // Os volumes novos da v4 herdam o de efeitos (aqui, o padrão, porque 'alto' não vale).
    const sfx = fallback.audio.sfx;
    expect(s.audio).toEqual({ master: 1, music: 0, sfx, ambience: sfx, voice: sfx, ui: sfx, saida: 'auto' });
    expect(s.graphics).toEqual(fallback.graphics);
    expect(s.controls).toMatchObject({ sensitivity: 3, invertY: false, touchControls: 'sempre' });
  });

  it('keeps missing sections from the fallback (older saves)', () => {
    const fallback = defaultSettings({ touch: false });
    const s = sanitizeSettings({ audio: { master: 0.3 } }, fallback);
    expect(s.audio.master).toBe(0.3);
    expect(s.controls).toEqual(fallback.controls);
  });

  it('shows touch controls only when asked or on touch devices', () => {
    const s = defaultSettings({ touch: false });
    expect(touchControlsVisible(s, { touch: false })).toBe(false);
    expect(touchControlsVisible(s, { touch: true })).toBe(true);
    s.controls.touchControls = 'nunca';
    expect(touchControlsVisible(s, { touch: true })).toBe(false);
    s.controls.touchControls = 'sempre';
    expect(touchControlsVisible(s, { touch: false })).toBe(true);
  });

  it('quality presets scale up', () => {
    const { baixa, media, alta } = QUALITY_PRESETS;
    expect(baixa.shadows).toBe(false);
    expect(baixa.viewDistance).toBeLessThan(media.viewDistance);
    expect(media.viewDistance).toBeLessThan(alta.viewDistance);
    expect(baixa.decorRadiusCells).toBeLessThan(alta.decorRadiusCells);
  });
});

describe('fps meter', () => {
  it('reports real frame rates below 20 FPS', async () => {
    const { FpsMeter } = await import('../src/core/loop');
    const m = new FpsMeter();
    for (let i = 0; i < 10; i++) m.tick(0.1);
    expect(m.value).toBe(10);
  });
});
