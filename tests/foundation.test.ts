import { describe, expect, it } from 'vitest';
import { actionForCode, DEFAULT_BINDINGS, keyName, rebind, sanitizeBindings } from '../src/input/bindings';
import { deadZone, readPad } from '../src/input/gamepad';
import { memoryStore } from '../src/core/storage';
import { defaultSettings, sanitizeSettings } from '../src/core/settings';
import { createSession } from '../src/systems/session';
import { hatch } from '../src/systems/monster';
import {
  exportSave,
  freeSlot,
  importSave,
  latestSlot,
  LEGACY_BACKUP_KEY,
  LEGACY_SAVE_KEY,
  listSlots,
  makeSave,
  migrateLegacy,
  readSave,
  slotKey,
  writeSave,
} from '../src/systems/save';
import { setCare, setLevel } from '../src/systems/sandbox';
import { careScore } from '../src/systems/evolution';

describe('key bindings', () => {
  it('finds the action of a key and names keys for people', () => {
    expect(actionForCode(DEFAULT_BINDINGS, 'KeyE')).toBe('interagir');
    expect(actionForCode(DEFAULT_BINDINGS, 'F13')).toBeNull();
    expect(keyName('KeyW')).toBe('W');
    expect(keyName('Digit2')).toBe('2');
    expect(keyName('Space')).toBe('Espaço');
  });

  it('rebinding to a key in use swaps the two actions', () => {
    const b = rebind(DEFAULT_BINDINGS, 'interagir', 'KeyF');
    expect(b.interagir[0]).toBe('KeyF');
    expect(actionForCode(b, 'KeyF')).toBe('interagir');
    // "comer" lost F and got E (the old key of interagir).
    expect(b.comer).toContain('KeyE');
    expect(DEFAULT_BINDINGS.interagir[0]).toBe('KeyE');
  });

  it('every action keeps at least one key after any rebind', () => {
    let b = DEFAULT_BINDINGS;
    for (const code of ['KeyW', 'KeyE', 'Space', 'Digit1', 'KeyI']) b = rebind(b, 'atacar', code);
    for (const keys of Object.values(b)) expect(keys.length).toBeGreaterThan(0);
  });

  it('sanitizes stored bindings and never accepts Escape', () => {
    const b = sanitizeBindings({ pular: ['KeyZ'], atacar: ['Escape'], comer: 'KeyF', nada: ['KeyX'] });
    expect(b.pular).toEqual(['KeyZ']);
    expect(b.atacar).toEqual(DEFAULT_BINDINGS.atacar);
    expect(b.comer).toEqual(DEFAULT_BINDINGS.comer);
  });

  it('settings keep bindings, accessibility and difficulty through sanitizing', () => {
    const fallback = defaultSettings({ touch: false });
    const s = sanitizeSettings(
      { controls: { bindings: { pular: ['KeyZ'] } }, access: { textScale: 9, reduceMotion: true }, game: { difficulty: 'dificil' } },
      fallback,
    );
    expect(s.controls.bindings.pular).toEqual(['KeyZ']);
    expect(s.access.textScale).toBe(1.75);
    expect(s.access.reduceMotion).toBe(true);
    expect(s.game.difficulty).toBe('dificil');
    expect(sanitizeSettings({ game: { difficulty: 'impossivel' } }, fallback).game.difficulty).toBe('normal');
  });
});

describe('gamepad', () => {
  const pad = (buttons: number[], axes = [0, 0, 0, 0]) => ({
    connected: true,
    axes,
    buttons: Array.from({ length: 16 }, (_, i) => ({ pressed: buttons.includes(i), value: buttons.includes(i) ? 1 : 0 })),
  });

  it('ignores small stick drift and rescales the rest', () => {
    expect(deadZone(0.1, 0.05)).toEqual([0, 0]);
    const [x] = deadZone(1, 0);
    expect(x).toBeCloseTo(1);
  });

  it('fires an action only on the press edge', () => {
    const prev: boolean[] = [];
    expect(readPad(pad([2]), prev, 1 / 60, 1).pressed).toEqual(['atacar']);
    expect(readPad(pad([2]), prev, 1 / 60, 1).pressed).toEqual([]);
    expect(readPad(pad([]), prev, 1 / 60, 1).pressed).toEqual([]);
    expect(readPad(pad([2]), prev, 1 / 60, 1).pressed).toEqual(['atacar']);
  });

  it('left stick moves (up is forward), A jumps', () => {
    const f = readPad(pad([0], [0, -1, 0, 0]), [], 1 / 60, 1);
    expect(f.moveY).toBeCloseTo(1);
    expect(f.jump).toBe(true);
  });

  it('a missing pad gives a neutral frame', () => {
    expect(readPad(null, [], 1 / 60, 1)).toMatchObject({ moveX: 0, moveY: 0, pressed: [] });
  });
});

describe('save slots', () => {
  const session = (seed: number) => createSession(hatch('rubro', seed));

  it('migrates the v1 save into slot 1 once and keeps a backup', () => {
    const v1 = JSON.stringify({ ...makeSave(session(5), { x: 1, z: 2, facing: 0 }, 50), version: 1 });
    const store = memoryStore({ [LEGACY_SAVE_KEY]: v1 });
    expect(migrateLegacy(store)).toBe(true);
    expect(readSave(store, 1)?.session.monster.seed).toBe(5);
    expect(store.get(LEGACY_SAVE_KEY)).toBeNull();
    expect(store.get(LEGACY_BACKUP_KEY)).toBe(v1);
    expect(migrateLegacy(store)).toBe(false);
  });

  it('never overwrites slot 1 with an old save', () => {
    const store = memoryStore();
    writeSave(store, makeSave(session(9), { x: 0, z: 0, facing: 0 }, 10), 1);
    store.set(LEGACY_SAVE_KEY, JSON.stringify({ ...makeSave(session(5), { x: 0, z: 0, facing: 0 }, 5), version: 1 }));
    expect(migrateLegacy(store)).toBe(false);
    expect(readSave(store, 1)?.session.monster.seed).toBe(9);
  });

  it('lists slots, finds the latest and the first free one', () => {
    const store = memoryStore();
    expect(freeSlot(store)).toBe(1);
    expect(latestSlot(store)).toBeNull();
    writeSave(store, makeSave(session(1), { x: 0, z: 0, facing: 0 }, 100), 1);
    writeSave(store, makeSave(session(2), { x: 0, z: 0, facing: 0 }, 300), 3);
    expect(listSlots(store).map((s) => !!s.summary)).toEqual([true, false, true]);
    expect(latestSlot(store)).toBe(3);
    expect(freeSlot(store)).toBe(2);
  });

  it('the sandbox slot is separate from the three normal slots', () => {
    const store = memoryStore();
    writeSave(store, makeSave(session(3), { x: 0, z: 0, facing: 0 }, 100), 'sandbox');
    expect(store.get(slotKey('sandbox'))).not.toBeNull();
    expect(latestSlot(store)).toBeNull();
  });

  it('export and import round-trip, and junk is refused', () => {
    const data = makeSave(session(7), { x: 3, z: 4, facing: 1 }, 77);
    const back = importSave(exportSave(data));
    expect(back?.session.monster.seed).toBe(7);
    expect(back?.player).toEqual({ x: 3, z: 4, facing: 1 });
    expect(importSave('{"game":"monster-evolution"}')).toBeNull();
    expect(importSave('x'.repeat(10))).toBeNull();
  });
});

describe('sandbox', () => {
  it('levelling up and back down returns to the same stats', () => {
    const m = hatch('celeste', 42);
    const before = { ...m.stats };
    setLevel(m, 20);
    expect(m.level).toBe(20);
    expect(m.stats.forca + m.stats.defesa).toBeGreaterThan(before.forca + before.defesa);
    expect(m.hp).toBe(m.maxHp);
    setLevel(m, 1);
    expect(m.stats).toEqual(before);
  });

  it('care slider sets the care score directly', () => {
    const m = hatch('abissal', 3);
    setCare(m, 0.3);
    expect(careScore(m)).toBeCloseTo(0.3);
    setCare(m, 1);
    expect(careScore(m)).toBe(1);
  });
});
