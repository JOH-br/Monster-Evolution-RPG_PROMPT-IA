/** Reações entre elementos (fase 32, §14): a tabela completa e o que cada reação faz. */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import { ELEMENT_IDS, type ElementId } from '../src/data/elements';
import { CAMPOS, MARCA_MS, REACAO_IDS, REACOES, reacaoDoPar, type ReacaoId } from '../src/data/reacoes';
import { aplicarReacao, marcaDe, marcar, novoRegistro, passoCampos, reacaoOuCombo, reagir, type CampoAtivo } from '../src/systems/reacoes';
import { stackOf } from '../src/systems/status';
import { createWild, type WildState } from '../src/systems/wild';

const alvo = { lado: 'selvagem' as const, id: 1 };
const selv = (id: number, x = 0, z = 0): WildState => createWild(id, 'geadinho', 5, x, z, mulberry32(id));

describe('tabela de reações', () => {
  it('seis elementos dão 15 pares, cada par com uma reação, sem repetir', () => {
    expect(REACAO_IDS).toHaveLength(15);
    const pares = new Set<string>();
    for (let i = 0; i < ELEMENT_IDS.length; i++)
      for (let j = i + 1; j < ELEMENT_IDS.length; j++) {
        const d = reacaoDoPar(ELEMENT_IDS[i], ELEMENT_IDS[j]);
        expect(d, `${ELEMENT_IDS[i]}+${ELEMENT_IDS[j]}`).not.toBeNull();
        expect(reacaoDoPar(ELEMENT_IDS[j], ELEMENT_IDS[i])).toBe(d);
        pares.add(d!.id);
      }
    expect(pares.size).toBe(15);
    for (const el of ELEMENT_IDS) expect(reacaoDoPar(el, el)).toBeNull();
  });

  it('os exemplos do contrato estão lá: vapor, lama, brasa e tempestade', () => {
    expect(reacaoDoPar('fogo', 'agua')!.id).toBe('vapor');
    expect(reacaoDoPar('agua', 'terra')!.id).toBe('lama');
    expect(reacaoDoPar('fogo', 'terra')!.id).toBe('brasa');
    expect(reacaoDoPar('vento', 'agua')!.id).toBe('tempestade');
  });

  it('todas têm nome, texto, cor e dano entre ×1,2 e ×2', () => {
    for (const id of REACAO_IDS) {
      const d = REACOES[id];
      expect(d.nome.length).toBeGreaterThan(2);
      expect(d.texto.length).toBeGreaterThan(8);
      expect(d.mult).toBeGreaterThanOrEqual(1.2);
      expect(d.mult).toBeLessThanOrEqual(2);
      expect(d.cor).toBeGreaterThanOrEqual(0);
    }
  });
});

describe('marca e disparo', () => {
  it('o primeiro golpe marca; o mesmo elemento renova; outro elemento dispara e consome a marca', () => {
    const reg = novoRegistro();
    const a = reagir(reg, alvo, 'fogo', 0);
    expect(a.reacao).toBeNull();
    expect(a.eventos).toEqual([{ tipo: 'marcaElemental', alvo, elemento: 'fogo' }]);
    expect(reagir(reg, alvo, 'fogo', 3000).reacao).toBeNull();
    expect(marcaDe(reg, 1, 6999)?.elemento).toBe('fogo');
    expect(reagir(reg, alvo, 'agua', 6000).reacao?.id).toBe('vapor');
    expect(marcaDe(reg, 1, 6000)).toBeNull();
  });

  it('a marca dura 4 s; golpe físico (sem elemento) não marca nem dispara', () => {
    const reg = novoRegistro();
    reagir(reg, alvo, 'terra', 0);
    expect(reagir(reg, alvo, null, 100).reacao).toBeNull();
    expect(marcaDe(reg, 1, MARCA_MS - 1)).not.toBeNull();
    expect(reagir(reg, alvo, 'agua', MARCA_MS).reacao).toBeNull();
  });

  it('uma reação por marca tem prioridade sobre a combinação antiga por estado; sem marca, vale a antiga', () => {
    const reg = novoRegistro();
    const w = selv(1);
    w.slowT = 2; // Encharcado: fogo faria o Vapor antigo (elementCombo)
    w.stacks.encharcado = 1;
    marcar(reg, 1, 'terra', 0);
    const r = reacaoOuCombo(reg, w, 'fogo', 10);
    expect(r.reacao?.id).toBe('brasa');
    expect(r.combo).toBeNull();
    const s = reacaoOuCombo(novoRegistro(), w, 'fogo', 10);
    expect(s.reacao).toBeNull();
    expect(s.combo?.name).toBe('Vapor');
  });
});

describe('o que cada reação faz', () => {
  /** Alvo em (0,0), um vizinho a 2 m e outro a 6 m. */
  function cena(id: ReacaoId) {
    const reg = novoRegistro();
    const a = selv(1);
    const perto = selv(2, 2, 0);
    const longe = selv(3, 6, 0);
    const r = aplicarReacao(reg, REACOES[id], a, [a, perto, longe], 20, 1000);
    return { reg, a, perto, longe, r };
  }

  const casos: Record<ReacaoId, (c: ReturnType<typeof cena>) => void> = {
    vapor: ({ a, perto, longe }) => {
      expect(stackOf(a, 'cego')).toBe(1);
      expect(stackOf(perto, 'cego')).toBe(1);
      expect(stackOf(longe, 'cego')).toBe(0);
    },
    labareda: ({ perto, longe }) => {
      expect(stackOf(perto, 'queimando')).toBe(1);
      expect(stackOf(longe, 'queimando')).toBe(0);
    },
    brasa: ({ a, r }) => {
      expect(stackOf(a, 'queimando')).toBe(1);
      expect(r.campo).toMatchObject({ id: 'brasas', raio: 2.5, ate: 4000 });
    },
    clarao: ({ a, perto }) => {
      expect(stackOf(a, 'cego')).toBe(2);
      expect(stackOf(perto, 'cego')).toBe(0);
    },
    fogoFatuo: ({ a }) => {
      expect(stackOf(a, 'queimando')).toBe(1);
      expect(stackOf(a, 'envenenado')).toBe(1);
    },
    tempestade: ({ a, r, perto, longe }) => {
      expect(stackOf(a, 'atordoado')).toBe(1);
      expect(r.atingidos).toEqual([perto]);
      expect(r.atingidos).not.toContain(longe);
      expect(r.dissipa).toBe(true);
    },
    lama: ({ a, r }) => {
      expect(stackOf(a, 'encharcado')).toBe(2);
      expect(r.campo?.id).toBe('lama');
    },
    prisma: ({ r }) => expect(r.curaAtacante).toBe(0.08),
    mareNegra: ({ perto, longe }) => {
      expect(Math.hypot(perto.x, perto.z)).toBeCloseTo(1.2, 5);
      expect(longe.x).toBe(6);
    },
    tempestadeDeAreia: ({ a, perto, longe }) => {
      expect(stackOf(a, 'cego')).toBe(1);
      expect(stackOf(perto, 'cego')).toBe(1);
      expect(stackOf(longe, 'cego')).toBe(0);
    },
    relampago: ({ a, r }) => {
      expect(stackOf(a, 'atordoado')).toBe(1);
      expect(r.mult).toBe(1.7);
    },
    uivo: ({ r, perto, longe }) => {
      expect(r.postura).toBe(40);
      expect(perto.knockX).toBeGreaterThan(0);
      expect(longe.knockX).toBe(0);
    },
    cristal: ({ a }) => expect(stackOf(a, 'congelado')).toBe(1),
    areiaMovedica: ({ a, perto, longe }) => {
      expect(stackOf(a, 'atordoado')).toBe(2);
      expect(stackOf(perto, 'atordoado')).toBe(2);
      expect(stackOf(longe, 'atordoado')).toBe(0);
    },
    eclipse: ({ r }) => expect(r.mult).toBe(2),
  };

  for (const id of REACAO_IDS) {
    it(`${REACOES[id].nome}`, () => {
      const c = cena(id);
      expect(c.r.quebraEscudo).toBe(true);
      expect(c.r.eventos[0]).toMatchObject({ tipo: 'reacao', reacao: id });
      casos[id](c);
    });
  }

  it('Eclipse apaga as marcas em volta (3 m), e só elas', () => {
    const reg = novoRegistro();
    const a = selv(1);
    const perto = selv(2, 2, 0);
    const longe = selv(3, 6, 0);
    marcar(reg, 2, 'fogo', 0);
    marcar(reg, 3, 'fogo', 0);
    aplicarReacao(reg, REACOES.eclipse, a, [a, perto, longe], 20, 100);
    expect(marcaDe(reg, 2, 100)).toBeNull();
    expect(marcaDe(reg, 3, 100)).not.toBeNull();
  });
});

describe('campos no chão', () => {
  it('brasas queimam quem fica dentro a cada 500 ms e somem no fim; lama deixa lento', () => {
    const dentro = selv(1, 1, 0);
    const fora = selv(2, 5, 0);
    const campos: CampoAtivo[] = [{ id: 'brasas', x: 0, z: 0, raio: 2.5, ate: 3000, tique: 0, poder: 20 }];
    passoCampos(campos, [dentro, fora], 0);
    expect(stackOf(dentro, 'queimando')).toBe(1);
    expect(stackOf(fora, 'queimando')).toBe(0);
    passoCampos(campos, [dentro, fora], 1000);
    expect(stackOf(dentro, 'queimando')).toBe(3);
    passoCampos(campos, [dentro, fora], 3000);
    expect(campos).toHaveLength(0);
    const lento = selv(3);
    passoCampos([{ id: 'lama', x: 0, z: 0, raio: 3, ate: 4000, tique: 0, poder: 10 }], [lento], 0);
    expect(stackOf(lento, 'encharcado')).toBe(1);
    expect(CAMPOS.lama.efeito).toBe('lento');
  });
});

it('elementos do jogo: a tabela usa só os existentes', () => {
  for (const id of REACAO_IDS) for (const el of REACOES[id].par) expect(ELEMENT_IDS).toContain(el as ElementId);
});
