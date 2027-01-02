/**
 * Fase 32, onda de integração: as peças puras que a cena usa para ligar o Combate 2.0 ao jogo.
 * (O jogo em si é conferido no navegador: tests/browser/smoke32_combate2.py.)
 */
import { describe, expect, it } from 'vitest';
import { ACTION_IDS, actionForCode, DEFAULT_BINDINGS, GAMEPAD_BUTTONS } from '../src/input/bindings';
import { promptFor, promptText } from '../src/input/prompts';
import { CHEFE_IDS, CHEFES } from '../src/data/chefes';
import { CREATURES } from '../src/data/bosses';
import { dentroDaMarca, golpeDe, iniciarLuta, marcaDoGolpe, MEIA_LARGURA_LINHA, RAIO_ALVO } from '../src/systems/chefes';
import { GUEST_ACTIONS } from '../src/jogo/comum';
import type { GolpeChefeId } from '../src/data/chefes';

describe('botões novos: golpe pesado e aparar', () => {
  it('têm tecla própria que não briga com nenhuma outra ação', () => {
    expect(DEFAULT_BINDINGS.golpePesado).toEqual(['KeyX']);
    expect(DEFAULT_BINDINGS.aparar).toEqual(['KeyZ']);
    const usadas = ACTION_IDS.flatMap((a) => DEFAULT_BINDINGS[a]);
    expect(usadas.filter((c) => c === 'KeyX' || c === 'KeyZ')).toHaveLength(2);
    expect(actionForCode(DEFAULT_BINDINGS, 'KeyX')).toBe('golpePesado');
    expect(actionForCode(DEFAULT_BINDINGS, 'KeyZ')).toBe('aparar');
  });

  it('no controle e no toque a dica diz como fazer; o convidado do co-op e da LAN também usa', () => {
    // Os 16 botões do controle já têm dono: os dois golpes são de contexto (B parado, Y sem interação).
    expect(Object.values(GAMEPAD_BUTTONS)).not.toContain('aparar');
    expect(promptFor('controle', DEFAULT_BINDINGS, 'aparar').text).toContain('B');
    expect(promptFor('controle', DEFAULT_BINDINGS, 'golpePesado').text).toContain('Y');
    // A barra mostra só o botão colorido; a regra de contexto vai na nota.
    expect(promptFor('controle', DEFAULT_BINDINGS, 'golpePesado')).toMatchObject({ text: 'Y', kind: 'pad', pad: 3, nota: 'sem nada para interagir' });
    expect(promptFor('controle', DEFAULT_BINDINGS, 'aparar')).toMatchObject({ text: 'B', kind: 'pad', pad: 1, nota: 'parado, sem direção' });
    expect(promptText('controle', DEFAULT_BINDINGS, 'aparar')).toBe('botão B (parado, sem direção)');
    expect(promptFor('toque', DEFAULT_BINDINGS, 'aparar').text).toBe('🛡');
    expect(promptFor('toque', DEFAULT_BINDINGS, 'golpePesado').text).toBe('🔨');
    expect(GUEST_ACTIONS.has('aparar') && GUEST_ACTIONS.has('golpePesado')).toBe(true);
  });
});

describe('chefes novos no jogo', () => {
  it('cada chefe é uma criatura do CREATURES (modelo, nome e elemento)', () => {
    for (const id of CHEFE_IDS) {
      const c = CREATURES[id];
      expect(c.name).toBe(CHEFES[id].nome);
      expect(c.element).toBe(CHEFES[id].elemento);
      expect(c.temperament).toBe('agressivo');
    }
  });

  it('a marca "alvo" fica em cima do jogador; o círculo, em volta do chefe; a linha vai do chefe ao jogador', () => {
    const l = iniciarLuta('brumagoa');
    const chefe = { x: 0, z: 0 };
    const jogador = { x: 0, z: 5 };
    const ids = Object.keys(l.def.golpes) as GolpeChefeId[];
    for (const id of ids) {
      const g = golpeDe(l, id);
      const m = marcaDoGolpe(g, chefe, jogador);
      if (g.forma === 'alvo') {
        expect(m).toMatchObject({ x: 0, z: 5, alcance: RAIO_ALVO });
        expect(dentroDaMarca(m, 0, 5)).toBe(true);
        expect(dentroDaMarca(m, 0, 5 + RAIO_ALVO + 1)).toBe(false);
      } else if (g.forma === 'circulo') {
        expect(dentroDaMarca(m, 0, g.alcance - 0.1)).toBe(true);
        expect(dentroDaMarca(m, 0, g.alcance + 1)).toBe(false);
      } else {
        expect(m.dz).toBeCloseTo(1);
        expect(dentroDaMarca(m, 0, g.alcance * 0.5)).toBe(true);
        // Fora da faixa pelo lado e atrás do chefe: escapa.
        expect(dentroDaMarca(m, MEIA_LARGURA_LINHA + 1, g.alcance * 0.5)).toBe(false);
        expect(dentroDaMarca(m, 0, -2)).toBe(false);
      }
    }
  });

  it('a linha não depende de eixo: girada, pega o mesmo ponto relativo', () => {
    const g = { ...golpeDe(iniciarLuta('brumagoa'), 'lingua') };
    expect(g.forma).toBe('linha');
    const m = marcaDoGolpe(g, { x: 10, z: 10 }, { x: 15, z: 10 });
    expect(dentroDaMarca(m, 13, 10.5)).toBe(true);
    expect(dentroDaMarca(m, 13, 10 + MEIA_LARGURA_LINHA + 1)).toBe(false);
  });
});

describe('ganchos do MAPA (fase 31)', () => {
  it('cada masmorra dá uma runa de nível 2 que existe, e as famílias não se repetem', async () => {
    const { RUNA_DA_MASMORRA } = await import('../src/data/chefes');
    const { MASMORRA_IDS } = await import('../src/data/lugares31');
    const { ITEMS, runeId } = await import('../src/data/items');
    for (const id of MASMORRA_IDS) expect(ITEMS[runeId(RUNA_DA_MASMORRA[id], 2)], id).toBeDefined();
    expect(new Set(MASMORRA_IDS.map((id) => RUNA_DA_MASMORRA[id])).size).toBe(MASMORRA_IDS.length);
  });

  it('os chefes de masmorra ficam na arena que a masmorra reservou (coordenadas do espaço)', async () => {
    const { MASMORRAS } = await import('../src/data/masmorras');
    const { ARENAS_31 } = await import('../src/data/lugares31');
    for (const id of CHEFE_IDS) {
      const l = CHEFES[id].local;
      if (l.tipo !== 'masmorra') continue;
      const arena = MASMORRAS[l.masmorra].arena;
      expect(arena, id).toBe(CHEFES[id].arenaId);
      expect(CHEFES[id].posicao, id).toEqual(expect.objectContaining({ x: ARENAS_31[arena!].x, z: ARENAS_31[arena!].z }));
    }
  });
});
