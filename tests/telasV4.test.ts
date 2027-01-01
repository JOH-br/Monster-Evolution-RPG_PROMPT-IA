import { describe, expect, it } from 'vitest';
import { BUFF_LABEL, ITEMS } from '../src/data/items';
import { MORADOR_IDS, MORADORES } from '../src/data/moradores';
import { RECEITA_IDS, RECEITAS } from '../src/data/receitas';
import { gostosRevelados } from '../src/ui/moradoresScreen';
import { fmtTempo, valorRecorde } from '../src/ui/placarScreen';
import { textoEfeito } from '../src/ui/v4comum';

describe('telas das fases 36 a 38 (partes sem DOM)', () => {
  it('o livro de receitas descreve o efeito de cada prato e poção', () => {
    for (const id of RECEITA_IDS) {
      const item = RECEITAS[id].resultado;
      const t = textoEfeito(item);
      expect(t.length, id).toBeGreaterThan(5);
      const buff = ITEMS[item].effect?.buff;
      if (buff) expect(t, id).toContain(BUFF_LABEL[buff.id]);
    }
    expect(textoEfeito('pocaoBrasa')).toMatch(/no frio/);
  });

  it('os gostos de um morador aparecem aos poucos', () => {
    for (const id of MORADOR_IDS) {
      expect(gostosRevelados(0, id)).toEqual({ amados: [], gosta: [], naoGosta: [] });
      expect(gostosRevelados(1, id).gosta).toEqual(MORADORES[id].gosta);
      expect(gostosRevelados(1, id).amados).toEqual([]);
      expect(gostosRevelados(2, id).amados).toEqual(MORADORES[id].amados);
    }
  });

  it('o placar mostra tempo, andar ou pontos conforme o modo', () => {
    expect(fmtTempo(412)).toBe('6:52');
    expect(fmtTempo(59)).toBe('0:59');
    expect(valorRecorde('chefes', 412)).toBe('6:52');
    expect(valorRecorde('semFim', 13)).toBe('andar 13');
    expect(valorRecorde('semana:2974', 4210)).toMatch(/^4.?210 pts$/);
  });
});
