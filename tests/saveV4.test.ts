import { describe, expect, it } from 'vitest';
import { RECEITAS_INICIAIS } from '../src/data/receitas';
import { hatch } from '../src/systems/monster';
import { createSession } from '../src/systems/session';
import { emptyExtras } from '../src/systems/extrasState';
import { makeSave, parseSave } from '../src/systems/save';
import { acceptQuest, offersFrom } from '../src/systems/quests';
import { addItem } from '../src/systems/inventory';

/** Um save da v3: o de hoje sem o campo `extras` (fases 36 a 38), com a campanha até o ato 3 e uma escolha da fase 32. */
function saveV3(): string {
  const s = createSession(hatch('rubro', 64, 'bipede'));
  s.monster.level = 24;
  s.wallet = 555;
  addItem(s.inventory, 'couro', 4);
  for (const id of ['c1_passos', 'c1_forja', 'c1_vale', 'c1_praga', 'c1_pipo', 'c1_guardiao', 'c2_geada', 'c2_oasis', 'c2_cristais', 'c2_escaldantes', 'c2_gelo', 'c2_brasa', 'c3_fenda', 'c3_ancestral', 'c3_vazio'])
    s.world.quests[id] = { id, state: 'entregue', progress: 1 };
  s.world.choices.v_festa = 1;
  s.buffs.push({ id: 'aquecido', remaining: 50 });
  const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 5, z: 6, facing: 1 }, 88)));
  delete raw.session.extras;
  return JSON.stringify(raw);
}

describe('fases 36 a 38: saves da v3 continuam abrindo', () => {
  it('um save da v3 abre com os valores iniciais: sem aparência escolhida, sem companheiro, receitas iniciais', () => {
    const data = parseSave(saveV3())!;
    expect(data).not.toBeNull();
    const e = data.session.extras;
    expect(e).toEqual(emptyExtras());
    expect(e.aparencia).toBeNull();
    expect(e.companheiro).toBeNull();
    expect(e.receitas).toEqual([...RECEITAS_INICIAIS]);
    expect(e.historia).toEqual({ final: null, ciclo: 0, vistos: [] });
    // O resto do save fica igual.
    expect(data.session.wallet).toBe(555);
    expect(data.session.world.choices).toEqual({ v_festa: 1 });
    expect(data.session.buffs).toEqual([{ id: 'aquecido', remaining: 50 }]);
    expect(data.player).toEqual({ x: 5, z: 6, facing: 1 });
  });

  it('depois de migrar, o ato 4 aparece com o Velho Tomo e pode começar', () => {
    const s = parseSave(saveV3())!.session;
    expect(offersFrom(s, 'guia').map((o) => o.def.id)).toContain('c4_silencio');
    expect(acceptQuest(s, 'c4_silencio').ok).toBe(true);
  });

  it('migrar e salvar de novo escreve o campo novo, e ele volta igual', () => {
    const once = parseSave(saveV3())!;
    once.session.extras.receitas.push('tortaMel');
    once.session.world.choices.c4_vale = 1;
    const again = parseSave(JSON.stringify(makeSave(once.session, once.player, 99)))!;
    expect(again.session.extras).toEqual(once.session.extras);
    expect(again.session.world.choices).toEqual({ v_festa: 1, c4_vale: 1 });
  });

  it('lixo no campo novo não impede o save de abrir', () => {
    for (const lixo of ['x', 42, null, [1, 2], { aparencia: 'rosa', companheiro: { especie: 'dragao' }, receitas: ['bolo'], historia: { final: 'nenhum', vistos: ['eco', 'eco', 'x'] }, afinidade: { ninguem: { pontos: 5 }, guia: { pontos: 900 } }, fim: { recordes: [{ modo: 'semFim', nome: 'A', pontos: 'muito' }] } }]) {
      const raw = JSON.parse(saveV3());
      raw.session.extras = lixo;
      const s = parseSave(JSON.stringify(raw))!.session;
      expect(s).toBeTruthy();
      expect(s.extras.aparencia).toBeNull();
      expect(s.extras.companheiro).toBeNull();
      expect(s.extras.receitas).toEqual([...RECEITAS_INICIAIS]);
      expect(s.extras.fim.recordes).toEqual([]);
      if (typeof lixo === 'object' && lixo && !Array.isArray(lixo)) {
        expect(s.extras.historia.vistos).toEqual(['eco']);
        expect(s.extras.afinidade).toEqual({ guia: { pontos: 100, conversa: -1, presente: -1, ultimos: [], marcos: [] } });
      }
    }
  });
});
