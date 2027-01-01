import { describe, expect, it } from 'vitest';
import { ACESSORIO_IDS, ACESSORIOS, AMOSTRAS, PADRAO_IDS, PADROES } from '../src/data/aparencia';
import { ACHIEVEMENT_MAP } from '../src/data/achievements';
import { genomeOf, hatch } from '../src/systems/monster';
import { createSession } from '../src/systems/session';
import { makeSave, parseSave } from '../src/systems/save';
import { emptyProfile } from '../src/systems/profile';
import { acessorioLiberado, aparenciaPadrao, aplicarAparencia, detalhesVisuais, escolherPadrao, limparPresos, padraoLiberado, pintar, vestir } from '../src/systems/aparencia';
import { amostraMaisPerto, sanitizeAparencia } from '../src/systems/extrasState';

const perfilCom = (...ids: string[]) => {
  const p = emptyProfile();
  for (const id of ids) p.unlocked[id] = { at: 1, monster: 'Teste' };
  return p;
};

describe('fase 36: dados da aparência', () => {
  it('cada acessório e cada padrão preso vem de uma conquista que existe', () => {
    for (const id of ACESSORIO_IDS) expect(ACHIEVEMENT_MAP.has(ACESSORIOS[id].fonte), id).toBe(true);
    for (const id of PADRAO_IDS) if (PADROES[id].fonte) expect(ACHIEVEMENT_MAP.has(PADROES[id].fonte!), id).toBe(true);
  });

  it('as amostras são cores válidas e distintas', () => {
    expect(new Set(AMOSTRAS).size).toBe(AMOSTRAS.length);
    for (const c of AMOSTRAS) expect(c).toBeGreaterThanOrEqual(0);
    expect(amostraMaisPerto(0xfefefe)).toBe(0xf4efe2);
  });
});

describe('fase 36: regras do editor', () => {
  it('sem aparência (null) o genoma volta igual', () => {
    const g = genomeOf(hatch('rubro', 5, 'bipede'));
    expect(aplicarAparencia(g, null)).toBe(g);
    expect(detalhesVisuais(null)).toEqual({ partes: {}, padrao: null, acessorios: [] });
  });

  it('as cores trocam só a paleta: forma, partes e rosto continuam do genoma', () => {
    const g = genomeOf(hatch('rubro', 5, 'bipede'));
    let ap = pintar(aparenciaPadrao(), 'corpo', 0x9a6cff);
    ap = pintar(ap, 'nucleo', 0xffd34d);
    ap = pintar(ap, 'chifres', 0xc8452c);
    const out = aplicarAparencia(g, ap);
    expect(out.palette.body).toBe(0x9a6cff);
    expect(out.palette.core).toBe(0xffd34d);
    expect(out.glow).toBe(0xffd34d);
    expect(out.palette.belly).toBe(g.palette.belly);
    expect(out.parts).toEqual(g.parts);
    expect(out.shape).toEqual(g.shape);
    expect(out.base).toBe(g.base);
    expect(detalhesVisuais(ap).partes).toEqual({ chifres: 0xc8452c });
    expect(pintar(ap, 'corpo', null).cores.corpo).toBeUndefined();
  });

  it('cor fora da lista cai para a amostra mais perto', () => {
    expect(pintar(aparenciaPadrao(), 'corpo', 0x9b6dfe).cores.corpo).toBe(0x9a6cff);
  });

  it('acessório só com a conquista; veste no encaixe certo e tira com o mesmo clique', () => {
    const sem = emptyProfile();
    expect(acessorioLiberado(sem, 'cachecol')).toBe(false);
    expect(vestir(aparenciaPadrao(), sem, 'cachecol').ok).toBe(false);
    const p = perfilCom('hipotermia', 'podio');
    let r = vestir(aparenciaPadrao(), p, 'cachecol');
    expect(r.ok).toBe(true);
    expect(r.ap.acessorios.pescoco).toBe('cachecol');
    // Outro do mesmo encaixe troca.
    r = vestir(r.ap, p, 'medalha');
    expect(r.ap.acessorios.pescoco).toBe('medalha');
    r = vestir(r.ap, p, 'medalha');
    expect(r.ap.acessorios.pescoco).toBeUndefined();
  });

  it('padrões presos pedem a conquista', () => {
    const p = emptyProfile();
    expect(padraoLiberado(p, 'listras')).toBe(true);
    expect(padraoLiberado(p, 'escamas')).toBe(false);
    expect(escolherPadrao(aparenciaPadrao(), p, 'escamas').ok).toBe(false);
    expect(escolherPadrao(aparenciaPadrao(), perfilCom('mutante'), 'escamas').ap.padrao).toBe('escamas');
  });

  it('limparPresos tira o que o perfil não libera', () => {
    const p = perfilCom('hipotermia', 'mutante');
    const ap = { ...vestir(aparenciaPadrao(), p, 'cachecol').ap, padrao: 'escamas' as const };
    const limpa = limparPresos(ap, emptyProfile());
    expect(limpa.acessorios).toEqual({});
    expect(limpa.padrao).toBe('liso');
  });

  it('sanitizador: lixo vira null; acessório no encaixe errado sai; intensidade fica na faixa', () => {
    expect(sanitizeAparencia('x')).toBeNull();
    const ap = sanitizeAparencia({ cores: { corpo: 0x9a6cff, nada: 3, barriga: 'azul' }, padrao: 'xadrez', intensidade: 9, acessorios: { cabeca: 'cachecol', pescoco: 'laco' } })!;
    expect(ap.cores).toEqual({ corpo: 0x9a6cff });
    expect(ap.padrao).toBe('liso');
    expect(ap.intensidade).toBe(1);
    expect(ap.acessorios).toEqual({ pescoco: 'laco' });
  });
});

describe('fase 36: a aparência vai no save e volta igual', () => {
  it('ida e volta pelo save', () => {
    const s = createSession(hatch('rubro', 9, 'quadrupede'));
    const p = perfilCom('hipotermia', 'mutante');
    let ap = pintar(aparenciaPadrao(), 'corpo', 0x2f5e2a);
    ap = pintar(ap, 'cauda', 0xffd34d);
    ap = escolherPadrao(ap, p, 'escamas').ap;
    ap = { ...ap, corPadrao: 0xff7bb5, intensidade: 0.8 };
    ap = vestir(ap, p, 'cachecol').ap;
    s.extras.aparencia = ap;
    const back = parseSave(JSON.stringify(makeSave(s, { x: 1, z: 2, facing: 0 }, 5)))!;
    expect(back.session.extras.aparencia).toEqual(ap);
  });

  it('um save sem aparência escolhida volta com null', () => {
    const s = createSession(hatch('rubro', 9, 'quadrupede'));
    const back = parseSave(JSON.stringify(makeSave(s, { x: 1, z: 2, facing: 0 }, 5)))!;
    expect(back.session.extras.aparencia).toBeNull();
  });
});
