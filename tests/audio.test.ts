import { describe, expect, it } from 'vitest';
import { AudioEngine } from '../src/audio/audioEngine';
import {
  ATTACK_SOUNDS,
  canStartEffect,
  COMBATE2_SOUND,
  ELEMENT_SOUNDS,
  PITCH_VARIANTS,
  pickPitch,
  SOUND,
  SOUND_BUDGET,
  SOUND_ROLES,
  soundForSkill,
  type SoundProfile,
  type SoundVoice,
} from '../src/audio/soundProfiles';
import { ELEMENT_IDS } from '../src/data/elements';
import { BRANCH_SKILLS, INVESTIDA, SPELLS, type SpellKind } from '../src/data/spells';

const KINDS: SpellKind[] = ['projetil', 'area', 'cura', 'dreno', 'golpe', 'investida', 'buff'];
const ALL_SPELLS = [...Object.values(SPELLS), ...Object.values(BRANCH_SKILLS)];
const NAMED: Array<[string, SoundProfile]> = [
  ...ELEMENT_IDS.map((id): [string, SoundProfile] => [`elemento ${id}`, ELEMENT_SOUNDS[id]]),
  ...KINDS.map((k): [string, SoundProfile] => [`ataque ${k}`, ATTACK_SOUNDS[k]]),
  ...(Object.entries(SOUND) as Array<[string, SoundProfile]>).map(([k, p]): [string, SoundProfile] => [`som ${k}`, p]),
  ...(Object.entries(COMBATE2_SOUND) as Array<[string, SoundProfile]>).map(([k, p]): [string, SoundProfile] => [`combate 2.0 ${k}`, p]),
];
const allVoices = (p: SoundProfile): SoundVoice[] => p.layers.flatMap((l) => l.voices);

describe('cobertura: todo elemento e habilidade de src/data tem perfil de som', () => {
  it('cada um dos 6 elementos tem perfil próprio', () => {
    for (const id of ELEMENT_IDS) expect(ELEMENT_SOUNDS[id]?.id).toBe(`elemento:${id}`);
  });

  it('cada magia e ramo do corpo cai num perfil válido', () => {
    expect(ALL_SPELLS.length).toBe(Object.keys(SPELLS).length + Object.keys(BRANCH_SKILLS).length);
    for (const spell of ALL_SPELLS) {
      const profile = soundForSkill(spell);
      expect(profile, spell.id).toBeDefined();
      expect(profile.layers.length, spell.id).toBe(SOUND_BUDGET.camadas);
    }
  });

  it('habilidade com elemento usa o timbre do elemento; sem elemento, o tipo de ataque', () => {
    expect(soundForSkill(SPELLS.fogo)).toBe(ELEMENT_SOUNDS.fogo);
    expect(soundForSkill(BRANCH_SKILLS.faisca)).toBe(ELEMENT_SOUNDS.luz);
    expect(soundForSkill(BRANCH_SKILLS.mordida)).toBe(ATTACK_SOUNDS.golpe);
    expect(soundForSkill(BRANCH_SKILLS.investida)).toBe(ATTACK_SOUNDS.investida);
  });

  it('cada tipo de ataque (SpellKind) tem perfil, e o golpe básico também', () => {
    for (const k of KINDS) expect(ATTACK_SOUNDS[k].id).toBe(`ataque:${k}`);
    expect(ATTACK_SOUNDS.golpe).toBeDefined();
    expect(INVESTIDA.name).toBeTruthy();
  });

  it('hit, cura, passo, asas, clique e evolução têm perfil', () => {
    expect(SOUND.acerto.id).toBe('acerto');
    expect(SOUND.critico.id).toBe('critico');
    expect(SOUND.passo.id).toBe('passo');
    expect(SOUND.asas.id).toBe('asas');
    expect(SOUND.clique.id).toBe('clique');
    expect(SOUND.evolucao.id).toBe('evolucao');
    expect(ATTACK_SOUNDS.cura.id).toBe('ataque:cura');
  });
});

describe('perfis: camadas e orçamento', () => {
  it('cada perfil tem as 3 camadas na ordem transitório, corpo, cauda', () => {
    for (const [name, p] of NAMED) {
      expect(
        p.layers.map((l) => l.role),
        name,
      ).toEqual(SOUND_ROLES);
    }
  });

  it('cada camada tem entre 1 e o máximo de vozes, e o perfil não passa do total', () => {
    for (const [name, p] of NAMED) {
      for (const layer of p.layers) {
        expect(layer.voices.length, `${name}/${layer.role}`).toBeGreaterThanOrEqual(1);
        expect(layer.voices.length, `${name}/${layer.role}`).toBeLessThanOrEqual(SOUND_BUDGET.vozesPorCamada);
      }
      expect(allVoices(p).length, name).toBeLessThanOrEqual(SOUND_BUDGET.vozesPorPerfil);
    }
  });

  it('os ids dos perfis são únicos', () => {
    const ids = NAMED.map(([, p]) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('perfis diferentes soam diferentes (conteúdo não repetido)', () => {
    const bodies = NAMED.map(([, p]) => JSON.stringify(p.layers));
    expect(new Set(bodies).size).toBe(bodies.length);
  });
});

describe('perfis: faixas dos parâmetros', () => {
  it('frequências, durações, ganhos, ataques e atrasos ficam em faixas válidas', () => {
    for (const [name, p] of NAMED) {
      for (const v of allVoices(p)) {
        const where = `${name}: ${v.kind} ${v.freq}Hz`;
        const toneOk = v.kind === 'tone' && v.freq >= 30 && v.freq <= 3000 && v.endFreq >= 30 && v.endFreq <= 3000;
        const noiseOk = v.kind === 'noise' && v.freq >= 60 && v.freq <= 12000 && v.endFreq >= 60 && v.endFreq <= 12000;
        expect(toneOk || noiseOk, where).toBe(true);
        expect(v.dur, where).toBeGreaterThanOrEqual(0.01);
        expect(v.dur, where).toBeLessThanOrEqual(1.5);
        expect(v.gain, where).toBeGreaterThan(0);
        expect(v.gain, where).toBeLessThanOrEqual(0.4);
        expect(v.attack, where).toBeGreaterThanOrEqual(0);
        expect(v.attack, where).toBeLessThan(v.dur);
        expect(v.delay, where).toBeGreaterThanOrEqual(0);
        expect(v.delay, where).toBeLessThanOrEqual(0.6);
        if (v.kind === 'noise') {
          expect(v.q, where).toBeGreaterThanOrEqual(0.1);
          expect(v.q, where).toBeLessThanOrEqual(10);
        }
      }
    }
  });

  it('só golpes pesados têm ducking, e com duração válida', () => {
    const ducking = NAMED.filter(([, p]) => p.duck !== undefined).map(([n]) => n);
    // Combate 2.0: o golpe pesado, o aparo perfeito, a postura quebrada e a reação também são momentos pesados.
    const pesados = [
      'elemento terra',
      'ataque area',
      'combate 2.0 golpePesado',
      'combate 2.0 aparoPerfeito',
      'combate 2.0 posturaQuebrada',
      'combate 2.0 reacao',
    ];
    expect(ducking.sort()).toEqual(pesados.sort());
    for (const [, p] of NAMED) {
      if (p.duck !== undefined) {
        expect(p.duck).toBeGreaterThanOrEqual(0.1);
        expect(p.duck).toBeLessThanOrEqual(1.5);
      }
    }
  });
});

describe('variação de tom e limite de efeitos', () => {
  it('as 3 variações de tom ficam dentro de ±5% e incluem o tom original', () => {
    expect(PITCH_VARIANTS).toHaveLength(3);
    for (const f of PITCH_VARIANTS) expect(Math.abs(f - 1)).toBeLessThanOrEqual(0.05 + 1e-9);
    expect(PITCH_VARIANTS).toContain(1);
  });

  it('pickPitch escolhe uma das variações, inclusive nos extremos', () => {
    expect(pickPitch(0)).toBe(PITCH_VARIANTS[0]);
    expect(pickPitch(0.999)).toBe(PITCH_VARIANTS[PITCH_VARIANTS.length - 1]);
    expect(pickPitch(0.5)).toBe(1);
    expect(pickPitch(-1)).toBe(PITCH_VARIANTS[0]);
    expect(pickPitch(2)).toBe(PITCH_VARIANTS[PITCH_VARIANTS.length - 1]);
  });

  it('o limite de efeitos simultâneos é 24 e descarta o 25º', () => {
    expect(SOUND_BUDGET.efeitosSimultaneos).toBe(24);
    expect(canStartEffect(0)).toBe(true);
    expect(canStartEffect(23)).toBe(true);
    expect(canStartEffect(24)).toBe(false);
  });
});

// Fase 29: a regra "sem arquivos de som" virou "todo arquivo de som tem entrada no manifesto com
// licença aceita" (tests/somManifesto.test.ts).

describe('autoplay: antes do gesto do usuário nada quebra', () => {
  it('chamadas de som sem AudioContext (antes do unlock) não tocam nem lançam erro', () => {
    const a = new AudioEngine();
    expect(() => {
      a.click();
      a.step();
      a.flap();
      a.hit(true);
      a.hit(false);
      a.swing();
      a.heal();
      a.cast('fogo');
      a.skill(SPELLS.sombra);
      a.skill(BRANCH_SKILLS.mordida);
      a.evolve();
      a.passo('neve');
      a.passo({ bioma: 'pantano' });
      a.criatura('fagulho', 'alerta');
      a.marcador('vitoria');
      a.abaixarMusica(1);
      a.mundo.atualizar({ bioma: 'gelido', hora: 22, perigo: 0.5 });
      a.setAmbience({ key: 'brasa-noite', chords: [[1]], seconds: 8, cutoff: 900, pulse: 0.14 });
      a.setCombat(true);
      a.setBattle(110, 1);
      a.setVolumes({ master: 0.5, music: 0.2, sfx: 0.9 });
    }).not.toThrow();
    expect(a.combatOn).toBe(true);
    expect(a.inBattle).toBe(true);
    expect(a.ambienceKey).toBe('brasa-noite');
    expect(a.depuracao().estado).toBe('sem-contexto');
  });
});
