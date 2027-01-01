import { describe, expect, it } from 'vitest';
import { chordAt, inScale, melodyForBar, notesForStep, runtimeFor, STEPS_PER_BAR, STINGER_KINDS, stingerNotes, type ThemeRuntime } from '../src/audio/composer';
import {
  COMBAT_STINGER_AT,
  crossedHour,
  layerTargets,
  MusicDirector,
  perigoDe,
  STINGER_COOLDOWN,
  THEME_HOLD,
  themeFor,
  type MusicInput,
} from '../src/audio/musicDirector';
import { noteProblem, type SynthNote } from '../src/audio/synthNotes';
import { bossBpm, bossTonic, MUSIC_LAYERS, MUSIC_THEME_IDS, MUSIC_THEMES } from '../src/data/musicThemes';
import { fracaoNoite } from '../src/data/soundscapes';
import { midiToHz } from '../src/audio/dsp';

const hzToMidi = (f: number) => 69 + 12 * Math.log2(f / 440);
const calm: MusicInput = { bioma: 'verdejante', hora: 12, perigo: 0 };

/** Roda o diretor por `seconds` com passos de 0,1 s. */
function run(d: MusicDirector, input: MusicInput, seconds: number) {
  let out = d.update(0.1, input);
  const marks = [...out.marcadores];
  for (let t = 0.1; t < seconds; t += 0.1) {
    out = d.update(0.1, input);
    marks.push(...out.marcadores);
  }
  return { out, marks };
}

describe('escolha de camada: perigo, hora e lugar', () => {
  it('dia calmo: base, baixo, melodia e pulso; sem tensão, combate nem chefe', () => {
    const g = layerTargets(0, 0, 'verdejante', false);
    expect(g.base).toBe(1);
    expect(g.melodia).toBe(1);
    expect(g.pulso).toBeGreaterThan(0.5);
    expect(g.noite).toBe(0);
    expect(g.tensao).toBe(0);
    expect(g.combate).toBe(0);
    expect(g.chefe).toBe(0);
  });

  it('a melodia sai com o perigo (cheia até 0,25, some em 0,6) e a tensão entra', () => {
    expect(layerTargets(0.2, 0, 'verdejante', false).melodia).toBe(1);
    expect(layerTargets(0.6, 0, 'verdejante', false).melodia).toBe(0);
    expect(layerTargets(0.2, 0, 'verdejante', false).tensao).toBe(0);
    expect(layerTargets(0.6, 0, 'verdejante', false).tensao).toBe(1);
    const mid = layerTargets(0.42, 0, 'verdejante', false);
    expect(mid.melodia).toBeGreaterThan(0);
    expect(mid.melodia).toBeLessThan(1);
  });

  it('combate entra de 0,55 a 0,85', () => {
    expect(layerTargets(0.5, 0, 'verdejante', false).combate).toBe(0);
    expect(layerTargets(0.9, 0, 'verdejante', false).combate).toBe(1);
  });

  it('as camadas mudam de forma monotônica com o perigo', () => {
    let prev = layerTargets(0, 0, 'brasa', false);
    for (let p = 0.05; p <= 1.0001; p += 0.05) {
      const g = layerTargets(p, 0, 'brasa', false);
      expect(g.tensao).toBeGreaterThanOrEqual(prev.tensao);
      expect(g.combate).toBeGreaterThanOrEqual(prev.combate);
      expect(g.melodia).toBeLessThanOrEqual(prev.melodia);
      prev = g;
    }
  });

  it('noite: sininhos entram, a melodia cai e o pulso calmo some', () => {
    const night = layerTargets(0, 1, 'verdejante', false);
    expect(night.noite).toBe(1);
    expect(night.melodia).toBeCloseTo(0.25);
    expect(night.pulso).toBe(0);
  });

  it('caverna: sem baixo nem pulso calmo, melodia baixa', () => {
    const g = layerTargets(0, 0, 'caverna', false);
    expect(g.baixo).toBe(0);
    expect(g.pulso).toBe(0);
    expect(g.melodia).toBeCloseTo(0.4);
  });

  it('chefe: só base baixa, combate e o tema do chefe', () => {
    const g = layerTargets(0, 0, 'chefe', true);
    expect(g.chefe).toBe(1);
    expect(g.base).toBeCloseTo(0.35);
    expect(g.melodia).toBe(0);
    expect(g.noite).toBe(0);
  });

  it('todos os ganhos ficam entre 0 e 1', () => {
    for (const tema of MUSIC_THEME_IDS)
      for (const p of [0, 0.3, 0.6, 1])
        for (const n of [0, 0.5, 1]) for (const v of Object.values(layerTargets(p, n, tema, tema === 'chefe'))) expect(v >= 0 && v <= 1).toBe(true);
  });

  it('fração de noite: 0 ao meio-dia, 1 à meia-noite, rampas no amanhecer e no entardecer', () => {
    expect(fracaoNoite(12)).toBe(0);
    expect(fracaoNoite(0)).toBe(1);
    expect(fracaoNoite(6)).toBeGreaterThan(0);
    expect(fracaoNoite(6)).toBeLessThan(1);
    expect(fracaoNoite(18.5)).toBeGreaterThan(0);
    expect(fracaoNoite(18.5)).toBeLessThan(1);
    expect(fracaoNoite(21)).toBe(1);
  });
});

describe('perigo', () => {
  it('perigoDe soma ameaças, proximidade e vida baixa; chefe é 1', () => {
    expect(perigoDe({ ameacas: 0 })).toBe(0);
    expect(perigoDe({ ameacas: 1 })).toBeCloseTo(0.35);
    expect(perigoDe({ ameacas: 1, distanciaMaisPerto: 5 })).toBeCloseTo(0.5);
    expect(perigoDe({ ameacas: 2, vidaFracao: 0.2 })).toBeCloseTo(0.9);
    expect(perigoDe({ ameacas: 9 })).toBe(1);
    expect(perigoDe({ ameacas: 0, chefe: true })).toBe(1);
    // Vida baixa sem ameaça não é perigo (o monstro só está ferido).
    expect(perigoDe({ ameacas: 0, vidaFracao: 0.1 })).toBe(0);
  });

  it('suavização: sobe rápido e desce devagar (histerese)', () => {
    const d = new MusicDirector();
    run(d, { ...calm, perigo: 1 }, 1.5);
    expect(d.perigo).toBeGreaterThan(0.95);
    run(d, calm, 1.5);
    // Depois de 1,5 s calmo, ainda está alto (a música não pisca quando o selvagem some de vista).
    expect(d.perigo).toBeGreaterThan(0.5);
    run(d, calm, 15);
    expect(d.perigo).toBeLessThan(0.01);
  });
});

describe('tema: troca horizontal', () => {
  it('tema pelo bioma e lugar, inclusive pântano e planalto; chefe manda', () => {
    expect(themeFor('verdejante')).toBe('verdejante');
    expect(themeFor('pântano')).toBe('pantano');
    expect(themeFor('planalto')).toBe('planalto');
    expect(themeFor('gelido', 'caverna')).toBe('caverna');
    expect(themeFor('brasa', 'aldeia')).toBe('aldeia');
    expect(themeFor('brasa', 'aberto', true)).toBe('chefe');
    expect(themeFor('desconhecido')).toBe('verdejante');
  });

  it('o tema só troca depois de ficar estável (borda do bioma não pisca)', () => {
    const d = new MusicDirector();
    run(d, calm, 1);
    expect(d.tema).toBe('verdejante');
    // Vai e volta rápido na borda: não troca.
    for (let i = 0; i < 10; i++) {
      run(d, { ...calm, bioma: 'gelido' }, 0.5);
      run(d, calm, 0.5);
    }
    expect(d.tema).toBe('verdejante');
    run(d, { ...calm, bioma: 'gelido' }, THEME_HOLD + 0.3);
    expect(d.tema).toBe('gelido');
  });

  it('chefe entra e sai na hora, sem marcador de descoberta', () => {
    const d = new MusicDirector();
    run(d, calm, 1);
    const a = run(d, { ...calm, chefe: { raiz: 110, fase: 0 } }, 0.3);
    expect(a.out.tema).toBe('chefe');
    const b = run(d, calm, 0.3);
    expect(b.out.tema).toBe('verdejante');
    expect([...a.marks, ...b.marks]).not.toContain('descoberta');
  });
});

describe('marcadores', () => {
  it('entrar em combate dispara "perigo" uma vez, com recarga', () => {
    const d = new MusicDirector();
    run(d, calm, 1);
    const a = run(d, { ...calm, perigo: 1 }, 2);
    expect(a.marks.filter((k) => k === 'perigo')).toHaveLength(1);
    run(d, calm, 12);
    // Volta ao combate antes da recarga de 30 s: sem marcador.
    const b = run(d, { ...calm, perigo: 1 }, 2);
    expect(b.marks).not.toContain('perigo');
    run(d, calm, STINGER_COOLDOWN.perigo);
    const c = run(d, { ...calm, perigo: 1 }, 2);
    expect(c.marks).toContain('perigo');
    expect(COMBAT_STINGER_AT).toBeGreaterThan(0.5);
  });

  it('amanhecer e anoitecer disparam quando a hora passa, inclusive na volta da meia-noite', () => {
    expect(crossedHour(5.9, 6.1, 6)).toBe(true);
    expect(crossedHour(6.1, 6.2, 6)).toBe(false);
    expect(crossedHour(23.9, 0.1, 18.5)).toBe(false);
    expect(crossedHour(23.9, 6.5, 6)).toBe(true);
    const d = new MusicDirector();
    run(d, { ...calm, hora: 5.8 }, 0.5);
    expect(run(d, { ...calm, hora: 6.05 }, 0.2).marks).toContain('amanhecer');
    run(d, { ...calm, hora: 18.3 }, 0.5);
    expect(run(d, { ...calm, hora: 18.6 }, 0.2).marks).toContain('anoitecer');
  });

  it('em perigo, o dia não ganha marcador (a luta tem prioridade)', () => {
    const d = new MusicDirector();
    run(d, { ...calm, hora: 5.8, perigo: 1 }, 2);
    expect(run(d, { ...calm, hora: 6.05, perigo: 1 }, 0.2).marks).not.toContain('amanhecer');
  });

  it('lugar novo ganha "descoberta"; vitória e fase do chefe vêm por evento', () => {
    const d = new MusicDirector();
    run(d, calm, 1);
    expect(run(d, { ...calm, bioma: 'planalto' }, THEME_HOLD + 0.5).marks).toContain('descoberta');
    d.marcador('vitoria');
    expect(d.update(0.1, { ...calm, bioma: 'planalto' }).marcadores).toContain('vitoria');
    d.marcador('vitoria');
    expect(d.update(0.1, { ...calm, bioma: 'planalto' }).marcadores).not.toContain('vitoria');
  });
});

describe('compositor: notas na escala, determinismo e faixas', () => {
  const themes: ThemeRuntime[] = MUSIC_THEME_IDS.map((id) => runtimeFor(id, id === 'chefe' ? { raiz: 110, fase: 1 } : null));

  it('melodia, pad, baixo, pulso e sininhos ficam na escala do tema', () => {
    for (const rt of themes) {
      for (const layer of ['base', 'baixo', 'melodia', 'pulso', 'noite'] as const) {
        for (let step = 0; step < STEPS_PER_BAR * 16; step++) {
          for (const n of notesForStep(rt, layer, step, 7)) {
            if (n.kind !== 'tone') continue;
            // O sininho tem um parcial inarmônico (timbre de sino): só a fundamental entra na conta.
            if (layer === 'noite' && n.gain < 0.01) continue;
            expect(inScale(rt, Math.round(hzToMidi(n.freq))), `${rt.theme.id}/${layer}/${step}`).toBe(true);
          }
        }
      }
    }
  });

  it('a mesma semente dá a mesma melodia; outra semente muda', () => {
    const rt = runtimeFor('verdejante');
    const a = Array.from({ length: 16 }, (_, b) => melodyForBar(rt, b, 3));
    const b = Array.from({ length: 16 }, (_, i) => melodyForBar(rt, i, 3));
    const c = Array.from({ length: 16 }, (_, i) => melodyForBar(rt, i, 4));
    expect(a).toEqual(b);
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(c));
  });

  it('frase A, A, B, A: o 4º compasso repete o motivo do 1º (transposto para o acorde), o 3º é outro', () => {
    for (const seed of [1, 11, 23]) {
      const rt = runtimeFor('aldeia');
      const bars = [0, 1, 2, 3].map((b) => melodyForBar(rt, b, seed));
      expect(bars[0].length).toBeGreaterThan(0);
      const rhythm = (ns: (typeof bars)[0]) => ns.map((n) => `${n.step}/${n.len}`).join();
      expect(rhythm(bars[3])).toBe(rhythm(bars[0]));
      expect(rhythm(bars[1])).toBe(rhythm(bars[0]));
      // Mesmo desenho: a diferença de grau é constante (menos a última nota, que resolve no acorde).
      const diffs = bars[3].slice(0, -1).map((n, i) => n.degree - bars[0][i].degree);
      expect(new Set(diffs).size).toBeLessThanOrEqual(1);
      expect(JSON.stringify(bars[2])).not.toBe(JSON.stringify(bars[0]));
    }
  });

  it('cada camada de cada tema toca alguma nota em 4 compassos, e toda nota é válida', () => {
    for (const rt of themes) {
      for (const layer of MUSIC_LAYERS) {
        const notes: SynthNote[] = [];
        for (let s = 0; s < STEPS_PER_BAR * 4; s++) notes.push(...notesForStep(rt, layer, s, 1));
        expect(notes.length, `${rt.theme.id}/${layer}`).toBeGreaterThan(0);
        for (const n of notes) expect(noteProblem(n), `${rt.theme.id}/${layer}`).toBeNull();
      }
    }
  });

  it('acordes são tríades do modo e mudam conforme compassosPorAcorde', () => {
    const rt = runtimeFor('gelido');
    expect(chordAt(rt, 0)).toHaveLength(3);
    expect(chordAt(rt, 0)).toEqual(chordAt(rt, 1));
    expect(chordAt(rt, 2)).not.toEqual(chordAt(rt, 0));
    for (const m of chordAt(rt, 4)) expect(inScale(rt, m)).toBe(true);
  });

  it('temas têm andamento, tônica e modo próprios (cada lugar soa diferente)', () => {
    const keys = MUSIC_THEME_IDS.filter((id) => id !== 'chefe').map((id) => {
      const t = MUSIC_THEMES[id];
      return `${t.tonica}/${t.modo.join()}/${t.bpm}`;
    });
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('chefe: tônica vem da nota do chefe e o andamento sobe por fase', () => {
    expect(bossBpm(1)).toBeGreaterThan(bossBpm(0));
    expect(Math.abs(midiToHz(bossTonic(110)) - 110) % 110).toBeLessThan(1);
    expect(runtimeFor('chefe', { raiz: 82, fase: 2 }).bpm).toBe(bossBpm(2));
  });

  it('marcadores: 3 variações por tipo, válidas e diferentes entre si', () => {
    const rt = runtimeFor('planalto');
    for (const k of STINGER_KINDS) {
      const vs = [0, 1, 2].map((v) => stingerNotes(rt, k, v));
      for (const notes of vs) {
        expect(notes.length, k).toBeGreaterThan(0);
        for (const n of notes) expect(noteProblem(n), k).toBeNull();
      }
      expect(new Set(vs.map((v) => JSON.stringify(v))).size, k).toBe(3);
    }
  });
});
