import { describe, expect, it } from 'vitest';
import { PECA_IDS, PECAS } from '../src/data/decoracao';
import { MASMORRAS } from '../src/data/masmorras';
import { hatch } from '../src/systems/monster';
import { addItem, countOf } from '../src/systems/inventory';
import { abrirBauDaMasmorra, catalogoParaTela, concluirMasmorra, contextoToca, criarMundo, decorar, guardarPeca, mundoDoSave } from '../src/systems/mundo';
import { createSession } from '../src/systems/session';
import { makeSave, parseSave } from '../src/systems/save';
import {
  bonusDescanso,
  colocarPeca,
  confortoDaToca,
  criarToca,
  gradeDaToca,
  motivoParaNaoColocar,
  TOCA_H,
  TOCA_MAX_PECAS,
  TOCA_PORTA,
  TOCA_W,
  tocaDoSave,
  tudoAlcancavel,
  type ContextoToca,
} from '../src/systems/toca';
import { chaoDoEspaco } from '../src/world/espacos';

/** Contexto com estoque à vontade e tudo liberado. */
function farto(): ContextoToca {
  return {
    quantos: () => 99,
    gastar: () => {},
    chefes: ['guardiaoVale', 'guardiaoGelo', 'guardiaoBrasa', 'vazio'],
    masmorras: ['grutaMusgo', 'observatorio'],
    ovos: 5,
  };
}

describe('Toca: regras de decoração', () => {
  it('starts with the straw bed against the north wall, reachable from the door', () => {
    const t = criarToca();
    expect(t.pecas).toEqual([{ peca: 'camaPalha', i: 1, j: 0, rot: 0 }]);
    expect(tudoAlcancavel(t.pecas)).toBe(true);
  });

  it('keeps pieces inside the room and without overlap in the same layer', () => {
    const t = criarToca();
    expect(motivoParaNaoColocar(t, { peca: 'mesaPedra', i: TOCA_W - 1, j: 3, rot: 0 })).toBe('fora');
    expect(motivoParaNaoColocar(t, { peca: 'banquinho', i: 2, j: 0, rot: 0 })).toBe('sobrepoe');
    // Tapete embaixo da cama: camadas diferentes, pode.
    expect(motivoParaNaoColocar(t, { peca: 'tapeteFibra', i: 1, j: 0, rot: 0 })).toBeNull();
  });

  it('puts wall pieces only against a wall and never on the door', () => {
    const t = criarToca();
    expect(motivoParaNaoColocar(t, { peca: 'lanternaAmbar', i: 5, j: 4, rot: 0 })).toBe('parede');
    expect(motivoParaNaoColocar(t, { peca: 'lanternaAmbar', i: 5, j: 0, rot: 0 })).toBeNull();
    expect(motivoParaNaoColocar(t, { peca: 'estanteRaiz', i: 0, j: 3, rot: 1 })).toBeNull();
    // Girada errado: a estante de 2 ladrilhos atravessaria a sala.
    expect(motivoParaNaoColocar(t, { peca: 'estanteRaiz', i: 0, j: 3, rot: 0 })).toBe('parede');
    expect(motivoParaNaoColocar(t, { peca: 'lanternaAmbar', i: TOCA_PORTA.i, j: TOCA_PORTA.j, rot: 0 })).toBe('porta');
  });

  it('keeps the door and the tile in front of it free of furniture', () => {
    const t = criarToca();
    expect(motivoParaNaoColocar(t, { peca: 'banquinho', i: TOCA_PORTA.i, j: TOCA_PORTA.j - 1, rot: 0 })).toBe('porta');
    expect(motivoParaNaoColocar(t, { peca: 'tapeteCouro', i: TOCA_PORTA.i - 1, j: TOCA_PORTA.j - 1, rot: 0 })).toBeNull();
  });

  it('never lets the player wall off a piece of furniture', () => {
    const t = criarToca();
    const ctx = farto();
    // Uma fileira de móveis que fecha a cama (linha 1, de ponta a ponta) é recusada no último ladrilho.
    let recusou = false;
    for (let i = 0; i < TOCA_W; i++) {
      const m = colocarPeca(t, { peca: 'banquinho', i, j: 1, rot: 0 }, ctx);
      if (m === 'tranca') recusou = true;
    }
    expect(recusou).toBe(true);
    expect(tudoAlcancavel(t.pecas)).toBe(true);
  });

  it('caps the room at 40 pieces', () => {
    const t = criarToca();
    const ctx = farto();
    const ok = (c: Parameters<typeof colocarPeca>[1]) => expect(colocarPeca(t, c, ctx)).toBeNull();
    for (let i = 2; i < TOCA_W; i++) ok({ peca: 'lanternaAmbar', i, j: 0, rot: 0 });
    for (let j = 1; j < TOCA_H; j++) ok({ peca: 'lanternaAmbar', i: 0, j, rot: 0 });
    for (let j = 1; j < TOCA_H; j++) ok({ peca: 'lanternaAmbar', i: TOCA_W - 1, j, rot: 0 });
    for (const [i, j] of [
      [2, 2],
      [4, 2],
      [6, 2],
      [8, 2],
      [2, 4],
      [4, 4],
      [6, 4],
      [8, 4],
      [2, 6],
      [4, 6],
      [8, 6],
    ])
      ok({ peca: 'tapeteFibra', i, j, rot: 0 });
    expect(t.pecas.length).toBe(TOCA_MAX_PECAS);
    expect(motivoParaNaoColocar(t, { peca: 'banquinho', i: 5, j: 5, rot: 0 })).toBe('limite');
  });
});

describe('Toca: custo, requisito e guardadas', () => {
  it('pays the cost from the bag, or refuses without materials', () => {
    const s = createSession(hatch('rubro', 4, 'bipede'));
    expect(decorar(s.mundo, s.inventory, [], { peca: 'tapeteFibra', i: 4, j: 4, rot: 0 })).toBe('custo');
    addItem(s.inventory, 'fibra', 5);
    expect(decorar(s.mundo, s.inventory, [], { peca: 'tapeteFibra', i: 4, j: 4, rot: 0 })).toBeNull();
    expect(countOf(s.inventory, 'fibra')).toBe(2);
  });

  it('asks for the boss, the dungeon or the egg before a trophy', () => {
    const m = criarMundo();
    const inv = createSession(hatch('rubro', 4, 'bipede')).inventory;
    expect(decorar(m, inv, [], { peca: 'trofeuVale', i: 4, j: 0, rot: 0 })).toBe('requisito');
    expect(decorar(m, inv, ['guardiaoVale'], { peca: 'trofeuVale', i: 4, j: 0, rot: 0 })).toBeNull();
    // Troféu é único.
    expect(decorar(m, inv, ['guardiaoVale'], { peca: 'trofeuVale', i: 5, j: 0, rot: 0 })).toBe('custo');
    expect(decorar(m, inv, [], { peca: 'estatuaMusgo', i: 4, j: 4, rot: 0 })).toBe('requisito');
    concluirMasmorra(m, 'grutaMusgo');
    expect(decorar(m, inv, [], { peca: 'estatuaMusgo', i: 4, j: 4, rot: 0 })).toBeNull();
    expect(decorar(m, inv, [], { peca: 'ninhoVazio', i: 8, j: 4, rot: 0 })).toBe('requisito');
    m.ovos = 1;
    expect(decorar(m, inv, [], { peca: 'ninhoVazio', i: 8, j: 4, rot: 0 })).toBeNull();
  });

  it('keeps a removed piece to place again for free', () => {
    const s = createSession(hatch('rubro', 4, 'bipede'));
    addItem(s.inventory, 'fibra', 2);
    expect(decorar(s.mundo, s.inventory, [], { peca: 'banquinho', i: 6, j: 3, rot: 0 })).toBeNull();
    expect(countOf(s.inventory, 'fibra')).toBe(0);
    expect(guardarPeca(s.mundo, s.mundo.toca.pecas.length - 1)).toBe(true);
    expect(s.mundo.toca.guardadas.banquinho).toBe(1);
    expect(decorar(s.mundo, s.inventory, [], { peca: 'banquinho', i: 2, j: 5, rot: 0 })).toBeNull();
    expect(s.mundo.toca.guardadas.banquinho).toBe(0);
  });

  it('lists what is missing for each piece on the screen', () => {
    const s = createSession(hatch('rubro', 4, 'bipede'));
    const lista = catalogoParaTela(s.mundo, s.inventory, []);
    expect(lista.length).toBe(PECA_IDS.length);
    expect(lista.find((l) => l.id === 'trofeuVazio')!.falta).toBe('Vença o chefe.');
    expect(lista.find((l) => l.id === 'tapeteFibra')!.falta).toBe('Faltam materiais.');
  });

  it('every catalogue piece has a sane size, comfort and either a cost or a requirement', () => {
    expect(PECA_IDS.length).toBe(24);
    for (const id of PECA_IDS) {
      const p = PECAS[id];
      expect(p.w).toBeGreaterThan(0);
      expect(p.d).toBeGreaterThan(0);
      expect(p.conforto).toBeGreaterThan(0);
      if (p.origem === 'trofeu') expect(p.requisito).toBeDefined();
      else if (p.origem !== 'inicial') expect(p.custo.length).toBeGreaterThan(0);
      if (p.camada === 'parede') expect(p.d).toBe(1);
    }
  });
});

describe('Toca: conforto e espaço', () => {
  it('adds comfort per piece, halves repeats, rewards variety and light, and caps at 100', () => {
    const t = criarToca();
    const base = confortoDaToca(t);
    expect(base).toBe(PECAS.camaPalha.conforto + 3);
    const ctx = farto();
    colocarPeca(t, { peca: 'fogareiro', i: 8, j: 3, rot: 0 }, ctx);
    expect(confortoDaToca(t)).toBe(base + PECAS.fogareiro.conforto + 2);
    colocarPeca(t, { peca: 'fogareiro', i: 10, j: 3, rot: 0 }, ctx);
    expect(confortoDaToca(t)).toBe(base + PECAS.fogareiro.conforto * 1.5 + 4);
    expect(bonusDescanso(100)).toBe(1.5);
    expect(bonusDescanso(500)).toBe(1.5);
    expect(bonusDescanso(0)).toBe(1);
  });

  it('gives the game a ground: furniture is solid, the door gap is open', () => {
    const t = criarToca();
    const g = gradeDaToca(t);
    expect(g.solido(TOCA_PORTA.i + 1, TOCA_H + 1)).toBe(false);
    expect(g.solido(TOCA_PORTA.i, TOCA_H + 1)).toBe(true);
    expect(g.solido(2, 1)).toBe(true); // a cama
    expect(g.solido(5, 5)).toBe(false);
    expect(chaoDoEspaco(g).heightAt(0, 0)).toBe(0);
  });
});

describe('Toca e masmorras no save', () => {
  it('saves the decoration and brings it back the same', () => {
    const s = createSession(hatch('rubro', 4, 'bipede'));
    const ctx = farto();
    const m = s.mundo;
    colocarPeca(m.toca, { peca: 'tapeteCouro', i: 3, j: 3, rot: 1 }, ctx);
    colocarPeca(m.toca, { peca: 'estanteRaiz', i: TOCA_W - 1, j: 2, rot: 1 }, ctx);
    colocarPeca(m.toca, { peca: 'pedraEstelar', i: 9, j: 6, rot: 0 }, ctx);
    m.toca.guardadas.banquinho = 2;
    concluirMasmorra(m, 'fendaVentos');
    abrirBauDaMasmorra(m, 'fendaVentos', s.inventory, MASMORRAS.fendaVentos.recompensa);
    m.ovos = 3;
    const back = parseSave(JSON.stringify(makeSave(s, { x: 1, z: 2, facing: 0 }, 5)))!;
    expect(back.session.mundo).toEqual(m);
  });

  it('opens an old save without the field with a fresh den and nothing done', () => {
    const s = createSession(hatch('rubro', 4, 'bipede'));
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 30, z: -12, facing: 1 }, 5)));
    delete raw.session.mundo;
    const back = parseSave(JSON.stringify(raw))!;
    expect(back.player).toEqual({ x: 30, z: -12, facing: 1 });
    expect(back.session.mundo).toEqual(criarMundo());
  });

  it('drops unknown or invalid pieces and clamps junk', () => {
    const t = tocaDoSave({
      pecas: [
        { peca: 'camaPalha', i: 1, j: 0, rot: 0 },
        { peca: 'tronoDeOuro', i: 3, j: 3, rot: 0 },
        { peca: 'banquinho', i: 99, j: 3, rot: 0 },
        { peca: 'banquinho', i: 2, j: 0, rot: 0 },
        { peca: 'lanternaAmbar', i: 5, j: 5, rot: 0 },
      ],
      guardadas: { banquinho: 3, outra: 2, mesaPedra: -4 },
    });
    expect(t.pecas).toEqual([{ peca: 'camaPalha', i: 1, j: 0, rot: 0 }]);
    expect(t.guardadas).toEqual({ banquinho: 3 });
    expect(mundoDoSave('lixo')).toEqual(criarMundo());
    expect(mundoDoSave({ masmorras: { grutaMusgo: { feita: true }, inventada: { feita: true } }, ovos: -3 }).masmorras).toEqual({
      grutaMusgo: { feita: true, bau: false },
    });
  });

  it('gives a dungeon chest once', () => {
    const s = createSession(hatch('rubro', 4, 'bipede'));
    const got = abrirBauDaMasmorra(s.mundo, 'grutaMusgo', s.inventory, MASMORRAS.grutaMusgo.recompensa);
    expect(got.length).toBe(2);
    expect(abrirBauDaMasmorra(s.mundo, 'grutaMusgo', s.inventory, MASMORRAS.grutaMusgo.recompensa)).toEqual([]);
    expect(concluirMasmorra(s.mundo, 'grutaMusgo')).toBe(true);
    expect(concluirMasmorra(s.mundo, 'grutaMusgo')).toBe(false);
    expect(contextoToca(s.mundo, s.inventory, []).masmorras).toEqual(['grutaMusgo']);
  });
});
