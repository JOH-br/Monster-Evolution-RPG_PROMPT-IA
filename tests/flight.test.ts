import { describe, expect, it } from 'vitest';
import { PlayerBody, type Ground, type MoveInput } from '../src/entities/player';
import { BASES } from '../src/data/body';
import type { Stats } from '../src/data/elements';
import {
  FLIGHT,
  FRACAO_MAX_NO_AR,
  MARGEM_PODER,
  alcancaCorpoACorpo,
  bloqueioDoVoo,
  capacidadeFolego,
  corpoPodeVoar,
  estaVoando,
  passoVoo,
  poderDeCombate,
  vooInicial,
  type VooEntrada,
  type VooEstado,
} from '../src/systems/flight';

const DT = 1 / 60;
const FLAT: Ground = { heightAt: () => 0, waterLevel: -10, limit: 50 };
const idle: MoveInput = { x: 0, y: 0, sprint: false, jump: false };

/** Entrada de voo no ar, com o botão segurado ou não. */
const ar = (segurando: boolean, altura = 5, podeVoar = true): VooEntrada => ({ noChao: false, segurando, podeVoar, altura });
const chao: VooEntrada = { noChao: true, segurando: false, podeVoar: true, altura: 0 };

/** Roda a máquina por `segundos` (em quadros de 1/60 s) com a mesma entrada; devolve o estado final. */
function rodar(v: VooEstado, e: VooEntrada, segundos: number, capacidade = FLIGHT.folegoBase): VooEstado {
  let cur = v;
  for (let i = 0; i < Math.round(segundos / DT); i++) cur = passoVoo(cur, e, DT, capacidade).voo;
  return cur;
}

const stats = (forca: number, velocidade: number, defesa: number, mente: number): Stats => ({ forca, velocidade, defesa, mente });

describe('fôlego de voo (estamina)', () => {
  it('tem 4 s de base, +0,4 s por ponto de Velocidade, e teto de 12 s', () => {
    expect(capacidadeFolego(0)).toBeCloseTo(4, 9);
    expect(capacidadeFolego(10)).toBeCloseTo(8, 9);
    expect(capacidadeFolego(20)).toBeCloseTo(12, 9);
    expect(capacidadeFolego(60)).toBe(12);
    expect(capacidadeFolego(-5)).toBe(4);
  });

  it('não gasta no chão e recupera 2 s por segundo', () => {
    const vazio: VooEstado = { ...vooInicial(4), folego: 0 };
    const um = rodar(vazio, chao, 1, 4);
    expect(um.folego).toBeCloseTo(2, 2);
    const cheio = rodar(vazio, chao, 5, 4);
    expect(cheio.folego).toBe(4);
  });

  it('gasta 1 s por segundo só no ar, e chega a zero no tempo da regra', () => {
    // Pulo segurado: decola aos 0,25 s e depois gasta 4 s de fôlego (Velocidade 0).
    let cur = vooInicial(4);
    let decolou = -1;
    let zerou = -1;
    for (let t = 0; t < 10; t += DT) {
      cur = passoVoo(cur, ar(true), DT, 4).voo;
      if (decolou < 0 && cur.estado === 'decolagem') decolou = t;
      if (zerou < 0 && cur.folego <= 0) zerou = t;
    }
    expect(decolou).toBeGreaterThan(FLIGHT.segurarParaDecolar - 0.05);
    expect(decolou).toBeLessThan(FLIGHT.segurarParaDecolar + 0.05);
    expect(zerou - decolou).toBeCloseTo(4, 1);
  });

  it('com Velocidade no teto (12 s) o voo dura 12 s', () => {
    const cap = capacidadeFolego(30);
    let cur = vooInicial(cap);
    let decolou = -1;
    let zerou = -1;
    for (let t = 0; t < 20; t += DT) {
      cur = passoVoo(cur, ar(true), DT, cap).voo;
      if (decolou < 0 && cur.estado === 'decolagem') decolou = t;
      if (zerou < 0 && cur.folego <= 0) zerou = t;
    }
    expect(zerou - decolou).toBeCloseTo(12, 1);
  });

  it('com o fôlego em zero, desce a 4 m/s até pousar', () => {
    const r = passoVoo({ ...vooInicial(0), estado: 'planando' }, ar(true), DT, 4);
    expect(r.voo.estado).toBe('planando');
    expect(r.vz).toBe(-FLIGHT.quedaSemFolego);
  });
});

describe('máquina de decolagem e pouso', () => {
  it('um toque no pulo não decola', () => {
    let cur: VooEstado = { ...vooInicial(4), estado: 'salto' };
    cur = rodar(cur, ar(true), 0.2);
    cur = rodar(cur, ar(false), 1);
    expect(cur.estado).toBe('salto');
    expect(passoVoo(cur, ar(false), DT, 4).vz).toBeNull();
  });

  it('segurar por 0,25 s no ar decola', () => {
    const antes = rodar({ ...vooInicial(4), estado: 'salto' }, ar(true), FLIGHT.segurarParaDecolar - 0.05);
    expect(antes.estado).toBe('salto');
    const depois = rodar(antes, ar(true), 0.1);
    expect(depois.estado).toBe('decolagem');
  });

  it('a decolagem sobe mesmo se o botão for solto, e depois vira planagem', () => {
    let cur: VooEstado = { ...vooInicial(4), estado: 'decolagem', tempo: 0 };
    const r = passoVoo(cur, ar(false), DT, 4);
    expect(r.vz).toBe(FLIGHT.subida);
    cur = rodar(cur, ar(false), FLIGHT.decolagem + DT);
    expect(cur.estado).toBe('planando');
  });

  it('segurando no voo sobe a 3 m/s e para no teto de 10 m', () => {
    expect(passoVoo({ ...vooInicial(4), estado: 'voo' }, ar(true, 5), DT, 4).vz).toBe(3);
    expect(passoVoo({ ...vooInicial(4), estado: 'voo' }, ar(true, 10), DT, 4).vz).toBe(0);
    // Acima do teto (saindo de um penhasco), desce pelo menos planando, mesmo segurando.
    expect(passoVoo({ ...vooInicial(4), estado: 'voo' }, ar(true, 12), DT, 4).vz).toBe(-FLIGHT.planagem);
  });

  it('soltar o botão planam para baixo devagar, e pressionar de novo volta a voar', () => {
    const planando = passoVoo({ ...vooInicial(3), estado: 'voo' }, ar(false, 6), DT, 4);
    expect(planando.voo.estado).toBe('planando');
    expect(planando.vz).toBe(-FLIGHT.planagem);
    const voltou = passoVoo(planando.voo, ar(true, 6), DT, 4);
    expect(voltou.voo.estado).toBe('voo');
  });

  it('planando perto do chão vira pouso', () => {
    const r = passoVoo({ ...vooInicial(3), estado: 'planando' }, ar(false, FLIGHT.alturaPouso - 0.5), DT, 4);
    expect(r.voo.estado).toBe('pousando');
    expect(r.vz).toBe(-FLIGHT.planagem);
  });

  it('tocar o chão encerra o voo, zera o tempo e recupera o fôlego', () => {
    const r = passoVoo({ folego: 1, estado: 'pousando', segurado: 0.5, tempo: 0.3 }, chao, DT, 4);
    expect(r.voo.estado).toBe('chao');
    expect(r.voo.segurado).toBe(0);
    expect(r.voo.tempo).toBe(0);
    expect(r.vz).toBeNull();
  });

  it('sem permissão de voo, o monstro só cai, mesmo segurando', () => {
    const r = rodar({ ...vooInicial(4), estado: 'salto' }, ar(true, 5, false), 1);
    expect(r.estado).toBe('salto');
    expect(passoVoo({ ...vooInicial(4), estado: 'voo' }, ar(true, 5, false), DT, 4).vz).toBeNull();
  });

  it('estados de voo são os que gastam fôlego', () => {
    expect(estaVoando('decolagem')).toBe(true);
    expect(estaVoando('voo')).toBe(true);
    expect(estaVoando('planando')).toBe(true);
    expect(estaVoando('pousando')).toBe(true);
    expect(estaVoando('salto')).toBe(false);
    expect(estaVoando('chao')).toBe(false);
  });
});

describe('quem pode voar e onde', () => {
  it('voa só com asas nas costas (ou asas do Vazio) e o ramo voo', () => {
    expect(corpoPodeVoar('bipede', 'asas', ['voo'])).toBe(true);
    expect(corpoPodeVoar('nuvem', 'asasVazio', ['voo'])).toBe(true);
    expect(corpoPodeVoar('bipede', 'espinhos', ['voo'])).toBe(false);
    expect(corpoPodeVoar('bipede', 'asas', ['mordida'])).toBe(false);
  });

  it('bases pesadas ou de cauda não voam', () => {
    expect(corpoPodeVoar('quadrupede', 'asas', ['voo'])).toBe(false);
    expect(corpoPodeVoar('cauda', 'asas', ['voo'])).toBe(false);
    expect(corpoPodeVoar('lesma', 'asas', ['voo'])).toBe(false);
    expect(BASES.bipede.mods.flight).toBe(true);
    expect(BASES.nuvem.mods.flight).toBe(true);
    expect(BASES.quadrupede.mods.flight).toBe(false);
  });

  it('bloqueia em caído, luta de chefe, Fenda, ringue e água, com motivo', () => {
    const livre = { luta: false, fenda: false, ringue: false, caido: false, naAgua: false };
    expect(bloqueioDoVoo(livre)).toBeNull();
    expect(bloqueioDoVoo({ ...livre, caido: true })).toContain('Caído');
    expect(bloqueioDoVoo({ ...livre, luta: true })).toContain('chefe');
    expect(bloqueioDoVoo({ ...livre, fenda: true })).toContain('Fenda');
    expect(bloqueioDoVoo({ ...livre, ringue: true })).toContain('ringue');
    expect(bloqueioDoVoo({ ...livre, naAgua: true })).toContain('água');
  });
});

describe('regras de combate no ar', () => {
  it('selvagem de perto acerta o voador só até 3 m de altura', () => {
    expect(alcancaCorpoACorpo('voo', 1)).toBe(true);
    expect(alcancaCorpoACorpo('planando', FLIGHT.alcanceSelvagemAr)).toBe(true);
    expect(alcancaCorpoACorpo('planando', FLIGHT.alcanceSelvagemAr + 0.5)).toBe(false);
    expect(alcancaCorpoACorpo('decolagem', 6)).toBe(false);
  });

  it('no chão ou num pulo comum, qualquer altura é alcançável', () => {
    expect(alcancaCorpoACorpo('chao', 0)).toBe(true);
    expect(alcancaCorpoACorpo('salto', 6)).toBe(true);
  });

  it('o dano corpo a corpo no ar é 0,75 e a magia custa 1,25', () => {
    expect(FLIGHT.danoCorpoArAr).toBe(0.75);
    expect(FLIGHT.custoMagiaNoAr).toBe(1.25);
  });
});

describe('equilíbrio: build voador contra build terrestre', () => {
  // Pares de mesma peça de costas em tier 1: asas (Velocidade +2) contra carapaça (Defesa +2);
  // Asas do Vazio (Velocidade +3, Mente +2) contra Manto de Gelo (Defesa +3, Mente +1).
  const pares: Array<{ voador: (s: Stats) => Stats; terrestre: (s: Stats) => Stats; nome: string }> = [
    { nome: 'asas x carapaça', voador: (s) => ({ ...s, velocidade: s.velocidade + 2 }), terrestre: (s) => ({ ...s, defesa: s.defesa + 2 }) },
    {
      nome: 'asas do Vazio x manto de gelo',
      voador: (s) => ({ ...s, velocidade: s.velocidade + 3, mente: s.mente + 2 }),
      terrestre: (s) => ({ ...s, defesa: s.defesa + 3, mente: s.mente + 1 }),
    },
  ];

  it('a fração máxima no ar com fôlego cheio é 2/3 (gasta 1, recupera 2)', () => {
    expect(FRACAO_MAX_NO_AR).toBeCloseTo(2 / 3, 9);
    expect(MARGEM_PODER).toBe(0.05);
  });

  for (const par of pares) {
    it(`${par.nome}: o voador nunca passa do terrestre mais a margem`, () => {
      for (let forca = 0; forca <= 30; forca += 5)
        for (let velocidade = 0; velocidade <= 30; velocidade += 5)
          for (let defesa = 0; defesa <= 30; defesa += 5)
            for (let mente = 0; mente <= 30; mente += 5)
              for (const level of [1, 10, 20]) {
                const base = stats(forca, velocidade, defesa, mente);
                const voador = poderDeCombate(par.voador(base), level, FRACAO_MAX_NO_AR);
                const terrestre = poderDeCombate(par.terrestre(base), level, 0);
                expect(voador).toBeLessThanOrEqual(terrestre * (1 + MARGEM_PODER));
              }
    });
  }

  it('o ar sempre reduz o poder (a penalidade de ar pesa)', () => {
    const s = stats(10, 10, 10, 10);
    expect(poderDeCombate(s, 10, FRACAO_MAX_NO_AR)).toBeLessThan(poderDeCombate(s, 10, 0));
  });
});

describe('corpo do jogador com voo', () => {
  it('sem permissão de voo, o pulo continua com 1,5 m e segurar não muda nada', () => {
    const tap = new PlayerBody();
    const segura = new PlayerBody();
    tap.placeAt(0, 0, FLAT);
    segura.placeAt(0, 0, FLAT);
    let topo = 0;
    for (let t = 0; t < 1.2; t += DT) {
      tap.update(DT, { ...idle, jump: t < DT }, 0, FLAT);
      segura.update(DT, { ...idle, jump: t < DT, fly: true }, 0, FLAT);
      topo = Math.max(topo, tap.y);
      expect(segura.y).toBeCloseTo(tap.y, 9);
    }
    expect(topo).toBeGreaterThan(1.4);
    expect(topo).toBeLessThan(1.6);
  });

  it('com permissão, segurar decola, sobe no teto e não passa de 10 m', () => {
    const p = new PlayerBody();
    p.placeAt(0, 0, FLAT);
    p.flightAllowed = true;
    p.flightCapacity = 12;
    let maxY = 0;
    let voou = false;
    for (let t = 0; t < 12; t += DT) {
      p.update(DT, { ...idle, jump: t < DT, fly: true }, 0, FLAT);
      maxY = Math.max(maxY, p.y);
      if (estaVoando(p.flight.estado)) voou = true;
    }
    expect(voou).toBe(true);
    expect(maxY).toBeGreaterThan(8);
    expect(maxY).toBeLessThanOrEqual(FLIGHT.teto + 0.1);
  });

  it('a velocidade horizontal no ar não passa de 8 m/s, nem correndo', () => {
    const p = new PlayerBody();
    p.placeAt(0, 0, FLAT);
    p.sprintMultiplier = 2.05;
    p.walkSpeed = 10;
    p.flightAllowed = true;
    p.flightCapacity = 12;
    let maxSpeed = 0;
    for (let t = 0; t < 4; t += DT) {
      p.update(DT, { x: 0, y: 1, sprint: true, jump: t < DT, fly: true }, 0, FLAT);
      if (estaVoando(p.flight.estado)) maxSpeed = Math.max(maxSpeed, p.speed);
    }
    expect(maxSpeed).toBeGreaterThan(6);
    expect(maxSpeed).toBeLessThanOrEqual(FLIGHT.horizontal + 0.05);
  });

  it('o voo acaba quando o fôlego zera, e o monstro desce até o chão', () => {
    const p = new PlayerBody();
    p.placeAt(0, 0, FLAT);
    p.flightAllowed = true;
    p.flightCapacity = 4;
    let zerou = false;
    let desceu = false;
    p.update(DT, { ...idle, jump: true, fly: true }, 0, FLAT);
    for (let t = 0; t < 10; t += DT) {
      p.update(DT, { ...idle, fly: true }, 0, FLAT);
      if (p.flight.folego <= 0 && p.flight.estado === 'planando') zerou = true;
      if (zerou && p.grounded) desceu = true;
    }
    expect(zerou).toBe(true);
    expect(desceu).toBe(true);
    expect(p.flight.estado).toBe('chao');
  });

  it('placeAt zera o voo e não deixa voar na água', () => {
    const p = new PlayerBody();
    p.flightAllowed = true;
    p.flight = { estado: 'voo', folego: 1, segurado: 1, tempo: 1 };
    p.placeAt(0, 0, FLAT);
    expect(p.flight.estado).toBe('chao');
    expect(p.flight.folego).toBe(FLIGHT.folegoBase);

    const fundo: Ground = { heightAt: () => -5, waterLevel: 0, limit: 50 };
    const n = new PlayerBody();
    n.placeAt(0, 0, fundo);
    n.flightAllowed = true;
    n.flightCapacity = 4;
    for (let t = 0; t < 2; t += DT) n.update(DT, { ...idle, jump: t < DT, fly: true }, 0, fundo);
    expect(n.inWater).toBe(true);
    expect(n.flight.estado).not.toBe('voo');
  });
});
