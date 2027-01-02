import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { ACESSORIO_IDS, ACESSORIOS, AMOSTRAS, ENCAIXES, PADRAO_IDS } from '../src/data/aparencia';
import { designGenome } from '../src/systems/body';
import { WILD_SPECIES } from '../src/data/wild';
import { aparenciaPadrao, aplicarAparencia, pintar } from '../src/systems/aparencia';
import { glbPlan } from '../src/render/glb/glbPlan';
import { padraoParaPele, pecaDoAcessorio, posicaoDoEncaixe } from '../src/render/sculpt/acessorios';

/** Fase 36 no modelo 3D: tinta por parte, padrão na pele e acessórios de verdade (integração). */
describe('aparência no modelo 3D', () => {
  const def = WILD_SPECIES.rasteiro;
  const base = designGenome(def.look, def.body.base, def.body.stage, def.body.parts, 0);
  // O editor só aceita cores da paleta de amostras.
  const [c1, c2, c3] = [AMOSTRAS[2], AMOSTRAS[9], AMOSTRAS[14]];

  it('cor de uma parte vira tinta no genoma; as cores do corpo vão para a paleta', () => {
    let ap = pintar(aparenciaPadrao(), 'cauda', c1);
    ap = pintar(ap, 'corpo', c2);
    const g = aplicarAparencia(base, ap);
    expect(g.tint).toEqual({ cauda: c1 });
    expect(g.palette.body).toBe(c2);
    // Sem cor de parte, o genoma não ganha o campo (o modelo não muda de assinatura à toa).
    expect(aplicarAparencia(base, pintar(aparenciaPadrao(), 'corpo', c2)).tint).toBeUndefined();
  });

  it('a tinta muda a assinatura do modelo (o GLB é refeito com a cor nova)', () => {
    const a = glbPlan(aplicarAparencia(base, pintar(aparenciaPadrao(), 'cauda', c1)));
    const b = glbPlan(aplicarAparencia(base, pintar(aparenciaPadrao(), 'cauda', c3)));
    expect(a.signature).not.toBe(b.signature);
  });

  it('todo padrão tem uma textura de pele', () => {
    for (const id of PADRAO_IDS) {
      const p = padraoParaPele(id);
      expect(p.scale, id).toBeGreaterThan(0);
      expect([0, 1, 2], id).toContain(p.mode);
    }
  });

  it('todo acessório vira malha 3D com a cor dele, e cada encaixe tem um lugar', () => {
    for (const id of ACESSORIO_IDS) {
      const g = pecaDoAcessorio(id, ACESSORIOS[id].cor, 0.5);
      let malhas = 0;
      g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) malhas++;
      });
      expect(malhas, id).toBeGreaterThan(0);
      const box = new THREE.Box3().setFromObject(g);
      expect(box.isEmpty(), id).toBe(false);
    }
    for (const e of ENCAIXES) expect(posicaoDoEncaixe(e, 0.5, 0.7).every(Number.isFinite), e).toBe(true);
  });
});
