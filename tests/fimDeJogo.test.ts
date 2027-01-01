import { describe, expect, it } from 'vitest';
import { BOSS_IDS, CREATURES } from '../src/data/bosses';
import { DESAFIO, ESPECIES_DESAFIO, REGRAS_ESPECIAIS, SEM_FIM } from '../src/data/fimDeJogo';
import { RIFT_MODIFIERS } from '../src/data/riftModifiers';
import { WILD_IDS } from '../src/data/wild';
import { countOf } from '../src/systems/inventory';
import {
  bestiarioCompleto,
  corridaLiberada,
  derrotaNaCorrida,
  desafioDaSemana,
  EPOCA_SEMANA,
  fecharCorrida,
  inicioDaSemana,
  iniciarCorrida,
  jaTentou,
  marcoDe,
  modificadoresDoAndar,
  nivelNaCorrida,
  planoDoDesafio,
  planoSemFim,
  pontuarDesafio,
  proximoChefe,
  recordeSemFim,
  registrarTentativa,
  resgatarMarco,
  rotuloDaSemana,
  semanaDe,
  semFimLiberada,
  vidaEntreChefes,
  vitoriaNaCorrida,
} from '../src/systems/fimDeJogo';
import { novaSessao } from './v4helpers';

describe('fase 38: desafio da semana', () => {
  it('a semana é a mesma em qualquer fuso: conta em UTC a partir de uma segunda-feira', () => {
    expect(new Date(EPOCA_SEMANA).getUTCDay()).toBe(1);
    const seg = Date.UTC(2027, 0, 4, 0, 0, 0); // segunda, 04/01/2027
    const w = semanaDe(seg);
    expect(semanaDe(seg - 1)).toBe(w - 1);
    expect(semanaDe(seg + 7 * 86_400_000 - 1)).toBe(w);
    expect(inicioDaSemana(w)).toBe(seg);
    expect(rotuloDaSemana(w)).toBe('04/01 a 10/01');
  });

  it('a mesma semana gera o mesmo desafio em qualquer aparelho (valor gravado)', () => {
    const w = semanaDe(Date.UTC(2027, 0, 6));
    const a = desafioDaSemana(w);
    expect(desafioDaSemana(w)).toEqual(a);
    expect(JSON.parse(JSON.stringify(a))).toEqual(a);
    // Instantâneo: se isto mudar, o desafio mudou para todo mundo (só mude de propósito, numa versão nova).
    expect({ semana: a.semana, semente: a.semente, modificadores: a.modificadores, regra: a.regra, nivel: a.nivel, segundos: a.segundos }).toEqual({
      semana: 2974,
      semente: 1777716633,
      modificadores: ['sangueQuente', 'sabedoria'],
      regra: 'golpeExtra',
      nivel: 24,
      segundos: 300,
    });
    expect(a.ondas[0]).toEqual([
      { species: 'escaldante', level: 24, elite: false },
      { species: 'geadinho', level: 24, elite: false },
      { species: 'rasteiro', level: 24, elite: false },
    ]);
  });

  it('semanas diferentes dão desafios diferentes (52 semanas: pelo menos 40 combinações)', () => {
    const w0 = semanaDe(Date.UTC(2027, 0, 6));
    const combos = new Set<string>();
    for (let i = 0; i < 52; i++) {
      const d = desafioDaSemana(w0 + i);
      combos.add(`${d.modificadores.join('+')}|${d.regra}|${d.ondas.map((o) => o.map((f) => f.species[0]).join('')).join('/')}`);
      expect(d.modificadores[0]).not.toBe(d.modificadores[1]);
      expect(REGRAS_ESPECIAIS[d.regra]).toBeTruthy();
      expect(d.ondas).toHaveLength(DESAFIO.ondas);
      for (const o of d.ondas) {
        expect(o.length).toBeGreaterThan(0);
        expect(o.length).toBeLessThanOrEqual(DESAFIO.maxPorOnda);
        for (const f of o) expect(ESPECIES_DESAFIO).toContain(f.species);
      }
      expect(d.segundos).toBeLessThanOrEqual(DESAFIO.maxSegundos);
      expect(d.nivel).toBe(DESAFIO.nivel + d.modificadores.reduce((n, m) => n + RIFT_MODIFIERS[m].foeLevel, 0));
    }
    expect(combos.size).toBeGreaterThanOrEqual(40);
  });

  it('pontuação e tentativa: só a primeira da semana vale', () => {
    expect(pontuarDesafio({ ondasVencidas: 5, segundosSobrando: 40, desmaiou: false, vidaPerdida: 50 })).toBe(5000 + 200 + 300 - 100);
    expect(pontuarDesafio({ ondasVencidas: 0, segundosSobrando: 0, desmaiou: true, vidaPerdida: 999 })).toBe(0);
    const s = novaSessao();
    expect(jaTentou(s, 2870)).toBe(false);
    const a = registrarTentativa(s, 2870, 4000, 'Brasinha', 10);
    expect(a.contou).toBe(true);
    expect(a.recorde).toEqual({ modo: 'semana:2870', nome: 'Brasinha', pontos: 4000, em: 10 });
    const b = registrarTentativa(s, 2870, 9000, 'Brasinha', 20);
    expect(b.contou).toBe(false);
    expect(s.extras.fim.semanas['2870']).toBe(4000);
    expect(s.extras.fim.tentativas['2870']).toBe(2);
    expect(planoDoDesafio(desafioDaSemana(2870)).waves).toHaveLength(DESAFIO.ondas);
  });
});

describe('fase 38: corrida de chefes', () => {
  it('liberada depois de vencer todos; segue a ordem dos chefes; soma o tempo', () => {
    const s = novaSessao();
    expect(corridaLiberada(s)).toBe(false);
    for (const b of BOSS_IDS) s.world.bossWins[b] = 1;
    expect(corridaLiberada(s)).toBe(true);
    const c = iniciarCorrida();
    const vistos: string[] = [];
    let i = 0;
    while (proximoChefe(c)) {
      vistos.push(proximoChefe(c)!);
      expect(nivelNaCorrida(c.indice)).toBe(24 + 2 * i);
      vitoriaNaCorrida(c, 60 + i);
      i++;
    }
    expect(vistos).toEqual([...BOSS_IDS]);
    expect(c.venceu).toBe(true);
    expect(c.tempo).toBe(BOSS_IDS.reduce((n, _, k) => n + 60 + k, 0));
    const r = fecharCorrida(s, c, 'Brasinha', 5)!;
    expect(r.modo).toBe('chefes');
    expect(s.extras.fim.corrida.melhor).toBe(Math.round(c.tempo));
    // Um tempo pior não troca o recorde.
    const c2 = iniciarCorrida();
    for (const _ of BOSS_IDS) vitoriaNaCorrida(c2, 500);
    fecharCorrida(s, c2, 'Brasinha', 6);
    expect(s.extras.fim.corrida.melhor).toBe(Math.round(c.tempo));
    expect(vidaEntreChefes(10, 100)).toBe(35);
    expect(vidaEntreChefes(90, 100)).toBe(100);
  });

  it('desmaiar termina sem tempo e sem recorde', () => {
    const s = novaSessao();
    const c = iniciarCorrida();
    vitoriaNaCorrida(c, 30);
    derrotaNaCorrida(c);
    expect(proximoChefe(c)).toBeNull();
    expect(fecharCorrida(s, c, 'X', 1)).toBeNull();
    expect(s.extras.fim.corrida).toEqual({ melhor: null, vezes: 1 });
  });
});

describe('fase 38: Fenda sem fim', () => {
  it('um modificador a mais a cada 5 andares, sem passar dos limites', () => {
    expect(modificadoresDoAndar(1, 9)).toHaveLength(0);
    expect(modificadoresDoAndar(5, 9)).toHaveLength(0);
    expect(modificadoresDoAndar(6, 9)).toHaveLength(1);
    expect(modificadoresDoAndar(26, 9)).toHaveLength(5);
    // Os primeiros modificadores não mudam quando o andar sobe.
    expect(modificadoresDoAndar(26, 9).slice(0, 2)).toEqual(modificadoresDoAndar(11, 9));
    for (const andar of [1, 5, 6, 10, 20, 50, 100]) {
      const p = planoSemFim(andar, 1234, 30);
      expect(p.andar).toBe(andar);
      expect(p.seconds).toBeLessThanOrEqual(SEM_FIM.maxSegundos);
      expect(p.seconds).toBeGreaterThanOrEqual(30);
      for (const w of p.waves) expect(w.length).toBeLessThanOrEqual(SEM_FIM.maxPorOnda);
      expect(planoSemFim(andar, 1234, 30)).toEqual(p);
    }
    expect(planoSemFim(20, 1, 30).waves[0][0].level).toBeGreaterThan(planoSemFim(2, 1, 30).waves[0][0].level);
  });

  it('liberada na Fenda 10; o recorde é o andar mais alto', () => {
    const s = novaSessao();
    expect(semFimLiberada(s)).toBe(false);
    s.world.rift.best = 10;
    expect(semFimLiberada(s)).toBe(true);
    recordeSemFim(s, 12, 'X', 1);
    recordeSemFim(s, 7, 'X', 2);
    expect(s.extras.fim.semFim).toEqual({ melhor: 12, vezes: 2 });
    expect(recordeSemFim(s, 0, 'X', 3)).toBeNull();
  });
});

describe('fase 38: bestiário completo', () => {
  it('três marcos por criatura; cada recompensa sai uma vez só', () => {
    const s = novaSessao();
    expect(marcoDe(s, 'rasteiro').alcancados).toBe(0);
    expect(resgatarMarco(s, 'rasteiro').ok).toBe(false);
    s.world.seen.push('rasteiro');
    expect(marcoDe(s, 'rasteiro').alcancados).toBe(1);
    const w = s.wallet;
    expect(resgatarMarco(s, 'rasteiro').ok).toBe(true);
    expect(s.wallet).toBe(w + 20);
    expect(resgatarMarco(s, 'rasteiro').ok).toBe(false);
    s.kills.rasteiro = 25;
    expect(marcoDe(s, 'rasteiro').alcancados).toBe(3);
    expect(resgatarMarco(s, 'rasteiro').ok).toBe(true);
    expect(resgatarMarco(s, 'rasteiro').ok).toBe(true);
    expect(countOf(s.inventory, 'runaMente2')).toBe(1);
    expect(resgatarMarco(s, 'rasteiro').ok).toBe(false);
    expect(s.extras.fim.bestiario.rasteiro).toBe(3);
  });

  it('chefes contam vitórias (1, 2 e 4); completo com tudo no máximo', () => {
    const s = novaSessao();
    s.world.bossWins.vazio = 2;
    expect(marcoDe(s, 'vazio').alcancados).toBe(2);
    expect(bestiarioCompleto(s)).toBe(false);
    for (const id of Object.keys(CREATURES)) {
      if ((BOSS_IDS as readonly string[]).includes(id)) s.world.bossWins[id as (typeof BOSS_IDS)[number]] = 4;
      else {
        s.world.seen.push(id as (typeof WILD_IDS)[number]);
        s.kills[id as (typeof WILD_IDS)[number]] = 25;
      }
    }
    expect(bestiarioCompleto(s)).toBe(true);
  });
});
