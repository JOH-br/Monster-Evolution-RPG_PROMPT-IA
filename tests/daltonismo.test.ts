import { describe, expect, it } from 'vitest';
import {
  CONTRASTE_MINIMO,
  CORES_ANTIGAS,
  CORES_SEMANTICAS,
  FUNDO_PAINEL,
  GRUPOS_DE_COR,
  MODOS_DALTONISMO,
  PALETAS,
  contraste,
  deltaE,
  simular,
  trocarCor,
  usarModoDaltonismo,
  variaveisCss,
  type ModoDaltonismo,
} from '../src/core/daltonismo';

/** Falhas de uma paleta vista por alguém com o tipo `visao` de daltonismo. */
function falhas(paleta: ModoDaltonismo, visao: ModoDaltonismo): string[] {
  const P = PALETAS[paleta];
  const sim = (c: (typeof CORES_SEMANTICAS)[number]) => simular(P[c], visao);
  const out: string[] = [];
  for (const c of CORES_SEMANTICAS) if (contraste(sim(c), FUNDO_PAINEL) < CONTRASTE_MINIMO) out.push(`contraste ${c}`);
  for (const g of GRUPOS_DE_COR)
    for (let i = 0; i < g.cores.length; i++)
      for (let j = i + 1; j < g.cores.length; j++) if (deltaE(sim(g.cores[i]), sim(g.cores[j])) < g.minimo) out.push(`${g.id}: ${g.cores[i]} ~ ${g.cores[j]}`);
  return out;
}

describe('daltonismo (fase 39)', () => {
  it('a razão de contraste segue a WCAG (preto × branco = 21, igual × igual = 1)', () => {
    expect(contraste('#000000', '#ffffff')).toBeCloseTo(21, 5);
    expect(contraste('#777777', '#777777')).toBe(1);
    expect(contraste('#767676', '#ffffff')).toBeCloseTo(4.54, 1);
  });

  it('a simulação leva vermelho e verde para perto na protanopia e na deuteranopia, e não no normal', () => {
    const [r, g] = ['#d62728', '#2ca02c'];
    expect(deltaE(r, g)).toBeGreaterThan(60);
    expect(deltaE(simular(r, 'protanopia'), simular(g, 'protanopia'))).toBeLessThan(deltaE(r, g) / 2);
    expect(deltaE(simular(r, 'deuteranopia'), simular(g, 'deuteranopia'))).toBeLessThan(deltaE(r, g) / 2);
    // Na tritanopia, azul e amarelo se aproximam mais que vermelho e verde.
    expect(deltaE(simular('#1f77b4', 'tritanopia'), simular('#2ca02c', 'tritanopia'))).toBeLessThan(deltaE('#1f77b4', '#2ca02c'));
    expect(simular('#ffffff', 'protanopia')).toBe('#ffffff');
  });

  for (const modo of MODOS_DALTONISMO) {
    it(`modo ${modo}: todas as cores de status passam contraste ${CONTRASTE_MINIMO}:1 e se separam nos grupos`, () => {
      expect(falhas(modo, modo)).toEqual([]);
    });
  }

  it('a paleta normal falha em cada tipo de daltonismo (é por isso que os modos existem)', () => {
    for (const visao of ['protanopia', 'deuteranopia', 'tritanopia'] as const) expect(falhas('nenhum', visao).length).toBeGreaterThan(0);
  });

  it('as paletas têm todas as cores e viram variáveis CSS', () => {
    for (const modo of MODOS_DALTONISMO) for (const c of CORES_SEMANTICAS) expect(PALETAS[modo][c]).toMatch(/^#[0-9a-f]{6}$/);
    expect(variaveisCss('protanopia')['--cor-mapa-chefe']).toBe(PALETAS.protanopia.mapaChefe);
  });

  it('os efeitos 3D trocam as cores de sentido (avisos de golpe, elementos) e deixam as outras', () => {
    usarModoDaltonismo('deuteranopia');
    expect(trocarCor(0xff3b30)).toBe(parseInt(PALETAS.deuteranopia.esquivavel.slice(1), 16));
    expect(trocarCor(0x123456)).toBe(0x123456);
    usarModoDaltonismo('nenhum');
    for (const [c] of CORES_ANTIGAS) expect(trocarCor(c)).toBe(c);
  });
});
