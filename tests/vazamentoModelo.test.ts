/**
 * Vazamento na troca de modelo: SculptCreature.dispose() e setGenome() devolvem tudo o que a placa recebeu.
 *
 * Sem WebGL no Node, a conta é a MemoriaFalsa (tests/apoio), que imita o renderer.info.memory do three.
 * O que é compartilhado por cache (rampa do toon, padrão da pele, geometria do mesmo genoma) entra uma vez
 * e fica: por isso a conta é comparada depois do primeiro ciclo, e não contra zero.
 */
import { describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { MemoriaFalsa } from './apoio/memoriaFalsa';
import { BASE_IDS } from '../src/data/body';
import { CORE_IDS } from '../src/data/cores';
import { genomeOf, hatch } from '../src/systems/monster';
import { ACESSORIOS } from '../src/data/aparencia';
import { OLHOS_DE_RESERVA, texturasDeOlho } from '../src/render/sculpt/textures';
import { GEOMETRIAS_DE_RESERVA, geometriasEmCache } from '../src/render/sculpt/sculptService';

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
const POSE = { speedNorm: 0.6, grounded: true, swimming: false, landed: false, look: { x: 1, y: 1, z: 3 } };

describe('troca de modelo sem vazamento (renderer.info.memory volta ao mesmo valor)', () => {
  it('criar, desenhar e descartar o mesmo modelo N vezes não acumula geometrias nem texturas', async () => {
    const { SculptCreature } = await import('../src/render/sculpt/sculptCreature');
    const mem = new MemoriaFalsa();
    const cena = new THREE.Scene();
    const genomas = BASE_IDS.map((b, i) => genomeOf(hatch(CORE_IDS[i % CORE_IDS.length], 4 + i, b)));
    const ciclo = () => {
      for (const g of genomas) {
        const c = new SculptCreature(g, { detail: 'medio' });
        cena.add(c.root);
        for (let i = 0; i < 20; i++) {
          c.animate(FRAME, POSE);
          mem.desenhar(cena);
        }
        c.playEmote('acenar');
        c.golpeCombo('PP');
        for (let i = 0; i < 20; i++) {
          c.animate(FRAME, POSE);
          mem.desenhar(cena);
        }
        cena.remove(c.root);
        c.dispose();
      }
    };
    ciclo();
    const depoisDoPrimeiro = mem.conta;
    for (let n = 0; n < 4; n++) ciclo();
    expect(mem.conta).toEqual(depoisDoPrimeiro);
  }, 120000);

  it('setGenome trocando de base e de estágio N vezes não acumula (o modelo vivo conta uma vez)', async () => {
    const { SculptCreature } = await import('../src/render/sculpt/sculptCreature');
    const mem = new MemoriaFalsa();
    const cena = new THREE.Scene();
    const c = new SculptCreature(genomeOf(hatch(CORE_IDS[0], 1, 'bipede')), { detail: 'medio' });
    cena.add(c.root);
    const trocas = BASE_IDS.flatMap((b, i) => [genomeOf(hatch(CORE_IDS[i % CORE_IDS.length], 9 + i, b))]);
    const ciclo = () => {
      for (const g of trocas) {
        c.setGenome(g);
        for (let i = 0; i < 10; i++) {
          c.animate(FRAME, POSE);
          mem.desenhar(cena);
        }
      }
    };
    ciclo();
    const depoisDoPrimeiro = mem.conta;
    for (let n = 0; n < 4; n++) ciclo();
    expect(mem.conta).toEqual(depoisDoPrimeiro);
    cena.remove(c.root);
    c.dispose();
  }, 120000);

  it('com equipamento (setGear) a troca também devolve tudo', async () => {
    const { SculptCreature } = await import('../src/render/sculpt/sculptCreature');
    const mem = new MemoriaFalsa();
    const cena = new THREE.Scene();
    const g = genomeOf(hatch(CORE_IDS[1], 3, 'quadrupede'));
    const ciclo = () => {
      const c = new SculptCreature(g, { detail: 'medio' });
      cena.add(c.root);
      c.setGear([{ slot: 'cabeca', id: 'x', color: 0xffaa00 } as never]);
      for (let i = 0; i < 5; i++) {
        c.animate(FRAME, POSE);
        mem.desenhar(cena);
      }
      cena.remove(c.root);
      c.dispose();
    };
    ciclo();
    const depoisDoPrimeiro = mem.conta;
    for (let n = 0; n < 4; n++) ciclo();
    expect(mem.conta).toEqual(depoisDoPrimeiro);
  }, 120000);

  it('com aparência (acessórios e padrão) trocar o modelo e a aparência N vezes devolve tudo', async () => {
    const { SculptCreature } = await import('../src/render/sculpt/sculptCreature');
    const mem = new MemoriaFalsa();
    const cena = new THREE.Scene();
    const g = genomeOf(hatch(CORE_IDS[2], 6, 'bipede'));
    const defs = Object.values(ACESSORIOS);
    const ciclo = () => {
      for (let i = 0; i < 3; i++) {
        const c = new SculptCreature(g, { detail: 'medio' });
        cena.add(c.root);
        const acessorios = defs.slice(i, i + 3).map((d) => ({ encaixe: d.encaixe, id: d.id, cor: d.cor }));
        c.setAparencia({ partes: {}, padrao: null, acessorios });
        for (let k = 0; k < 3; k++) {
          c.animate(FRAME, POSE);
          mem.desenhar(cena);
        }
        // Troca só a aparência: as peças antigas saem da placa.
        c.setAparencia({ partes: {}, padrao: null, acessorios: acessorios.slice(0, 1) });
        for (let k = 0; k < 3; k++) {
          c.animate(FRAME, POSE);
          mem.desenhar(cena);
        }
        expect(c.acessoriosMontados.length).toBe(1);
        cena.remove(c.root);
        c.dispose();
      }
    };
    ciclo();
    const depoisDoPrimeiro = mem.conta;
    for (let n = 0; n < 4; n++) ciclo();
    expect(mem.conta).toEqual(depoisDoPrimeiro);
  }, 120000);

  it('selvagens diferentes aparecendo e sumindo (rosto único, olho novo): a conta fica limitada e nada fica em uso', async () => {
    const { SculptCreature } = await import('../src/render/sculpt/sculptCreature');
    const mem = new MemoriaFalsa();
    const cena = new THREE.Scene();
    const olhos0 = texturasDeOlho();
    let maior = 0;
    for (let i = 0; i < 60; i++) {
      const c = new SculptCreature(genomeOf(hatch(CORE_IDS[i % CORE_IDS.length], 1000 + i * 7, BASE_IDS[i % BASE_IDS.length])), { detail: 'longe' });
      cena.add(c.root);
      for (let k = 0; k < 3; k++) {
        c.animate(FRAME, POSE);
        mem.desenhar(cena);
      }
      cena.remove(c.root);
      c.dispose();
      maior = Math.max(maior, mem.conta.texturas);
    }
    const olhos = texturasDeOlho();
    // Nenhum olho fica preso a um modelo que saiu; a reserva de olhos sem uso tem teto.
    expect(olhos.emUso).toBe(olhos0.emUso);
    expect(olhos.total - olhos.emUso).toBeLessThanOrEqual(OLHOS_DE_RESERVA);
    // Texturas na placa: rampa + padrões + reserva de olhos (sem a textura de ossos de quem já saiu).
    expect(mem.conta.texturas).toBeLessThanOrEqual(4 + OLHOS_DE_RESERVA);
    expect(maior).toBeLessThanOrEqual(5 + OLHOS_DE_RESERVA);
    // Geometrias: as do cache sem uso ficam na reserva; nenhuma fica presa a quem saiu.
    const geos = geometriasEmCache();
    expect(geos.emUso).toBe(0);
    expect(geos.total).toBeLessThanOrEqual(GEOMETRIAS_DE_RESERVA);
    expect(mem.conta.geometrias).toBeLessThanOrEqual(GEOMETRIAS_DE_RESERVA);
  }, 120000);
});
