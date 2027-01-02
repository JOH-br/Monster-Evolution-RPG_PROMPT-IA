/**
 * Chefes novos (fase 32, §14): dados, rostos distintos, cada mecânica e a simulação com semente fixa
 * (1000 lutas por chefe e perfil, no nível recomendado).
 */
import { describe, expect, it } from 'vitest';
import { mulberry32 } from '../src/core/rng';
import { BOSSES, BOSS_IDS } from '../src/data/bosses';
import { CHEFE_IDS, CHEFES, CRIATURAS_CHEFES, isChefeId, statsDoChefe, type ChefeId } from '../src/data/chefes';
import { ARENAS_31 } from '../src/data/lugares31';
import { JANELAS, POSTURA } from '../src/data/combate2';
import { PART_SLOTS, PARTS } from '../src/data/body';
import { avisoDe, exposto, golpeDe, golpeNoChefe, iniciarLuta, passoChefe, responderImpacto, RUGIDO_MS, type LutaChefe } from '../src/systems/chefes';
import { marcaDe, novoRegistro, type RegistroMarcas } from '../src/systems/reacoes';
import type { EventoCombate2 } from '../src/systems/eventosCombate';
import { PERFIS, taxaChefe } from './helpers/simChefe';

const rng = mulberry32(5);

/** Avança a luta até acontecer a ação do chefe (ou até o limite). Devolve os eventos todos. */
function ate(l: LutaChefe, reg: RegistroMarcas, acao: string, limite = 60000): EventoCombate2[] {
  const evs: EventoCombate2[] = [];
  for (let t = 0; t < limite; t += 50) {
    const r = passoChefe(l, 50, rng, reg);
    evs.push(...r.eventos);
    if (r.eventos.some((e) => e.tipo === 'chefe' && e.acao === acao)) return evs;
  }
  throw new Error(`sem ${acao}`);
}

/** Espera o próximo golpe `id` cair e devolve o impacto. */
function proximoImpacto(l: LutaChefe, reg: RegistroMarcas, id: string, limite = 60000) {
  for (let t = 0; t < limite; t += 50) {
    const r = passoChefe(l, 50, rng, reg);
    const imp = r.impactos.find((i) => i.golpe.id === id);
    if (imp) return imp;
  }
  throw new Error(`sem ${id}`);
}

describe('dados dos chefes novos', () => {
  it('quatro chefes: dois de bioma novo (pântano e planalto) e dois de masmorra, cada um na arena do MAPA', () => {
    expect(CHEFE_IDS).toHaveLength(4);
    const locais = CHEFE_IDS.map((id) => CHEFES[id].local);
    expect(
      locais
        .filter((l) => l.tipo === 'bioma')
        .map((l) => (l as { bioma: string }).bioma)
        .sort(),
    ).toEqual(['pantano', 'planalto']);
    expect(locais.filter((l) => l.tipo === 'masmorra')).toHaveLength(2);
    for (const id of CHEFE_IDS) {
      const a = ARENAS_31[CHEFES[id].arenaId];
      expect(CHEFES[id].posicao).toEqual({ x: a.x, z: a.z });
      expect(CHEFES[id].arena).toBe(a.raio);
      const l = CHEFES[id].local;
      if (l.tipo === 'masmorra') expect(a.masmorra).toBe(l.masmorra);
      else expect(a.onde === 'mundo' && a.bioma === l.bioma).toBe(true);
    }
    expect(new Set(CHEFE_IDS.map((id) => CHEFES[id].arenaId)).size).toBe(4);
    expect(isChefeId('lumiara')).toBe(true);
    expect(isChefeId('guardiaoVale')).toBe(false);
  });

  it('nomes originais, diferentes dos guardiões e entre si', () => {
    const nomes = new Set([...BOSS_IDS.map((b) => BOSSES[b].name), ...CHEFE_IDS.map((c) => CHEFES[c].nome)]);
    expect(nomes.size).toBe(BOSS_IDS.length + CHEFE_IDS.length);
    for (const id of CHEFE_IDS) {
      expect(CHEFES[id].titulo.length).toBeGreaterThan(5);
      expect(CHEFES[id].intro.length).toBeGreaterThan(20);
      expect(CHEFES[id].dicas.length).toBeGreaterThanOrEqual(2);
    }
  });

  it('cada golpe das fases existe; todo chefe tem golpe aparável e golpe que pede esquiva', () => {
    for (const id of CHEFE_IDS) {
      const d = CHEFES[id];
      for (const f of d.fases) for (const g of f.golpes) expect(d.golpes[g], `${id}.${g}`).toBeDefined();
      const golpes = Object.values(d.golpes);
      expect(golpes.some((g) => g!.defesa === 'aparavel')).toBe(true);
      expect(golpes.some((g) => g!.defesa === 'esquivavel')).toBe(true);
      for (const g of golpes) {
        expect(g!.aviso).toBeGreaterThanOrEqual(500);
        if (g!.acertos > 1) expect(g!.intervalo).toBeGreaterThanOrEqual(150);
      }
      expect(d.fases[0].em).toBe(1);
      for (let i = 1; i < d.fases.length; i++) expect(d.fases[i].em).toBeLessThan(d.fases[i - 1].em);
    }
  });

  it('o corpo de cada chefe usa partes que existem e o crescimento por nível é o do guardião', () => {
    for (const id of CHEFE_IDS) {
      const c = CRIATURAS_CHEFES[id];
      for (const slot of PART_SLOTS) {
        const p = c.body.parts[slot];
        if (p) expect(PARTS[p].slot).toBe(slot);
      }
      const a = statsDoChefe(id, CHEFES[id].nivel);
      const b = statsDoChefe(id, CHEFES[id].nivel + 5);
      expect(b.vida).toBeGreaterThan(a.vida);
      expect(b.ataque).toBeGreaterThan(a.ataque);
    }
  });

  it('cada chefe tem rosto próprio: olhos, boca, pele e enfeites não se repetem', () => {
    const chave = (id: ChefeId) => {
      const r = CHEFES[id].rosto;
      return [r.olhos.n, r.olhos.forma, r.olhos.pupila, r.boca.forma, r.pele];
    };
    for (let i = 0; i < CHEFE_IDS.length; i++)
      for (let j = i + 1; j < CHEFE_IDS.length; j++) {
        const a = chave(CHEFE_IDS[i]);
        const b = chave(CHEFE_IDS[j]);
        const iguais = a.filter((v, k) => v === b[k]).length;
        expect(iguais, `${CHEFE_IDS[i]} x ${CHEFE_IDS[j]}`).toBeLessThanOrEqual(1);
        const ea = CHEFES[CHEFE_IDS[i]].rosto.extras;
        const eb = CHEFES[CHEFE_IDS[j]].rosto.extras;
        expect(ea.filter((x) => eb.includes(x))).toEqual([]);
      }
  });
});

describe('regras comuns', () => {
  it('a marca do próprio elemento aparece logo e volta a cada tanto: uma magia de outro elemento reage', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('grilhao', { ref: { lado: 'selvagem', id: 9 } });
    passoChefe(l, 50, rng, reg);
    expect(marcaDe(reg, 9, l.tempo)?.elemento).toBe('terra');
    const r = golpeNoChefe(l, reg, { dano: 10, elemento: 'fogo', postura: 0 }, rng);
    expect(r.reacao?.id).toBe('brasa');
    expect(marcaDe(reg, 9, l.tempo)).toBeNull();
    for (let t = 0; t < CHEFES.grilhao.marcaCada; t += 50) passoChefe(l, 50, rng, reg);
    expect(marcaDe(reg, 9, l.tempo)?.elemento).toBe('terra');
  });

  it('o aviso do assistido dura 35% a mais', () => {
    const l = iniciarLuta('lumiara');
    const a = iniciarLuta('lumiara', { assistido: true });
    const g = golpeDe(l, 'raio');
    expect(avisoDe(l, g)).toBe(g.aviso);
    expect(avisoDe(a, g)).toBe(Math.round(g.aviso * (1 + JANELAS.assistido.avisoExtra)));
  });

  it('troca de fase: ruge por 1,6 s sem levar dano e avisa a fase nova', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('altaneiro');
    l.vida = l.vidaMax * 0.49;
    const evs = passoChefe(l, 50, rng, reg).eventos;
    expect(evs).toContainEqual({ tipo: 'chefe', chefe: 'altaneiro', acao: 'fase', fase: 1 });
    expect(golpeNoChefe(l, reg, { dano: 100, elemento: null, postura: 0 }, rng).dano).toBe(0);
    for (let t = 0; t < RUGIDO_MS; t += 50) passoChefe(l, 50, rng, reg);
    expect(golpeNoChefe(l, reg, { dano: 100, elemento: null, postura: 0 }, rng).dano).toBeGreaterThan(0);
  });

  it('vencer: a vida chega a zero e a luta para', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('grilhao');
    passoChefe(l, 50, rng, reg);
    l.postura.quebradaAte = 1e9;
    golpeNoChefe(l, reg, { dano: 1e6, elemento: null, postura: 0 }, rng);
    expect(l.vencido).toBe(true);
    expect(passoChefe(l, 50, rng, reg).impactos).toEqual([]);
  });
});

describe('Brumagoa: névoa', () => {
  it('na névoa não leva dano e só ataca com o bote (esquivável)', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('brumagoa');
    ate(l, reg, 'escondeu');
    expect(golpeNoChefe(l, reg, { dano: 100, elemento: 'fogo', postura: 10 }, rng).dano).toBe(0);
    const imp = proximoImpacto(l, reg, 'bote', 5000);
    expect(imp.golpe.defesa).toBe('esquivavel');
  });

  it('esquiva perfeita no bote a revela e a deixa exposta (×1,5) por 2,5 s', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('brumagoa');
    ate(l, reg, 'escondeu');
    const imp = proximoImpacto(l, reg, 'bote', 5000);
    const r = responderImpacto(l, imp, 'esquivaPerfeita');
    expect(r.eventos.map((e) => (e as { acao?: string }).acao)).toEqual(['revelou', 'exposto']);
    expect(exposto(l)).toBe(true);
    expect(golpeNoChefe(l, reg, { dano: 100, elemento: null, postura: 0 }, rng).mult).toBe(POSTURA.expostoMult);
  });

  it('no assistido a névoa dura menos (4 s contra 6 s na primeira fase)', () => {
    const medir = (assistido: boolean) => {
      const reg = novoRegistro();
      const l = iniciarLuta('brumagoa', { assistido });
      ate(l, reg, 'escondeu');
      const ini = l.tempo;
      for (let t = 0; t < 20000; t += 50) {
        const r = passoChefe(l, 50, rng, reg);
        if (r.eventos.some((e) => e.tipo === 'chefe' && e.acao === 'revelou')) return l.tempo - ini;
      }
      return Infinity;
    };
    const normal = medir(false);
    const ajuda = medir(true);
    expect(normal).toBeGreaterThanOrEqual(6000);
    expect(ajuda).toBeGreaterThanOrEqual(4000);
    expect(ajuda).toBeLessThan(normal);
  });

  it('a Tempestade (água e vento) espanta a névoa por 10 s', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('brumagoa');
    passoChefe(l, 50, rng, reg);
    expect(golpeNoChefe(l, reg, { dano: 10, elemento: 'vento', postura: 0 }, rng).reacao?.id).toBe('tempestade');
    const evs: EventoCombate2[] = [];
    for (let t = 0; t < 9000; t += 50) evs.push(...passoChefe(l, 50, rng, reg).eventos);
    expect(evs.some((e) => e.tipo === 'chefe' && e.acao === 'escondeu')).toBe(false);
  });
});

describe('Altaneiro: voo', () => {
  it('no ar leva só 35%; esquiva perfeita no mergulho o crava no chão, exposto', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('altaneiro');
    ate(l, reg, 'voou');
    expect(golpeNoChefe(l, reg, { dano: 100, elemento: null, postura: 0 }, rng).mult).toBeCloseTo(0.35, 9);
    const imp = proximoImpacto(l, reg, 'mergulho', 120000);
    const r = responderImpacto(l, imp, 'esquivaPerfeita');
    expect(r.eventos.map((e) => (e as { acao?: string }).acao)).toEqual(['cravou', 'exposto']);
    expect(l.voo.noAr).toBe(false);
    expect(golpeNoChefe(l, reg, { dano: 100, elemento: null, postura: 0 }, rng).mult).toBe(1.5);
  });

  it('penas-lâmina aparadas voltam com metade do dano', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('altaneiro');
    ate(l, reg, 'voou');
    const imp = proximoImpacto(l, reg, 'penas', 120000);
    const vida = l.vida;
    const r = responderImpacto(l, imp, 'aparado');
    expect(r.refletido).toBeCloseTo(imp.dano * 0.5, 9);
    expect(vida - l.vida).toBeCloseTo(imp.dano * 0.5, 9);
  });
});

describe('Grilhão: guarda e postura', () => {
  it('de guarda leva 15% (70% no assistido); aparar a corrente enche a postura; quebrada, leva ×1,5', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('grilhao');
    passoChefe(l, 50, rng, reg);
    expect(golpeNoChefe(l, reg, { dano: 100, elemento: null, postura: 0 }, rng).mult).toBeCloseTo(0.15, 9);
    const a = iniciarLuta('grilhao', { assistido: true });
    passoChefe(a, 50, rng, reg);
    expect(golpeNoChefe(a, novoRegistro(), { dano: 100, elemento: null, postura: 0 }, rng).mult).toBeCloseTo(0.7, 9);
    // Aparando tudo (a corrente de três e o martelo), a guarda quebra em duas rodadas.
    let quebrou = false;
    for (let t = 0; t < 30000 && !quebrou; t += 50) {
      for (const imp of passoChefe(l, 50, rng, reg).impactos) {
        const r = responderImpacto(l, imp, 'aparado');
        quebrou ||= r.eventos.some((e) => e.tipo === 'chefe' && e.acao === 'guardaQuebrada');
      }
    }
    expect(quebrou).toBe(true);
    expect(golpeNoChefe(l, reg, { dano: 100, elemento: null, postura: 0 }, rng).mult).toBe(1.5);
  });

  it('o Quebra-guarda conta a postura dobrada contra a guarda', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('grilhao');
    passoChefe(l, 50, rng, reg);
    golpeNoChefe(l, reg, { dano: 10, elemento: null, postura: 20, quebraGuarda: true }, rng);
    expect(l.postura.valor).toBe(40);
    golpeNoChefe(l, reg, { dano: 10, elemento: null, postura: 20 }, rng);
    expect(l.postura.valor).toBe(60);
  });
});

describe('Lumiara: espelhos e escudo', () => {
  it('três reflexos (dois no assistido); só a verdadeira leva dano; aparar o raio quebra um e reflete', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('lumiara');
    ate(l, reg, 'espelhos');
    expect(l.espelhos.copias).toBe(3);
    const a = iniciarLuta('lumiara', { assistido: true });
    ate(a, novoRegistro(), 'espelhos');
    expect(a.espelhos.copias).toBe(2);
    let reflexos = 0;
    for (let i = 0; i < 400; i++) if (golpeNoChefe(l, reg, { dano: 1, elemento: null, postura: 0 }, rng).reflexo) reflexos++;
    expect(reflexos / 400).toBeGreaterThan(0.68);
    expect(reflexos / 400).toBeLessThan(0.82);
    const imp = proximoImpacto(l, reg, 'raio', 20000);
    const r = responderImpacto(l, imp, 'aparado');
    expect(l.espelhos.copias).toBe(2);
    expect(r.refletido).toBeCloseTo(imp.dano * 0.4, 9);
  });

  it('qualquer reação quebra um espelho (os reflexos têm a marca) e o escudo de luz', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('lumiara');
    ate(l, reg, 'espelhos');
    passoChefe(l, 50, rng, reg);
    const r = golpeNoChefe(l, reg, { dano: 10, elemento: 'sombra', postura: 0 }, rng);
    expect(r.reacao?.id).toBe('eclipse');
    expect(l.espelhos.copias).toBe(2);
    // Segunda fase: escudo de luz deixa passar 20% até uma reação.
    const m = iniciarLuta('lumiara');
    m.vida = m.vidaMax * 0.59;
    const reg2 = novoRegistro();
    ate(m, reg2, 'escudo');
    expect(golpeNoChefe(m, reg2, { dano: 100, elemento: null, postura: 0 }, rng).mult).toBeCloseTo(0.2, 9);
    for (let t = 0; t < CHEFES.lumiara.marcaCada && !marcaDe(reg2, 0, m.tempo); t += 50) passoChefe(m, 50, rng, reg2);
    const q = golpeNoChefe(m, reg2, { dano: 100, elemento: 'fogo', postura: 0 }, rng);
    expect(q.reacao?.id).toBe('clarao');
    expect(q.eventos.some((e) => e.tipo === 'chefe' && e.acao === 'escudoQuebrado')).toBe(true);
    expect(m.escudo.ativo).toBe(false);
  });

  it('no assistido o escudo cai sozinho depois de 7 s', () => {
    const reg = novoRegistro();
    const l = iniciarLuta('lumiara', { assistido: true });
    l.vida = l.vidaMax * 0.59;
    ate(l, reg, 'escudo');
    const ini = l.tempo;
    ate(l, reg, 'escudoQuebrado');
    expect(l.tempo - ini).toBeGreaterThanOrEqual(7000);
    expect(l.tempo - ini).toBeLessThan(7100);
  });
});

describe('simulação: 1000 lutas por chefe, semente fixa, no nível recomendado', () => {
  it('a mesma semente dá as mesmas lutas', () => {
    const a = taxaChefe('brumagoa', PERFIS.atento, 40);
    const b = taxaChefe('brumagoa', PERFIS.atento, 40);
    expect(a).toEqual(b);
  });

  for (const id of CHEFE_IDS) {
    it(`${CHEFES[id].nome}: atento vence de 50% a 80%; casual no assistido vence 60% ou mais; sem as mecânicas novas, 10% ou menos`, () => {
      const atento = taxaChefe(id, PERFIS.atento);
      const casual = taxaChefe(id, PERFIS.casual);
      const parado = taxaChefe(id, PERFIS.parado, 300);
      if (process.env.MER_MEDIR) console.log(id, atento, casual, parado);
      expect(atento.taxa).toBeGreaterThanOrEqual(0.5);
      expect(atento.taxa).toBeLessThanOrEqual(0.8);
      expect(casual.taxa).toBeGreaterThanOrEqual(0.6);
      expect(parado.taxa).toBeLessThanOrEqual(0.1);
      // As mecânicas aparecem de verdade nas lutas.
      expect(atento.aparos + atento.perfeitas).toBeGreaterThan(1);
      expect(atento.reacoes).toBeGreaterThan(2);
    }, 120_000);
  }
});
