import { describe, expect, it } from 'vitest';
import { ACTION_IDS, DEFAULT_BINDINGS, GAMEPAD_BUTTONS } from '../src/input/bindings';
import { PAD_BUTTON_OF, promptFor, promptText, deviceOfPointer } from '../src/input/prompts';
import { nextTip, parseSeen, tipParts, TIPS, type TipContext } from '../src/systems/tips';
import { pickSpatial, type Box } from '../src/ui/padNav';
import { defaultSettings, sanitizeSettings } from '../src/core/settings';

const calm: TipContext = {
  playSeconds: 0,
  wildNear: false,
  engaged: false,
  hpRatio: 1,
  fome: 90,
  sede: 90,
  night: false,
  cold: false,
  interact: false,
  level: 1,
};

describe('device-aware prompts (phase 20)', () => {
  it('every action has a prompt on every device', () => {
    for (const a of ACTION_IDS) {
      expect(promptFor('teclado', DEFAULT_BINDINGS, a).text.length).toBeGreaterThan(0);
      expect(promptFor('controle', DEFAULT_BINDINGS, a).text.length).toBeGreaterThan(0);
      expect(promptFor('toque', DEFAULT_BINDINGS, a).text.length).toBeGreaterThan(0);
    }
  });

  it('pad prompts match the button map', () => {
    for (const [i, a] of Object.entries(GAMEPAD_BUTTONS)) expect(PAD_BUTTON_OF[a!]).toBe(Number(i));
    expect(promptFor('controle', DEFAULT_BINDINGS, 'pular')).toEqual({ text: 'A', kind: 'pad', pad: 0 });
    expect(promptFor('controle', DEFAULT_BINDINGS, 'interagir').text).toBe('Y');
    expect(promptFor('controle', DEFAULT_BINDINGS, 'emote').kind).toBe('route');
    expect(promptText('controle', DEFAULT_BINDINGS, 'esquivar')).toBe('botão B');
  });

  it('keyboard prompts follow remapped keys', () => {
    const b = structuredClone(DEFAULT_BINDINGS);
    b.interagir = ['KeyZ'];
    expect(promptFor('teclado', b, 'interagir')).toEqual({ text: 'Z', kind: 'key' });
    expect(promptFor('toque', b, 'emote').text).toBe('😀');
  });

  it('pointer type picks the device', () => {
    expect(deviceOfPointer('touch')).toBe('toque');
    expect(deviceOfPointer('mouse')).toBe('teclado');
    expect(deviceOfPointer('')).toBeNull();
  });
});

describe('first-time tips', () => {
  it('come one at a time, in order, and never twice', () => {
    const seen = new Set<string>();
    expect(nextTip(seen, calm)).toBeNull();
    const t1 = nextTip(seen, { ...calm, playSeconds: 2 });
    expect(t1?.id).toBe('mover');
    seen.add(t1!.id);
    expect(nextTip(seen, { ...calm, playSeconds: 3 })).toBeNull();
    expect(nextTip(seen, { ...calm, playSeconds: 3, wildNear: true })?.id).toBe('selvagem');
    // Fase 32: o aparo vem antes da esquiva, logo que um selvagem vem para cima (antes de apanhar).
    expect(nextTip(new Set([...seen, 'selvagem']), { ...calm, playSeconds: 3, wildNear: true, engaged: true, hpRatio: 0.5 })?.id).toBe('aparar');
    expect(nextTip(seen, { ...calm, playSeconds: 3, fome: 30 })?.id).toBe('fome');
  });

  it('every tip text names real actions', () => {
    for (const t of TIPS)
      for (const d of ['teclado', 'controle', 'toque'] as const)
        for (const part of tipParts(t.text(d))) if ('action' in part) expect(ACTION_IDS).toContain(part.action);
    expect(tipParts('A {pular} B')).toEqual([{ text: 'A ' }, { action: 'pular' }, { text: ' B' }]);
  });

  it('bad stored data reads as nothing seen', () => {
    expect(parseSeen('{bad').size).toBe(0);
    expect(parseSeen('[1,"mover"]')).toEqual(new Set(['mover']));
    expect(parseSeen(null).size).toBe(0);
  });
});

describe('controller menu navigation', () => {
  const grid: Box[] = [
    { x: 0, y: 0, w: 100, h: 40 },
    { x: 120, y: 0, w: 100, h: 40 },
    { x: 0, y: 60, w: 100, h: 40 },
    { x: 120, y: 60, w: 100, h: 40 },
    { x: 0, y: 200, w: 220, h: 40 },
  ];
  const from = (i: number) => [grid[i], grid.filter((_, j) => j !== i)] as const;
  const pick = (i: number, dir: 'up' | 'down' | 'left' | 'right') => {
    const [f, rest] = from(i);
    const k = pickSpatial(f, rest, dir);
    return k < 0 ? -1 : grid.indexOf(rest[k]);
  };

  it('moves to the neighbour in the same row or column', () => {
    expect(pick(0, 'right')).toBe(1);
    expect(pick(0, 'down')).toBe(2);
    expect(pick(3, 'left')).toBe(2);
    expect(pick(3, 'up')).toBe(1);
    expect(pick(2, 'down')).toBe(4);
    expect(pick(4, 'up')).toBe(2);
  });

  it('stays put at the edge', () => {
    expect(pick(0, 'up')).toBe(-1);
    expect(pick(1, 'right')).toBe(-1);
  });
});

describe('interface settings', () => {
  it('defaults to the full HUD with tips, and survives bad data', () => {
    const d = defaultSettings({ touch: false });
    expect(d.ui).toEqual({ hud: 'completo', tips: true, idioma: 'pt-BR' });
    expect(sanitizeSettings({ ui: { hud: 'minimo', tips: false } }, d).ui).toEqual({ hud: 'minimo', tips: false, idioma: 'pt-BR' });
    expect(sanitizeSettings({ ui: { hud: 'gigante', tips: 'x' } }, d).ui).toEqual({ hud: 'completo', tips: true, idioma: 'pt-BR' });
    expect(sanitizeSettings({}, d).ui).toEqual({ hud: 'completo', tips: true, idioma: 'pt-BR' });
  });
});
