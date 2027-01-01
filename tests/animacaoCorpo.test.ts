import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ClipRig } from '../src/render/sculpt/clipRig';
import { CLIPES, CLIPES_DE_ESTADO, CLIPES_DE_HABILIDADE } from '../src/data/clipes';

/** Esqueleto mínimo com o nome das juntas: quadril, peito, braços (E e D) e cotovelos, com a mão na ponta. */
function corpo() {
  const quadril = new THREE.Object3D();
  quadril.position.set(0, 1, 0);
  const peito = new THREE.Object3D();
  peito.position.set(0, 0.3, 0);
  quadril.add(peito);
  const braco = (x: number) => {
    const u = new THREE.Object3D();
    u.position.set(x, 0.2, 0);
    peito.add(u);
    const c = new THREE.Object3D();
    c.position.set(0, -0.35, 0);
    u.add(c);
    const mao = new THREE.Object3D();
    mao.position.set(0, -0.3, 0);
    c.add(mao);
    return { u, c, mao };
  };
  const E = braco(0.25);
  const D = braco(-0.25);
  quadril.updateMatrixWorld(true);
  return { quadril, peito, E, D };
}

const FRAME = 1 / 60;

/** Toca `de`, troca para `para` e volta para `de`; devolve o maior salto da ponta (m) por quadro. */
function saltoNaTransicao(de: string, para: string, janelaFusao: boolean): number {
  const c = corpo();
  const rig = new ClipRig(0.2);
  rig.ligar({
    quadril: c.quadril,
    peito: c.peito,
    bracoE: c.E.u,
    cotoveloE: c.E.c,
    bracoD: c.D.u,
    cotoveloD: c.D.c,
  });
  const ponta = (): THREE.Vector3 => {
    c.quadril.updateMatrixWorld(true);
    return c.E.mao.getWorldPosition(new THREE.Vector3());
  };
  // O código procedural zera as rotações a cada quadro; a ligação só soma ou substitui por cima.
  const quadro = (dt: number, peso = 1) => {
    for (const o of [c.quadril, c.peito, c.E.u, c.E.c, c.D.u, c.D.c]) o.rotation.set(0, 0, 0);
    rig.avancar(dt, 1, peso);
    rig.aplicar();
  };
  rig.tocar(de, true);
  for (let i = 0; i < 90; i++) quadro(FRAME);
  let prev = ponta();
  let pior = 0;
  const passos = janelaFusao ? 12 : 90;
  rig.tocar(para, true);
  for (let i = 0; i < passos; i++) {
    quadro(FRAME);
    const p = ponta();
    pior = Math.max(pior, p.distanceTo(prev));
    prev = p;
  }
  // Volta ao estado de partida (transição de retorno, também com fusão).
  rig.tocar(de, true);
  for (let i = 0; i < passos; i++) {
    quadro(FRAME);
    const p = ponta();
    pior = Math.max(pior, p.distanceTo(prev));
    prev = p;
  }
  return pior;
}

describe('ligação dos clipes com os ossos (três.js no Node, fase 27)', () => {
  it('ClipRig segue a pose do clipe nos braços e soma no quadril e no peito', () => {
    const c = corpo();
    const rig = new ClipRig(0.2);
    rig.ligar({ quadril: c.quadril, bracoE: c.E.u, cotoveloE: c.E.c, bracoD: c.D.u, cotoveloD: c.D.c });
    rig.tocar('ataque', true);
    for (let i = 0; i < 12; i++) {
      c.E.u.rotation.set(0, 0, 0);
      c.quadril.rotation.set(0, 0, 0);
      rig.avancar(FRAME);
      rig.aplicar();
    }
    // Aos 0,2 s (quadro do golpe) o braço E está estendido para a frente (x negativo), e o quadril recebe a soma.
    expect(c.E.u.rotation.x).toBeLessThan(-0.5);
    expect(c.quadril.rotation.x).toBeCloseTo(0, 6);
  });

  it('peso 0 deixa o código procedural valer (emote)', () => {
    const c = corpo();
    const rig = new ClipRig(0.2);
    rig.ligar({ bracoE: c.E.u, cotoveloE: c.E.c });
    rig.tocar('golpe', true);
    for (let i = 0; i < 120; i++) {
      c.E.u.rotation.set(0.7, 0, 0);
      rig.avancar(FRAME, 1, 0);
      rig.aplicar();
    }
    expect(c.E.u.rotation.x).toBeCloseTo(0.7, 2);
  });

  it('a ponta da mão não salta mais de 0,15 m por quadro na fusão entre estados de locomoção', () => {
    const locomocao = ['parado', 'andar', 'correr', 'nadar', 'noAr'];
    for (const de of locomocao) {
      for (const para of locomocao) {
        if (de === para) continue;
        expect(saltoNaTransicao(de, para, true), `${de}->${para}`).toBeLessThan(0.15);
      }
    }
  });

  it('a fusão para clipes de uma vez não cria salto além do que os próprios clipes já se movem', () => {
    // Um golpe mexe a mão mais que 0,15 m por quadro por conta própria (é o soco). A fusão não pode acrescentar mais que isso.
    const proprio = (nome: string) => saltoNaTransicao(nome, nome, false);
    for (const h of [...CLIPES_DE_HABILIDADE, 'ataque', 'tranco', 'comemorar', 'cair', 'levantar']) {
      const limite = Math.max(0.15, proprio(h), proprio('parado')) + 0.01;
      expect(saltoNaTransicao('parado', h, true), `parado->${h}`).toBeLessThan(limite);
      expect(saltoNaTransicao('andar', h, true), `andar->${h}`).toBeLessThan(limite);
    }
  });

  it('a pose do clipe em loop, amostrada a 60 fps, anda sem saltos de mais de 0,15 m na ponta', () => {
    for (const nome of ['andar', 'correr', 'parado', 'nadar', 'noAr']) {
      const c = corpo();
      const rig = new ClipRig(0.2);
      rig.ligar({ bracoE: c.E.u, cotoveloE: c.E.c, bracoD: c.D.u, cotoveloD: c.D.c });
      rig.tocar(nome, true);
      let prev: THREE.Vector3 | null = null;
      let pior = 0;
      for (let i = 0; i < 240; i++) {
        c.E.u.rotation.set(0, 0, 0);
        c.E.c.rotation.set(0, 0, 0);
        c.D.u.rotation.set(0, 0, 0);
        c.D.c.rotation.set(0, 0, 0);
        rig.avancar(FRAME, 1, 1);
        rig.aplicar();
        c.quadril.updateMatrixWorld(true);
        const p = c.E.mao.getWorldPosition(new THREE.Vector3());
        if (prev) pior = Math.max(pior, p.distanceTo(prev));
        prev = p;
      }
      expect(pior, nome).toBeLessThan(0.15);
    }
  });

  it('todo clipe de estado e de habilidade está na biblioteca com duração positiva', () => {
    for (const n of [...CLIPES_DE_ESTADO, ...CLIPES_DE_HABILIDADE]) expect(CLIPES[n].duracao).toBeGreaterThan(0);
  });
});
