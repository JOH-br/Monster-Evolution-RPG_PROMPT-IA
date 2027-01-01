import { describe, expect, it, vi } from 'vitest';
import { BABBLE_LIMITS, BABBLE_PROFILES, babblePlan, PAUSES, perfilDeVoz, syllabify, VOWEL_FORMANTS } from '../src/audio/babble';
import { CREATURE_CALLS, creatureCallNotes, creatureVoiceFor, VOICE_RANGES } from '../src/audio/creatureVoice';
import { rng } from '../src/audio/dsp';
import { footstepNotes } from '../src/audio/footstepSynth';
import { noteProblem, type SynthNote } from '../src/audio/synthNotes';
import { VoiceApi } from '../src/audio/voice';
import { BOSS_IDS } from '../src/data/bosses';
import { PLANALTO_ROCK_HEIGHT, SHALLOW_WATER, superficieDe, SURFACES, SURFACE_DEFS } from '../src/data/footsteps';
import { NPCS } from '../src/data/npcs';
import { SPECIES_IDS } from '../src/data/species';
import { WILD_IDS } from '../src/data/wild';

const impact = (notes: SynthNote[]) => notes.find((n) => n.kind === 'tone' && n.wave === 'sine' && n.t === 0);

describe('passos por superfície', () => {
  it('as 6 superfícies do contrato e a lama do pântano', () => {
    expect(SURFACES).toEqual(expect.arrayContaining(['grama', 'neve', 'areia', 'pedra', 'madeira', 'aguaRasa', 'lama']));
  });

  it('toda superfície gera um passo válido, com vários pesos e corrida', () => {
    const r = rng(1);
    for (const s of SURFACES)
      for (const peso of [0, 0.5, 1])
        for (const correndo of [false, true]) {
          const notes = footstepNotes(s, r, { peso, correndo });
          expect(notes.length, s).toBeGreaterThan(0);
          for (const n of notes) expect(noteProblem(n), s).toBeNull();
        }
  });

  it('cada superfície tem receita distinta', () => {
    const keys = SURFACES.map((s) => JSON.stringify(SURFACE_DEFS[s]));
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('neve tem muito mais grãos que pedra (o "crec" agregado x o toque sólido)', () => {
    const r = rng(2);
    const grains = (s: 'neve' | 'pedra') => footstepNotes(s, r).filter((n) => n.kind === 'noise').length;
    expect(grains('neve')).toBeGreaterThan(grains('pedra') * 3);
  });

  it('madeira tem ressonância oca grave; água rasa tem respingo e bolhas, sem impacto', () => {
    const wood = footstepNotes('madeira', rng(3));
    expect(wood.some((n) => n.kind === 'noise' && n.filter === 'bandpass' && n.freq < 300 && n.q >= 5)).toBe(true);
    const water = footstepNotes('aguaRasa', rng(3));
    expect(impact(water)).toBeUndefined();
    expect(water.filter((n) => n.kind === 'tone').length).toBeGreaterThanOrEqual(2);
  });

  it('peso maior: impacto mais grave e mais forte', () => {
    for (const s of SURFACES) {
      if (!SURFACE_DEFS[s].impacto) continue;
      const light = impact(footstepNotes(s, rng(4), { peso: 0 }))!;
      const heavy = impact(footstepNotes(s, rng(4), { peso: 1 }))!;
      expect(heavy.kind === 'tone' && light.kind === 'tone' && heavy.freq < light.freq, s).toBe(true);
      expect(heavy.gain, s).toBeGreaterThan(light.gain);
    }
  });

  it('passos seguidos nunca são idênticos, e os pés alternam de lado', () => {
    const r = rng(5);
    const a = footstepNotes('grama', r, { pe: 0 });
    const b = footstepNotes('grama', r, { pe: 0 });
    expect(JSON.stringify(a)).not.toBe(JSON.stringify(b));
    const left = footstepNotes('pedra', rng(6), { pe: 0 });
    const right = footstepNotes('pedra', rng(6), { pe: 1 });
    expect(impact(left)!.pan!).toBeLessThan(0);
    expect(impact(right)!.pan!).toBeGreaterThan(0);
  });

  it('superfície sob o pé: água, piso, caverna, planalto alto e bioma', () => {
    expect(superficieDe({ bioma: 'verdejante' })).toBe('grama');
    expect(superficieDe({ bioma: 'gelido' })).toBe('neve');
    expect(superficieDe({ bioma: 'brasa' })).toBe('areia');
    expect(superficieDe({ bioma: 'pântano' })).toBe('lama');
    expect(superficieDe({ bioma: 'planalto' })).toBe('grama');
    expect(superficieDe({ bioma: 'planalto', altura: PLANALTO_ROCK_HEIGHT + 1 })).toBe('pedra');
    expect(superficieDe({ bioma: 'gelido', subterraneo: true })).toBe('pedra');
    expect(superficieDe({ bioma: 'verdejante', piso: 'madeira' })).toBe('madeira');
    expect(superficieDe({ bioma: 'verdejante', profundidadeAgua: 0.3 })).toBe('aguaRasa');
    expect(superficieDe({ bioma: 'verdejante', profundidadeAgua: SHALLOW_WATER + 0.1 })).toBeNull();
    expect(superficieDe({ bioma: 'bioma-novo' })).toBe('grama');
  });
});

describe('voz por espécie', () => {
  const ids = [...SPECIES_IDS, ...WILD_IDS, ...BOSS_IDS];

  it('todas as 42 espécies, os selvagens e os chefes têm voz, e todas são diferentes', () => {
    expect(SPECIES_IDS.length).toBeGreaterThanOrEqual(42);
    const keys = ids.map((id) => {
      const p = creatureVoiceFor(id);
      return `${p.wave}/${p.f0.toFixed(1)}/${p.f1.toFixed(0)}/${p.f2.toFixed(0)}`;
    });
    expect(new Set(keys).size).toBe(ids.length);
  });

  it('perfis nas faixas', () => {
    for (const id of ids) {
      const p = creatureVoiceFor(id);
      expect(p.f0, id).toBeGreaterThanOrEqual(VOICE_RANGES.f0[0]);
      expect(p.f0, id).toBeLessThanOrEqual(VOICE_RANGES.f0[1]);
      expect(p.f1, id).toBeGreaterThanOrEqual(VOICE_RANGES.f1[0]);
      expect(p.f2, id).toBeLessThanOrEqual(VOICE_RANGES.f2[1]);
      expect(p.sopro >= 0 && p.sopro <= 1 && p.aspereza >= 0 && p.aspereza <= 1, id).toBe(true);
    }
  });

  it('filhote é mais agudo que a forma final da mesma linhagem; chefe é o mais grave', () => {
    expect(creatureVoiceFor('fagulho').f0).toBeGreaterThan(creatureVoiceFor('vulcarrao').f0);
    const bossMax = Math.max(...BOSS_IDS.map((b) => creatureVoiceFor(b).f0));
    const hatchMin = Math.min(...['fagulho', 'lumito', 'bolhudo', 'plumi'].map((s) => creatureVoiceFor(s).f0));
    expect(bossMax).toBeLessThan(hatchMin);
  });

  it('todo chamado de toda voz gera notas válidas', () => {
    const r = rng(7);
    for (const id of ids)
      for (const call of CREATURE_CALLS) {
        const notes = creatureCallNotes(creatureVoiceFor(id), call, r);
        expect(notes.length).toBeGreaterThan(0);
        for (const n of notes) expect(noteProblem(n), `${id}/${call}`).toBeNull();
      }
  });

  it('chamados têm formas próprias: alerta sobe, dor e desmaio descem, desmaio é o mais longo', () => {
    const p = creatureVoiceFor('garrito');
    const first = (c: (typeof CREATURE_CALLS)[number]) => creatureCallNotes(p, c, rng(1)).filter((n) => n.kind === 'formant');
    const alert = first('alerta')[0];
    const hurt = first('dor')[0];
    expect(alert.kind === 'formant' && alert.f0End > alert.f0).toBe(true);
    expect(hurt.kind === 'formant' && hurt.f0End < hurt.f0).toBe(true);
    const len = (c: (typeof CREATURE_CALLS)[number]) => Math.max(...creatureCallNotes(p, c, rng(1)).map((n) => n.t + n.dur));
    for (const c of CREATURE_CALLS) if (c !== 'desmaio') expect(len('desmaio')).toBeGreaterThan(len(c));
  });

  it('id desconhecido ganha voz estável (criaturas novas de outras fases)', () => {
    expect(creatureVoiceFor('criatura-nova')).toEqual(creatureVoiceFor('criatura-nova'));
    expect(creatureVoiceFor('criatura-nova').f0).not.toBe(creatureVoiceFor('outra-nova').f0);
  });
});

describe('balbucio dos moradores', () => {
  it('todos os personagens atuais têm perfil pronto, cada um com timbre próprio', () => {
    for (const id of Object.keys(NPCS)) expect(BABBLE_PROFILES[id], id).toBeDefined();
    const keys = Object.values(BABBLE_PROFILES).map((p) => `${p.wave}/${p.f0}/${p.trato}/${p.velocidade}`);
    expect(new Set(keys).size).toBe(keys.length);
    for (const p of Object.values(BABBLE_PROFILES)) {
      expect(p.f0).toBeGreaterThanOrEqual(BABBLE_LIMITS.f0[0]);
      expect(p.f0).toBeLessThanOrEqual(BABBLE_LIMITS.f0[1]);
      expect(p.trato).toBeGreaterThanOrEqual(BABBLE_LIMITS.trato[0]);
      expect(p.trato).toBeLessThanOrEqual(BABBLE_LIMITS.trato[1]);
    }
  });

  it('perfilDeVoz: os prontos e um estável para qualquer id novo', () => {
    expect(perfilDeVoz('guia')).toBe(BABBLE_PROFILES.guia);
    expect(perfilDeVoz('morador-37')).toEqual(perfilDeVoz('morador-37'));
    expect(JSON.stringify(perfilDeVoz('morador-37'))).not.toBe(JSON.stringify(perfilDeVoz('morador-38')));
  });

  it('sílabas: uma por grupo de vogal, consoante de ataque e pontuação', () => {
    const s = syllabify('Bom dia, Tomo!');
    expect(s.map((x) => x.texto)).toEqual(['bo', 'dia', 'to', 'mo']);
    expect(s[0].consoante).toBe('oclusiva');
    expect(s[1].vogal).toBe('i');
    expect(s[1].vogalFim).toBe('a');
    expect(s[1].pausa).toBe(PAUSES.virgula);
    expect(s[3].fimDeFrase).toBe('!');
    expect(
      syllabify('Sim... talvez?')
        .map((x) => x.fimDeFrase)
        .filter(Boolean),
    ).toEqual(['…', '?']);
    expect(syllabify('chá')[0].consoante).toBe('chiada');
    expect(syllabify('ninho').map((x) => x.consoante)).toEqual(['nasal', 'nasal']);
    expect(syllabify('céu')[0].consoante).toBe('fricativa');
    expect(syllabify('querer')[0].vogal).toBe('ê');
  });

  it('plano: notas válidas, sílabas em ordem, duração coerente', () => {
    for (const id of Object.keys(BABBLE_PROFILES)) {
      const plan = babblePlan(BABBLE_PROFILES[id], 'Olá, viajante! Tudo bem por aqui?');
      expect(plan.silabas.length).toBeGreaterThan(5);
      for (const n of plan.notas) expect(noteProblem(n), id).toBeNull();
      for (let i = 1; i < plan.silabas.length; i++) expect(plan.silabas[i].t).toBeGreaterThan(plan.silabas[i - 1].t);
      const last = plan.silabas[plan.silabas.length - 1];
      expect(plan.duracao).toBeCloseTo(last.t + last.dur);
    }
  });

  it('pergunta sobe no fim; exclamação é mais alta e aguda; ponto desce', () => {
    const p = BABBLE_PROFILES.trigal;
    const q = babblePlan(p, 'Vamos?').silabas.at(-1)!;
    expect(q.f0Fim).toBeGreaterThan(q.f0 * 1.2);
    const dot = babblePlan(p, 'Vamos.').silabas.at(-1)!;
    expect(dot.f0Fim).toBeLessThan(dot.f0);
    const gainOf = (t: string) =>
      Math.max(
        ...babblePlan(p, t)
          .notas.filter((n) => n.kind === 'formant')
          .map((n) => n.gain),
      );
    expect(gainOf('Vamos!')).toBeGreaterThan(gainOf('Vamos.'));
  });

  it('mesma frase na mesma boca soa igual; bocas diferentes soam diferentes', () => {
    const a = babblePlan(BABBLE_PROFILES.moleiro, 'Farinha boa!');
    expect(babblePlan(BABBLE_PROFILES.moleiro, 'Farinha boa!')).toEqual(a);
    expect(JSON.stringify(babblePlan(BABBLE_PROFILES.colmeia, 'Farinha boa!').notas)).not.toBe(JSON.stringify(a.notas));
  });

  it('a fala tem limite: texto longo fica mudo depois de 4 s', () => {
    const long = 'Era uma vez um monstro que andava pelos campos sem parar, '.repeat(6);
    const plan = babblePlan(BABBLE_PROFILES.guia, long);
    expect(plan.truncada).toBe(true);
    expect(plan.duracao).toBeLessThanOrEqual(BABBLE_LIMITS.maxSegundos);
    expect(babblePlan(BABBLE_PROFILES.guia, 'Oi.').truncada).toBe(false);
    expect(babblePlan(BABBLE_PROFILES.guia, long, { maxSegundos: 1 }).duracao).toBeLessThanOrEqual(1);
  });

  it('velocidade do perfil manda no tempo da fala', () => {
    const text = 'Bom dia para você também';
    expect(babblePlan(BABBLE_PROFILES.mercador, text).duracao).toBeLessThan(babblePlan(BABBLE_PROFILES.tecela, text).duracao);
  });

  it('a boca abre mais no "a" que no "i" (para a animação)', () => {
    const plan = babblePlan(BABBLE_PROFILES.duna, 'Lá li');
    expect(plan.silabas[0].abertura).toBeGreaterThan(plan.silabas[1].abertura);
    expect(VOWEL_FORMANTS.a[0]).toBeGreaterThan(VOWEL_FORMANTS.i[0]);
  });

  it('texto vazio ou só pontuação não quebra', () => {
    expect(babblePlan(BABBLE_PROFILES.guia, '').duracao).toBe(0);
    expect(babblePlan(BABBLE_PROFILES.guia, '...!?').notas).toEqual([]);
    expect(babblePlan(BABBLE_PROFILES.guia, 'Tenho 3 ovos 🥚').silabas.length).toBeGreaterThan(3);
  });
});

describe('API voice.say (usada pela fase 37)', () => {
  it('sem contexto de áudio: não toca, mas avisa cada sílaba e o fim no tempo certo (a boca mexe)', () => {
    vi.useFakeTimers();
    try {
      const v = new VoiceApi();
      const seen: number[] = [];
      let fim = 0;
      const fala = v.say('moleiro', 'Bom dia, viajante!', { onSilaba: (_, i) => seen.push(i), onFim: () => fim++ });
      expect(fala.audivel).toBe(false);
      expect(fala.duracao).toBeGreaterThan(0.5);
      vi.advanceTimersByTime(fala.duracao * 1000 + 100);
      expect(seen).toEqual(fala.silabas.map((_, i) => i));
      expect(fim).toBe(1);
      fala.parar();
      expect(fim).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('parar() corta as sílabas restantes e chama o fim uma vez', () => {
    vi.useFakeTimers();
    try {
      const v = new VoiceApi();
      const seen: number[] = [];
      let fim = 0;
      const fala = v.say(perfilDeVoz('guia'), 'Era uma vez um vale muito antigo.', { onSilaba: (_, i) => seen.push(i), onFim: () => fim++ });
      vi.advanceTimersByTime(200);
      fala.parar();
      const n = seen.length;
      vi.advanceTimersByTime(5000);
      expect(seen.length).toBe(n);
      expect(n).toBeLessThan(fala.silabas.length);
      expect(fim).toBe(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('perfil pelo id ou pelo objeto dá a mesma fala', () => {
    const v = new VoiceApi();
    expect(v.say('tecela', 'Oi!').silabas).toEqual(v.say(BABBLE_PROFILES.tecela, 'Oi!').silabas);
    expect(v.perfil('tecela')).toBe(BABBLE_PROFILES.tecela);
  });
});
