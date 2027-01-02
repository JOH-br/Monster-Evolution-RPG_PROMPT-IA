/**
 * Fase 27 (movimento do corpo): clipes por base, os dois motores (Crossfader puro e THREE.AnimationMixer),
 * os clipes do Combate 2.0 e dos emotes, eventos no quadro certo, pés que não deslizam e o IK depois do clipe.
 */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { Crossfader, type Clip, type Pose } from '../src/core/clips';
import { BASE_IDS, type BaseId } from '../src/data/body';
import { CLIPES, CLIPES_DE_COMBATE, CLIPES_DE_EMOTE, TODOS_OS_CLIPES } from '../src/data/clipes';
import { clipesDaBase, ESTILO_BASE } from '../src/data/clipesBase';
import { batidasDoCombo, CANAL_CURA_S, clipeDoCombo } from '../src/data/clipesCombate';
import { DURACAO_EMOTE, clipeDoEmote } from '../src/data/clipesEmotes';
import { COMBOS } from '../src/data/combate2';
import { IA_PAPEL } from '../src/data/papeis';
import { CORE_IDS } from '../src/data/cores';
import { genomeOf, hatch } from '../src/systems/monster';
import { ClipRig, type TipoMotor } from '../src/render/sculpt/clipRig';
import { assar, MotorMixer } from '../src/render/sculpt/motorMixer';
import { clipeDoComando, ligarClipesDeCombate2, reacaoDoCorpo, type CorpoDeCombate } from '../src/render/sculpt/animCombate2';
import { emitirCombate2, heroi, selvagem } from '../src/systems/eventosCombate';
import { patternValue } from '../src/render/sculpt/textures';

// O rosto desenha a textura do olho num canvas; no Node basta um canvas que não desenha nada.
function fakeCanvas() {
  const noop = () => undefined;
  const grad = { addColorStop: noop };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get: (t, k) => (k in t ? t[k as string] : k === 'createLinearGradient' || k === 'createRadialGradient' ? () => grad : noop),
    set: (t, k, v) => ((t[k as string] = v), true),
  });
  return { width: 0, height: 0, getContext: () => ctx, style: {} };
}
vi.stubGlobal('document', { createElement: () => fakeCanvas(), createElementNS: () => fakeCanvas() });

const FRAME = 1 / 60;
const MOTORES: TipoMotor[] = ['puro', 'mixer'];
const LOCOMOCAO = ['parado', 'andar', 'correr', 'nadar', 'noAr'];
/** Clipes que começam na pose de guarda: tocam logo depois do aparar. */
const DA_GUARDA = ['aparoPerfeito', 'guarda'];

/** Esqueleto de teste com todas as juntas dos clipes: quadril, peito, pescoço, cabeça, braços com mão e cauda. */
function corpo() {
  const raiz = new THREE.Object3D();
  const corpoG = new THREE.Object3D();
  raiz.add(corpoG);
  const malha = new THREE.Object3D();
  corpoG.add(malha);
  const quadril = new THREE.Object3D();
  quadril.position.set(0, 0.6, 0);
  malha.add(quadril);
  const peito = new THREE.Object3D();
  peito.position.set(0, 0.3, 0);
  quadril.add(peito);
  const pescoco = new THREE.Object3D();
  pescoco.position.set(0, 0.25, 0);
  peito.add(pescoco);
  const cabeca = new THREE.Object3D();
  cabeca.position.set(0, 0.1, 0.05);
  pescoco.add(cabeca);
  const focinho = new THREE.Object3D();
  focinho.position.set(0, 0.05, 0.25);
  cabeca.add(focinho);
  const braco = (x: number) => {
    const u = new THREE.Object3D();
    u.position.set(x, 0.2, 0);
    peito.add(u);
    const c = new THREE.Object3D();
    c.position.set(0, -0.3, 0);
    u.add(c);
    const mao = new THREE.Object3D();
    mao.position.set(0, -0.25, 0);
    c.add(mao);
    const dedo = new THREE.Object3D();
    dedo.position.set(0, -0.08, 0);
    mao.add(dedo);
    return { u, c, mao, dedo };
  };
  const E = braco(0.22);
  const D = braco(-0.22);
  const cauda: THREE.Object3D[] = [];
  let pai: THREE.Object3D = quadril;
  for (let i = 0; i < 3; i++) {
    const o = new THREE.Object3D();
    o.position.set(0, 0, -0.2);
    pai.add(o);
    cauda.push(o);
    pai = o;
  }
  const pontaCauda = new THREE.Object3D();
  pontaCauda.position.set(0, 0, -0.15);
  pai.add(pontaCauda);
  const todos = [corpoG, malha, quadril, peito, pescoco, cabeca, E.u, E.c, E.mao, D.u, D.c, D.mao, ...cauda];
  const repouso = todos.map((o) => o.position.clone());
  const ligacao = {
    raiz: malha,
    quadrilPos: quadril,
    giro: corpoG,
    quadril,
    peito,
    pescoco,
    cabeca,
    bracoE: E.u,
    cotoveloE: E.c,
    maoE: E.mao,
    bracoD: D.u,
    cotoveloD: D.c,
    maoD: D.mao,
    cauda,
  };
  /** O código procedural zera tudo a cada quadro; o clipe soma ou substitui por cima. */
  const zerar = () =>
    todos.forEach((o, i) => {
      o.position.copy(repouso[i]);
      o.rotation.set(0, 0, 0);
    });
  const pontas = [E.dedo, D.dedo, focinho, pontaCauda];
  const lerPontas = (): THREE.Vector3[] => {
    raiz.updateMatrixWorld(true);
    return pontas.map((p) => p.getWorldPosition(new THREE.Vector3()));
  };
  return { raiz, ligacao, zerar, lerPontas, E, D, quadril, cabeca, corpoG };
}

function novoRig(base: BaseId, motor: TipoMotor) {
  const c = corpo();
  const rig = new ClipRig(0.2, { clipes: clipesDaBase(base), motor });
  rig.ligar(c.ligacao);
  const quadro = (dt = FRAME, escala = 1) => {
    c.zerar();
    const evs = rig.avancar(dt, escala, 1);
    rig.aplicar();
    return evs;
  };
  return { c, rig, quadro };
}

/** Maior salto de uma ponta (m) entre quadros. */
function maiorSalto(a: THREE.Vector3[], b: THREE.Vector3[]): number {
  return Math.max(...a.map((p, i) => p.distanceTo(b[i])));
}

/** Toca `de` por 1,5 s, troca para `para` e mede o maior salto das pontas nos `n` quadros seguintes. */
function saltoNaTroca(base: BaseId, motor: TipoMotor, de: string, para: string, n = 14, antes = 90): number {
  const { c, rig, quadro } = novoRig(base, motor);
  rig.tocar(de, true);
  for (let i = 0; i < antes; i++) quadro();
  let prev = c.lerPontas();
  rig.tocar(para, true);
  let pior = 0;
  for (let i = 0; i < n; i++) {
    quadro();
    const p = c.lerPontas();
    pior = Math.max(pior, maiorSalto(prev, p));
    prev = p;
  }
  return pior;
}

/** O quanto o próprio clipe mexe as pontas por quadro (um soco é rápido por natureza). */
function movimentoProprio(base: BaseId, nome: string): number {
  const { c, rig, quadro } = novoRig(base, 'puro');
  rig.tocar(nome, true, 0, 0);
  quadro(1e-6);
  let prev = c.lerPontas();
  let pior = 0;
  const n = Math.ceil(rig.biblioteca[nome].duracao / FRAME);
  for (let i = 0; i < n; i++) {
    quadro();
    const p = c.lerPontas();
    pior = Math.max(pior, maiorSalto(prev, p));
    prev = p;
  }
  return pior;
}

describe('biblioteca por base (fase 27)', () => {
  it('cada base tem todos os clipes: estados, habilidades, golpes das correntes, defesas, papéis e os 6 emotes', { timeout: 60000 }, () => {
    const exigidos = [
      'parado',
      'andar',
      'correr',
      'nadar',
      'noAr',
      'cair',
      'levantar',
      'ataque',
      'tranco',
      'comemorar',
      ...COMBOS.map((c) => clipeDoCombo(c.corrente)),
      'aparar',
      'aparoPerfeito',
      'guarda',
      'esquiva',
      'esquivaPerfeita',
      'atordoado',
      'disparo',
      'cura',
      'proteger',
      'ordem',
      ...Object.keys(DURACAO_EMOTE).map(clipeDoEmote),
    ];
    expect(CLIPES_DE_EMOTE).toHaveLength(6);
    for (const base of BASE_IDS) {
      const lib = clipesDaBase(base);
      for (const n of exigidos) expect(lib[n], `${base}: ${n}`).toBeDefined();
      expect(Object.keys(lib).sort()).toEqual([...TODOS_OS_CLIPES].sort());
    }
  });

  it('as bases mexem diferente: o quadrúpede dá cabeçada onde o bípede dá soco, a serpente dá o bote', { timeout: 60000 }, () => {
    const pico = (base: BaseId, j: string, eixo: number) => {
      const c = clipesDaBase(base)['combo.L'];
      let m = 0;
      for (let k = 0; k <= 100; k++) m = Math.max(m, Math.abs(c.pose((k / 100) * c.duracao)[j]?.[eixo] ?? 0));
      return m;
    };
    expect(pico('quadrupede', 'cabeca', 0)).toBeGreaterThan(pico('bipede', 'cabeca', 0) + 0.15);
    expect(pico('cauda', 'pescoco', 0)).toBeGreaterThan(0.2);
    expect(pico('cauda', 'raiz', 2)).toBeGreaterThan(pico('bipede', 'raiz', 2));
    // Todas as bases têm um estilo.
    for (const b of BASE_IDS) expect(ESTILO_BASE[b]).toBeDefined();
  });

  it('todo clipe de toda base dá valores finitos em todo o tempo, e os clipes em loop fecham o ciclo', { timeout: 60000 }, () => {
    for (const base of BASE_IDS)
      for (const c of Object.values(clipesDaBase(base))) {
        for (let k = 0; k <= 60; k++) for (const v of Object.values(c.pose((k / 60) * c.duracao))) for (const x of v) expect(Number.isFinite(x)).toBe(true);
        if (c.loop) {
          const a = c.pose(0);
          const b = c.pose(c.duracao - 1e-9);
          for (const j of Object.keys(a)) for (let i = 0; i < 3; i++) expect(Math.abs(a[j][i] - b[j][i]), `${base}/${c.nome}/${j}`).toBeLessThan(0.05);
        }
      }
  });

  it('todo clipe de uma vez começa e termina perto do repouso (entra e sai sem tranco)', { timeout: 60000 }, () => {
    // O desmaio termina caído e o levantar começa caído; o aparo perfeito e a guarda começam da guarda (vêm do aparar).
    const fora = ['cair', 'levantar', ...DA_GUARDA];
    for (const c of Object.values(CLIPES)) {
      if (c.loop || fora.includes(c.nome)) continue;
      for (const t of [0, c.duracao]) {
        const p = c.pose(t);
        for (const [j, v] of Object.entries(p)) {
          if (j === 'giro') continue; // uma volta inteira (2π) vale zero
          expect(Math.max(...v.map(Math.abs)), `${c.nome} ${j} t=${t}`).toBeLessThan(0.45);
        }
      }
    }
  });
});

describe('eventos de clipe no quadro certo (fase 27, para EFEITOS e SOM)', () => {
  it("o 'impacto' de cada golpe de corrente cai no 'golpeAtivo' da regra (preparo do combo), com preparo antes e volta depois", () => {
    for (const p of COMBOS) {
      const c = CLIPES[clipeDoCombo(p.corrente)];
      const b = batidasDoCombo(p);
      const t = (n: string) => c.eventos.find((e) => e.nome === n)!.t;
      expect(t('impacto')).toBeCloseTo(p.preparo / 1000, 9);
      expect(t('preparo')).toBeLessThan(t('impacto'));
      expect(t('volta')).toBeCloseTo((p.preparo + p.ativo) / 1000, 9);
      expect(c.duracao).toBeCloseTo((p.preparo + p.ativo + p.recuperacao) / 1000, 9);
      expect(b.fim).toBeCloseTo(c.duracao, 9);
    }
  });

  it('a cura sai no fim do canal do curandeiro, e os emotes duram o mesmo que no menu', async () => {
    expect(CANAL_CURA_S).toBeCloseTo(IA_PAPEL.curandeiro.canal / 1000, 9);
    expect(CLIPES.cura.eventos.find((e) => e.nome === 'cura')!.t).toBeCloseTo(CANAL_CURA_S, 9);
    const { EMOTES } = await import('../src/render/sculpt/sculptCreature');
    for (const [id, d] of Object.entries(DURACAO_EMOTE)) {
      expect(EMOTES[id as keyof typeof EMOTES].secs, id).toBe(d);
      expect(CLIPES[clipeDoEmote(id)].duracao).toBe(d);
    }
  });

  it('os dois motores soltam os mesmos eventos, uma vez cada, no quadro do tempo marcado', { timeout: 60000 }, () => {
    for (const motor of MOTORES)
      for (const nome of [...CLIPES_DE_COMBATE, 'ataque', 'golpe', 'emote.pular']) {
        const { rig, quadro } = novoRig('bipede', motor);
        rig.tocar(nome, true);
        const clip = rig.biblioteca[nome];
        const vistos: Array<{ nome: string; t: number; quadro: number }> = [];
        const n = Math.ceil((clip.loop ? clip.duracao * 2 : clip.duracao) / FRAME) + 2;
        for (let i = 1; i <= n; i++) for (const e of quadro()) vistos.push({ nome: e.nome, t: e.t, quadro: i });
        const esperados = clip.loop ? clip.eventos.length * 2 : clip.eventos.length;
        expect(vistos.length, `${motor}/${nome}`).toBe(esperados);
        // Cada evento sai no quadro que passa do seu tempo (a soma dos dt em ponto flutuante pode adiar um quadro no empate).
        for (const v of vistos) {
          const certo = Math.max(1, Math.ceil(v.t / FRAME - 1e-6));
          expect(v.quadro - certo, `${motor}/${nome}/${v.nome}`).toBeGreaterThanOrEqual(0);
          expect(v.quadro - certo, `${motor}/${nome}/${v.nome}`).toBeLessThanOrEqual(1);
        }
      }
  });

  it('o passo do andar e do correr cai duas vezes por ciclo, e o ciclo segue a fase das pernas (começa no meio)', () => {
    const cf = new Crossfader(CLIPES, 0.2);
    cf.tocar('andar', true, 0.4);
    const evs = cf.avancar(0.2);
    expect(evs.map((e) => e.nome)).toEqual(['passo']);
    expect(evs[0].t).toBeCloseTo(0.5, 9);
    expect(CLIPES.correr.eventos.filter((e) => e.nome === 'passo')).toHaveLength(2);
  });
});

describe('transições sem salto (critério: ponta ≤ 0,15 m por quadro)', () => {
  it('em toda base e nos dois motores, trocar entre estados de locomoção não salta mais de 0,15 m', { timeout: 60000 }, () => {
    for (const base of BASE_IDS)
      for (const motor of MOTORES)
        for (const de of LOCOMOCAO)
          for (const para of LOCOMOCAO) {
            if (de === para) continue;
            expect(saltoNaTroca(base, motor, de, para), `${base}/${motor}: ${de}->${para}`).toBeLessThan(0.15);
          }
  });

  it('a fusão para um clipe de combate ou emote não cria salto além do que o próprio clipe já se move', { timeout: 60000 }, () => {
    for (const base of ['bipede', 'quadrupede', 'cauda'] as BaseId[])
      for (const motor of MOTORES)
        for (const nome of [...CLIPES_DE_COMBATE, ...CLIPES_DE_EMOTE]) {
          const limite = Math.max(0.15, movimentoProprio(base, nome)) * 1.15 + 0.01;
          const de = DA_GUARDA.includes(nome) ? ['aparar'] : ['parado', 'andar'];
          // Da guarda: o golpe chega no meio da janela do aparar (0,2 s depois de apertar).
          for (const d of de) expect(saltoNaTroca(base, motor, d, nome, 14, d === 'aparar' ? 12 : 90), `${base}/${motor}: ${d}->${nome}`).toBeLessThan(limite);
        }
  });

  it('trocar de clipe no meio de outra fusão não dá tranco (o peso de saída parte de onde estava)', { timeout: 60000 }, () => {
    for (const motor of MOTORES) {
      const { c, rig, quadro } = novoRig('bipede', motor);
      rig.tocar('parado', true);
      for (let i = 0; i < 60; i++) quadro();
      let prev = c.lerPontas();
      let pior = 0;
      const sequencia = ['andar', 'correr', 'parado', 'nadar', 'andar'];
      for (const nome of sequencia) {
        rig.tocar(nome, true);
        // Troca de novo antes da fusão de 0,2 s acabar.
        for (let i = 0; i < 5; i++) {
          quadro();
          const p = c.lerPontas();
          pior = Math.max(pior, maiorSalto(prev, p));
          prev = p;
        }
      }
      expect(pior, motor).toBeLessThan(0.15);
    }
  });

  it('um giro de volta inteira (rodopio, emote girar) termina sem desgirar na fusão seguinte', { timeout: 60000 }, () => {
    for (const motor of MOTORES)
      for (const nome of ['combo.LLL', 'emote.girar']) {
        const { c, rig, quadro } = novoRig('bipede', motor);
        rig.tocar(nome, true);
        const n = Math.ceil(rig.biblioteca[nome].duracao / FRAME) - 2;
        for (let i = 0; i < n; i++) quadro();
        rig.tocar('parado', true);
        const q0 = c.corpoG.quaternion.clone();
        let maior = 0;
        for (let i = 0; i < 20; i++) {
          quadro();
          maior = Math.max(maior, c.corpoG.quaternion.angleTo(q0));
        }
        expect(maior, `${motor}/${nome}`).toBeLessThan(0.6);
      }
  });
});

describe('AnimationMixer (caminho GLB) e o motor puro dão a mesma pose', () => {
  const diferenca = (a: Pose, b: Pose) => {
    let m = 0;
    for (const j of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (j === 'giro') continue;
      const x = a[j] ?? [0, 0, 0];
      const y = b[j] ?? [0, 0, 0];
      for (let i = 0; i < 3; i++) m = Math.max(m, Math.abs(x[i] - y[i]));
    }
    return m;
  };

  it('clipe assado a 120 chaves por segundo segue o clipe puro (diferença < 0,03 rad) em toda base', { timeout: 60000 }, () => {
    for (const base of BASE_IDS) {
      const lib = clipesDaBase(base);
      for (const nome of Object.keys(lib)) {
        const cf = new Crossfader(lib, 0.2);
        const mx = new MotorMixer(lib, 0.2);
        cf.tocar(nome, true);
        mx.tocar(nome, true);
        let pior = 0;
        for (let i = 0; i < 50; i++) {
          cf.avancar(1 / 37);
          mx.avancar(1 / 37);
          pior = Math.max(pior, diferenca(cf.pose(), mx.pose()));
        }
        expect(pior, `${base}/${nome}`).toBeLessThan(0.03);
        mx.dispose();
      }
    }
  });

  it('o mixer tem no máximo as ações da fusão em curso e solta as antigas', { timeout: 60000 }, () => {
    const mx = new MotorMixer(clipesDaBase('bipede'), 0.2);
    for (const n of ['parado', 'andar', 'correr', 'ataque', 'parado']) {
      mx.tocar(n, true);
      for (let i = 0; i < 30; i++) mx.avancar(FRAME);
      expect(mx.acoesAtivas).toBe(1);
    }
    // Recomeçar o mesmo clipe usa a cópia assada (a ação antiga some com fusão).
    mx.tocar('ataque', true);
    mx.avancar(FRAME);
    mx.tocar('ataque', true);
    mx.avancar(FRAME);
    expect(mx.acoesAtivas).toBeGreaterThanOrEqual(2);
    expect(assar(CLIPES.ataque, 1)).not.toBe(assar(CLIPES.ataque, 0));
    mx.dispose();
  });
});

describe('o monstro de verdade (SculptCreature): IK depois do clipe e pés plantados', () => {
  type Interno = {
    legs: Array<{ f: THREE.Object3D; off: number }>;
    phase: number;
  };
  const pose = (speedNorm: number) => ({ speedNorm, grounded: true, swimming: false, landed: false });

  it('andando com a raiz em movimento, o pé de apoio não desliza mais de 0,05 m por passo (bípede e quadrúpede)', async () => {
    const { SculptCreature } = await import('../src/render/sculpt/sculptCreature');
    for (const base of ['bipede', 'quadrupede'] as BaseId[])
      for (const [v, s] of [
        [1.1, 1],
        [2.6, 1.8],
      ]) {
        const c = new SculptCreature(genomeOf(hatch(CORE_IDS[1 % CORE_IDS.length], 7, base)), { detail: 'longe' });
        const interno = c as unknown as Interno;
        let z = 0;
        const passo = () => {
          z += v * FRAME;
          c.root.position.set(0, 0, z);
          c.animate(FRAME, pose(s));
          c.root.updateMatrixWorld(true);
        };
        for (let i = 0; i < 150; i++) passo();
        let pior = 0;
        let passos = 0;
        for (const leg of interno.legs) {
          let inicio: THREE.Vector3 | null = null;
          for (let i = 0; i < 180; i++) {
            passo();
            const f = (((interno.phase + leg.off) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
            const p = leg.f.getWorldPosition(new THREE.Vector3());
            // Apoio: do pouso (f = π) até antes de subir de novo; as pontas da janela ficam de fora (a troca de pé).
            if (f > Math.PI + 0.25 && f < Math.PI * 2 - 0.25) {
              if (!inicio) inicio = p;
              pior = Math.max(pior, Math.hypot(p.x - inicio.x, p.z - inicio.z));
            } else if (inicio) {
              inicio = null;
              passos++;
            }
          }
        }
        expect(passos, base).toBeGreaterThan(4);
        expect(pior, `${base} a ${v} m/s`).toBeLessThan(0.05);
        c.dispose();
      }
  }, 60000);

  it('o IK roda depois do clipe: agachado (proteger, pancada), os pés ficam no chão', async () => {
    const { SculptCreature } = await import('../src/render/sculpt/sculptCreature');
    const c = new SculptCreature(genomeOf(hatch(CORE_IDS[0], 11, 'bipede')), { detail: 'longe' });
    const interno = c as unknown as Interno;
    for (let i = 0; i < 60; i++) c.animate(FRAME, pose(0));
    c.root.updateMatrixWorld(true);
    const pes0 = interno.legs.map((l) => l.f.getWorldPosition(new THREE.Vector3()));
    for (const nome of ['proteger', 'combo.P']) {
      c.tocarClipe(nome);
      let pior = 0;
      for (let i = 0; i < 40; i++) {
        c.animate(FRAME, pose(0));
        c.root.updateMatrixWorld(true);
        interno.legs.forEach((l, k) => (pior = Math.max(pior, Math.abs(l.f.getWorldPosition(new THREE.Vector3()).y - pes0[k].y))));
      }
      expect(pior, nome).toBeLessThan(0.03);
    }
    c.dispose();
  });

  it('nas trocas de estado do monstro inteiro, nenhum osso de ponta salta mais de 0,15 m por quadro', async () => {
    const { SculptCreature } = await import('../src/render/sculpt/sculptCreature');
    for (const base of BASE_IDS) {
      const c = new SculptCreature(genomeOf(hatch(CORE_IDS[2 % CORE_IDS.length], 5, base)), { detail: 'longe' });
      const ossos: THREE.Object3D[] = [];
      c.root.traverse((o) => {
        if ((o as THREE.Bone).isBone && !o.children.some((x) => (x as THREE.Bone).isBone)) ossos.push(o);
      });
      expect(ossos.length).toBeGreaterThan(2);
      const ler = () => {
        c.root.updateMatrixWorld(true);
        return ossos.map((o) => o.getWorldPosition(new THREE.Vector3()));
      };
      const roteiro: Array<[number, { speedNorm: number; grounded: boolean; swimming: boolean }]> = [
        [60, { speedNorm: 0, grounded: true, swimming: false }],
        [60, { speedNorm: 1, grounded: true, swimming: false }],
        [60, { speedNorm: 2, grounded: true, swimming: false }],
        [60, { speedNorm: 0, grounded: true, swimming: false }],
        [60, { speedNorm: 0, grounded: true, swimming: true }],
        [40, { speedNorm: 0, grounded: false, swimming: false }],
        [60, { speedNorm: 0, grounded: true, swimming: false }],
      ];
      let prev = ler();
      let pior = 0;
      for (const [n, p] of roteiro)
        for (let i = 0; i < n; i++) {
          c.animate(FRAME, { ...p, landed: false });
          const agora = ler();
          pior = Math.max(pior, maiorSalto(prev, agora));
          prev = agora;
        }
      expect(pior, base).toBeLessThan(0.15);
      c.dispose();
    }
  }, 60000);

  it('emotes tocam como clipes e andar cancela; atordoar volta sozinho; as ações do RPG tocam o clipe certo', async () => {
    const { SculptCreature } = await import('../src/render/sculpt/sculptCreature');
    const c = new SculptCreature(genomeOf(hatch(CORE_IDS[0], 3, 'bipede')), { detail: 'longe' });
    const vistos: string[] = [];
    const parar = c.ouvirClipes((clipe, e) => vistos.push(`${clipe}:${e.nome}`));
    c.playEmote('acenar');
    c.animate(FRAME, pose(0));
    expect(c.clipeAtual).toBe('emote.acenar');
    for (let i = 0; i < 10; i++) c.animate(FRAME, pose(1));
    expect(c.emote).toBeNull();
    expect(c.clipeAtual).toBe('andar');
    c.atordoar(400);
    c.animate(FRAME, pose(0));
    expect(c.clipeAtual).toBe('atordoado');
    expect(c.atordoado).toBe(true);
    for (let i = 0; i < 40; i++) c.animate(FRAME, pose(0));
    expect(c.atordoado).toBe(false);
    expect(c.clipeAtual).toBe('parado');
    const acoes: Array<[() => unknown, string]> = [
      [() => c.golpeCombo('LLP'), 'combo.LLP'],
      [() => c.aparar(), 'aparar'],
      [() => c.aparoPerfeito(), 'aparoPerfeito'],
      [() => c.bloquear(), 'guarda'],
      [() => c.esquivar(), 'esquiva'],
      [() => c.esquivar(true), 'esquivaPerfeita'],
      [() => c.acaoDePapel('disparo'), 'disparo'],
      [() => c.acaoDePapel('cura'), 'cura'],
      [() => c.acaoDePapel('proteger'), 'proteger'],
      [() => c.acaoDePapel('ordem'), 'ordem'],
      [() => c.acaoDePapel('fuga'), 'susto'],
    ];
    for (const [fazer, nome] of acoes) {
      fazer();
      for (let i = 0; i < 90; i++) c.animate(FRAME, pose(0));
      expect(
        vistos.some((v) => v.startsWith(`${nome}:`)),
        nome,
      ).toBe(true);
    }
    expect(vistos).toContain('combo.LLP:impacto');
    expect(vistos).toContain('disparo:disparo');
    expect(vistos).toContain('ordem:ordem');
    parar();
    expect(c.debugInfo().motor).toBe('puro');
    c.dispose();
  }, 30000);

  it('cada base usa a sua biblioteca de clipes', async () => {
    const { SculptCreature } = await import('../src/render/sculpt/sculptCreature');
    for (const base of BASE_IDS) {
      const c = new SculptCreature(genomeOf(hatch(CORE_IDS[0], 9, base)), { detail: 'longe' });
      expect(c.debugInfo().base).toBe(base);
      expect(c.clipes).toBe(clipesDaBase(base));
      c.dispose();
    }
  });
});

describe('Combate 2.0 → corpo (ligação pronta para a cena)', () => {
  it('cada evento que mexe o corpo chama o método certo, no herói ou no selvagem certo', { timeout: 60000 }, () => {
    const chamadas: string[] = [];
    const corpoFalso = (quem: string): CorpoDeCombate => ({
      golpeCombo: (c) => (chamadas.push(`${quem}.golpe.${c}`), true),
      aparar: () => (chamadas.push(`${quem}.aparar`), true),
      aparoPerfeito: () => (chamadas.push(`${quem}.aparoPerfeito`), true),
      bloquear: () => (chamadas.push(`${quem}.bloquear`), true),
      esquivar: (p) => (chamadas.push(`${quem}.esquivar.${!!p}`), true),
      atordoar: (ms) => void chamadas.push(`${quem}.atordoar.${ms}`),
      acaoDePapel: (a) => (chamadas.push(`${quem}.papel.${a}`), true),
      tocarClipe: (n) => (chamadas.push(`${quem}.clipe.${n}`), true),
    });
    const h = corpoFalso('h0');
    const w = corpoFalso('w7');
    const parar = ligarClipesDeCombate2((r) => (r.lado === 'heroi' && r.id === 0 ? h : r.lado === 'selvagem' && r.id === 7 ? w : null));
    emitirCombate2([
      { tipo: 'golpe', ator: heroi(0), corrente: 'LP', nome: 'Impulso', pesado: true, fim: false },
      { tipo: 'aparoPerfeito', defensor: heroi(0), atacante: selvagem(7) },
      { tipo: 'guarda', defensor: heroi(0), atacante: null },
      { tipo: 'esquivaPerfeita', defensor: heroi(0), atacante: selvagem(7) },
      { tipo: 'posturaQuebrada', alvo: selvagem(7), ms: 2200 },
      { tipo: 'aviso', origem: selvagem(7), golpe: 'cura', ms: 900, defesa: 'area' },
      { tipo: 'papel', ator: selvagem(7), papel: 'curandeiro', acao: 'cura' },
      { tipo: 'papel', ator: selvagem(7), papel: 'atirador', acao: 'disparo' },
      { tipo: 'papel', ator: selvagem(7), papel: 'lider', acao: 'ordem' },
      { tipo: 'hitstop', ms: 80 },
      { tipo: 'golpe', ator: heroi(3), corrente: 'L', nome: 'Patada', pesado: false, fim: false },
    ]);
    parar();
    expect(chamadas).toEqual([
      'h0.golpe.LP',
      'h0.aparoPerfeito',
      'h0.bloquear',
      'h0.esquivar.true',
      'w7.atordoar.2200',
      'w7.clipe.cura',
      'w7.papel.disparo',
      'w7.papel.ordem',
    ]);
    expect(reacaoDoCorpo({ tipo: 'cameraLenta', fator: 0.35, ms: 450 })).toBeNull();
    expect(clipeDoComando('aparar')).toBe('aparar');
    expect(clipeDoComando('esquivar')).toBe('esquiva');
    expect(clipeDoComando('L')).toBeNull();
  });
});

describe('escamas sem serrilhado (textura da base Cauda)', () => {
  it('a altura das escamas muda devagar de um pixel para o outro (sem degrau duro que vira "pixel" no relevo)', { timeout: 60000 }, () => {
    const N = Math.round(Math.sqrt(patternValue('escamas').length));
    const v = patternValue('escamas');
    let maior = 0;
    for (let y = 0; y < N; y++)
      for (let x = 0; x < N; x++) {
        const a = v[y * N + x];
        maior = Math.max(maior, Math.abs(a - v[y * N + ((x + 1) % N)]), Math.abs(a - v[((y + 1) % N) * N + x]));
      }
    expect(maior).toBeLessThan(0.2);
    // Ainda é um padrão de escamas (tem contraste).
    expect(Math.max(...v) - Math.min(...v)).toBeGreaterThan(0.5);
  });
});

// Tipagem usada só para garantir que a biblioteca cumpre Clip.
const _tipo: Clip = CLIPES.parado;
void _tipo;
