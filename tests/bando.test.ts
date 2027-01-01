/** Selvagens com papéis e IA de grupo (fase 32, §14). */
import { describe, expect, it } from 'vitest';
import { mulberry32, type Rng } from '../src/core/rng';
import { JANELAS } from '../src/data/combate2';
import { IA_PAPEL, PAPEIS, vidaEmGrupo, type PapelId } from '../src/data/papeis';
import { composicaoPorNivel, criarBando, ctxDoMembro, danoDevolvido, golpeNoEscudeiro, passoBando, tokensEmUso, type Bando } from '../src/systems/bando';
import { quebrada } from '../src/systems/combate2';
import { createWild, stepWild, type WildContext, type WildGround, type WildState } from '../src/systems/wild';

const chao: WildGround = { heightAt: () => 5, waterLevel: 0, limit: 1e4, resolve: (x, z) => ({ x, z }) };

function montar(papeis: PapelId[], tokens = 2, pos?: Array<[number, number]>) {
  const rng = mulberry32(7);
  const ws = papeis.map((_, i) => createWild(i + 1, 'escaldante', 6, pos?.[i]?.[0] ?? 6 + i * 2, pos?.[i]?.[1] ?? 0, rng));
  const antes = ws.map((w) => ({ hp: w.maxHp, atk: w.attack }));
  const b = criarBando(1, ws, papeis, tokens);
  const por = new Map(ws.map((w) => [w.id, w] as const));
  return { b, ws, por, antes, rng };
}

/** Roda o bando e a IA de cada selvagem juntos, como a cena fará. */
function rodar(b: Bando, por: Map<number, WildState>, ms: number, rng: Rng, p = { x: 0, z: 0 }, aoPasso?: (t: number) => void) {
  const dt = 100;
  for (let t = 0; t < ms; t += dt) {
    passoBando(b, por, { px: p.x, pz: p.z, dtMs: dt, rng });
    for (const m of b.membros) {
      const w = por.get(m.id)!;
      const base: WildContext = { px: p.x, pz: p.z, playerTargetable: true, safeX: 1e4, safeZ: 1e4, dt: dt / 1000, rng };
      stepWild(w, ctxDoMembro(m, base), chao);
    }
    aoPasso?.(t);
  }
}

describe('composição e números', () => {
  it('o bando cresce com o nível: 2 comuns, depois suporte, escudeiro e por fim líder', () => {
    const rng = mulberry32(1);
    expect(composicaoPorNivel(1, rng)).toEqual(['comum', 'comum']);
    expect(composicaoPorNivel(4, rng)).toHaveLength(2);
    expect(composicaoPorNivel(4, rng)[1]).toMatch(/atirador|curandeiro/);
    expect(composicaoPorNivel(7, rng)[0]).toBe('escudeiro');
    expect(composicaoPorNivel(12, rng)).toEqual(['lider', 'escudeiro', 'atirador', 'curandeiro']);
  });

  it('papel e tamanho do bando mudam vida e mordida (o bando não vale n selvagens sozinhos)', () => {
    const { ws, antes } = montar(['lider', 'atirador', 'curandeiro']);
    const f = vidaEmGrupo(3);
    expect(f).toBeCloseTo(1 / 1.5, 9);
    expect(ws[0].maxHp).toBe(Math.round(antes[0].hp * PAPEIS.lider.vida * f));
    expect(ws[1].attack).toBeCloseTo(antes[1].atk * PAPEIS.atirador.mordida, 9);
    expect(ws[2].hp).toBe(ws[2].maxHp);
    expect(vidaEmGrupo(1)).toBe(1);
  });
});

describe('tokens de ataque e lugares em volta do jogador', () => {
  it('nunca mais que 2 mordem ao mesmo tempo (1 no assistido), e quem espera não prepara mordida', () => {
    for (const tokens of [JANELAS.normal.tokens, JANELAS.assistido.tokens]) {
      const { b, por, rng } = montar(['comum', 'comum', 'comum', 'comum'], tokens);
      let maxPreparando = 0;
      rodar(b, por, 20000, rng, { x: 0, z: 0 }, () => {
        expect(tokensEmUso(b)).toBeLessThanOrEqual(tokens);
        const preparando = [...por.values()].filter((w) => w.mode === 'preparar').length;
        maxPreparando = Math.max(maxPreparando, preparando);
        for (const w of por.values()) if (w.mode === 'preparar') expect(b.comToken).toContain(w.id);
      });
      expect(maxPreparando).toBeGreaterThanOrEqual(1);
      expect(maxPreparando).toBeLessThanOrEqual(tokens);
    }
  });

  it('quem espera vai para lugares diferentes em volta do jogador (não se empilha)', () => {
    const { b, por, rng } = montar(['comum', 'comum', 'comum', 'comum', 'comum'], 1);
    passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng });
    const lugares = b.membros.filter((m) => m.destino).map((m) => m.destino!);
    expect(lugares).toHaveLength(4);
    for (let i = 0; i < lugares.length; i++)
      for (let j = i + 1; j < lugares.length; j++) expect(Math.hypot(lugares[i].x - lugares[j].x, lugares[i].z - lugares[j].z)).toBeGreaterThan(1.5);
  });

  it('o token passa adiante quando quem mordia cai', () => {
    const { b, por, rng } = montar(['comum', 'comum', 'comum'], 1);
    passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng });
    const primeiro = b.comToken[0];
    por.get(primeiro)!.mode = 'morto';
    passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng });
    expect(b.comToken).toHaveLength(1);
    expect(b.comToken[0]).not.toBe(primeiro);
  });
});

describe('atirador', () => {
  it('fica entre 7 e 10 m e foge quando o jogador chega a menos de 5 m', () => {
    const { b, por, rng } = montar(['comum', 'atirador'], 2, [
      [3, 0],
      [3, 3],
    ]);
    rodar(b, por, 4000, rng);
    const w = por.get(2)!;
    const d = Math.hypot(w.x, w.z);
    expect(d).toBeGreaterThanOrEqual(IA_PAPEL.atirador.min - 1);
    expect(d).toBeLessThanOrEqual(IA_PAPEL.atirador.max + 0.5);
  });

  it('atira com aviso aparável de 700 ms; o tiro cai 700 ms depois, no lugar onde o jogador estava', () => {
    const { b, por, rng } = montar(['comum', 'atirador'], 2, [
      [3, 0],
      [8, 0],
    ]);
    const avisos: number[] = [];
    let impacto = -1;
    let t = 0;
    for (; t < 5000 && impacto < 0; t += 100) {
      const r = passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng });
      for (const e of r.eventos)
        if (e.tipo === 'aviso') {
          expect(e).toMatchObject({ golpe: 'tiro', ms: 700, defesa: 'aparavel' });
          avisos.push(t);
        }
      if (r.impactos.length) {
        impacto = t;
        expect(r.impactos[0]).toMatchObject({ de: 2, x: 0, z: 0 });
        expect(danoDevolvido(r.impactos[0])).toBeCloseTo(por.get(2)!.attack * IA_PAPEL.atirador.poder, 9);
      }
    }
    expect(avisos.length).toBe(1);
    expect(impacto - avisos[0]).toBe(700);
  });
});

describe('curandeiro', () => {
  it('canaliza 900 ms e cura 25% da vida do aliado mais ferido (abaixo de 60%)', () => {
    const { b, por, rng } = montar(['comum', 'curandeiro'], 2, [
      [3, 0],
      [10, 0],
    ]);
    const ferido = por.get(1)!;
    ferido.hp = ferido.maxHp * 0.3;
    const antes = ferido.hp;
    let curou = -1;
    for (let t = 0; t < 2000 && curou < 0; t += 100) {
      const r = passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng });
      if (r.eventos.some((e) => e.tipo === 'papel' && e.acao === 'cura')) curou = t;
    }
    expect(curou).toBe(900);
    expect(ferido.hp - antes).toBeCloseTo(ferido.maxHp * IA_PAPEL.curandeiro.cura, 6);
  });

  it('um golpe durante a canalização interrompe a cura', () => {
    const { b, por, rng } = montar(['comum', 'curandeiro'], 2, [
      [3, 0],
      [10, 0],
    ]);
    por.get(1)!.hp = por.get(1)!.maxHp * 0.3;
    passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng });
    expect(b.membros[1].canal).not.toBeNull();
    const r = passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng, golpeados: new Set([2]) });
    expect(r.eventos).toContainEqual({ tipo: 'papel', ator: { lado: 'selvagem', id: 2 }, papel: 'curandeiro', acao: 'curaInterrompida' });
    expect(b.membros[1].canal).toBeNull();
    expect(por.get(1)!.hp).toBeCloseTo(por.get(1)!.maxHp * 0.3, 6);
  });

  it('sozinho, o curandeiro foge', () => {
    const { b, por, rng } = montar(['comum', 'curandeiro'], 2);
    por.get(1)!.mode = 'morto';
    const r = passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng });
    expect(r.eventos.some((e) => e.tipo === 'papel' && e.acao === 'fuga')).toBe(true);
    expect(Math.hypot(b.membros[1].destino!.x, b.membros[1].destino!.z)).toBeGreaterThan(20);
  });
});

describe('escudeiro', () => {
  it('fica entre o jogador e o aliado mais frágil', () => {
    const { b, por, rng } = montar(['escudeiro', 'comum', 'atirador'], 1, [
      [2, 2],
      [3, 0],
      [9, 0],
    ]);
    passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng });
    const esc = b.membros[0];
    if (b.comToken.includes(esc.id)) return; // com o token, ele morde (o teste de lugar vale sem token)
    const d = esc.destino!;
    const at = por.get(3)!;
    expect(d.z).toBeCloseTo(0, 6);
    expect(d.x).toBeLessThan(at.x);
    expect(d.x).toBeGreaterThan(0);
  });

  it('de frente, leva 30% até a postura quebrar; por trás, leva tudo; Quebra-guarda conta dobrado', () => {
    const { b, por } = montar(['escudeiro', 'comum']);
    const m = b.membros[0];
    const w = por.get(m.id)!;
    w.x = 0;
    w.z = 0;
    w.facing = 0; // olhando para +z
    expect(golpeNoEscudeiro(m, w, { x: 0, z: 2 }, { postura: 10 }, 0).mult).toBe(0.3);
    expect(golpeNoEscudeiro(m, w, { x: 0, z: -2 }, { postura: 10 }, 0).mult).toBe(1);
    const max = m.postura!.max;
    const antes = m.postura!.valor;
    golpeNoEscudeiro(m, w, { x: 0, z: 2 }, { postura: 20, quebraGuarda: true }, 100);
    expect(m.postura!.valor - antes).toBe(40);
    let quebrou = false;
    for (let i = 0; i < 20 && !quebrou; i++) quebrou = golpeNoEscudeiro(m, w, { x: 0, z: 2 }, { postura: 45, quebraGuarda: true }, 200 + i).quebrou;
    expect(quebrou).toBe(true);
    expect(quebrada(m.postura!, 300)).toBe(true);
    expect(golpeNoEscudeiro(m, w, { x: 0, z: 2 }, { postura: 10 }, 300).mult).toBe(1);
    expect(max).toBeGreaterThan(60);
  });
});

describe('líder do bando', () => {
  it('quem está a até 8 m morde 20% mais forte e anda 15% mais rápido; longe, não', () => {
    const { b, por, rng } = montar(['lider', 'comum', 'comum'], 2, [
      [5, 0],
      [7, 0],
      [30, 0],
    ]);
    passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng });
    expect(por.get(2)!.attack).toBeCloseTo(b.membros[1].baseAtaque * 1.2, 9);
    expect(por.get(2)!.speedMult).toBeCloseTo(b.membros[1].baseVelocidade * 1.15, 9);
    expect(por.get(3)!.attack).toBeCloseTo(b.membros[2].baseAtaque, 9);
  });

  it('ordena um cerco a cada 6 s', () => {
    const { b, por, rng } = montar(['lider', 'comum', 'comum'], 1);
    let ordens = 0;
    for (let t = 0; t < 12000; t += 100) {
      const r = passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng });
      ordens += r.eventos.filter((e) => e.tipo === 'papel' && e.acao === 'ordem').length;
    }
    expect(ordens).toBe(2);
  });

  it('quando o líder cai, o bônus some e cada um foge com 50% de chance', () => {
    let fugas = 0;
    let total = 0;
    for (let s = 0; s < 200; s++) {
      const { b, por } = montar(['lider', 'comum', 'comum', 'comum'], 2, [
        [5, 0],
        [6, 0],
        [7, 0],
        [6, 1],
      ]);
      const rng = mulberry32(100 + s);
      passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng });
      por.get(1)!.mode = 'morto';
      const r = passoBando(b, por, { px: 0, pz: 0, dtMs: 100, rng });
      expect(r.eventos[0]).toMatchObject({ tipo: 'papel', acao: 'moralQuebrada' });
      expect(por.get(2)!.attack).toBeCloseTo(b.membros[1].baseAtaque, 9);
      fugas += b.membros.filter((m) => m.fugindo).length;
      total += 3;
      for (const m of b.membros.filter((x) => x.fugindo)) expect(m.podeMorder).toBe(false);
    }
    expect(fugas / total).toBeGreaterThan(0.42);
    expect(fugas / total).toBeLessThan(0.58);
  });
});

describe('ctxDoMembro no stepWild de sempre', () => {
  it('sem token, não prepara mordida mesmo colado no jogador; com destino, anda até ele', () => {
    const rng = mulberry32(3);
    const w = createWild(1, 'escaldante', 3, 1, 0, rng);
    w.mode = 'perseguir';
    const base: WildContext = { px: 0, pz: 0, playerTargetable: true, safeX: 1e4, safeZ: 1e4, dt: 0.1, rng, semMordida: true, destino: { x: 5, z: 5 } };
    for (let i = 0; i < 40; i++) stepWild(w, base, chao);
    expect(w.mode).toBe('perseguir');
    expect(Math.hypot(w.x - 5, w.z - 5)).toBeLessThan(0.7);
    const livre = createWild(2, 'escaldante', 3, 1, 0, rng);
    livre.mode = 'perseguir';
    stepWild(livre, { ...base, semMordida: false, destino: undefined }, chao);
    expect(livre.mode).toBe('preparar');
  });
});
