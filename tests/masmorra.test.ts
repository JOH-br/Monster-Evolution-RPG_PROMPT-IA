import { describe, expect, it } from 'vitest';
import { ARENAS_31, MASMORRA_IDS } from '../src/data/lugares31';
import { MASMORRAS } from '../src/data/masmorras';
import {
  andar,
  chegouAoFim,
  criarEstado,
  gradeDaMasmorra,
  inicioDe,
  lerPecas,
  portaAberta,
  resolverMasmorra,
  usar,
  LADRILHO_MASMORRA,
} from '../src/systems/masmorra';
import { centroDoLadrilho, chaoDoEspaco, lerGrade } from '../src/world/espacos';

describe('masmorras: cada uma tem solução', () => {
  for (const id of MASMORRA_IDS) {
    it(`${id}: o resolvedor chega ao final só com o que há dentro`, { timeout: 60000 }, () => {
      const sol = resolverMasmorra(MASMORRAS[id]);
      expect(sol, `${id} sem solução`).not.toBeNull();
      // Curta, mas com quebra-cabeça de verdade: pelo menos um uso de peça e uma porta no caminho.
      expect(sol!.passos.some((p) => p.tipo === 'usar')).toBe(true);
      expect(sol!.passos.length).toBeGreaterThan(12);
      expect(sol!.passos.length).toBeLessThan(400);
      // Reproduz a solução com as funções do jogo e confere que chega ao final.
      const m = criarEstado(MASMORRAS[id]);
      let j = inicioDe(m);
      for (const p of sol!.passos) {
        if (p.tipo === 'andar') j = andar(m, j, p.dir);
        else expect(usar(m, j, p.alvo).ok).toBe(true);
      }
      expect(chegouAoFim(m, j)).toBe(true);
    });

    it(`${id}: sem abrir as portas, o final é inalcançável`, { timeout: 60000 }, () => {
      expect(resolverMasmorra(MASMORRAS[id], { travarPortas: true })).toBeNull();
    });
  }

  it('every dungeon grid is closed, has one entrance, one end and well-formed door rules', () => {
    for (const id of MASMORRA_IDS) {
      const def = MASMORRAS[id];
      const g = lerGrade(def.grade);
      for (let i = 0; i < g.W; i++) expect(g.at(i, 0) === '#' && g.at(i, g.H - 1) === '#').toBe(true);
      for (let j = 0; j < g.H; j++) expect(g.at(0, j) === '#' && g.at(g.W - 1, j) === '#').toBe(true);
      const p = lerPecas(def);
      expect(p.inicio.i).toBeGreaterThan(0);
      expect(p.fim.i).toBeGreaterThan(0);
      expect(def.portas.length).toBe(p.portas.length);
      expect(def.fontes.length).toBe(p.fontes.length);
      const ref = { p: p.placas.length, l: p.alavancas.length, t: p.turbinas.length, c: p.cristais.length };
      for (const regra of def.portas) {
        for (const s of [...(regra.quando ?? []), ...(regra.sequencia ?? [])]) {
          expect(Number(s.slice(1))).toBeLessThan(ref[s[0] as keyof typeof ref]);
        }
      }
      expect(def.recompensa.length).toBeGreaterThan(0);
    }
  });
});

describe('masmorras: regras das peças', () => {
  it('a plate holds its door only while something weighs on it', () => {
    const m = criarEstado(MASMORRAS.grutaMusgo);
    const placa = m.pecas.placas[0];
    const t = placa.j * m.W + placa.i;
    expect(portaAberta(m, 0, null)).toBe(false);
    expect(portaAberta(m, 0, t)).toBe(true);
    expect(portaAberta(m, 0, t - 1)).toBe(false);
    m.blocos[0] = t;
    expect(portaAberta(m, 0, null)).toBe(true);
  });

  it('a lever sequence opens only in order, and a wrong pull resets it', () => {
    const m = criarEstado(MASMORRAS.fornoAntigo);
    const lado = (k: number) => {
      const l = m.pecas.alavancas[k];
      return (l.j + 1) * m.W + l.i; // o ladrilho ao sul da alavanca
    };
    const puxa = (k: number) => usar(m, lado(k), lado(k) - m.W);
    // Ordem certa (mural): leste (l1), oeste (l0), meio (l2).
    puxa(1);
    puxa(2); // errado: reinicia
    expect(m.alavancas.every((a) => !a)).toBe(true);
    expect(portaAberta(m, 0, null)).toBe(false);
    puxa(1);
    puxa(0);
    puxa(2);
    expect(portaAberta(m, 0, null)).toBe(true);
    // Depois de aberta, a porta de sequência não fecha mais.
    puxa(2);
    expect(portaAberta(m, 0, null)).toBe(true);
  });

  it('an element target needs the element, from a spell or from a fountain charge, and the charge is spent', () => {
    const m = criarEstado(MASMORRAS.cavernaCristal);
    const gelo = m.def.grade.findIndex((l) => l.includes('G'));
    const gi = m.def.grade[gelo].indexOf('G');
    const alvo = gelo * m.W + gi;
    const de = alvo - 1;
    expect(usar(m, de, alvo)).toEqual({ ok: false, motivo: 'precisa de fogo' });
    m.carga = 'fogo';
    expect(usar(m, de, alvo).ok).toBe(true);
    expect(m.carga).toBeNull();
    // Com a magia de fogo não há carga a gastar.
    const n = criarEstado(MASMORRAS.cavernaCristal);
    expect(usar(n, de, alvo, ['fogo']).ok).toBe(true);
  });

  it('a block does not go through walls, closed doors or open pits, but crosses a bridge', () => {
    const m = criarEstado(MASMORRAS.cisternaBrejo);
    const b = m.blocos[1];
    // Empurrar para leste o bloco da sala de baixo: há parede logo depois.
    const j = andar(m, b - 1 - 1, 'l');
    expect(j).toBe(b - 1);
    const laje = m.pecas.lajes[0];
    const fosso = m.pecas.fossoDaLaje[0];
    expect(fosso.length).toBe(6);
    m.carga = 'terra';
    expect(usar(m, laje.j * m.W + laje.i + 1, laje.j * m.W + laje.i).ok).toBe(true);
    expect(m.pontes[0]).toBe(true);
  });

  it('a finished dungeon opens every door', () => {
    const m = criarEstado(MASMORRAS.observatorio, true);
    for (let k = 0; k < m.pecas.portas.length; k++) expect(portaAberta(m, k, null)).toBe(true);
  });

  it('gives the game a ground with collision on the tiles', () => {
    const m = criarEstado(MASMORRAS.grutaMusgo);
    const jogador = inicioDe(m);
    const g = gradeDaMasmorra(m, () => jogador);
    const chao = chaoDoEspaco(g);
    const s = centroDoLadrilho(g, m.pecas.inicio.i, m.pecas.inicio.j);
    expect(chao.heightAt(s.x, s.z)).toBe(0);
    // Andando para o sul sai da grade: a parede empurra de volta.
    const r = chao.resolve(s.x, s.z + LADRILHO_MASMORRA * 0.9, 0.5);
    expect(r.z).toBeLessThan(s.z + LADRILHO_MASMORRA * 0.9);
  });
});

describe('arenas de masmorra', () => {
  it('the reserved arena sits on the end tile and fits the final room', () => {
    for (const a of Object.values(ARENAS_31)) {
      if (a.onde !== 'masmorra') continue;
      const def = MASMORRAS[a.masmorra!];
      expect(def.arena).toBe(a.id);
      const m = criarEstado(def);
      const g = gradeDaMasmorra(m, () => null);
      const c = centroDoLadrilho(g, m.pecas.fim.i, m.pecas.fim.j);
      expect({ x: a.x, z: a.z }).toEqual(c);
      // Nenhuma parede dentro do raio da arena menos 1 m.
      for (let j = 0; j < m.H; j++)
        for (let i = 0; i < m.W; i++) {
          const t = centroDoLadrilho(g, i, j);
          if (Math.hypot(t.x - a.x, t.z - a.z) <= a.raio - 1) expect(def.grade[j][i]).not.toBe('#');
        }
    }
  });
});
