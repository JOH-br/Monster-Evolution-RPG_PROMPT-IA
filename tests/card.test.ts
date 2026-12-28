import { describe, expect, it } from 'vitest';
import { defaultSettings, sanitizeSettings, TEXT_SCALE_MAX } from '../src/core/settings';
import { cardInfo, pictureName } from '../src/systems/card';
import { hatch } from '../src/systems/monster';
import { createSession } from '../src/systems/session';

describe('monster card', () => {
  it('shows the save as it is', () => {
    const m = hatch('rubro', 7);
    m.name = 'Fagulha';
    const s = createSession(m);
    s.kills = { rasteiro: 3, geadinho: 2 };
    s.world.achievements.push('a', 'b');
    const c = cardInfo(s, { cycle: 2, rift: 5 });
    expect(c.name).toBe('Fagulha');
    expect(c.level).toBe(1);
    expect(c.kills).toBe(5);
    expect(c.achievements).toBe(2);
    expect(c.cycle).toBe(2);
    expect(c.rift).toBe(5);
    expect(c.stats).toHaveLength(4);
    for (const st of c.stats) expect(st.share).toBeGreaterThan(0);
    expect(c.affinity).toHaveLength(3);
    expect(c.affinity[0].value).toBeGreaterThanOrEqual(c.affinity[2].value);
    expect(c.color).toMatch(/^#[0-9a-f]{6}$/i);
  });

  it('names pictures safely', () => {
    const when = new Date(2026, 11, 28, 9, 5, 3);
    expect(pictureName('foto', 'Brasão Ígneo!', when)).toBe('brasao-igneo-foto-20261228-090503.png');
    expect(pictureName('cartao', '../../', when)).toBe('monstro-cartao-20261228-090503.png');
  });
});

describe('accessibility settings', () => {
  it('keeps the new options and the larger text limit', () => {
    const fb = defaultSettings({ touch: false });
    expect(fb.controls.lockHold).toBe(false);
    expect(fb.controls.holdRepeat).toBe(false);
    expect(fb.access.highContrast).toBe(false);
    const s = sanitizeSettings({ controls: { lockHold: true, holdRepeat: true }, access: { highContrast: true, textScale: 9 } }, fb);
    expect(s.controls.lockHold && s.controls.holdRepeat && s.access.highContrast).toBe(true);
    expect(s.access.textScale).toBe(TEXT_SCALE_MAX);
    expect(TEXT_SCALE_MAX).toBeGreaterThanOrEqual(1.75);
  });
});
