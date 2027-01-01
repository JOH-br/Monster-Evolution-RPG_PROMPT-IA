import { describe, expect, it } from 'vitest';
import { ITEMS } from '../src/data/items';
import { CORACOES_HISTORIA, GANHO, MORADOR_IDS, MORADORES } from '../src/data/moradores';
import { NPCS } from '../src/data/npcs';
import { FAIXA_VOZ, VOZ_ECO, VOZES } from '../src/data/vozes';
import { RECEITAS } from '../src/data/receitas';
import { addItem, countOf } from '../src/systems/inventory';
import { makeSave, parseSave } from '../src/systems/save';
import { DAY_SECONDS } from '../src/systems/training';
import {
  conversarHoje,
  coracoesDe,
  darPresente,
  diaDaSemana,
  ganharAfinidade,
  gostoDe,
  historiasAbertas,
  reacaoA,
  resumoMorador,
} from '../src/systems/afinidade';
import { novaSessao } from './v4helpers';

/** Um dia do jogo que não é o favorito de ninguém da lista (para contas sem o dobro). */
const diaComum = (npc: keyof typeof MORADORES): number => [0, 1, 2, 3, 4, 5, 6].find((d) => d !== MORADORES[npc].diaFavorito)! + 7;

describe('fase 37: dados dos moradores', () => {
  it('os 12 moradores têm gostos, dia favorito, 3 histórias e voz', () => {
    expect([...MORADOR_IDS].sort()).toEqual(Object.keys(NPCS).sort());
    for (const id of MORADOR_IDS) {
      const m = MORADORES[id];
      for (const it of [...m.amados, ...m.gosta, ...m.naoGosta]) expect(ITEMS[it], `${id}: ${it}`).toBeTruthy();
      // Uma faixa só por item.
      const todos = [...m.amados, ...m.gosta, ...m.naoGosta];
      expect(new Set(todos).size, id).toBe(todos.length);
      expect(m.diaFavorito).toBeGreaterThanOrEqual(0);
      expect(m.diaFavorito).toBeLessThan(7);
      expect(m.historias).toHaveLength(3);
      for (const h of m.historias) {
        expect(h.length, id).toBeGreaterThan(20);
        expect(h.length, `${id}: ${h}`).toBeLessThanOrEqual(220);
      }
      if (m.marco3.receita) expect(RECEITAS[m.marco3.receita]).toBeTruthy();
    }
  });

  it('cada morador tem um perfil de voz dentro das faixas, e não há dois iguais', () => {
    const vistos = new Set<string>();
    for (const id of MORADOR_IDS) {
      const v = VOZES[id];
      expect(v.altura).toBeGreaterThanOrEqual(FAIXA_VOZ.altura[0]);
      expect(v.altura).toBeLessThanOrEqual(FAIXA_VOZ.altura[1]);
      expect(v.variacao).toBeGreaterThanOrEqual(FAIXA_VOZ.variacao[0]);
      expect(v.variacao).toBeLessThanOrEqual(FAIXA_VOZ.variacao[1]);
      expect(v.ritmo).toBeGreaterThanOrEqual(FAIXA_VOZ.ritmo[0]);
      expect(v.ritmo).toBeLessThanOrEqual(FAIXA_VOZ.ritmo[1]);
      expect(v.pausa).toBeGreaterThanOrEqual(FAIXA_VOZ.pausa[0]);
      expect(v.pausa).toBeLessThanOrEqual(FAIXA_VOZ.pausa[1]);
      expect(v.brilho).toBeGreaterThanOrEqual(0);
      expect(v.brilho).toBeLessThanOrEqual(1);
      vistos.add(JSON.stringify(v));
    }
    expect(vistos.size).toBe(MORADOR_IDS.length);
    expect(vistos.has(JSON.stringify(VOZ_ECO))).toBe(false);
  });
});

describe('fase 37: afinidade', () => {
  it('conversa do dia: +2 uma vez por dia', () => {
    const s = novaSessao();
    s.clock = 3 * DAY_SECONDS;
    expect(conversarHoje(s, 'bruma')!.depois).toBe(GANHO.conversa);
    expect(conversarHoje(s, 'bruma')).toBeNull();
    s.clock += DAY_SECONDS;
    expect(conversarHoje(s, 'bruma')!.depois).toBe(GANHO.conversa * 2);
  });

  it('presentes em faixas, um por dia, e o item some da bolsa', () => {
    const s = novaSessao();
    s.clock = diaComum('bruma') * DAY_SECONDS;
    addItem(s.inventory, 'peixe', 3);
    addItem(s.inventory, 'areiaVitrea', 3);
    expect(gostoDe('bruma', 'peixe')).toBe('amado');
    const r = darPresente(s, 'bruma', 'peixe');
    expect(r.ok).toBe(true);
    expect(r.reacao).toBe('amado');
    expect(r.ganho).toBe(GANHO.amado);
    expect(countOf(s.inventory, 'peixe')).toBe(2);
    expect(darPresente(s, 'bruma', 'peixe').ok).toBe(false);
    s.clock += DAY_SECONDS;
    if (diaDaSemana(Math.floor(s.clock / DAY_SECONDS)) === MORADORES.bruma.diaFavorito) s.clock += DAY_SECONDS;
    const n = darPresente(s, 'bruma', 'areiaVitrea');
    expect(n.reacao).toBe('naoGosta');
    expect(n.ganho).toBe(GANHO.naoGosta);
  });

  it('o mesmo item repetido cai uma faixa, e não baixa de zero', () => {
    const s = novaSessao();
    addItem(s.inventory, 'peixe', 5);
    let dia = 7;
    const proximoDiaComum = () => {
      do dia++;
      while (diaDaSemana(dia) === MORADORES.bruma.diaFavorito);
      s.clock = dia * DAY_SECONDS;
    };
    proximoDiaComum();
    expect(darPresente(s, 'bruma', 'peixe').reacao).toBe('amado');
    proximoDiaComum();
    expect(reacaoA(s, 'bruma', 'peixe')).toBe('gosta');
    expect(darPresente(s, 'bruma', 'peixe').ganho).toBe(GANHO.gosta);
    const zero = novaSessao();
    addItem(zero.inventory, 'areiaVitrea', 1);
    expect(darPresente(zero, 'bruma', 'areiaVitrea').mudanca!.depois).toBe(0);
  });

  it('no dia favorito o ganho dobra', () => {
    const s = novaSessao();
    s.clock = (14 + MORADORES.zaira.diaFavorito) * DAY_SECONDS;
    addItem(s.inventory, 'sucoGelado', 1);
    expect(darPresente(s, 'zaira', 'sucoGelado').ganho).toBe(GANHO.amado * 2);
  });

  it('runa não é presente', () => {
    const s = novaSessao();
    addItem(s.inventory, 'runaForca', 1);
    expect(darPresente(s, 'ferreiro', 'runaForca').ok).toBe(false);
  });

  it('corações abrem as 3 histórias e entregam os presentes de 3 e 5 corações uma vez', () => {
    const s = novaSessao();
    expect(historiasAbertas(s, 'bruma')).toEqual([]);
    const a = ganharAfinidade(s, 'bruma', 20);
    expect(a.coracoesNovos).toBe(1);
    expect(a.historiasNovas).toEqual([MORADORES.bruma.historias[0]]);
    const b = ganharAfinidade(s, 'bruma', 40);
    expect(coracoesDe(s, 'bruma')).toBe(3);
    expect(b.historiasNovas).toEqual([MORADORES.bruma.historias[1]]);
    expect(s.extras.receitas).toContain('peixeBrasa');
    expect(b.notas.join()).toMatch(/Peixe na brasa/);
    const c = ganharAfinidade(s, 'bruma', 100);
    expect(coracoesDe(s, 'bruma')).toBe(5);
    expect(c.historiasNovas).toEqual([MORADORES.bruma.historias[2]]);
    expect(countOf(s.inventory, MORADORES.bruma.marco5[0])).toBe(MORADORES.bruma.marco5[1]);
    expect(ganharAfinidade(s, 'bruma', 5).notas).toEqual([]);
    expect(historiasAbertas(s, 'bruma')).toHaveLength(3);
    expect(resumoMorador(s, 'bruma')).toMatchObject({ pontos: 100, coracoes: 5, historias: 3 });
    expect(CORACOES_HISTORIA).toEqual([1, 3, 5]);
  });

  it('com a receita já conhecida, o marco de 3 corações dá o item', () => {
    const s = novaSessao();
    s.extras.receitas.push('peixeBrasa');
    ganharAfinidade(s, 'bruma', 60);
    expect(countOf(s.inventory, 'peixe')).toBe(MORADORES.bruma.marco3.item[1]);
  });

  it('a afinidade vai no save e volta', () => {
    const s = novaSessao();
    addItem(s.inventory, 'chaQuente', 1);
    s.clock = diaComum('guia') * DAY_SECONDS;
    darPresente(s, 'guia', 'chaQuente');
    ganharAfinidade(s, 'guia', 55);
    const back = parseSave(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)))!.session;
    expect(back.extras.afinidade.guia).toEqual(s.extras.afinidade.guia);
  });
});
