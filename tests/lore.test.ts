import { describe, expect, it } from 'vitest';
import { LORE, LORE_MAP } from '../src/data/lore';
import { QUEST_MAP } from '../src/data/quests';
import { RECEITAS } from '../src/data/receitas';
import { desbloquearLore, diario, fonteCumprida, loreCheck, loreTotal } from '../src/systems/lore';
import { makeSave, parseSave } from '../src/systems/save';
import { novaSessao } from './v4helpers';

describe('fase 37: diário de lore', () => {
  it('cerca de 25 páginas, ids únicos, textos originais e curtos, fontes que existem', () => {
    expect(LORE.length).toBeGreaterThanOrEqual(24);
    expect(new Set(LORE.map((d) => d.id)).size).toBe(LORE.length);
    for (const d of LORE) {
      expect(d.texto.length, d.id).toBeGreaterThan(40);
      expect(d.texto.length, d.id).toBeLessThanOrEqual(260);
      expect(d.pista.length).toBeGreaterThan(5);
      if (d.fonte.tipo === 'missao') expect(QUEST_MAP.has(d.fonte.quest), d.id).toBe(true);
      if (d.receita) expect(RECEITAS[d.receita]).toBeTruthy();
    }
    // Todo capítulo tem página.
    for (const c of diario(novaSessao())) expect(c.paginas.length, c.capitulo).toBeGreaterThan(0);
  });

  it('abre pelo bestiário (5 derrotados), chefes, totens, aldeias e missões, e ensina receitas', () => {
    const s = novaSessao();
    expect(loreCheck(s)).toEqual([]);
    s.kills.rasteiro = 4;
    expect(loreCheck(s)).toEqual([]);
    s.kills.rasteiro = 5;
    expect(loreCheck(s).map((d) => d.id)).toEqual(['criatura:rasteiro']);
    expect(s.extras.receitas).toContain('pocaoCoruja');
    s.world.bossWins.guardiaoGelo = 1;
    s.world.totems.push('ruinaOeste');
    s.world.villages.push('geada');
    s.world.quests.c4_circulo = { id: 'c4_circulo', state: 'entregue', progress: 1 };
    expect(loreCheck(s).map((d) => d.id).sort()).toEqual(['aldeia:geada', 'chefe:guardiaoGelo', 'circulo:anel', 'ruina:ruinaOeste']);
    // Não repete.
    expect(loreCheck(s)).toEqual([]);
  });

  it('masmorras abrem por evento (agente MAPA), uma vez só; id errado não abre nada', () => {
    const s = novaSessao();
    const m = LORE.filter((d) => d.fonte.tipo === 'evento');
    expect(m.length).toBe(4);
    for (const d of m) expect(fonteCumprida(s, d)).toBe(false);
    expect(desbloquearLore(s, 'masmorra:porta')?.id).toBe('masmorra:porta');
    expect(desbloquearLore(s, 'masmorra:porta')).toBeNull();
    expect(desbloquearLore(s, 'masmorra:nao-existe')).toBeNull();
    expect(s.extras.lore).toEqual(['masmorra:porta']);
  });

  it('as páginas vão no save; ids desconhecidos no save somem', () => {
    const s = novaSessao();
    desbloquearLore(s, 'masmorra:eco');
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)));
    raw.session.extras.lore.push('pagina:falsa');
    const back = parseSave(JSON.stringify(raw))!.session;
    expect(back.extras.lore).toEqual(['masmorra:eco']);
    expect(loreTotal()).toBe(LORE.length);
    expect(LORE_MAP.get('masmorra:eco')!.capitulo).toBe('masmorras');
  });
});
