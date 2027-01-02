/** Visual dos chefes novos (fase 32): cada rosto é próprio e cabe no orçamento; os efeitos montam no Node. */
import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { CHEFE_IDS, CHEFES } from '../src/data/chefes';
import {
  assinaturaDoRosto,
  COR_DEFESA,
  criarEscudo,
  criarNevoa,
  densidadeDaNevoa,
  descartar,
  montarRosto,
  posicoesDosOlhos,
  posicoesDosReflexos,
  triangulosDoRosto,
} from '../src/render/chefesNovos';

describe('rostos dos chefes novos', () => {
  const rostos = CHEFE_IDS.map((id) => ({ id, g: montarRosto(CHEFES[id].rosto, 0.5) }));

  it('as quatro malhas de rosto são diferentes entre si', () => {
    const sigs = rostos.map((r) => assinaturaDoRosto(r.g));
    expect(new Set(sigs).size).toBe(4);
  });

  it('o número de olhos sai dos dados (1 no Grilhão, 4 na Lumiara) e eles ficam na frente da cabeça', () => {
    for (const { id, g } of rostos) {
      const olhos: THREE.Object3D[] = [];
      g.traverse((o) => o.name === 'olho' && olhos.push(o));
      expect(olhos, id).toHaveLength(CHEFES[id].rosto.olhos.n);
      for (const p of posicoesDosOlhos(CHEFES[id].rosto.olhos, 0.5)) expect(p.z).toBeGreaterThan(0);
    }
    expect(CHEFES.grilhao.rosto.olhos.n).toBe(1);
    expect(CHEFES.lumiara.rosto.olhos.n).toBe(4);
  });

  it('cada rosto tem os enfeites dos dados e cabe no orçamento (até 3 mil triângulos)', () => {
    for (const { id, g } of rostos) {
      for (const e of CHEFES[id].rosto.extras) expect(g.getObjectByName(e), `${id}.${e}`).toBeDefined();
      expect(triangulosDoRosto(g)).toBeLessThan(3000);
      expect(triangulosDoRosto(g)).toBeGreaterThan(50);
    }
  });

  it('as bocas seguem a forma: bico no Altaneiro, grade no Grilhão', () => {
    const boca = (id: (typeof CHEFE_IDS)[number]) => rostos.find((r) => r.id === id)!.g.getObjectByName('boca')!;
    expect(boca('altaneiro').children.some((c) => (c as THREE.Mesh).geometry.type === 'ConeGeometry')).toBe(true);
    expect(boca('grilhao').children.filter((c) => (c as THREE.Mesh).geometry.type === 'BoxGeometry').length).toBeGreaterThanOrEqual(5);
  });

  it('descartar libera tudo sem erro', () => {
    for (const { g } of rostos) expect(() => descartar(g)).not.toThrow();
  });
});

describe('efeitos das mecânicas', () => {
  it('cores do aviso por defesa são distintas', () => {
    expect(new Set(Object.values(COR_DEFESA)).size).toBe(3);
  });

  it('reflexos: n + 1 posições no círculo, todas a 5 m do centro', () => {
    const ps = posicoesDosReflexos(10, -4, 3, 1234);
    expect(ps).toHaveLength(4);
    for (const p of ps) expect(Math.hypot(p.x - 10, p.z + 4)).toBeCloseTo(5, 6);
  });

  it('névoa e escudo montam; a névoa entra em 0,6 s e sai em 0,4 s', () => {
    expect(criarNevoa(20).children).toHaveLength(6);
    expect(criarEscudo(0xffe27a, 3).name).toBe('escudoElemental');
    expect(densidadeDaNevoa(true, 300)).toBeCloseTo(0.5, 9);
    expect(densidadeDaNevoa(true, 900)).toBe(1);
    expect(densidadeDaNevoa(false, 200)).toBeCloseTo(0.5, 9);
    expect(densidadeDaNevoa(false, 500)).toBe(0);
  });
});

describe('cena do chefe novo: começo da luta', () => {
  it('sem névoa no primeiro quadro (a névoa não pisca no começo de toda luta)', async () => {
    const { CenaChefeNovo } = await import('../src/render/chefesNovos');
    const cena = new CenaChefeNovo(0x88cc88, 7, 4);
    const dens = cena.atualizar({ cx: 0, cz: 0, y: 0, chefe: { x: 0, y: 0, z: 0 }, nevoa: false, escudo: false, ms: 0 });
    expect(dens).toBe(0);
    expect(cena.nevoa.visible).toBe(false);
    cena.descartarCena();
  });
});
