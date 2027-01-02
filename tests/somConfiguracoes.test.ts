import { describe, expect, it } from 'vitest';
import { defaultSettings, loadSettings, sanitizeSettings, saveSettings, SETTINGS_KEY, SAIDAS_DE_SOM } from '../src/core/settings';
import { categoryVolumes, CATEGORY_TRIM } from '../src/audio/mixer';
import { memoryStore } from '../src/core/storage';

describe('volumes novos (ambiente, vozes, interface) e perfil de saída', () => {
  it('o padrão tem os seis controles e a saída automática', () => {
    const d = defaultSettings({ touch: false });
    expect(d.audio).toEqual({ master: 0.8, music: 0.5, sfx: 0.8, ambience: 0.8, voice: 0.8, ui: 0.7, saida: 'auto' });
    expect(SAIDAS_DE_SOM).toEqual(['auto', 'pc', 'celular']);
  });

  it('um settings da v3 migra: ambiente, vozes e interface herdam o volume de efeitos', () => {
    const base = defaultSettings({ touch: false });
    const v3 = sanitizeSettings({ audio: { master: 0.6, music: 0.1, sfx: 0.35 } }, base);
    expect(v3.audio).toMatchObject({ master: 0.6, music: 0.1, sfx: 0.35, ambience: 0.35, voice: 0.35, ui: 0.35, saida: 'auto' });
    // A mixagem fica igual à da v3, em que o sfx valia para as três categorias.
    const antes = categoryVolumes({ master: 0.6, music: 0.1, sfx: 0.35 });
    const depois = categoryVolumes(v3.audio);
    for (const c of ['ambiente', 'vozes', 'interface', 'efeitos', 'musica'] as const) expect(depois[c]).toBeCloseTo(antes[c]);
  });

  it('sem nenhum volume salvo, os novos ficam com o padrão', () => {
    const base = defaultSettings({ touch: false });
    const s = sanitizeSettings({ audio: {} }, base);
    expect(s.audio.ui).toBe(0.7);
    expect(s.audio.voice).toBe(0.8);
  });

  it('valores ruins são corrigidos e a saída inválida volta para automática', () => {
    const base = defaultSettings({ touch: true });
    const s = sanitizeSettings({ audio: { sfx: 0.5, ambience: 4, voice: -1, ui: 'x', saida: 'caixa' } }, base);
    expect(s.audio.ambience).toBe(1);
    expect(s.audio.voice).toBe(0);
    expect(s.audio.ui).toBe(0.7);
    expect(s.audio.saida).toBe('auto');
  });

  it('cada volume novo comanda só a sua categoria', () => {
    const base = defaultSettings({ touch: false });
    const v = categoryVolumes({ ...base.audio, ambience: 0.2, voice: 0.4, ui: 0.6 });
    expect(v.ambiente).toBeCloseTo(0.2 * CATEGORY_TRIM.ambiente);
    expect(v.vozes).toBeCloseTo(0.4 * CATEGORY_TRIM.vozes);
    expect(v.interface).toBeCloseTo(0.6 * CATEGORY_TRIM.interface);
    expect(v.efeitos).toBeCloseTo(base.audio.sfx * CATEGORY_TRIM.efeitos);
  });

  it('salvar e carregar de novo guarda os volumes novos e a saída', () => {
    const loja = memoryStore();
    const s = defaultSettings({ touch: false });
    s.audio = { ...s.audio, ambience: 0.15, voice: 0.55, ui: 0.25, saida: 'celular' };
    saveSettings(loja, s);
    expect(JSON.parse(loja.get(SETTINGS_KEY) ?? '{}').audio.saida).toBe('celular');
    const lido = loadSettings(loja, { touch: false });
    expect(lido.audio).toEqual(s.audio);
  });
});
