import { describe, expect, it } from 'vitest';
import { memoryStore } from '../src/core/storage';
import { PLACAR_MAX } from '../src/data/fimDeJogo';
import { exportSave, importSave, makeSave, readSave, writeSave } from '../src/systems/save';
import { fecharCorrida, iniciarCorrida, registrarTentativa, vitoriaNaCorrida } from '../src/systems/fimDeJogo';
import { carregarPlacar, compararRecordes, mesclarRecordesDoSave, PLACAR_KEY, placarVazio, registrarNoPlacar, salvarPlacar, sanitizePlacar, topo } from '../src/systems/placar';
import { novaSessao } from './v4helpers';

const e = (pontos: number, em: number, nome = 'A', modo = 'semFim') => ({ modo, nome, pontos, em });

describe('fase 38: placar local', () => {
  it('ordena pela pontuação; na corrida de chefes, menos tempo é melhor', () => {
    const p = placarVazio();
    registrarNoPlacar(p, e(5, 1));
    registrarNoPlacar(p, e(12, 2));
    registrarNoPlacar(p, e(8, 3));
    expect(topo(p, 'semFim').map((x) => x.pontos)).toEqual([12, 8, 5]);
    registrarNoPlacar(p, e(300, 1, 'A', 'chefes'));
    registrarNoPlacar(p, e(200, 2, 'A', 'chefes'));
    expect(topo(p, 'chefes').map((x) => x.pontos)).toEqual([200, 300]);
  });

  it('empate: quem fez primeiro fica na frente; mesmo instante: o nome (sem depender do idioma)', () => {
    const p = placarVazio();
    expect(registrarNoPlacar(p, e(10, 50, 'Zeca'))).toBe(1);
    expect(registrarNoPlacar(p, e(10, 20, 'Bia'))).toBe(1);
    expect(registrarNoPlacar(p, e(10, 20, 'Ágata'))).toBe(1);
    expect(topo(p, 'semFim').map((x) => x.nome)).toEqual(['Ágata', 'Bia', 'Zeca']);
    expect(compararRecordes('semFim')(e(10, 1, 'a'), e(10, 1, 'a'))).toBe(0);
  });

  it('guarda só os 10 melhores; a mesma entrada não entra duas vezes', () => {
    const p = placarVazio();
    for (let i = 0; i < 15; i++) registrarNoPlacar(p, e(i, i));
    expect(topo(p, 'semFim')).toHaveLength(PLACAR_MAX);
    expect(topo(p, 'semFim')[9].pontos).toBe(5);
    expect(registrarNoPlacar(p, e(0, 100))).toBeNull();
    expect(registrarNoPlacar(p, e(14, 14))).toBeNull();
    expect(topo(p, 'semFim')).toHaveLength(PLACAR_MAX);
  });

  it('salva e carrega; lixo vira placar vazio', () => {
    const store = memoryStore();
    const p = placarVazio();
    registrarNoPlacar(p, e(7, 1, 'Brasinha', 'semana:2870'));
    salvarPlacar(store, p);
    expect(carregarPlacar(store)).toEqual(p);
    store.set(PLACAR_KEY, '{quebrado');
    expect(carregarPlacar(store)).toEqual(placarVazio());
    expect(sanitizePlacar({ modos: { 'mal modo!': [e(1, 1)], semFim: [{ pontos: 'x' }, e(3, 1)] } }).modos).toEqual({ semFim: [e(3, 1)] });
  });

  it('sobrevive a um save importado, e os recordes do save entram sem duplicar', () => {
    const store = memoryStore();
    // Placar do aparelho, com um recorde antigo.
    const p = placarVazio();
    registrarNoPlacar(p, e(9, 1, 'Velho', 'semFim'));
    salvarPlacar(store, p);
    // Um save vindo de outro aparelho, com recordes próprios.
    const outro = novaSessao();
    registrarTentativa(outro, 2870, 4100, 'Visitante', 100);
    const c = iniciarCorrida();
    vitoriaNaCorrida(c, 90);
    vitoriaNaCorrida(c, 90);
    vitoriaNaCorrida(c, 90);
    vitoriaNaCorrida(c, 90);
    fecharCorrida(outro, c, 'Visitante', 101);
    const texto = exportSave(makeSave(outro, { x: 0, z: 0, facing: 0 }, 5));
    // Importar grava o slot; o placar continua lá.
    const data = importSave(texto)!;
    writeSave(store, data, 1);
    expect(readSave(store, 1)).not.toBeNull();
    const placar = carregarPlacar(store);
    expect(topo(placar, 'semFim').map((x) => x.nome)).toEqual(['Velho']);
    expect(mesclarRecordesDoSave(placar, data.session)).toBe(2);
    expect(mesclarRecordesDoSave(placar, data.session)).toBe(0);
    salvarPlacar(store, placar);
    const depois = carregarPlacar(store);
    expect(topo(depois, 'semana:2870')[0]).toMatchObject({ nome: 'Visitante', pontos: 4100 });
    expect(topo(depois, 'chefes')[0].pontos).toBe(360);
    expect(topo(depois, 'semFim')[0].nome).toBe('Velho');
  });
});
