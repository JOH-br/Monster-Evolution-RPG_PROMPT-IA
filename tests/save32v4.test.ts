/** Fase 32 (§14): saves antigos abrem e os campos novos (chefes novos, reações descobertas) vão e voltam. */
import { describe, expect, it } from 'vitest';
import { hatch } from '../src/systems/monster';
import { makeSave, parseSave } from '../src/systems/save';
import { createSession } from '../src/systems/session';
import { registrarVitoria } from '../src/systems/chefes';
import { registrarReacao } from '../src/systems/reacoes';

/** Um save de antes desta entrega: o de hoje sem os campos novos. */
function saveAntigo(): string {
  const s = createSession(hatch('rubro', 31, 'bipede'));
  s.wallet = 77;
  s.world.bossWins.guardiaoVale = 2;
  const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 12, z: -8, facing: 0.5 }, 99)));
  delete raw.session.world.chefes;
  delete raw.session.world.reacoes;
  return JSON.stringify(raw);
}

describe('saves com os chefes novos e as reações', () => {
  it('um save antigo abre, no mesmo lugar, com os campos novos vazios', () => {
    const d = parseSave(saveAntigo())!;
    expect(d).not.toBeNull();
    expect(d.player).toEqual({ x: 12, z: -8, facing: 0.5 });
    expect(d.session.world.chefes).toEqual({});
    expect(d.session.world.reacoes).toEqual([]);
    expect(d.session.world.bossWins.guardiaoVale).toBe(2);
    expect(d.session.wallet).toBe(77);
  });

  it('vitórias e reações vão no save e voltam iguais', () => {
    const d = parseSave(saveAntigo())!;
    const w = d.session.world;
    expect(registrarVitoria(w, 'grilhao')).toBe(true);
    expect(registrarVitoria(w, 'grilhao')).toBe(false);
    expect(registrarReacao(w, 'vapor')).toBe(true);
    expect(registrarReacao(w, 'vapor')).toBe(false);
    registrarReacao(w, 'eclipse');
    const de = parseSave(JSON.stringify(makeSave(d.session, d.player, 100)))!;
    expect(de.session.world.chefes).toEqual({ grilhao: 2 });
    expect(de.session.world.reacoes).toEqual(['vapor', 'eclipse']);
  });

  it('lixo nos campos novos não derruba o save: vira o padrão', () => {
    const raw = JSON.parse(saveAntigo());
    raw.session.world.chefes = { grilhao: 'muito', lumiara: 3, inventado: 5 };
    raw.session.world.reacoes = ['vapor', 'vapor', 'naoExiste', 7];
    const w = parseSave(JSON.stringify(raw))!.session.world;
    expect(w.chefes).toEqual({ lumiara: 3 });
    expect(w.reacoes).toEqual(['vapor']);
  });
});
