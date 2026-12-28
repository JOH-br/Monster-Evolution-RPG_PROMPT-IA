import { describe, expect, it } from 'vitest';
import { AUTO_COOLDOWN, AUTO_LOW_SECONDS, AutoQuality, QUALITY_PRESETS } from '../src/core/quality';
import { defaultSettings, sanitizeSettings } from '../src/core/settings';
import { ParticleSim } from '../src/render/particleSim';
import { ambienceFor, COMBAT_HOLD, MoodTracker, threatCount } from '../src/systems/music';
import { splitProps, type Prop } from '../src/world/props';

const seq = (vals: number[]) => {
  let i = 0;
  return () => vals[i++ % vals.length];
};

describe('particles', () => {
  it('emits up to the pool size and ages particles out', () => {
    const sim = new ParticleSim(10, seq([0.1, 0.5, 0.9, 0.3]));
    expect(sim.emit({ x: 0, y: 0, z: 0, color: 0xff0000, count: 6, speed: 2, life: [1, 1] })).toBe(6);
    expect(sim.emit({ x: 0, y: 0, z: 0, color: 0xff0000, count: 6, speed: 2, life: [2, 2] })).toBe(4);
    expect(sim.count).toBe(10);
    sim.step(1.5);
    expect(sim.count).toBe(4);
    sim.step(1);
    expect(sim.count).toBe(0);
  });

  it('moves, falls and fades', () => {
    const sim = new ParticleSim(1, seq([0.5]));
    sim.emit({ x: 0, y: 5, z: 0, color: 0x00ff00, count: 1, speed: 4, shape: 'cima', gravity: 10, life: [2, 2] });
    expect(sim.g[0]).toBeGreaterThan(0.8);
    expect(sim.r[0]).toBe(0);
    const y0 = sim.py[0];
    sim.step(0.1);
    expect(sim.py[0]).toBeGreaterThan(y0);
    for (let i = 0; i < 10; i++) sim.step(0.1);
    expect(sim.vy[0]).toBeLessThan(0);
    expect(sim.fade(0)).toBeGreaterThan(0);
    expect(sim.fade(0)).toBeLessThan(1);
  });

  it('spirals around the emit point and rises', () => {
    const sim = new ParticleSim(5, seq([0.2, 0.7, 0.4]));
    sim.emit({ x: 10, y: 0, z: 10, color: 0xffffff, count: 5, speed: 2, shape: 'espiral', radius: 1, life: [3, 3] });
    const before = Array.from({ length: 5 }, (_, i) => Math.atan2(sim.pz[i] - 10, sim.px[i] - 10));
    sim.step(0.2);
    for (let i = 0; i < 5; i++) {
      expect(Math.hypot(sim.px[i] - 10, sim.pz[i] - 10)).toBeLessThanOrEqual(1.01);
      expect(Math.atan2(sim.pz[i] - 10, sim.px[i] - 10)).not.toBeCloseTo(before[i], 3);
      expect(sim.py[i]).toBeGreaterThan(0);
    }
  });
});

describe('dynamic music', () => {
  it('counts only hunting wilds near a player', () => {
    const wilds = [
      { x: 5, z: 0, mode: 'perseguir' },
      { x: 6, z: 0, mode: 'vagar' },
      { x: 100, z: 0, mode: 'preparar' },
      { x: 0, z: 20, mode: 'preparar' },
    ];
    expect(threatCount(wilds, [{ x: 0, z: 0 }])).toBe(2);
    expect(
      threatCount(wilds, [
        { x: 0, z: 0 },
        { x: 95, z: 0 },
      ]),
    ).toBe(3);
  });

  it('enters combat at once and leaves after a calm moment; bosses win', () => {
    const t = new MoodTracker();
    expect(t.update(0.1, { boss: false, threats: 0 })).toBe('explorar');
    expect(t.update(0.1, { boss: false, threats: 1 })).toBe('combate');
    expect(t.update(COMBAT_HOLD - 1, { boss: false, threats: 0 })).toBe('combate');
    expect(t.update(1.1, { boss: false, threats: 0 })).toBe('explorar');
    expect(t.update(0.1, { boss: true, threats: 0 })).toBe('chefe');
    expect(t.update(0.1, { boss: false, threats: 0 })).toBe('combate');
  });

  it('each biome has its own chords; night is lower, slower and darker', () => {
    const day = ambienceFor('verdejante', false);
    const night = ambienceFor('verdejante', true);
    expect(day.chords[0][0]).toBeCloseTo(220, 1);
    expect(night.chords[0][0]).toBeCloseTo(110, 1);
    expect(night.seconds).toBeGreaterThan(day.seconds);
    expect(night.cutoff).toBeLessThan(day.cutoff);
    expect(ambienceFor('gelido', false).chords).not.toEqual(day.chords);
    expect(ambienceFor('brasa', false).key).toBe('brasa-dia');
  });
});

describe('performance', () => {
  it('automatic quality steps down only after a sustained slowdown', () => {
    const a = new AutoQuality();
    expect(a.update(AUTO_COOLDOWN + 0.1, 10, 'alta')).toBeNull();
    let changed = null;
    for (let t = 0; t < AUTO_LOW_SECONDS - 0.5; t += 0.5) changed = a.update(0.5, 20, 'alta');
    expect(changed).toBeNull();
    expect(a.update(1, 20, 'alta')).toBe('media');
    // Cooldown, then a good frame rate resets the count.
    expect(a.update(AUTO_COOLDOWN + 0.1, 20, 'media')).toBeNull();
    for (let t = 0; t < 3; t += 0.5) a.update(0.5, 20, 'media');
    a.update(0.1, 60, 'media');
    for (let t = 0; t < 3; t += 0.5) expect(a.update(0.5, 20, 'media')).toBeNull();
    for (let t = 0; t < 10; t += 0.5) a.update(0.5, 20, 'baixa');
    expect(a.update(1, 5, 'baixa')).toBeNull();
  });

  it('presets grow with quality and settings keep the auto flag', () => {
    expect(QUALITY_PRESETS.baixa.particles).toBeLessThan(QUALITY_PRESETS.alta.particles);
    expect(QUALITY_PRESETS.baixa.propDetail).toBeLessThan(QUALITY_PRESETS.alta.propDetail);
    const fallback = defaultSettings({ touch: true });
    expect(fallback.graphics.autoQuality).toBe(true);
    expect(defaultSettings({ touch: false }).graphics.autoQuality).toBe(false);
    expect(sanitizeSettings({ graphics: { autoQuality: 'x' } }, fallback).graphics.autoQuality).toBe(true);
    expect(sanitizeSettings({ graphics: { autoQuality: false } }, fallback).graphics.autoQuality).toBe(false);
  });

  it('splits props into near, far and not drawn', () => {
    const prop = (x: number): Prop => ({ kind: 'arvore', x, y: 0, z: 0, rotation: 0, scale: 1 }) as Prop;
    const props = [prop(10), prop(60), prop(150), prop(400)];
    expect(splitProps(props, 0, 0, 50, 200)).toEqual({ near: [0], far: [1, 2] });
    expect(splitProps(props, 400, 0, 50, 200)).toEqual({ near: [3], far: [] });
  });
});
