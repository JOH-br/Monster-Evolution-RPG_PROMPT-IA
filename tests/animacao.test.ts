import { describe, expect, it } from 'vitest';
import { Crossfader, eventosEntre, curva, misturar, suave, amostrar, type Clip, type Pose } from '../src/core/clips';
import { clipeDeLocomocao, CLIPES, CLIPES_DE_ESTADO, CLIPES_DE_HABILIDADE, marcosDoClipe } from '../src/data/clipes';
import { ouvirCombate, emitirCombate } from '../src/systems/combat';
import { CATEGORIA_DO_TIPO, EFEITO_ELEMENTO, temposOrdenados, visualDeHabilidade } from '../src/data/vfx';
import { SPELLS, BRANCH_SKILLS } from '../src/data/spells';
import { ELEMENT_IDS } from '../src/data/elements';
import { BASE_IDS } from '../src/data/body';
import { pePlano, solveLeg } from '../src/core/ik';

const FRAME = 1 / 60;
const maxDiff = (a: Pose, b: Pose): number => {
  let m = 0;
  for (const j of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const va = a[j] ?? [0, 0, 0];
    const vb = b[j] ?? [0, 0, 0];
    for (let i = 0; i < 3; i++) m = Math.max(m, Math.abs(va[i] - vb[i]));
  }
  return m;
};

describe('funções de tempo e mistura (fase 27)', () => {
  it('suave vai de 0 a 1 e é contínua na borda', () => {
    expect(suave(0, 1, -1)).toBe(0);
    expect(suave(0, 1, 2)).toBe(1);
    expect(suave(0, 1, 0.5)).toBeCloseTo(0.5);
  });

  it('curva interpola entre chaves e segura as pontas', () => {
    const c: Array<[number, number]> = [
      [0, 0],
      [1, 2],
    ];
    expect(curva(-5, c)).toBe(0);
    expect(curva(0.5, c)).toBeCloseTo(1);
    expect(curva(9, c)).toBe(2);
  });

  it('misturar com w=0 devolve a, com w=1 devolve b, e juntas de um lado só partem do repouso', () => {
    const a: Pose = { peito: [1, 0, 0] };
    const b: Pose = { bracoE: [0, 2, 0] };
    expect(misturar(a, b, 0)).toEqual({ peito: [1, 0, 0], bracoE: [0, 0, 0] });
    expect(misturar(a, b, 1)).toEqual({ peito: [0, 0, 0], bracoE: [0, 2, 0] });
    expect(misturar(a, b, 0.5).peito[0]).toBeCloseTo(0.5);
  });

  it('eventos de um clipe em loop voltam a cada ciclo, sem repetir nem perder', () => {
    const c: Clip = {
      nome: 'x',
      duracao: 1,
      loop: true,
      eventos: [
        { t: 0, nome: 'passo' },
        { t: 0.5, nome: 'passo' },
      ],
      pose: () => ({}),
    };
    // Dois segundos de relógio, em passos de 1/60: quatro passos (0, 0.5, 1, 1.5), cada um uma vez.
    let total = 0;
    let antes = 0;
    for (let i = 1; i <= 120; i++) {
      const depois = i / 60;
      total += eventosEntre(c, antes, depois).length;
      antes = depois;
    }
    expect(total).toBe(4);
  });

  it('clipe que não está em loop não repete o evento do começo', () => {
    const c: Clip = { nome: 'y', duracao: 1, loop: false, eventos: [{ t: 0.3, nome: 'impacto' }], pose: () => ({}) };
    expect(eventosEntre(c, 0, 0.5)).toHaveLength(1);
    expect(eventosEntre(c, 0.5, 2)).toHaveLength(0);
  });
});

describe('Crossfader: fusão de 0,2 s entre clipes', () => {
  const clipes = {
    A: { nome: 'A', duracao: 1, loop: true, eventos: [], pose: () => ({ peito: [1, 0, 0] as const }) },
    B: { nome: 'B', duracao: 1, loop: true, eventos: [], pose: () => ({ peito: [0, 1, 0] as const }) },
  } as const;

  it('trocar de clipe não salta: a pose logo depois da troca é a de antes', () => {
    const cf = new Crossfader(clipes, 0.2);
    cf.tocar('A');
    cf.avancar(0.1);
    const antes = cf.pose();
    cf.tocar('B');
    expect(maxDiff(cf.pose(), antes)).toBeLessThan(1e-9);
  });

  it('a fusão termina em 0,2 s, e o resultado é a pose do clipe novo', () => {
    const cf = new Crossfader(clipes, 0.2);
    cf.tocar('A');
    cf.tocar('B');
    for (let i = 0; i < 12; i++) cf.avancar(FRAME);
    expect(cf.progresso).toBeGreaterThanOrEqual(0.999);
    expect(maxDiff(cf.pose(), amostrar(clipes.B, cf.tempoAtual))).toBeLessThan(1e-9);
  });

  it('tocar o mesmo clipe de novo não reinicia, exceto com reiniciar', () => {
    const cf = new Crossfader(clipes, 0.2);
    expect(cf.tocar('A')).toBe(true);
    expect(cf.tocar('A')).toBe(false);
    cf.avancar(0.5);
    expect(cf.tocar('A', true)).toBe(true);
    expect(cf.tempoAtual).toBe(0);
    expect(cf.tocar('nao-existe')).toBe(false);
  });

  it('um clipe de uma vez chega ao fim e segura a última pose', () => {
    const cf = new Crossfader(CLIPES, 0.2);
    cf.tocar('golpe');
    for (let i = 0; i < 60; i++) cf.avancar(FRAME);
    expect(cf.terminou).toBe(true);
    expect(cf.tempoAtual).toBeGreaterThanOrEqual(CLIPES.golpe.duracao);
    expect(maxDiff(cf.pose(), CLIPES.golpe.pose(CLIPES.golpe.duracao))).toBeLessThan(1e-9);
  });
});

describe('biblioteca de clipes (fase 27 e 28)', () => {
  it('cada clipe devolve valores finitos em todo o seu tempo', () => {
    // Um expect só no fim: com os clipes de combate e emotes são dezenas de milhares de valores.
    const ruins: string[] = [];
    for (const c of Object.values(CLIPES)) {
      for (let k = 0; k <= 200; k++) {
        const p = c.pose((k / 200) * c.duracao);
        for (const [j, v] of Object.entries(p)) if (!v.every(Number.isFinite)) ruins.push(`${c.nome}@${k}:${j}`);
      }
    }
    expect(ruins).toEqual([]);
  }, 30000);

  it('clipes em loop fecham o ciclo sem salto (pose no início igual à do fim)', () => {
    for (const c of Object.values(CLIPES).filter((c) => c.loop)) {
      expect(maxDiff(c.pose(0), c.pose(c.duracao - 1e-9))).toBeLessThan(0.05);
    }
  });

  it('todo estado e todo ramo de habilidade existem na biblioteca', () => {
    for (const n of [...CLIPES_DE_ESTADO, ...CLIPES_DE_HABILIDADE]) expect(CLIPES[n]).toBeDefined();
    expect(CLIPES_DE_HABILIDADE).toHaveLength(5);
  });

  it('cada base tem o conjunto completo de clipes (as bases usam a mesma biblioteca)', () => {
    for (const base of BASE_IDS) {
      const nomes = Object.keys(CLIPES);
      for (const n of [...CLIPES_DE_ESTADO, ...CLIPES_DE_HABILIDADE]) expect(nomes, base).toContain(n);
    }
  });

  it('o passo do andar cai duas vezes por ciclo', () => {
    expect(CLIPES.andar.eventos.filter((e) => e.nome === 'passo')).toHaveLength(2);
  });

  it('cada clipe de habilidade tem preparo antes do impacto, e o impacto antes do fim', () => {
    for (const n of CLIPES_DE_HABILIDADE) {
      const m = marcosDoClipe(n);
      expect(m.preparo).toBeGreaterThan(0);
      expect(m.impacto).toBeGreaterThanOrEqual(m.preparo);
      expect(m.fim).toBeGreaterThanOrEqual(m.impacto);
    }
  });
});

describe('efeitos por elemento e ramo (fase 28)', () => {
  it('cada uma das 6 magias elementais tem preparo, impacto e fim em ordem', () => {
    for (const el of ELEMENT_IDS) {
      const s = SPELLS[el];
      const v = visualDeHabilidade(s);
      expect(temposOrdenados(v.tempos, CLIPES[v.clipe].duracao), el).toBe(true);
    }
  });

  it('cada uma das 5 categorias de ramo tem preparo, impacto e fim em ordem', () => {
    const categorias = ['golpe', 'investida', 'area', 'projetil', 'buff'] as const;
    for (const cat of categorias) {
      const kind = Object.entries(CATEGORIA_DO_TIPO).find(([, c]) => c === cat)![0] as keyof typeof CATEGORIA_DO_TIPO;
      const v = visualDeHabilidade({ kind, element: null });
      expect(v.categoria).toBe(cat);
      expect(temposOrdenados(v.tempos, CLIPES[v.clipe].duracao), cat).toBe(true);
    }
  });

  it('cada habilidade de corpo (ramo do árvore) cai numa categoria válida', () => {
    for (const s of Object.values(BRANCH_SKILLS)) {
      const v = visualDeHabilidade(s);
      expect(temposOrdenados(v.tempos, CLIPES[v.clipe].duracao), s.id).toBe(true);
    }
  });

  it('cada elemento tem cor e forma de impacto próprias', () => {
    const formas = new Set(ELEMENT_IDS.map((e) => EFEITO_ELEMENTO[e].impacto));
    const cores = new Set(ELEMENT_IDS.map((e) => EFEITO_ELEMENTO[e].cor));
    expect(formas.size).toBe(6);
    expect(cores.size).toBe(6);
  });

  it('o impacto do efeito dispara no quadro do evento do clipe, uma vez só', () => {
    const v = visualDeHabilidade(SPELLS.fogo);
    const cf = new Crossfader(CLIPES, 0.2);
    cf.tocar(v.clipe);
    let disparos: number[] = [];
    let t = 0;
    for (let i = 0; i < 120 && !cf.terminou; i++) {
      const ev = cf.avancar(FRAME);
      t = cf.tempoAtual;
      for (const e of ev) if (e.nome === 'impacto') disparos.push(e.t);
    }
    expect(disparos).toHaveLength(1);
    expect(Math.abs(disparos[0] - v.tempos.impacto)).toBeLessThan(FRAME + 1e-9);
    expect(t).toBeGreaterThan(v.tempos.impacto);
  });
});

describe('pé de passo sem deslize (IK, fase 27)', () => {
  it('pePlano é contínuo na troca de apoio e no chão fica na altura zero', () => {
    const curso = 0.4;
    const a = pePlano(Math.PI - 1e-6, curso, 0.2);
    const b = pePlano(Math.PI + 1e-6, curso, 0.2);
    expect(Math.abs(a.z - b.z)).toBeLessThan(1e-4);
    expect(pePlano(Math.PI + 0.5, curso, 0.2).y).toBe(0);
  });

  it('o pé no chão, levado pelo IK de duas juntas, não desliza mais de 0,05 m por passo', () => {
    // Perna de 0,5 + 0,5 m, quadril no ponto zero, pé de repouso a 0,9 m abaixo. Curso de 0,3 m, corpo a 1,2 m/s.
    const curso = 0.3;
    const speed = 1.2;
    const omega = (speed * Math.PI) / curso;
    const restY = -0.9;
    const dt = 1 / 240;
    const footWorld = (t: number): { z: number; stance: boolean } => {
      const p = pePlano(omega * t, curso, 0.15);
      const leg = solveLeg(0, 0, restY + p.y, p.z, 0.5, 0.5);
      return { z: speed * t + leg.footZ, stance: p.y === 0 };
    };
    let worst = 0;
    let passos = 0;
    let startZ: number | null = null;
    let prevStance = false;
    for (let i = 0; i <= 240 * 4; i++) {
      const f = footWorld(i * dt);
      if (f.stance && !prevStance) startZ = f.z;
      if (!f.stance && prevStance && startZ !== null) {
        worst = Math.max(worst, Math.abs(f.z - startZ));
        passos++;
      }
      prevStance = f.stance;
    }
    // Quatro segundos dão várias passadas: sem isso o teste passaria em branco.
    expect(passos).toBeGreaterThanOrEqual(4);
    expect(worst).toBeLessThan(0.05);
  });
});

describe('escolha de clipe e eventos de combate (fase 27 e 28)', () => {
  const base = { nadando: false, noAr: false, andando: false, correndo: false };
  it('o estado de locomoção escolhe o clipe certo (nadar tem prioridade, depois no ar, correr, andar, parado)', () => {
    expect(clipeDeLocomocao({ ...base, nadando: true, noAr: true, andando: true })).toBe('nadar');
    expect(clipeDeLocomocao({ ...base, noAr: true, andando: true, correndo: true })).toBe('noAr');
    expect(clipeDeLocomocao({ ...base, andando: true, correndo: true })).toBe('correr');
    expect(clipeDeLocomocao({ ...base, andando: true })).toBe('andar');
    expect(clipeDeLocomocao(base)).toBe('parado');
  });

  it('o bus de combate entrega o evento a quem se inscreveu, e para de entregar depois de cancelar', () => {
    const recebidos: string[] = [];
    const sair = ouvirCombate((e) => recebidos.push(e.tipo));
    emitirCombate({ tipo: 'golpeSofrido', alvo: 0 });
    sair();
    emitirCombate({ tipo: 'golpeSofrido', alvo: 0 });
    expect(recebidos).toEqual(['golpeSofrido']);
  });
});
