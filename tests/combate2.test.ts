/**
 * Combate 2.0 (fase 32): janelas de aparar e de esquiva perfeita medidas em ms (nas bordas), câmera lenta,
 * buffer de entrada, combos, hitstop e postura.
 */
import { describe, expect, it } from 'vitest';
import { CAMERA_LENTA, COMBOS, CONTRA_GOLPE, GUARDA_DANO, HITSTOP, JANELA_EMENDA, JANELAS, passoDe, POSTURA } from '../src/data/combate2';
import {
  comandar,
  CORRENTES,
  duracao,
  escalaTempo,
  gastarContra,
  hitstopDe,
  IFRAMES_ESQUIVA,
  novaPostura,
  novoLutador,
  passo,
  proximoPasso,
  quebrada,
  recuperarPostura,
  resolverImpacto,
  somarPostura,
  type Lutador,
} from '../src/systems/combate2';
import { emitirCombate2, heroi, ouvirCombate2, type EventoCombate2 } from '../src/systems/eventosCombate';

const lutador = (assistido = false, reduzirMovimento = false): Lutador => novoLutador(heroi(0), { assistido, reduzirMovimento });

/** Aperta `cmd`, espera `antes` ms e recebe um golpe. */
function golpeDepois(l: Lutador, cmd: 'aparar' | 'esquivar', antes: number, defesa: 'aparavel' | 'esquivavel' | 'area' = 'aparavel') {
  passo(l, 1000);
  comandar(l, cmd);
  passo(l, antes);
  return resolverImpacto(l, { defesa, acertaria: true });
}

describe('aparar: janela medida em milissegundos', () => {
  it('normal: 160 ms de janela perfeita, depois 240 ms de guarda, depois nada', () => {
    expect(JANELAS.normal.aparar).toBe(160);
    expect(JANELAS.normal.guarda).toBe(240);
    expect(golpeDepois(lutador(), 'aparar', 0).resultado).toBe('aparado');
    expect(golpeDepois(lutador(), 'aparar', 159).resultado).toBe('aparado');
    expect(golpeDepois(lutador(), 'aparar', 160).resultado).toBe('aparado');
    expect(golpeDepois(lutador(), 'aparar', 161).resultado).toBe('guarda');
    expect(golpeDepois(lutador(), 'aparar', 400).resultado).toBe('guarda');
    // Passou da guarda: o aparo venceu no quadro (trava) e o golpe acerta.
    expect(golpeDepois(lutador(), 'aparar', 401).resultado).toBe('acertou');
  });

  it('assistido: 280 ms de janela perfeita e 300 ms de guarda', () => {
    expect(golpeDepois(lutador(true), 'aparar', 280).resultado).toBe('aparado');
    expect(golpeDepois(lutador(true), 'aparar', 281).resultado).toBe('guarda');
    expect(golpeDepois(lutador(true), 'aparar', 580).resultado).toBe('guarda');
    expect(golpeDepois(lutador(true), 'aparar', 581).resultado).toBe('acertou');
  });

  it('aparado: sem dano, hitstop de aparo e contra-golpe ×1,5 por 900 ms; guarda: metade do dano', () => {
    const l = lutador();
    const r = golpeDepois(l, 'aparar', 100);
    expect(r.danoMult).toBe(0);
    expect(r.eventos.map((e) => e.tipo)).toEqual(['aparoPerfeito', 'hitstop', 'contraGolpe']);
    expect(r.eventos.find((e) => e.tipo === 'hitstop')).toMatchObject({ ms: HITSTOP.aparo });
    passo(l, CONTRA_GOLPE.aparar.ms - 1);
    expect(gastarContra(l)).toBe(1.5);
    expect(gastarContra(l)).toBe(1);
    expect(golpeDepois(lutador(), 'aparar', 300).danoMult).toBe(GUARDA_DANO);
  });

  it('o contra-golpe vence no prazo', () => {
    const l = lutador();
    golpeDepois(l, 'aparar', 50);
    passo(l, CONTRA_GOLPE.aparar.ms + 1);
    expect(gastarContra(l)).toBe(1);
  });

  it('golpe que não é aparável (esquivável ou de área) não é aparado nem bloqueado', () => {
    expect(golpeDepois(lutador(), 'aparar', 50, 'esquivavel').resultado).toBe('acertou');
    expect(golpeDepois(lutador(), 'aparar', 50, 'area').resultado).toBe('acertou');
  });

  it('um aparo vale para um acerto só: uma corrente de três pede três botões', () => {
    const l = lutador();
    expect(golpeDepois(l, 'aparar', 80).resultado).toBe('aparado');
    passo(l, 300);
    expect(resolverImpacto(l, { defesa: 'aparavel', acertaria: true }).resultado).toBe('acertou');
  });

  it('apertar a esmo trava o aparo por 300 ms (150 no assistido)', () => {
    const l = lutador();
    passo(l, 1000);
    comandar(l, 'aparar');
    const evs = passo(l, 401);
    expect(evs).toContainEqual({ tipo: 'aparoNoVazio', defensor: heroi(0), travaMs: 300 });
    expect(comandar(l, 'aparar').resultado).toBe('ignorado');
    passo(l, 299);
    expect(comandar(l, 'aparar').resultado).toBe('ignorado');
    passo(l, 1);
    expect(comandar(l, 'aparar').resultado).toBe('feito');
    const a = lutador(true);
    passo(a, 1000);
    comandar(a, 'aparar');
    expect(passo(a, 581)).toContainEqual({ tipo: 'aparoNoVazio', defensor: heroi(0), travaMs: 150 });
  });
});

describe('esquiva perfeita: janela em ms e câmera lenta curta', () => {
  it('normal: esquiva começada até 130 ms antes do impacto é perfeita; depois, esquiva comum até 360 ms', () => {
    expect(golpeDepois(lutador(), 'esquivar', 130, 'esquivavel').resultado).toBe('esquivaPerfeita');
    expect(golpeDepois(lutador(), 'esquivar', 131, 'esquivavel').resultado).toBe('esquivou');
    expect(golpeDepois(lutador(), 'esquivar', IFRAMES_ESQUIVA, 'area').resultado).toBe('esquivou');
    expect(golpeDepois(lutador(), 'esquivar', IFRAMES_ESQUIVA + 1, 'area').resultado).toBe('acertou');
  });

  it('assistido: 240 ms', () => {
    expect(golpeDepois(lutador(true), 'esquivar', 240, 'esquivavel').resultado).toBe('esquivaPerfeita');
    expect(golpeDepois(lutador(true), 'esquivar', 241, 'esquivavel').resultado).toBe('esquivou');
  });

  it('esquiva perfeita vale para qualquer golpe que pegaria, até o aparável', () => {
    expect(golpeDepois(lutador(), 'esquivar', 60, 'aparavel').resultado).toBe('esquivaPerfeita');
    const l = lutador();
    passo(l, 1000);
    comandar(l, 'esquivar');
    passo(l, 50);
    // Um golpe que não pegaria não dá esquiva perfeita (nem câmera lenta).
    expect(resolverImpacto(l, { defesa: 'esquivavel', acertaria: false }).eventos).toEqual([]);
  });

  it('câmera lenta: fator 0,35 por 450 ms de tempo real; recarga de 2500 ms; contra-golpe ×1,35', () => {
    const l = lutador();
    const r = golpeDepois(l, 'esquivar', 40, 'esquivavel');
    expect(r.eventos).toContainEqual({ tipo: 'cameraLenta', fator: CAMERA_LENTA.fator, ms: CAMERA_LENTA.ms });
    expect(escalaTempo(l)).toBe(0.35);
    passo(l, 449);
    expect(escalaTempo(l)).toBe(0.35);
    passo(l, 1);
    expect(escalaTempo(l)).toBe(1);
    expect(gastarContra(l)).toBe(CONTRA_GOLPE.esquivaPerfeita.mult);
    // Outra esquiva perfeita antes da recarga: tem bônus, mas sem câmera lenta.
    comandar(l, 'esquivar');
    passo(l, 30);
    const r2 = resolverImpacto(l, { defesa: 'esquivavel', acertaria: true });
    expect(r2.resultado).toBe('esquivaPerfeita');
    expect(r2.eventos.some((e) => e.tipo === 'cameraLenta')).toBe(false);
    passo(l, CAMERA_LENTA.recarga);
    comandar(l, 'esquivar');
    passo(l, 30);
    expect(resolverImpacto(l, { defesa: 'esquivavel', acertaria: true }).eventos.some((e) => e.tipo === 'cameraLenta')).toBe(true);
  });

  it('com "Reduzir movimento", não há câmera lenta, mas o contra-golpe continua', () => {
    const l = lutador(false, true);
    const r = golpeDepois(l, 'esquivar', 40, 'esquivavel');
    expect(r.resultado).toBe('esquivaPerfeita');
    expect(r.eventos.some((e) => e.tipo === 'cameraLenta')).toBe(false);
    expect(escalaTempo(l)).toBe(1);
    expect(gastarContra(l)).toBe(1.35);
  });
});

describe('combos leves e pesados', () => {
  /** Aperta os botões um a um, cada um logo que o golpe anterior acaba. Devolve os nomes na ordem. */
  function corrente(botoes: string): string[] {
    const l = lutador();
    const nomes: string[] = [];
    for (const b of botoes) {
      const r = comandar(l, b as 'L' | 'P');
      for (const e of r.eventos) if (e.tipo === 'golpe') nomes.push(e.corrente);
      passo(l, duracao(l.acao!.passo));
    }
    return nomes;
  }

  it('cada corrente da tabela sai na ordem certa', () => {
    expect(corrente('LLL')).toEqual(['L', 'LL', 'LLL']);
    expect(corrente('LLP')).toEqual(['L', 'LL', 'LLP']);
    expect(corrente('LP')).toEqual(['L', 'LP']);
    expect(corrente('PP')).toEqual(['P', 'PP']);
    // Depois do fim, a corrente recomeça.
    expect(corrente('LLLL')).toEqual(['L', 'LL', 'LLL', 'L']);
    expect(corrente('PPP')).toEqual(['P', 'PP', 'P']);
    expect(CORRENTES).toEqual(['L', 'LL', 'LLL', 'P', 'LP', 'LLP', 'PP']);
  });

  it('passou da janela de emenda (380 ms), volta ao começo', () => {
    const l = lutador();
    comandar(l, 'L');
    passo(l, duracao(passoDe('L')!) + JANELA_EMENDA);
    expect(comandar(l, 'L').eventos[0]).toMatchObject({ corrente: 'LL' });
    const m = lutador();
    comandar(m, 'L');
    passo(m, duracao(passoDe('L')!) + JANELA_EMENDA + 1);
    expect(comandar(m, 'L').eventos[0]).toMatchObject({ corrente: 'L' });
  });

  it('o quadro ativo sai no fim do preparo, uma vez por golpe', () => {
    const l = lutador();
    comandar(l, 'P');
    const p = passoDe('P')!;
    expect(passo(l, p.preparo - 1).filter((e) => e.tipo === 'golpeAtivo')).toHaveLength(0);
    expect(passo(l, 1)).toContainEqual({ tipo: 'golpeAtivo', ator: heroi(0), corrente: 'P' });
    expect(passo(l, 50).filter((e) => e.tipo === 'golpeAtivo')).toHaveLength(0);
  });

  it('a corrente leve bate por segundo perto da Investida de hoje (não muda o equilíbrio); o pesado tira mais postura', () => {
    const L = passoDe('L')!;
    const dps = L.dano / (duracao(L) / 1000);
    expect(dps).toBeGreaterThan(1.6);
    expect(dps).toBeLessThan(2.2);
    for (const c of COMBOS.filter((x) => x.corrente.endsWith('P'))) expect(c.postura).toBeGreaterThan(passoDe('LL')!.postura);
    expect(passoDe('LLP')!.quebraGuarda).toBe(true);
    expect(proximoPasso('LLL', 'L').corrente).toBe('L');
  });

  it('hitstop: leve 45, pesado 80, fim de combo 110, crítico +25 com teto 140', () => {
    expect(hitstopDe(passoDe('L')!)).toBe(45);
    expect(hitstopDe(passoDe('P')!)).toBe(80);
    expect(hitstopDe(passoDe('LLL')!)).toBe(110);
    expect(hitstopDe(passoDe('L')!, true)).toBe(70);
    expect(hitstopDe(passoDe('LLP')!, true)).toBe(135);
    for (const c of COMBOS) expect(hitstopDe(c, true)).toBeLessThanOrEqual(HITSTOP.teto);
  });
});

describe('buffer de entrada (150 ms; 250 no assistido)', () => {
  it('apertado até 150 ms antes do fim, o comando sai quando o golpe acaba; com 151, é ignorado', () => {
    const L = duracao(passoDe('L')!);
    const a = lutador();
    comandar(a, 'L');
    passo(a, L - 150);
    expect(comandar(a, 'L').resultado).toBe('guardado');
    const evs = passo(a, 150);
    expect(evs.find((e) => e.tipo === 'golpe')).toMatchObject({ corrente: 'LL' });
    const b = lutador();
    comandar(b, 'L');
    passo(b, L - 151);
    expect(comandar(b, 'L').resultado).toBe('ignorado');
    const c = lutador(true);
    comandar(c, 'L');
    passo(c, L - 250);
    expect(comandar(c, 'L').resultado).toBe('guardado');
  });

  it('vale o último apertado; um quadro longo termina o golpe e já começa o guardado', () => {
    const l = lutador();
    comandar(l, 'L');
    passo(l, duracao(passoDe('L')!) - 100);
    comandar(l, 'L');
    comandar(l, 'P');
    const evs = passo(l, 400);
    expect(evs.filter((e) => e.tipo === 'golpe').map((e) => (e as { corrente: string }).corrente)).toEqual(['LP']);
    expect(l.acao?.passo.corrente).toBe('LP');
  });

  it('esquivar e aparar cancelam a recuperação, mas não o preparo', () => {
    const l = lutador();
    comandar(l, 'P');
    passo(l, 100);
    expect(comandar(l, 'esquivar').resultado).toBe('ignorado');
    const p = passoDe('P')!;
    passo(l, p.preparo + p.ativo - 100);
    expect(comandar(l, 'esquivar').resultado).toBe('feito');
    expect(l.acao).toBeNull();
  });
});

describe('postura', () => {
  it('enche, quebra por 2200 ms e não soma enquanto quebrada; recupera 8 por segundo depois de 2 s', () => {
    const p = novaPostura(100);
    expect(somarPostura(p, 60, 0)).toBe(false);
    expect(somarPostura(p, 40, 10)).toBe(true);
    expect(quebrada(p, 10 + POSTURA.quebraMs - 1)).toBe(true);
    expect(somarPostura(p, 50, 20)).toBe(false);
    expect(quebrada(p, 10 + POSTURA.quebraMs)).toBe(false);
    const q = novaPostura(100);
    somarPostura(q, 50, 0);
    recuperarPostura(q, 1999, 1000);
    expect(q.valor).toBe(50);
    recuperarPostura(q, 2000, 1000);
    expect(q.valor).toBe(42);
  });
});

describe('eventos para som e efeitos', () => {
  it('quem ouve recebe tudo, na ordem; cancelar a inscrição para de receber', () => {
    const got: EventoCombate2[] = [];
    const off = ouvirCombate2((e) => got.push(e));
    const l = lutador();
    const r = golpeDepois(l, 'aparar', 20);
    emitirCombate2(r.eventos);
    expect(got.map((e) => e.tipo)).toEqual(['aparoPerfeito', 'hitstop', 'contraGolpe']);
    off();
    emitirCombate2(r.eventos);
    expect(got).toHaveLength(3);
  });
});
