import { describe, expect, it } from 'vitest';
import {
  aguaSonora,
  chamadosDosSelvagens,
  CHAMADOS_POR_QUADRO,
  chuvaSonora,
  DOR_INTERVALO,
  fogoSonoro,
  lugarDoEspaco,
  panDe,
  progressoSonoro,
  respostaAoCombate2,
  ventoSonoro,
  type SelvagemSom,
  type SelvagemVisto,
} from '../src/audio/ligacaoJogo';
import { COMBATE2_SOUND } from '../src/audio/soundProfiles';
import { REACOES, REACAO_IDS } from '../src/data/reacoes';
import { heroi, selvagem, type EventoCombate2 } from '../src/systems/eventosCombate';
import { soundscapeFor } from '../src/data/soundscapes';

const w = (id: number, mode: string, hp = 10, x = 5, z = 0): SelvagemSom => ({ id, species: 'brotinho', boss: null, mode, hp, x, z });
const ouvinte = { x: 0, z: 0 };

describe('pan pela câmera', () => {
  it('com yaw 0 a câmera olha para -z: +x é a direita, -x a esquerda, à frente é o centro', () => {
    expect(panDe(0, 10, 0)).toBeGreaterThan(0.8);
    expect(panDe(0, -10, 0)).toBeLessThan(-0.8);
    expect(Math.abs(panDe(0, 0, -10))).toBeLessThan(1e-9);
  });
  it('girar a câmera meia volta inverte os lados; nunca passa de 0,85', () => {
    expect(panDe(Math.PI, 10, 0)).toBeLessThan(-0.8);
    expect(Math.abs(panDe(0.3, 1000, 3))).toBeLessThanOrEqual(0.85);
    expect(panDe(0, 0.1, 0)).toBe(0);
  });
});

describe('vozes dos selvagens pelos estados', () => {
  it('nascer não faz som; começar a caçar dá alerta; preparar dá ataque; perder vida dá dor; cair dá desmaio', () => {
    const vistos = new Map<number, SelvagemVisto>();
    expect(chamadosDosSelvagens(vistos, [w(1, 'vagar')], 0, ouvinte)).toEqual([]);
    expect(chamadosDosSelvagens(vistos, [w(1, 'perseguir')], 0.1, ouvinte).map((c) => c.call)).toEqual(['alerta']);
    expect(chamadosDosSelvagens(vistos, [w(1, 'preparar')], 0.2, ouvinte).map((c) => c.call)).toEqual(['ataque']);
    expect(chamadosDosSelvagens(vistos, [w(1, 'perseguir', 7)], 0.3, ouvinte).map((c) => c.call)).toEqual(['dor']);
    expect(chamadosDosSelvagens(vistos, [w(1, 'morto', 0)], 0.4, ouvinte).map((c) => c.call)).toEqual(['desmaio']);
    expect(chamadosDosSelvagens(vistos, [w(1, 'morto', 0)], 0.5, ouvinte)).toEqual([]);
  });

  it('dor tem intervalo mínimo (veneno não vira metralhadora)', () => {
    const vistos = new Map<number, SelvagemVisto>();
    chamadosDosSelvagens(vistos, [w(1, 'perseguir', 10)], 0, ouvinte);
    expect(chamadosDosSelvagens(vistos, [w(1, 'perseguir', 9)], 1, ouvinte)).toHaveLength(1);
    expect(chamadosDosSelvagens(vistos, [w(1, 'perseguir', 8)], 1 + DOR_INTERVALO / 2, ouvinte)).toHaveLength(0);
    expect(chamadosDosSelvagens(vistos, [w(1, 'perseguir', 7)], 1 + DOR_INTERVALO * 1.1, ouvinte)).toHaveLength(1);
  });

  it('longe demais não chama; chefe usa a voz do chefe; quem sumiu sai da memória', () => {
    const vistos = new Map<number, SelvagemVisto>();
    const longe = w(2, 'vagar', 10, 200, 0);
    const chefe = { ...w(3, 'vagar'), boss: 'rei' };
    chamadosDosSelvagens(vistos, [longe, chefe], 0, ouvinte);
    const c = chamadosDosSelvagens(
      vistos,
      [
        { ...longe, mode: 'perseguir' },
        { ...chefe, mode: 'perseguir' },
      ],
      0.1,
      ouvinte,
    );
    expect(c.map((x) => x.voz)).toEqual(['rei']);
    chamadosDosSelvagens(vistos, [], 0.2, ouvinte);
    expect(vistos.size).toBe(0);
  });

  it(`no máximo ${CHAMADOS_POR_QUADRO} por quadro, com desmaio e ataque na frente`, () => {
    const vistos = new Map<number, SelvagemVisto>();
    const bando = [1, 2, 3, 4, 5, 6].map((id) => w(id, 'vagar'));
    chamadosDosSelvagens(vistos, bando, 0, ouvinte);
    const c = chamadosDosSelvagens(
      vistos,
      bando.map((b, i) => ({ ...b, mode: i === 5 ? 'morto' : i === 4 ? 'preparar' : 'perseguir' })),
      0.1,
      ouvinte,
    );
    expect(c).toHaveLength(CHAMADOS_POR_QUADRO);
    expect(c[0].call).toBe('desmaio');
    expect(c[1].call).toBe('ataque');
  });
});

describe('Combate 2.0 vira som', () => {
  const todos: EventoCombate2[] = [
    { tipo: 'golpe', ator: heroi(0), corrente: 'leve', nome: 'Corte', pesado: false, fim: false },
    { tipo: 'golpe', ator: heroi(0), corrente: 'pesado', nome: 'Pancada', pesado: true, fim: true },
    { tipo: 'golpeAtivo', ator: heroi(0), corrente: 'leve' },
    { tipo: 'hitstop', ms: 60 },
    { tipo: 'aparoPerfeito', defensor: heroi(0), atacante: selvagem(4) },
    { tipo: 'guarda', defensor: heroi(0), atacante: null },
    { tipo: 'aparoNoVazio', defensor: heroi(0), travaMs: 300 },
    { tipo: 'esquivaPerfeita', defensor: heroi(0), atacante: selvagem(4) },
    { tipo: 'cameraLenta', fator: 0.3, ms: 400 },
    { tipo: 'contraGolpe', ator: heroi(0), mult: 1.5, ms: 1000 },
    { tipo: 'posturaQuebrada', alvo: selvagem(4), ms: 2000 },
    { tipo: 'marcaElemental', alvo: selvagem(4), elemento: 'fogo' },
    { tipo: 'reacao', reacao: 'vapor', alvo: selvagem(4), x: 0, z: 0, raio: 3 },
    { tipo: 'aviso', origem: selvagem(4), golpe: 'mordida', ms: 600, defesa: 'aparavel' },
    { tipo: 'aviso', origem: selvagem(4), golpe: 'investida', ms: 600, defesa: 'esquivavel' },
    { tipo: 'aviso', origem: selvagem(4), golpe: 'pisao', ms: 900, defesa: 'area' },
    { tipo: 'papel', ator: selvagem(5), papel: 'lider' as never, acao: 'ordem' },
    { tipo: 'chefe', chefe: 'brumagoa' as never, acao: 'fase', fase: 2 },
    { tipo: 'chefe', chefe: 'brumagoa' as never, acao: 'furia' },
  ];

  it('cada evento com som aponta um perfil que existe', () => {
    for (const e of todos) {
      const r = respostaAoCombate2(e);
      if (r?.som) expect(COMBATE2_SOUND[r.som], e.tipo).toBeDefined();
    }
  });

  it('golpe leve e pesado, aparo, esquiva e avisos por defesa têm sons diferentes', () => {
    const som = (i: number) => respostaAoCombate2(todos[i])?.som;
    expect(som(0)).toBe('golpeLeve');
    expect(som(1)).toBe('golpePesado');
    expect(som(4)).toBe('aparoPerfeito');
    expect(som(7)).toBe('esquivaPerfeita');
    expect(new Set([som(13), som(14), som(15)]).size).toBe(3);
  });

  it('quadro ativo, hitstop e marca não tocam nada (o acerto já tem som)', () => {
    for (const i of [2, 3, 11]) expect(respostaAoCombate2(todos[i])).toBeNull();
  });

  it('reação toca os dois elementos do par; aviso de selvagem traz o chamado de ataque', () => {
    for (const id of REACAO_IDS) expect(respostaAoCombate2({ ...todos[12], reacao: id } as EventoCombate2)?.elementos).toEqual([...REACOES[id].par]);
    expect(respostaAoCombate2(todos[13])?.chamado).toEqual({ ref: selvagem(4), call: 'ataque' });
  });

  it('câmera lenta e fúria abaixam a música; fase do chefe dá o marcador', () => {
    expect(respostaAoCombate2(todos[8])?.abaixar).toBeCloseTo(0.7);
    expect(respostaAoCombate2(todos[18])?.abaixar).toBeGreaterThan(0);
    expect(respostaAoCombate2(todos[17])?.marcador).toBe('faseChefe');
  });
});

describe('progresso, lugar e camadas do ambiente', () => {
  const base = {
    world: { bossWins: {}, chefes: {}, defended: [] as string[], rift: { best: 0 }, totems: [] as string[], villages: [] as string[], reacoes: [] as string[] },
    mundo: { masmorras: {} as Record<string, { feita: boolean }> },
    monster: { explored: [] as string[] },
  };
  it('vitória sobe com chefe, aldeia defendida, Fenda e masmorra; descoberta com totem, aldeia, bioma e reação', () => {
    const p0 = progressoSonoro(base);
    expect(p0).toEqual({ vitorias: 0, descobertas: 0 });
    const p1 = progressoSonoro({
      ...base,
      world: {
        ...base.world,
        bossWins: { rei: 2 },
        chefes: { brumagoa: 1 },
        defended: ['vale'],
        rift: { best: 3 },
        totems: ['a'],
        villages: ['vale'],
        reacoes: ['vapor'],
      },
      mundo: { masmorras: { fornoAntigo: { feita: true }, observatorio: { feita: false } } },
      monster: { explored: ['verdejante', 'brasa'] },
    });
    expect(p1).toEqual({ vitorias: 2 + 1 + 1 + 3 + 1, descobertas: 1 + 1 + 1 + 2 });
  });

  it('save antigo sem chefes, reações e mundo não quebra', () => {
    expect(progressoSonoro({ world: { bossWins: {}, defended: [], rift: { best: 0 }, totems: [], villages: [] }, monster: {} })).toEqual({
      vitorias: 0,
      descobertas: 0,
    });
  });

  it('masmorra soa como caverna, casa e Toca como interior, a aldeia como aldeia', () => {
    expect(lugarDoEspaco({ tipo: 'masmorra' }, false)).toBe('masmorra');
    expect(lugarDoEspaco({ tipo: 'casa' }, true)).toBe('interior');
    expect(lugarDoEspaco({ tipo: 'toca' }, false)).toBe('interior');
    expect(lugarDoEspaco(null, true)).toBe('aldeia');
    expect(lugarDoEspaco(null, false)).toBe('aberto');
    expect(soundscapeFor('pantano', lugarDoEspaco({ tipo: 'masmorra' }, false))).toBe('caverna');
    expect(soundscapeFor('pantano', lugarDoEspaco(null, false))).toBe('pantano');
  });

  it('camadas ficam entre 0 e 1 e crescem com o que pedem', () => {
    expect(ventoSonoro(1)).toBe(0);
    expect(ventoSonoro(16.8)).toBe(1);
    expect(ventoSonoro(5, 30)).toBeGreaterThan(ventoSonoro(5, 0));
    expect(fogoSonoro(0, 14)).toBe(1);
    expect(fogoSonoro(14, 14)).toBe(0);
    expect(fogoSonoro(3, 14)).toBeGreaterThan(fogoSonoro(8, 14));
    expect(fogoSonoro(1, 0)).toBe(0);
    expect(chuvaSonora('chuva')).toBe(1);
    expect(chuvaSonora('neve')).toBe(0);
    expect(aguaSonora(0, 16, true)).toBe(1);
    expect(aguaSonora(8, 16, false)).toBeCloseTo(0.7);
    expect(aguaSonora(16, 16, false)).toBe(1);
  });
});
