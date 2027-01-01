import { describe, expect, it } from 'vitest';
import { BUFF_EFFECT, BUFF_LABEL, ITEMS } from '../src/data/items';
import { ESTACOES, RECEITA_IDS, RECEITAS, RECEITAS_INICIAIS } from '../src/data/receitas';
import { hatch } from '../src/systems/monster';
import { consume, createSession, tickBuffs, toleranceMods, type Session } from '../src/systems/session';
import { addItem, countOf } from '../src/systems/inventory';
import { cozinhar, estacaoPerto, faltasDe, livro, modificadoresDeEfeito } from '../src/systems/culinaria';
import { makeSave, parseSave } from '../src/systems/save';

function cozinheiro(): Session {
  const s = createSession(hatch('rubro', 21, 'bipede'));
  s.extras.receitas = [...RECEITA_IDS];
  // Com fome, sede e machucado, para que qualquer prato "ajude".
  s.monster.survival.fome = 20;
  s.monster.survival.sede = 20;
  s.monster.hp = 1;
  return s;
}

function comIngredientes(s: Session, id: (typeof RECEITA_IDS)[number]): void {
  for (const [item, n] of RECEITAS[id].ingredientes) addItem(s.inventory, item, n);
}

describe('fase 36: receitas', () => {
  it('são 13, cada uma dá um item de consumo com um efeito nomeado e duração', () => {
    expect(RECEITA_IDS).toHaveLength(13);
    for (const id of RECEITA_IDS) {
      const r = RECEITAS[id];
      const item = ITEMS[r.resultado];
      expect(item.kind, id).toBe('consumivel');
      expect(item.effect?.buff, id).toBeTruthy();
      expect(BUFF_LABEL[item.effect!.buff!.id]).toBeTruthy();
      expect(item.effect!.buff!.seconds).toBeGreaterThan(0);
      expect(item.effect!.buff!.seconds).toBeLessThanOrEqual(600);
      for (const [ing] of r.ingredientes) expect(ITEMS[ing], `${id}: ${ing}`).toBeTruthy();
    }
    expect(RECEITAS_INICIAIS.length).toBeGreaterThan(0);
  });

  for (const id of RECEITA_IDS) {
    it(`${RECEITAS[id].nome}: cozinha na estação certa, gasta os ingredientes, e o efeito dura o tempo do item`, () => {
      const s = cozinheiro();
      const r = RECEITAS[id];
      const outra = r.estacao === 'fogueira' ? 'caldeirao' : 'fogueira';
      expect(cozinhar(s, id, r.estacao).ok).toBe(false); // sem ingredientes
      comIngredientes(s, id);
      expect(faltasDe(s, id)).toEqual([]);
      expect(cozinhar(s, id, outra).ok).toBe(false);
      expect(cozinhar(s, id, null).ok).toBe(false);
      const res = cozinhar(s, id, r.estacao);
      expect(res.ok, res.message).toBe(true);
      expect(countOf(s.inventory, r.resultado)).toBe(1);
      for (const [ing] of r.ingredientes) expect(countOf(s.inventory, ing), ing).toBe(0);
      expect(s.extras.cozinhados).toBe(1);
      // Comer liga o efeito com a duração do item.
      const buff = ITEMS[r.resultado].effect!.buff!;
      expect(consume(s, r.resultado).ok).toBe(true);
      const b = s.buffs.find((x) => x.id === buff.id)!;
      expect(b.remaining).toBe(buff.seconds);
      // Antes de acabar, o efeito vale; depois, some.
      tickBuffs(s, buff.seconds - 1);
      expect(s.buffs.some((x) => x.id === buff.id)).toBe(true);
      expect(tickBuffs(s, 2)).toContain(buff.id);
      expect(s.buffs.some((x) => x.id === buff.id)).toBe(false);
    });
  }

  it('receita desconhecida não cozinha', () => {
    const s = createSession(hatch('rubro', 21, 'bipede'));
    expect(s.extras.receitas).toEqual([...RECEITAS_INICIAIS]);
    comIngredientes(s, 'pocaoCoruja');
    expect(cozinhar(s, 'pocaoCoruja', 'caldeirao').ok).toBe(false);
  });

  it('o livro mostra as conhecidas primeiro', () => {
    const s = createSession(hatch('rubro', 21, 'bipede'));
    const l = livro(s);
    expect(l.slice(0, RECEITAS_INICIAIS.length).every((x) => x.conhecida)).toBe(true);
    expect(l).toHaveLength(13);
  });
});

describe('fase 36: efeitos de verdade', () => {
  it('frio e calor entram na tolerância (toleranceMods)', () => {
    const s = cozinheiro();
    const base = toleranceMods(s);
    comIngredientes(s, 'pocaoBrasa');
    cozinhar(s, 'pocaoBrasa', 'caldeirao');
    consume(s, 'pocaoBrasa');
    expect(toleranceMods(s).cold).toBe(base.cold + 30);
    comIngredientes(s, 'pocaoOrvalho');
    cozinhar(s, 'pocaoOrvalho', 'caldeirao');
    consume(s, 'pocaoOrvalho');
    expect(toleranceMods(s).heat).toBe(base.heat + 30);
  });

  it('nadar mais, ver no escuro, pulo, defesa, dano, fome, energia e regeneração', () => {
    const s = cozinheiro();
    const m0 = modificadoresDeEfeito(s);
    expect(m0).toMatchObject({ nado: 1, dano: 1, defesa: 1, pulo: 1, fome: 1, energia: 1, regen: 0, visaoNoturna: false, quedaLenta: false });
    for (const b of ['folego', 'coruja', 'pluma', 'casca', 'furia', 'fartura', 'mente', 'regenerando'] as const) s.buffs.push({ id: b, remaining: 60 });
    const m = modificadoresDeEfeito(s);
    expect(m.nado).toBeCloseTo(1 + BUFF_EFFECT.folego.nado!);
    expect(m.visaoNoturna).toBe(true);
    expect(m.pulo).toBeCloseTo(1.4);
    expect(m.quedaLenta).toBe(true);
    expect(m.defesa).toBeCloseTo(1.2);
    expect(m.dano).toBeCloseTo(1.15);
    expect(m.fome).toBeCloseTo(0.6);
    expect(m.energia).toBeCloseTo(1.5);
    expect(m.regen).toBeCloseTo(1.5);
  });

  it('beber de novo renova o tempo e não soma o efeito', () => {
    const s = cozinheiro();
    for (let i = 0; i < 2; i++) {
      comIngredientes(s, 'pocaoFolego');
      cozinhar(s, 'pocaoFolego', 'caldeirao');
    }
    consume(s, 'pocaoFolego');
    tickBuffs(s, 100);
    consume(s, 'pocaoFolego');
    expect(s.buffs.filter((b) => b.id === 'folego')).toHaveLength(1);
    expect(s.buffs[0].remaining).toBe(480);
    expect(modificadoresDeEfeito(s).nado).toBeCloseTo(1.6);
  });

  it('os efeitos ativos vão no save e voltam', () => {
    const s = cozinheiro();
    s.buffs.push({ id: 'coruja', remaining: 300 });
    const back = parseSave(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)))!.session;
    expect(back.buffs).toEqual([{ id: 'coruja', remaining: 300 }]);
  });
});

describe('fase 36: estações', () => {
  it('fogueira e caldeirão da clareira; o forno da Geada só depois de construído', () => {
    const s = createSession(hatch('rubro', 21, 'bipede'));
    const fog = ESTACOES.find((e) => e.id === 'fogueiraClareira')!;
    const cal = ESTACOES.find((e) => e.id === 'caldeiraoTomo')!;
    const forno = ESTACOES.find((e) => e.id === 'fornoGeada')!;
    expect(estacaoPerto(s, fog.x + 1, fog.z)).toBe('fogueira');
    expect(estacaoPerto(s, cal.x, cal.z + 1)).toBe('caldeirao');
    expect(estacaoPerto(s, 50, 50)).toBeNull();
    expect(estacaoPerto(s, forno.x, forno.z)).toBeNull();
    s.world.builds.geada = ['forno'];
    expect(estacaoPerto(s, forno.x, forno.z)).toBe('fogueira');
  });
});
