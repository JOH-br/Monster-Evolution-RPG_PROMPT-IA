import { describe, expect, it } from 'vitest';
import {
  CATEGORIES,
  CATEGORY_TRIM,
  categoryVolumes,
  dbToGain,
  duckFactors,
  DuckState,
  masterVolume,
  OUTPUT_PRESETS,
  perfilDeSaidaPadrao,
  VOICE_LIMITS,
  VoicePool,
} from '../src/audio/mixer';
import { defaultSettings, sanitizeSettings } from '../src/core/settings';

describe('volume por categoria', () => {
  it('as cinco categorias do contrato', () => {
    expect(CATEGORIES).toEqual(['musica', 'ambiente', 'efeitos', 'vozes', 'interface']);
  });

  it('os controles das Configurações continuam valendo: música manda na música, efeitos no resto', () => {
    const v = categoryVolumes({ master: 1, music: 0.5, sfx: 0.8 });
    expect(v.musica).toBeCloseTo(0.5 * CATEGORY_TRIM.musica);
    expect(v.efeitos).toBeCloseTo(0.8 * CATEGORY_TRIM.efeitos);
    expect(v.ambiente).toBeCloseTo(0.8 * CATEGORY_TRIM.ambiente);
    expect(v.vozes).toBeCloseTo(0.8 * CATEGORY_TRIM.vozes);
    expect(v.interface).toBeCloseTo(0.8 * CATEGORY_TRIM.interface);
  });

  it('música em 0 cala só a música; efeitos em 0 cala o resto', () => {
    const a = categoryVolumes({ master: 1, music: 0, sfx: 1 });
    expect(a.musica).toBe(0);
    expect(a.efeitos).toBeGreaterThan(0);
    const b = categoryVolumes({ master: 1, music: 1, sfx: 0 });
    expect(b.musica).toBeGreaterThan(0);
    expect(b.efeitos + b.ambiente + b.vozes + b.interface).toBe(0);
  });

  it('controles novos (ambiente, vozes, interface), quando existirem, mandam na sua categoria', () => {
    const v = categoryVolumes({ master: 1, music: 1, sfx: 1, ambience: 0, voice: 0.5, ui: 0.25 });
    expect(v.ambiente).toBe(0);
    expect(v.vozes).toBeCloseTo(0.5 * CATEGORY_TRIM.vozes);
    expect(v.interface).toBeCloseTo(0.25 * CATEGORY_TRIM.interface);
    expect(v.efeitos).toBe(1);
  });

  it('o mestre vale sozinho, e valores fora da faixa são presos entre 0 e 1', () => {
    expect(masterVolume({ master: 0.3, music: 1, sfx: 1 })).toBe(0.3);
    expect(masterVolume({ master: 7, music: 1, sfx: 1 })).toBe(1);
    const v = categoryVolumes({ master: 1, music: -2, sfx: Number.NaN });
    expect(v.musica).toBe(0);
    expect(v.efeitos).toBeCloseTo(0.8);
  });

  it('as Configurações padrão e um save da v3 dão volumes válidos', () => {
    const base = defaultSettings({ touch: false });
    const d = categoryVolumes(base.audio);
    for (const c of CATEGORIES) expect(d[c]).toBeGreaterThan(0);
    const old = sanitizeSettings({ audio: { master: 0.6, music: 0.1, sfx: 0.9 } }, base);
    expect(categoryVolumes(old.audio).musica).toBeCloseTo(0.1 * CATEGORY_TRIM.musica);
  });
});

describe('ducking', () => {
  it('golpe pesado abaixa a música para 0,35; fala abaixa música e ambiente; vale o menor', () => {
    expect(duckFactors(['golpePesado']).musica).toBe(0.35);
    const f = duckFactors(['fala']);
    expect(f.musica).toBe(0.6);
    expect(f.ambiente).toBe(0.7);
    expect(f.efeitos).toBe(1);
    const both = duckFactors(['fala', 'golpePesado']);
    expect(both.musica).toBe(0.35);
    expect(both.ambiente).toBe(0.7);
    expect(duckFactors([]).musica).toBe(1);
  });

  it('motivos expiram no prazo', () => {
    const d = new DuckState();
    d.add('fala', 10, 2);
    d.add('golpePesado', 10, 0.5);
    expect(d.active(10.2).sort()).toEqual(['fala', 'golpePesado']);
    expect(d.active(11)).toEqual(['fala']);
    expect(d.endsAt(11)).toBe(12);
    expect(d.active(12.1)).toEqual([]);
  });
});

describe('limite de vozes', () => {
  it('efeitos: 24 ao mesmo tempo, o 25º é descartado', () => {
    expect(VOICE_LIMITS.efeitos).toBe(24);
    const p = new VoicePool(VOICE_LIMITS.efeitos, 'descartar');
    for (let i = 0; i < 24; i++) expect(p.start(0, 1).id).not.toBeNull();
    expect(p.start(0, 1).id).toBeNull();
    // Os que acabaram liberam espaço.
    expect(p.start(1.01, 2).id).not.toBeNull();
  });

  it('passos e vozes roubam o som que termina primeiro', () => {
    const p = new VoicePool(2, 'roubar');
    const a = p.start(0, 0.5).id;
    p.start(0, 2);
    const c = p.start(0.1, 1);
    expect(c.id).not.toBeNull();
    expect(c.stolen).toBe(a);
    expect(p.count(0.1)).toBe(2);
  });
});

describe('saída para PC e celular', () => {
  it('celular: passa-altas mais alto, compressor mais forte, mais ganho de compensação, eco curto', () => {
    const pc = OUTPUT_PRESETS.pc;
    const cel = OUTPUT_PRESETS.celular;
    expect(cel.highpass).toBeGreaterThan(pc.highpass);
    expect(cel.compressor.ratio).toBeGreaterThan(pc.compressor.ratio);
    expect(cel.compressor.threshold).toBeLessThan(pc.compressor.threshold);
    expect(cel.makeupDb).toBeGreaterThan(pc.makeupDb);
    expect(cel.irPerfil).toBe('celular');
  });

  it('o limitador segura o pico abaixo de 0 dBFS nos dois perfis', () => {
    for (const p of Object.values(OUTPUT_PRESETS)) {
      expect(p.limiter.threshold).toBeLessThan(0);
      expect(p.limiter.ratio).toBeGreaterThanOrEqual(12);
    }
  });

  it('perfil padrão pelo aparelho', () => {
    expect(perfilDeSaidaPadrao({ userAgent: 'Mozilla/5.0 (Linux; Android 14)' })).toBe('celular');
    expect(perfilDeSaidaPadrao({ coarsePointer: true, width: 800 })).toBe('celular');
    expect(perfilDeSaidaPadrao({ coarsePointer: false, width: 1920, userAgent: 'Mozilla/5.0 (Windows NT 10.0)' })).toBe('pc');
  });

  it('dbToGain', () => {
    expect(dbToGain(0)).toBe(1);
    expect(dbToGain(-6)).toBeCloseTo(0.501, 2);
  });
});
