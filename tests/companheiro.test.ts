import { describe, expect, it } from 'vitest';
import { hatch } from '../src/systems/monster';
import { createSession, type Session } from '../src/systems/session';
import { addItem, countOf } from '../src/systems/inventory';
import { makeSave, parseSave } from '../src/systems/save';
import {
  ajudarSelvagem,
  COMPANHEIRO,
  companheiroAlvejavel,
  convidarCompanheiro,
  dispensarCompanheiro,
  ferirCompanheiro,
  itemParaNecessidade,
  necessidadeDe,
  passoCompanheiro,
  sincronizarNivel,
  type AlvoVisivel,
} from '../src/systems/companheiro';
import { genomaDoSelvagem } from '../src/systems/extrasState';

function comAjudado(s?: Session, id = 7): Session {
  const ss = s ?? createSession(hatch('rubro', 3, 'bipede'));
  addItem(ss.inventory, 'erva', 5);
  const r = ajudarSelvagem(ss, { id, species: 'rasteiro', level: 4 }, 'ferido');
  expect(r.ok).toBe(true);
  return ss;
}

const ctx = (px: number, pz: number, inimigos: AlvoVisivel[] = [], dt = 0.1) => ({ px, pz, dt, velocidade: 6, inimigos });

describe('fase 36: selvagens em necessidade', () => {
  it('é determinístico e acontece em cerca de 12% dos selvagens', () => {
    expect(necessidadeDe(5, 3)).toBe(necessidadeDe(5, 3));
    let n = 0;
    for (let id = 0; id < 2000; id++) if (necessidadeDe(id, 11)) n++;
    expect(n / 2000).toBeGreaterThan(0.08);
    expect(n / 2000).toBeLessThan(0.16);
  });

  it('cada necessidade pede um item, e sem o item não dá', () => {
    expect(itemParaNecessidade('geadinho', 'faminto')).toBe('peixe');
    expect(itemParaNecessidade('rasteiro', 'sedento')).toBe('cantil');
    const s = createSession(hatch('rubro', 3, 'bipede'));
    expect(ajudarSelvagem(s, { id: 1, species: 'escaldante', level: 5 }, 'faminto').ok).toBe(false);
    addItem(s.inventory, 'carneTostada', 1);
    expect(ajudarSelvagem(s, { id: 1, species: 'escaldante', level: 5 }, 'faminto').ok).toBe(true);
    expect(countOf(s.inventory, 'carneTostada')).toBe(0);
    expect(s.extras.ajudados).toHaveLength(1);
    expect(s.extras.ajudadosTotal).toBe(1);
  });

  it('a lista de ajudados guarda só os 6 mais novos', () => {
    const s = createSession(hatch('rubro', 3, 'bipede'));
    addItem(s.inventory, 'erva', 10);
    for (let i = 0; i < 8; i++) ajudarSelvagem(s, { id: i, species: 'rasteiro', level: 2 }, 'ferido');
    expect(s.extras.ajudados).toHaveLength(6);
    expect(s.extras.ajudadosTotal).toBe(8);
  });
});

describe('fase 36: o companheiro', () => {
  it('nunca há mais de um: o segundo convite pede troca, e a troca devolve o antigo à lista', () => {
    const s = comAjudado();
    comAjudado(s, 11);
    const [a, b] = s.extras.ajudados;
    expect(convidarCompanheiro(s, a.uid, 0, 0).ok).toBe(true);
    expect(s.extras.companheiro?.uid).toBe(a.uid);
    const r = convidarCompanheiro(s, b.uid, 0, 0);
    expect(r.ok).toBe(false);
    expect(s.extras.companheiro?.uid).toBe(a.uid);
    expect(convidarCompanheiro(s, b.uid, 0, 0, true).ok).toBe(true);
    expect(s.extras.companheiro?.uid).toBe(b.uid);
    expect(s.extras.ajudados.map((x) => x.uid)).toContain(a.uid);
    expect(s.extras.ajudados.map((x) => x.uid)).not.toContain(b.uid);
    expect(dispensarCompanheiro(s)).toBe(true);
    expect(s.extras.companheiro).toBeNull();
    expect(s.extras.ajudados).toHaveLength(2);
  });

  it('segue o jogador e para perto dele', () => {
    const s = comAjudado();
    convidarCompanheiro(s, s.extras.ajudados[0].uid, 0, 0);
    const c = s.extras.companheiro!;
    c.x = 0;
    c.z = 0;
    for (let i = 0; i < 100; i++) passoCompanheiro(c, ctx(20, 0));
    const d = Math.hypot(c.x - 20, c.z);
    expect(d).toBeLessThanOrEqual(COMPANHEIRO.longe + 0.01);
    expect(d).toBeGreaterThanOrEqual(COMPANHEIRO.perto - 0.01);
    expect(c.estado).toBe('segue');
  });

  it('aparece ao lado do jogador quando fica muito para trás', () => {
    const s = comAjudado();
    convidarCompanheiro(s, s.extras.ajudados[0].uid, 0, 0);
    const c = s.extras.companheiro!;
    const r = passoCompanheiro(c, ctx(200, 200));
    expect(r.teleportou).toBe(true);
    expect(Math.hypot(c.x - 200, c.z - 200)).toBeLessThan(3);
  });

  it('luta: vai até o hostil perto do jogador e morde com recarga', () => {
    const s = comAjudado();
    convidarCompanheiro(s, s.extras.ajudados[0].uid, 0, 0);
    const c = s.extras.companheiro!;
    const lobo: AlvoVisivel = { id: 42, x: 6, z: 0, hostil: true, vivo: true };
    const mordidas: number[] = [];
    for (let i = 0; i < 60; i++) {
      const r = passoCompanheiro(c, ctx(0, 0, [lobo]));
      if (r.mordida) mordidas.push(i);
      expect(r.mordida?.alvo ?? 42).toBe(42);
    }
    expect(c.estado).toBe('luta');
    expect(mordidas.length).toBeGreaterThanOrEqual(3);
    // 6 s de passos de 0,1 s com recarga de 1,4 s: no máximo 5 mordidas.
    expect(mordidas.length).toBeLessThanOrEqual(5);
    for (let i = 1; i < mordidas.length; i++) expect(mordidas[i] - mordidas[i - 1]).toBeGreaterThanOrEqual(14);
  });

  it('prefere quem está mordendo o jogador e nunca persegue longe dele', () => {
    const s = comAjudado();
    convidarCompanheiro(s, s.extras.ajudados[0].uid, 0, 0);
    const c = s.extras.companheiro!;
    const perto: AlvoVisivel = { id: 1, x: 3, z: 0, hostil: true, vivo: true };
    const mordendo: AlvoVisivel = { id: 2, x: -5, z: 0, hostil: true, vivo: true, mordendoJogador: true };
    passoCompanheiro(c, ctx(0, 0, [perto, mordendo]));
    expect(c.alvo).toBe(2);
    const longe: AlvoVisivel = { id: 3, x: 30, z: 0, hostil: true, vivo: true };
    passoCompanheiro(c, ctx(0, 0, [longe]));
    expect(c.alvo).toBeNull();
    expect(c.estado).toBe('segue');
  });

  it('desmaia com vida 0, não é alvo nem luta, e volta em 30 s com metade da vida', () => {
    const s = comAjudado();
    convidarCompanheiro(s, s.extras.ajudados[0].uid, 0, 0);
    const c = s.extras.companheiro!;
    expect(ferirCompanheiro(c, c.maxHp * 100)).toBe(true);
    expect(c.estado).toBe('desmaiado');
    expect(companheiroAlvejavel(c)).toBe(false);
    expect(ferirCompanheiro(c, 10)).toBe(false);
    const lobo: AlvoVisivel = { id: 9, x: 1, z: 0, hostil: true, vivo: true };
    let voltou = false;
    for (let t = 0; t < 29; t++) {
      const r = passoCompanheiro(c, ctx(5, 5, [lobo], 1));
      expect(r.mordida).toBeNull();
      voltou ||= r.voltou;
    }
    expect(voltou).toBe(false);
    const r = passoCompanheiro(c, ctx(5, 5, [lobo], 1.5));
    expect(r.voltou).toBe(true);
    expect(c.estado).toBe('segue');
    expect(c.hp).toBe(Math.round(c.maxHp * 0.5));
    expect(Math.hypot(c.x - 5, c.z - 5)).toBeLessThan(3);
  });

  it('acompanha o nível do jogador', () => {
    const s = comAjudado();
    convidarCompanheiro(s, s.extras.ajudados[0].uid, 0, 0);
    const c = s.extras.companheiro!;
    const hp0 = c.maxHp;
    sincronizarNivel(c, 20);
    expect(c.nivel).toBe(18);
    expect(c.maxHp).toBeGreaterThan(hp0);
  });
});

describe('fase 36: o genoma do companheiro fica no save', () => {
  it('volta igual, e dois companheiros da mesma espécie têm forma diferente', () => {
    const s = comAjudado();
    convidarCompanheiro(s, s.extras.ajudados[0].uid, 0, 0);
    const c = s.extras.companheiro!;
    const back = parseSave(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)))!.session.extras.companheiro!;
    expect(back.genoma).toEqual(c.genoma);
    expect(back.semente).toBe(c.semente);
    expect(back.nome).toBe(c.nome);
    const outro = genomaDoSelvagem('rasteiro', 0, c.semente + 1);
    expect(outro.shape).not.toEqual(c.genoma.shape);
  });

  it('um genoma estragado no save é refeito a partir da semente', () => {
    const s = comAjudado();
    convidarCompanheiro(s, s.extras.ajudados[0].uid, 0, 0);
    const raw = JSON.parse(JSON.stringify(makeSave(s, { x: 0, z: 0, facing: 0 }, 1)));
    raw.session.extras.companheiro.genoma = 'quebrado';
    const c = parseSave(JSON.stringify(raw))!.session.extras.companheiro!;
    expect(c.genoma).toEqual(genomaDoSelvagem(c.especie, c.paleta, c.semente));
  });
});
