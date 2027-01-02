import { describe, expect, it } from 'vitest';
import {
  BED_CACHE,
  BED_RATE,
  BED_SECONDS,
  bedBytes,
  GENERATED_MEMORY_BUDGET,
  impulseResponse,
  IR_SPEC,
  irBytes,
  LruCache,
  renderBed,
  renderOverlayBed,
  renderSoundscapeBed,
} from '../src/audio/beds';
import { dcOffset, encodeWav, peak, rms, rng, seamJump } from '../src/audio/dsp';
import { emitterNotes, nextEmitterDelay } from '../src/audio/emitters';
import { noteProblem } from '../src/audio/synthNotes';
import {
  EMITTER_KINDS,
  OPEN_SOUNDSCAPES,
  OVERLAY_IDS,
  OVERLAYS,
  PERIODOS,
  periodoDe,
  SOUNDSCAPE_IDS,
  SOUNDSCAPES,
  soundscapeFor,
} from '../src/data/soundscapes';

describe('paisagens: todo bioma e lugar tem leito, disparos e reverberação', () => {
  it('os 3 biomas atuais, os 2 novos (pântano e planalto), caverna e aldeia', () => {
    expect(SOUNDSCAPE_IDS).toEqual(expect.arrayContaining(['verdejante', 'gelido', 'brasa', 'pantano', 'planalto', 'caverna', 'aldeia']));
    for (const id of SOUNDSCAPE_IDS) {
      const s = SOUNDSCAPES[id];
      expect(s.id).toBe(id);
      expect(s.leito.camadas.length, id).toBeGreaterThan(0);
      expect(s.emissores.length, id).toBeGreaterThanOrEqual(2);
      expect(s.reverb).toBeGreaterThanOrEqual(0);
      expect(s.reverb).toBeLessThanOrEqual(1);
    }
  });

  it('caverna tem o maior eco; lugares abertos têm pouco', () => {
    const cave = SOUNDSCAPES.caverna.reverb;
    for (const id of OPEN_SOUNDSCAPES) expect(SOUNDSCAPES[id].reverb).toBeLessThan(cave / 2);
  });

  it('cada paisagem aberta tem pelo menos um disparo em cada período do dia', () => {
    for (const id of OPEN_SOUNDSCAPES)
      for (const p of PERIODOS)
        expect(
          SOUNDSCAPES[id].emissores.some((e) => e.porMinuto[p] > 0),
          `${id}/${p}`,
        ).toBe(true);
  });

  it('de dia mais pássaros; de noite mais insetos (verdejante)', () => {
    const e = SOUNDSCAPES.verdejante.emissores;
    const bird = e.find((x) => x.tipo === 'passaro')!;
    const cricket = e.find((x) => x.tipo === 'grilo')!;
    expect(bird.porMinuto.dia).toBeGreaterThan(bird.porMinuto.noite);
    expect(cricket.porMinuto.noite).toBeGreaterThan(cricket.porMinuto.dia);
  });

  it('camadas de água, fogo, chuva e vento existem', () => {
    for (const id of OVERLAY_IDS) expect(OVERLAYS[id].leito.camadas.length).toBeGreaterThan(0);
  });

  it('paisagem pelo bioma e lugar (com e sem acento)', () => {
    expect(soundscapeFor('pântano')).toBe('pantano');
    expect(soundscapeFor('pantano')).toBe('pantano');
    expect(soundscapeFor('planalto')).toBe('planalto');
    expect(soundscapeFor('gelido', 'masmorra')).toBe('caverna');
    expect(soundscapeFor('brasa', 'interior')).toBe('aldeia');
    expect(soundscapeFor('xyz')).toBe('verdejante');
  });

  it('período do dia pela hora', () => {
    expect(periodoDe(6)).toBe('amanhecer');
    expect(periodoDe(12)).toBe('dia');
    expect(periodoDe(18)).toBe('entardecer');
    expect(periodoDe(23)).toBe('noite');
    expect(periodoDe(2)).toBe('noite');
    expect(periodoDe(26)).toBe('noite');
  });
});

describe('leitos gerados pelo projeto', () => {
  const beds = [
    ...SOUNDSCAPE_IDS.map((id) => [`leito:${id}`, renderSoundscapeBed(id), SOUNDSCAPES[id].leito.nivel] as const),
    ...OVERLAY_IDS.map((id) => [`camada:${id}`, renderOverlayBed(id), OVERLAYS[id].leito.nivel] as const),
  ];

  it('têm o comprimento certo (8 s a 16 kHz)', () => {
    for (const [name, b] of beds) expect(b.length, name).toBe(BED_SECONDS * BED_RATE);
  });

  it('emendam sem estalo: o salto no fim do laço é da ordem do passo normal entre amostras', () => {
    for (const [name, b] of beds) expect(seamJump(b), name).toBeLessThan(6);
  });

  it('não saturam, não têm DC e ficam no nível da receita', () => {
    for (const [name, b, nivel] of beds) {
      expect(peak(b), name).toBeLessThan(0.99);
      expect(Math.abs(dcOffset(b)), name).toBeLessThan(0.002);
      // O limite de pico pode baixar um leito com estalos; nunca passa do alvo.
      expect(rms(b), name).toBeLessThanOrEqual(nivel * 1.02);
      expect(rms(b), name).toBeGreaterThan(nivel * 0.4);
    }
  });

  it('são determinísticos (mesma semente, mesmo leito) e diferentes entre si', () => {
    expect(renderSoundscapeBed('gelido')).toEqual(renderSoundscapeBed('gelido'));
    const sig = beds.map(([, b]) => b.slice(1000, 1010).join());
    expect(new Set(sig).size).toBe(sig.length);
  });

  it('renderizar um leito é rápido (não trava o quadro quando entra um bioma)', () => {
    // Melhor de 3: com a máquina carregada (outros testes em paralelo), uma medida isolada oscila.
    let melhor = Infinity;
    for (let i = 0; i < 3; i++) {
      const t0 = performance.now();
      renderBed(SOUNDSCAPES.planalto.leito, { seed: 3 });
      melhor = Math.min(melhor, performance.now() - t0);
    }
    expect(melhor).toBeLessThan(250);
  });

  it('memória das amostras geradas (cache de leitos + IR do PC) fica em até 4 MB', () => {
    expect(BED_CACHE * bedBytes() + irBytes(IR_SPEC.pc)).toBeLessThanOrEqual(GENERATED_MEMORY_BUDGET);
  });

  it('o cache de leitos guarda só os mais usados', () => {
    const c = new LruCache<string, number>(2);
    c.set('a', 1);
    c.set('b', 2);
    c.get('a');
    c.set('c', 3);
    expect(c.keys().sort()).toEqual(['a', 'c']);
    expect(c.has('b')).toBe(false);
  });
});

describe('resposta de impulso da caverna', () => {
  for (const [name, spec] of Object.entries(IR_SPEC)) {
    it(`${name}: estéreo, decai e os canais são diferentes`, () => {
      const [l, r] = impulseResponse(spec);
      expect(l.length).toBe(Math.round(spec.seconds * spec.rate));
      const q = Math.floor(l.length / 4);
      const early = rms(l.subarray(0, q));
      const late = rms(l.subarray(3 * q));
      expect(late).toBeLessThan(early / 10);
      expect(l.slice(0, 3000).join()).not.toBe(r.slice(0, 3000).join());
    });
  }

  it('a do celular é mais curta (convolução mais barata)', () => {
    expect(IR_SPEC.celular.seconds).toBeLessThan(IR_SPEC.pc.seconds);
  });
});

describe('disparos de ambiente', () => {
  it('todo tipo de disparo gera notas válidas', () => {
    const r = rng(5);
    for (const tipo of EMITTER_KINDS) {
      for (let i = 0; i < 5; i++) {
        const notes = emitterNotes({ tipo, ganho: [0.05, 0.1], espalhar: 1 }, r);
        expect(notes.length, tipo).toBeGreaterThan(0);
        for (const n of notes) expect(noteProblem(n), tipo).toBeNull();
      }
    }
  });

  it('todo emissor das paisagens usa um tipo conhecido', () => {
    for (const id of SOUNDSCAPE_IDS) for (const e of SOUNDSCAPES[id].emissores) expect(EMITTER_KINDS).toContain(e.tipo);
  });

  it('dois disparos do mesmo tipo não são iguais (variação a cada vez)', () => {
    const r = rng(9);
    const a = JSON.stringify(emitterNotes({ tipo: 'passaro', ganho: [0.05, 0.1], espalhar: 1 }, r));
    const b = JSON.stringify(emitterNotes({ tipo: 'passaro', ganho: [0.05, 0.1], espalhar: 1 }, r));
    expect(a).not.toBe(b);
  });

  it('intervalo entre disparos segue a taxa por minuto (média) e taxa zero cala', () => {
    const r = rng(1);
    let sum = 0;
    const n = 4000;
    for (let i = 0; i < n; i++) sum += nextEmitterDelay(12, r);
    expect(sum / n).toBeGreaterThan(4.6);
    expect(sum / n).toBeLessThan(5.4);
    expect(nextEmitterDelay(0, r)).toBe(Infinity);
  });
});

describe('ferramenta de audição', () => {
  it('encodeWav escreve um WAV PCM 16 bits válido', () => {
    const wav = encodeWav([new Float32Array([0, 0.5, -0.5, 1])], 16000);
    const v = new DataView(wav.buffer);
    expect(String.fromCharCode(...wav.slice(0, 4))).toBe('RIFF');
    expect(String.fromCharCode(...wav.slice(8, 12))).toBe('WAVE');
    expect(v.getUint32(24, true)).toBe(16000);
    expect(v.getUint16(34, true)).toBe(16);
    expect(wav.length).toBe(44 + 8);
    expect(v.getInt16(44 + 6, true)).toBe(32767);
  });
});
