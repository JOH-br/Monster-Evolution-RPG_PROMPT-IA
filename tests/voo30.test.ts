/**
 * Fase 30, segunda passada: os critérios do contrato um a um, mais correntes de ar, pouso suave,
 * eventos, câmera de voo e a busca de pilares. As regras antigas continuam em `flight.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { BASES, BASE_IDS } from '../src/data/body';
import { CameraRig } from '../src/entities/cameraRig';
import { CAMERA_VOO, CameraVoo, alvoCameraVoo } from '../src/entities/cameraVoo';
import { PlayerBody, type Ground, type MoveInput } from '../src/entities/player';
import { meleePower } from '../src/systems/combat';
import { CORRENTE, RAIO_BUSCA_CORRENTE, correnteEm, fatorDoVento, perfilNaAltura, perfilRadial, raioDaCorrente } from '../src/systems/correntes';
import {
  CORRENTE_MINIMA,
  FLIGHT,
  alcancaCorpoACorpo,
  capacidadeFolego,
  custoMagiaNoAr,
  danoCorpoNoAr,
  estaVoando,
  jogadorAlcancaAlvo,
  passoVoo,
  podeVoarAgora,
  poseDeVoo,
  ventoDoVoo,
  vooInicial,
  type EventoVoo,
  type VooEntrada,
  type VooEstado,
} from '../src/systems/flight';
import { walkSpeedFor } from '../src/systems/monster';
import { CLIPES, clipeDeLocomocao } from '../src/data/clipes';
import { clipesDaBase } from '../src/data/clipesBase';
import { PropGrid, type Prop } from '../src/world/props';

const DT = 1 / 60;
const PLANO: Ground = { heightAt: () => 0, waterLevel: -10, limit: 400 };
const parado: MoveInput = { x: 0, y: 0, sprint: false, jump: false };
const ar = (segurando: boolean, altura = 5, extra: Partial<VooEntrada> = {}): VooEntrada => ({ noChao: false, segurando, podeVoar: true, altura, ...extra });
const chao: VooEntrada = { noChao: true, segurando: false, podeVoar: true, altura: 0 };
const livre = { luta: false, fenda: false, ringue: false, caido: false, naAgua: false };

/** Corpo que pode voar, parado no plano. */
function voador(capacidade = 12): PlayerBody {
  const p = new PlayerBody();
  p.placeAt(0, 0, PLANO);
  p.flightAllowed = true;
  p.flightCapacity = capacidade;
  p.flight = vooInicial(capacidade);
  return p;
}

/** Roda o corpo por `s` segundos; `entrada(t)` dá o controle. Junta os eventos e os máximos. */
function rodarCorpo(p: PlayerBody, s: number, entrada: (t: number) => MoveInput, ground: Ground = PLANO) {
  const eventos: EventoVoo[] = [];
  let maxVy = -Infinity;
  let maxAlt = 0;
  let maxH = 0;
  for (let i = 0; i < Math.round(s / DT); i++) {
    p.update(DT, entrada(i * DT), 0, ground);
    eventos.push(...p.vooEventos);
    if (estaVoando(p.flight.estado)) {
      maxVy = Math.max(maxVy, p.vy);
      maxH = Math.max(maxH, p.speed);
    }
    maxAlt = Math.max(maxAlt, p.altitude);
  }
  return { eventos, maxVy, maxAlt, maxH };
}

describe('contrato 1: o fôlego só cai no ar, recupera no chão e zera nos tempos da regra', () => {
  it('no chão e num pulo comum (sem voar) o fôlego não cai', () => {
    let v: VooEstado = vooInicial(4);
    for (let i = 0; i < 120; i++) v = passoVoo(v, chao, DT, 4).voo;
    expect(v.folego).toBe(4);
    v = { ...v, estado: 'salto' };
    for (let i = 0; i < 60; i++) v = passoVoo(v, ar(false), DT, 4).voo;
    expect(v.estado).toBe('salto');
    expect(v.folego).toBe(4);
  });

  it('recupera do zero ao cheio na metade do tempo de voo (2 s por segundo)', () => {
    for (const cap of [4, 8, 12]) {
      let v: VooEstado = { ...vooInicial(cap), folego: 0 };
      let t = 0;
      while (v.folego < cap && t < 20) {
        v = passoVoo(v, chao, DT, cap).voo;
        t += DT;
      }
      expect(t).toBeCloseTo(cap / 2, 1);
    }
  });

  it('zera em 4 s (Velocidade 0), 8 s (Velocidade 10) e 12 s (Velocidade 20 ou mais) de voo', () => {
    for (const [vel, esperado] of [
      [0, 4],
      [10, 8],
      [20, 12],
      [200, 12],
    ] as const) {
      const cap = capacidadeFolego(vel);
      let v: VooEstado = { ...vooInicial(cap), estado: 'voo' };
      let t = 0;
      while (v.folego > 0 && t < 30) {
        v = passoVoo(v, ar(true), DT, cap).voo;
        t += DT;
      }
      expect(t).toBeCloseTo(esperado, 1);
    }
  });

  it('no corpo: o fôlego cai só enquanto voa e volta depois de pousar', () => {
    const p = voador(4);
    const r = rodarCorpo(p, 14, (t) => ({ ...parado, jump: t < DT, fly: t < 2.5 }));
    expect(r.eventos.filter((e) => e === 'decolou')).toHaveLength(1);
    expect(r.eventos.filter((e) => e === 'pousou')).toHaveLength(1);
    expect(p.grounded).toBe(true);
    expect(p.flight.folego).toBe(4);
  });
});

describe('contrato 2: velocidades, subida e teto não passam dos valores, nem com Velocidade no máximo', () => {
  it('com Velocidade enorme e a corrida mais rápida, no ar: horizontal ≤ 8, subida ≤ 3, teto ≤ 10', () => {
    for (const base of BASE_IDS) {
      const p = voador(capacidadeFolego(200));
      p.applyBase(BASES[base].mods);
      p.walkSpeed = walkSpeedFor({ forca: 0, velocidade: 200, defesa: 0, mente: 0 });
      p.subidaVento = 5; // vento de encosta forte
      p.correnteSubida = CORRENTE.forca * CORRENTE.fatorMax; // corrente mais forte possível
      const r = rodarCorpo(p, 12, (t) => ({ x: 0.6, y: 1, sprint: true, jump: t < DT, fly: true }));
      expect(r.maxH).toBeLessThanOrEqual(FLIGHT.horizontal + 1e-6);
      expect(r.maxVy).toBeLessThanOrEqual(FLIGHT.subida + 1e-6);
      expect(r.maxAlt).toBeLessThanOrEqual(FLIGHT.teto + 0.01);
    }
  });

  it('na regra: a subida somada (batida, vento e corrente) nunca passa de 3 m/s', () => {
    for (const estado of ['decolagem', 'voo', 'planando', 'pousando'] as const) {
      for (const vento of [0, 2, 10]) {
        for (const corrente of [0, 2, 5]) {
          for (const altura of [0.5, 3, 7, 9.9]) {
            const r = passoVoo({ ...vooInicial(4), estado }, ar(estado !== 'planando', altura, { corrente }), DT, 4, vento);
            if (r.vz !== null) expect(r.vz).toBeLessThanOrEqual(FLIGHT.subida + 1e-9);
          }
        }
      }
    }
  });

  it('não passa do teto nem num passo longo, e acima dele (fora de um penhasco) desce', () => {
    const r = passoVoo({ ...vooInicial(4), estado: 'voo' }, ar(true, 9.95, { corrente: 4 }), 0.25, 4, 5);
    expect(9.95 + r.vz! * 0.25).toBeLessThanOrEqual(FLIGHT.teto + 1e-9);
    expect(passoVoo({ ...vooInicial(4), estado: 'voo' }, ar(true, 30, { corrente: 4 }), DT, 4, 5).vz).toBe(-FLIGHT.planagem);
  });

  it('saindo da beira de um terraço de 24 m, o voador plana até voltar abaixo do teto', () => {
    // Degrau: 24 m até x = 2, depois 0.
    const terraco: Ground = { heightAt: (x) => (x < 2 ? 24 : 0), waterLevel: -10, limit: 400 };
    const p = new PlayerBody();
    p.placeAt(0, 0, terraco);
    p.flightAllowed = true;
    p.flightCapacity = 12;
    p.flight = vooInicial(12);
    let maxAlt = 0;
    let saiu = false;
    for (let i = 0; i < 60 * 12; i++) {
      // Yaw π/2: "frente" na tela é -x; anda para +x com moveY = -1.
      p.update(DT, { x: 0, y: -1, sprint: false, jump: i === 0, fly: true }, Math.PI / 2, terraco);
      if (p.x > 2.5) saiu = true;
      if (saiu && estaVoando(p.flight.estado)) {
        maxAlt = Math.max(maxAlt, p.altitude);
        expect(p.vy).toBeLessThanOrEqual(p.altitude > FLIGHT.teto + 0.1 ? -FLIGHT.planagem + 1e-9 : FLIGHT.subida + 1e-9);
      }
    }
    expect(saiu).toBe(true);
    expect(maxAlt).toBeGreaterThan(20);
    expect(p.altitude).toBeLessThanOrEqual(FLIGHT.teto + 0.01);
  });
});

describe('contrato 3: o voo não começa sem asas, em luta de chefe, na Fenda, no ringue nem desmaiado', () => {
  it('podeVoarAgora junta corpo e situação, com o motivo certo', () => {
    expect(podeVoarAgora('bipede', 'asas', ['voo'], livre)).toEqual({ pode: true, motivo: null });
    expect(podeVoarAgora('bipede', 'espinhos', ['voo'], livre)).toEqual({ pode: false, motivo: null });
    expect(podeVoarAgora('quadrupede', 'asas', ['voo'], livre).pode).toBe(false);
    expect(podeVoarAgora('bipede', 'asas', [], livre).motivo).toContain('ramo Voo');
    expect(podeVoarAgora('bipede', 'asas', ['voo'], { ...livre, luta: true }).motivo).toContain('chefe');
    expect(podeVoarAgora('bipede', 'asas', ['voo'], { ...livre, fenda: true }).motivo).toContain('Fenda');
    expect(podeVoarAgora('bipede', 'asas', ['voo'], { ...livre, ringue: true }).motivo).toContain('ringue');
    expect(podeVoarAgora('nuvem', 'asasVazio', ['voo'], { ...livre, caido: true }).motivo).toContain('Caído');
  });

  it('em cada bloqueio, o corpo segurando o pulo nunca decola e cai como num pulo', () => {
    const casos = [
      podeVoarAgora('bipede', 'espinhos', ['voo'], livre),
      podeVoarAgora('bipede', 'asas', ['voo'], { ...livre, luta: true }),
      podeVoarAgora('bipede', 'asas', ['voo'], { ...livre, fenda: true }),
      podeVoarAgora('bipede', 'asas', ['voo'], { ...livre, ringue: true }),
      podeVoarAgora('bipede', 'asas', ['voo'], { ...livre, caido: true }),
    ];
    for (const c of casos) {
      const p = voador(12);
      p.flightAllowed = c.pode;
      const r = rodarCorpo(p, 2, (t) => ({ ...parado, jump: t < DT, fly: true }));
      expect(r.eventos).not.toContain('decolou');
      expect(r.maxAlt).toBeLessThan(1.6);
      expect(r.eventos.filter((e) => e === 'bloqueado')).toHaveLength(1);
    }
  });

  it('o bloqueio aparece uma vez por tentativa, não a cada quadro', () => {
    let v: VooEstado = { ...vooInicial(4), estado: 'salto' };
    const eventos: EventoVoo[] = [];
    for (let i = 0; i < 90; i++) {
      const r = passoVoo(v, ar(true, 1, { podeVoar: false }), DT, 4);
      eventos.push(...r.eventos);
      v = r.voo;
    }
    expect(eventos).toEqual(['bloqueado']);
  });
});

describe('contrato 4: selvagem de perto acerta o voador até 3 m, e o dano no ar sai ×0,75', () => {
  it('alcance do selvagem: até 3 m acerta, acima não', () => {
    for (const estado of ['decolagem', 'voo', 'planando', 'pousando'] as const) {
      expect(alcancaCorpoACorpo(estado, 0)).toBe(true);
      expect(alcancaCorpoACorpo(estado, 3)).toBe(true);
      expect(alcancaCorpoACorpo(estado, 3.01)).toBe(false);
    }
  });

  it('o golpe do jogador voando sai ×0,75 e a magia custa ×1,25', () => {
    const stats = { forca: 12, velocidade: 8, defesa: 5, mente: 4 };
    const noChao = meleePower(stats, 10) * danoCorpoNoAr('chao');
    const noAr = meleePower(stats, 10) * danoCorpoNoAr('voo');
    expect(noAr / noChao).toBeCloseTo(0.75, 9);
    expect(danoCorpoNoAr('salto')).toBe(1);
    expect(custoMagiaNoAr('planando')).toBe(1.25);
    expect(custoMagiaNoAr('chao')).toBe(1);
  });

  it('simetria: o jogador voando só bate em alvo no chão até 3 m de altura', () => {
    expect(jogadorAlcancaAlvo('voo', 2.5)).toBe(true);
    expect(jogadorAlcancaAlvo('voo', 6)).toBe(false);
    expect(jogadorAlcancaAlvo('chao', 0)).toBe(true);
  });
});

describe('contrato 5 (regressão): a corrida e o pulo de 1,5 m continuam iguais', () => {
  it('a corrida chega a 10,2 m/s no plano, com ou sem permissão de voo', () => {
    for (const pode of [false, true]) {
      const p = voador(12);
      p.flightAllowed = pode;
      rodarCorpo(p, 2, () => ({ x: 0, y: 1, sprint: true, jump: false, fly: false }));
      expect(p.speed).toBeCloseTo(10.2, 2);
      expect(p.grounded).toBe(true);
    }
  });

  it('um toque no pulo sobe 1,5 m (v²/2g), tenha asas ou não', () => {
    for (const pode of [false, true]) {
      const p = voador(12);
      p.flightAllowed = pode;
      const r = rodarCorpo(p, 1.2, (t) => ({ ...parado, jump: t < DT, fly: t < 0.1 }));
      expect(r.maxAlt).toBeGreaterThan(1.4);
      expect(r.maxAlt).toBeLessThan(1.6);
      expect(r.eventos).not.toContain('decolou');
    }
    expect((8.5 * 8.5) / (2 * 24)).toBeCloseTo(1.505, 3);
  });
});

describe('correntes de ar dos pilares', () => {
  const pilar = (x: number, z: number, scale = 1): Prop => ({ kind: 'pilarVento', x, y: 0, z, scale, rotation: 0, radius: 0.9 * scale });

  it('raio do núcleo pela escala e busca que cobre a maior coluna', () => {
    expect(raioDaCorrente(0.8)).toBeCloseTo(4.2, 9);
    expect(raioDaCorrente(1.6)).toBeCloseTo(5.4, 9);
    expect(RAIO_BUSCA_CORRENTE).toBeGreaterThanOrEqual(raioDaCorrente(1.6) * CORRENTE.borda);
  });

  it('força cheia no núcleo, some na borda e fora dela é zero', () => {
    expect(perfilRadial(0, 1)).toBe(1);
    expect(perfilRadial(raioDaCorrente(1), 1)).toBe(1);
    const meio = perfilRadial(raioDaCorrente(1) * 1.25, 1);
    expect(meio).toBeGreaterThan(0);
    expect(meio).toBeLessThan(1);
    expect(perfilRadial(raioDaCorrente(1) * CORRENTE.borda, 1)).toBe(0);
  });

  it('cheia até 8 m e some no teto', () => {
    expect(perfilNaAltura(0)).toBe(1);
    expect(perfilNaAltura(8)).toBe(1);
    expect(perfilNaAltura(9)).toBeCloseTo(0.5, 9);
    expect(perfilNaAltura(FLIGHT.teto)).toBe(0);
    expect(perfilNaAltura(30)).toBe(0);
  });

  it('o vento muda a força entre 0,6 e 1,2, e o planalto (vento ×2,4) chega ao máximo', () => {
    expect(fatorDoVento(0)).toBe(CORRENTE.fatorMin);
    expect(fatorDoVento(8)).toBe(1);
    expect(fatorDoVento(5 * 2.4)).toBe(CORRENTE.fatorMax);
  });

  it('determinística, só de pilares de vento, e colunas vizinhas não se somam', () => {
    const lista = [pilar(0, 0), pilar(3, 0), { ...pilar(0, 0), kind: 'rocha' }];
    const a = correnteEm(lista, 1, 0, 4, 8);
    expect(a).toBe(correnteEm(lista, 1, 0, 4, 8));
    expect(a).toBeCloseTo(CORRENTE.forca, 9);
    expect(correnteEm([{ ...pilar(0, 0), kind: 'rocha' }], 0, 0, 4, 8)).toBe(0);
    expect(correnteEm([pilar(0, 0)], 20, 0, 4, 8)).toBe(0);
  });

  it('dentro da corrente e fora de combate, o fôlego não cai; em combate cai normalmente', () => {
    let calmo: VooEstado = { ...vooInicial(4), estado: 'voo' };
    let luta: VooEstado = { ...vooInicial(4), estado: 'voo' };
    for (let i = 0; i < 120; i++) {
      calmo = passoVoo(calmo, ar(true, 5, { corrente: 3 }), DT, 4).voo;
      luta = passoVoo(luta, ar(true, 5, { corrente: 3, emCombate: true }), DT, 4).voo;
    }
    expect(calmo.folego).toBe(4);
    expect(luta.folego).toBeCloseTo(2, 2);
    // Abaixo do mínimo não conta como corrente.
    const fraca = passoVoo({ ...vooInicial(4), estado: 'voo' }, ar(true, 5, { corrente: CORRENTE_MINIMA / 2 }), 1, 4).voo;
    expect(fraca.folego).toBe(3);
  });

  it('com fôlego zero, a corrente não segura: desce a 4 m/s', () => {
    const r = passoVoo({ ...vooInicial(0), estado: 'planando' }, ar(false, 5, { corrente: 4 }), DT, 4, 3);
    expect(r.vz).toBe(-FLIGHT.quedaSemFolego);
  });

  it('planando no pilar, o monstro sobe sozinho e se acomoda abaixo do teto, sem gastar fôlego', () => {
    const pilares = [pilar(0, 0, 1.2)];
    const p = voador(6);
    let minFolego = Infinity;
    // Decola, sobe 1 s e solta o botão: daí em diante só a corrente segura.
    for (let i = 0; i < 60 * 25; i++) {
      p.correnteSubida = correnteEm(pilares, p.x, p.z, p.altitude, 8);
      p.update(DT, { ...parado, jump: i === 0, fly: i < 60 }, 0, PLANO);
      if (i > 90) minFolego = Math.min(minFolego, p.flight.folego);
    }
    expect(p.flight.estado).toBe('planando');
    expect(p.altitude).toBeGreaterThan(8.5);
    expect(p.altitude).toBeLessThan(FLIGHT.teto);
    expect(p.flight.folego - minFolego).toBeLessThan(1e-9);
    expect(p.flight.naCorrente).toBe(true);
  });

  it('PropGrid.perto acha os pilares no raio (busca das correntes)', () => {
    const props = [pilar(0, 0), pilar(7, 0), pilar(30, 0), pilar(-5, -5)];
    const g = new PropGrid(props);
    const perto = g.perto(1, 0, RAIO_BUSCA_CORRENTE);
    expect(perto.map((p) => p.x).sort((a, b) => a - b)).toEqual([-5, 0, 7]);
    expect(g.perto(100, 100, 5)).toEqual([]);
  });
});

describe('pouso suave', () => {
  it('acima de 1,2 m a descida é a da regra; abaixo, amacia até o arremate', () => {
    const planando = { ...vooInicial(3), estado: 'planando' as const };
    expect(passoVoo(planando, ar(false, 1.5), DT, 4).vz).toBe(-FLIGHT.planagem);
    const baixo = passoVoo(planando, ar(false, 0.3), DT, 4).vz!;
    expect(baixo).toBeGreaterThan(-FLIGHT.planagem);
    expect(baixo).toBeLessThan(-FLIGHT.arremate + 1e-9);
    const semFolego = { ...vooInicial(0), estado: 'planando' as const };
    expect(passoVoo(semFolego, ar(false, 5), DT, 4).vz).toBe(-FLIGHT.quedaSemFolego);
    expect(passoVoo(semFolego, ar(false, 1.2), DT, 4).vz).toBe(-FLIGHT.quedaSemFolego);
    const quaseNoChao = passoVoo(semFolego, ar(false, 0.05), DT, 4).vz!;
    expect(quaseNoChao).toBeGreaterThan(-FLIGHT.arremateSemFolego - 0.2);
  });

  it('o corpo toca o chão devagar, com e sem fôlego (sem o baque do pulo)', () => {
    for (const fol of [12, 1.2]) {
      const p = voador(fol);
      const r = rodarCorpo(p, 14, (t) => ({ ...parado, jump: t < DT, fly: t < 1 }));
      expect(r.eventos).toContain('pousou');
      expect(p.impactoVz).toBeGreaterThan(-FLIGHT.arremateSemFolego - 0.1);
      expect(p.landed).toBe(false);
    }
  });

  it('num passo longo (aparelho lento, 0,25 s), o passo que toca o chão toca no arremate', () => {
    const semFolego = { ...vooInicial(0), estado: 'planando' as const };
    const comFolego = { ...vooInicial(3), estado: 'planando' as const };
    // Desce de várias alturas em passos de 0,25 s: a velocidade do passo que chega ao chão é a do arremate.
    for (const [v, minimo] of [
      [semFolego, FLIGHT.arremateSemFolego],
      [comFolego, FLIGHT.arremate],
    ] as const) {
      for (const inicio of [0.3, 0.9, 1.19, 1.6, 2.5, 4]) {
        let altura = inicio;
        let vz = 0;
        for (let i = 0; i < 40 && altura > 0; i++) {
          vz = passoVoo(v, ar(false, altura), 0.25, 4).vz!;
          altura += vz * 0.25;
        }
        expect(altura).toBeLessThanOrEqual(0);
        expect(vz).toBeGreaterThanOrEqual(-minimo - 1e-9);
      }
    }
    // Longe do chão a regra não muda.
    expect(passoVoo(semFolego, ar(false, 3), 0.25, 4).vz).toBe(-FLIGHT.quedaSemFolego);
  });
});

describe('eventos de voo (som, efeitos e HUD)', () => {
  it('decolou, batidas no ritmo, planou, voltou a subir, sem fôlego e pousou', () => {
    const p = voador(4);
    const r = rodarCorpo(p, 16, (t) => ({ ...parado, jump: t < DT, fly: t < 1.6 || (t > 2.4 && t < 5) }));
    const conta = (e: EventoVoo) => r.eventos.filter((x) => x === e).length;
    expect(conta('decolou')).toBe(1);
    expect(conta('planou')).toBeGreaterThanOrEqual(2);
    expect(conta('voltouASubir')).toBe(1);
    expect(conta('semFolego')).toBe(1);
    expect(conta('pousou')).toBe(1);
    expect(conta('batida')).toBeGreaterThanOrEqual(5);
    expect(r.eventos.indexOf('decolou')).toBeLessThan(r.eventos.indexOf('planou'));
    expect(r.eventos.lastIndexOf('semFolego')).toBeLessThan(r.eventos.indexOf('pousou'));
  });

  it('entra e sai da corrente uma vez cada', () => {
    let v: VooEstado = { ...vooInicial(4), estado: 'voo' };
    const eventos: EventoVoo[] = [];
    for (let i = 0; i < 180; i++) {
      const r = passoVoo(v, ar(true, 5, { corrente: i >= 30 && i < 120 ? 3 : 0 }), DT, 4);
      eventos.push(...r.eventos.filter((e) => e !== 'batida'));
      v = r.voo;
    }
    expect(eventos).toEqual(['entrouNaCorrente', 'saiuDaCorrente']);
  });

  it('pose das asas e vento do som', () => {
    expect(poseDeVoo('voo')).toBe('bater');
    expect(poseDeVoo('decolagem')).toBe('bater');
    expect(poseDeVoo('planando')).toBe('planar');
    expect(poseDeVoo('pousando')).toBe('planar');
    expect(poseDeVoo('salto')).toBeNull();
    expect(ventoDoVoo(8, false)).toBe(0);
    expect(ventoDoVoo(3, true)).toBe(0);
    expect(ventoDoVoo(8, true)).toBeGreaterThan(0.4);
    expect(ventoDoVoo(20, true)).toBeLessThanOrEqual(0.8);
  });
});

describe('câmera de voo', () => {
  it('no chão não mexe em nada; voando afasta, sobe e abre o campo de visão com a velocidade', () => {
    const chao = alvoCameraVoo({ voando: false, velocidade: 10, giro: 2, reduzir: false });
    expect(chao).toEqual({ distancia: 0, pitch: 0, fov: 0, rolagem: 0, taxaVertical: CAMERA_VOO.taxaVerticalChao });
    const voo = alvoCameraVoo({ voando: true, velocidade: 8, giro: 0, reduzir: false });
    expect(voo.distancia).toBeCloseTo(CAMERA_VOO.distancia + CAMERA_VOO.distanciaPorVelocidade, 9);
    expect(voo.fov).toBeCloseTo(CAMERA_VOO.fovMax, 9);
    const curva = alvoCameraVoo({ voando: true, velocidade: 8, giro: 50, reduzir: false });
    expect(Math.abs(curva.rolagem)).toBeLessThanOrEqual(CAMERA_VOO.rolagemMax);
  });

  it('com Reduzir movimento: sem campo de visão extra e sem inclinação, nem durante a transição', () => {
    const cam = new CameraVoo();
    for (let i = 0; i < 60; i++) cam.passo(DT, { voando: true, velocidade: 8, giro: 3, reduzir: false });
    expect(cam.atual.fov).toBeGreaterThan(1);
    const a = cam.passo(DT, { voando: true, velocidade: 8, giro: 3, reduzir: true });
    expect(a.fov).toBe(0);
    expect(a.rolagem).toBe(0);
    expect(a.distancia).toBeGreaterThan(1);
    expect(a.taxaVertical).toBe(CAMERA_VOO.taxaVerticalReduzida);
  });

  it('o CameraRig sem ajuste fica igual, e com distância extra fica mais longe', () => {
    const normal = new CameraRig();
    const voo = new CameraRig();
    voo.distanciaExtra = 3;
    normal.update(DT, 0, 0, 0, () => 0, -10);
    voo.update(DT, 0, 0, 0, () => 0, -10);
    const d = (r: CameraRig) => Math.hypot(r.position.x - r.target.x, r.position.y - r.target.y, r.position.z - r.target.z);
    expect(d(normal)).toBeCloseTo(normal.distance, 6);
    expect(d(voo)).toBeCloseTo(normal.distance + 3, 6);
  });
});

describe('pose de voo nos clipes (fase 27 + fase 30)', () => {
  const chao = { nadando: false, noAr: false, andando: false, correndo: false };
  it('voando escolhe voar ou planar; no pulo fica o clipe "noAr"; nadando vence tudo', () => {
    expect(clipeDeLocomocao({ ...chao, noAr: true, voo: 'bater' })).toBe('voar');
    expect(clipeDeLocomocao({ ...chao, noAr: true, voo: 'planar' })).toBe('planar');
    expect(clipeDeLocomocao({ ...chao, noAr: true, voo: null })).toBe('noAr');
    expect(clipeDeLocomocao({ ...chao, noAr: true })).toBe('noAr');
    expect(clipeDeLocomocao({ ...chao, nadando: true, voo: 'bater' })).toBe('nadar');
    expect(clipeDeLocomocao({ ...chao, andando: true, voo: null })).toBe('andar');
    expect(poseDeVoo('voo')).toBe('bater');
    expect(poseDeVoo('pousando')).toBe('planar');
  });

  it('os dois clipes existem em toda base, repetem em ciclo e não mexem na raiz (a altura é do voo)', () => {
    for (const nome of ['voar', 'planar']) {
      const c = CLIPES[nome];
      expect(c.loop).toBe(true);
      expect(c.pose(0).raiz).toBeUndefined();
      for (const base of BASE_IDS) expect(Object.keys(clipesDaBase(base))).toContain(nome);
      // Fecha o ciclo: a pose do fim é a do começo.
      const a = c.pose(0);
      const b = c.pose(c.duracao);
      for (const j of Object.keys(a)) for (let i = 0; i < 3; i++) expect(b[j][i]).toBeCloseTo(a[j][i], 6);
    }
    // Um ciclo de voar é uma batida (o ritmo do som de asa).
    expect(CLIPES.voar.duracao).toBeCloseTo(FLIGHT.batida, 6);
    // Planando os braços abrem mais que no pulo (segunda envergadura).
    expect(CLIPES.planar.pose(0).bracoE[2]).toBeGreaterThan(CLIPES.noAr.pose(0).bracoE[2]);
  });
});
