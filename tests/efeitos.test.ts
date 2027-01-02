/**
 * Fase 28: animação de habilidades e efeitos visuais. Dados (fases de cada magia e ramo, reações, combate,
 * chefes), a agenda que solta o impacto no quadro do evento do clipe, e o motor em pool (sem vazar, sem
 * material por quadro, sem brilho fora de magia).
 */
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { QUALITY_PRESETS } from '../src/core/quality';
import { CLIPES, CLIPES_DE_HABILIDADE } from '../src/data/clipes';
import { ELEMENT_IDS } from '../src/data/elements';
import { CAMPOS, REACAO_IDS, REACOES } from '../src/data/reacoes';
import { CHEFE_IDS } from '../src/data/chefes';
import {
  CATEGORIA_DO_TIPO,
  ESTILOS,
  FASES_ELEMENTO,
  FASES_HABILIDADE,
  FASES_NEUTRAS,
  FASES_RAMO,
  SPRITE_IDS,
  camadasDaFase,
  duracaoDaCamada,
  visualDeHabilidade,
  type Camada,
  type CategoriaHabilidade,
  type VisualDeHabilidade,
} from '../src/data/vfx';
import {
  CLARAO_REDUZIDO,
  CHEFE_MECANICA,
  COR_AVISO,
  EFEITO_AVISO,
  EFEITO_CHEFE,
  EFEITO_COMBATE,
  EFEITO_GOLPE,
  EFEITO_PAPEL,
  EFEITO_REACAO,
  assinaturaFx,
  corDoCampo,
  type EfeitoFx,
} from '../src/data/vfxCombate';
import { ATLAS_GRADE, SPRITE_QUADROS, coberturaDoQuadro, gerarAtlas } from '../src/render/fx/atlas';
import { MotorDeEfeitos, ORCAMENTO_FX, TETO_CORPO, TETO_FORMA, type LocalizadorFx, type PontoFx } from '../src/render/fx/motor';
import { ParticleSim } from '../src/render/particleSim';
import { AgendaDeHabilidade } from '../src/systems/agendaFx';
import { emitirCombate2, type Ref } from '../src/systems/eventosCombate';

const CATEGORIAS: CategoriaHabilidade[] = ['golpe', 'investida', 'area', 'projetil', 'buff'];
const TIPO_DA_CATEGORIA: Record<CategoriaHabilidade, keyof typeof CATEGORIA_DO_TIPO> = {
  golpe: 'golpe',
  investida: 'investida',
  area: 'area',
  projetil: 'projetil',
  buff: 'buff',
};
const visual = (el: (typeof ELEMENT_IDS)[number] | null, cat: CategoriaHabilidade): VisualDeHabilidade =>
  visualDeHabilidade({ kind: TIPO_DA_CATEGORIA[cat], element: el });

/** Todas as camadas de um efeito, contando as sustentadas. */
const camadasDe = (e: EfeitoFx): Camada[] => [...e.camadas, ...(e.sustenta?.camadas ?? [])];

/** Confere uma camada: primitiva conhecida, estilo do catálogo, sprite do atlas, números válidos. */
function camadaValida(c: Camada): void {
  expect(['particulas', 'anel', 'disco', 'esfera', 'pilar', 'corte', 'lascas', 'raio', 'fita']).toContain(c.p);
  if (c.estilo) {
    expect(c.p in ESTILOS).toBe(true);
    expect((ESTILOS[c.p as keyof typeof ESTILOS] as readonly string[]).includes(c.estilo)).toBe(true);
  }
  if (c.p === 'particulas') {
    expect(SPRITE_IDS).toContain(c.sprite ?? 'brilho');
    expect(c.n ?? 0).toBeGreaterThan(0);
    if (c.vidaP) expect(c.vidaP[1]).toBeGreaterThanOrEqual(c.vidaP[0]);
  }
  if (typeof c.vida === 'number') expect(c.vida).toBeGreaterThanOrEqual(0);
  expect(c.atraso ?? 0).toBeGreaterThanOrEqual(0);
  expect(duracaoDaCamada(c, 1)).toBeGreaterThan(0);
}

/** Localizador falso: refs com posição fixa. */
function localizador(pos: Record<string, PontoFx>, extra: Partial<LocalizadorFx> = {}): LocalizadorFx {
  return {
    posicao: (r: Ref, out: PontoFx) => {
      const p = pos[`${r.lado}:${r.id}`];
      if (!p) return false;
      Object.assign(out, p);
      return true;
    },
    ...extra,
  };
}

const heroi = (id = 0): Ref => ({ lado: 'heroi', id });
const selvagem = (id: number): Ref => ({ lado: 'selvagem', id });

/** Anda o motor `s` segundos em passos de 1/60. */
function andar(m: MotorDeEfeitos, s: number): void {
  for (let t = 0; t < s; t += 1 / 60) m.update(1 / 60);
}

/** Maior canal de cor escrito nas formas do quadro. */
function maiorCanalDasFormas(m: MotorDeEfeitos): number {
  let max = 0;
  for (const pool of Object.values(m.formas)) {
    const a = pool.geometry.getAttribute('aCor').array as Float32Array;
    for (let i = 0; i < pool.mesh.count; i++) max = Math.max(max, a[i * 4], a[i * 4 + 1], a[i * 4 + 2]);
  }
  return max;
}

describe('fase 28: dados das fases de habilidade', () => {
  it('cada uma das 6 magias e dos 5 ramos tem preparo, impacto e fim, com camadas válidas', () => {
    for (const el of ELEMENT_IDS)
      for (const f of FASES_HABILIDADE) {
        expect(FASES_ELEMENTO[el][f].length, `${el}/${f}`).toBeGreaterThan(0);
        FASES_ELEMENTO[el][f].forEach(camadaValida);
      }
    for (const cat of CATEGORIAS)
      for (const f of FASES_HABILIDADE) {
        expect(FASES_RAMO[cat][f].length, `${cat}/${f}`).toBeGreaterThan(0);
        FASES_RAMO[cat][f].forEach(camadaValida);
      }
    for (const f of FASES_HABILIDADE) expect(FASES_NEUTRAS[f].length).toBeGreaterThan(0);
  });

  it('as 30 combinações magia × ramo somam o desenho do ramo e o material do elemento', () => {
    for (const el of ELEMENT_IDS)
      for (const cat of CATEGORIAS)
        for (const f of FASES_HABILIDADE) {
          const cs = camadasDaFase(visual(el, cat), f);
          expect(cs.length).toBe(FASES_RAMO[cat][f].length + FASES_ELEMENTO[el][f].length);
        }
  });

  it('cada ramo usa o clipe do seu nome, com preparo antes do impacto e o fim no fim do clipe', () => {
    expect([...CLIPES_DE_HABILIDADE].sort()).toEqual([...CATEGORIAS].sort());
    for (const cat of CATEGORIAS) {
      const v = visual('fogo', cat);
      const c = CLIPES[v.clipe];
      expect(c).toBeDefined();
      expect(v.tempos.preparo).toBeGreaterThanOrEqual(0);
      expect(v.tempos.impacto).toBeGreaterThan(v.tempos.preparo);
      expect(v.tempos.fim).toBeCloseTo(c.duracao, 6);
    }
  });

  it('só magia brilha: habilidade sem elemento não passa do limiar do bloom', () => {
    for (const cat of CATEGORIAS) {
      expect(visual(null, cat).brilha).toBe(false);
      for (const el of ELEMENT_IDS) expect(visual(el, cat).brilha).toBe(true);
    }
  });
});

describe('fase 28: agenda do clipe (impacto no quadro do evento)', () => {
  for (const cat of CATEGORIAS)
    it(`${cat}: o impacto sai no quadro que cruza o evento, o fim no fim do clipe`, () => {
      const clipe = CLIPES[cat];
      const v = visual('agua', cat);
      const ag = new AgendaDeHabilidade(clipe);
      const dt = 1 / 60;
      const quando: Record<string, number> = {};
      let quadro = 0;
      while (!ag.acabou && quadro < 600) {
        const antes = ag.tempo;
        for (const f of ag.avancar(dt)) {
          expect(quando[f], `${f} duas vezes`).toBeUndefined();
          quando[f] = quadro;
          if (f === 'impacto') {
            // O quadro que soltou o impacto é o que passou pelo tempo do evento.
            expect(antes).toBeLessThan(v.tempos.impacto + 1e-9);
            expect(ag.tempo).toBeGreaterThanOrEqual(v.tempos.impacto - 1e-9);
          }
        }
        quadro++;
      }
      expect(Object.keys(quando).sort()).toEqual(['fim', 'impacto', 'preparo']);
      expect(quando.preparo).toBeLessThanOrEqual(quando.impacto);
      expect(ag.tempo).toBeCloseTo(clipe.duracao, 6);
      // Depois do fim não sai mais nada.
      expect(ag.avancar(dt)).toEqual([]);
    });

  it('o motor mostra as camadas do impacto no mesmo quadro e as do fim no fim do clipe', () => {
    const m = new MotorDeEfeitos({ tela: false });
    const v = visual('fogo', 'golpe');
    const ag = new AgendaDeHabilidade(CLIPES[v.clipe]);
    const dt = 1 / 60;
    let formasAntes = 0;
    let fumacaNoFim = -1;
    let tempoDoImpacto = -1;
    while (!ag.acabou) {
      const fases = ag.avancar(dt);
      for (const f of fases) if (f !== 'fim') m.habilidade(v, f, 0, 0.8, 0, { yaw: 0 });
      if (fases.includes('impacto')) {
        tempoDoImpacto = ag.tempo;
        formasAntes = m.vivos.formas;
        m.update(dt);
        // Esfera de fogo, clarão, corte e anel do golpe já estão na tela neste quadro.
        expect(m.vivos.formas).toBeGreaterThanOrEqual(3);
        expect(m.vivos.particulas).toBeGreaterThan(20);
        continue;
      }
      m.update(dt);
    }
    expect(tempoDoImpacto).toBeGreaterThan(0);
    expect(formasAntes).toBeGreaterThan(0);
    // O fim (fumaça do fogo) foi agendado para o fim do clipe: sai em até dois quadros depois dele.
    for (let k = 0; k < 3 && fumacaNoFim < 0; k++) {
      m.update(dt);
      if (m.vivos.fumaca > 0) fumacaNoFim = k;
    }
    expect(fumacaNoFim).toBeGreaterThanOrEqual(0);
  });
});

describe('fase 28: reações, combate, avisos e chefes', () => {
  it('as 15 reações têm efeito próprio (assinaturas diferentes) e o campo dura o mesmo que a regra', () => {
    expect(REACAO_IDS.length).toBe(15);
    const assinaturas = new Set<string>();
    for (const id of REACAO_IDS) {
      const e = EFEITO_REACAO[id];
      expect(e, id).toBeDefined();
      camadasDe(e).forEach(camadaValida);
      assinaturas.add(assinaturaFx(e));
      const campo = REACOES[id].campo;
      if (campo) {
        const chao = e.camadas.filter((c) => c.vida === campo.ms / 1000);
        expect(chao.length, `${id}: camada do campo com ${campo.ms} ms`).toBeGreaterThan(0);
        expect(corDoCampo(id)).toBe(CAMPOS[campo.id].cor);
      } else expect(corDoCampo(id)).toBeNull();
    }
    expect(assinaturas.size).toBe(15);
  });

  it('aparar, guarda, esquiva, contragolpe, postura e marcas: fora de magia não brilha', () => {
    for (const [id, e] of Object.entries(EFEITO_COMBATE)) {
      camadasDe(e).forEach(camadaValida);
      if (id !== 'marcaElemental') expect(e.brilha, id).toBe(false);
    }
    expect(EFEITO_COMBATE.aparoPerfeito.camadas.some((c) => c.p === 'anel')).toBe(true);
    expect(EFEITO_COMBATE.aparoPerfeito.camadas.some((c) => c.sprite === 'faisca')).toBe(true);
    expect(EFEITO_COMBATE.esquivaPerfeita.fantasmas).toBe(3);
    expect(EFEITO_COMBATE.esquivaPerfeita.camadas.some((c) => c.p === 'fita')).toBe(true);
    expect(EFEITO_COMBATE.posturaQuebrada.sustenta?.chave).toBe('postura');
    for (const e of Object.values(EFEITO_GOLPE)) expect(e.brilha).toBe(false);
    // Papéis: só a cura (magia de luz do curandeiro) brilha; disparo, proteção, ordem e fuga não.
    for (const [id, e] of Object.entries(EFEITO_PAPEL)) if (e && id !== 'cura') expect(e.brilha, id).toBe(false);
  });

  it('aviso do chefe: cor e desenho diferentes por tipo de defesa', () => {
    const defesas = ['aparavel', 'esquivavel', 'area'] as const;
    expect(new Set(defesas.map((d) => COR_AVISO[d])).size).toBe(3);
    expect(new Set(defesas.map((d) => assinaturaFx(EFEITO_AVISO[d]))).size).toBe(3);
    for (const d of defesas) {
      expect(EFEITO_AVISO[d].brilha).toBe(false);
      camadasDe(EFEITO_AVISO[d]).forEach(camadaValida);
      // O lampejo sobre a cabeça e a marca no chão.
      expect(EFEITO_AVISO[d].camadas.some((c) => c.topo)).toBe(true);
      expect(EFEITO_AVISO[d].camadas.some((c) => !c.topo && c.vida === 'evento')).toBe(true);
    }
  });

  it('os 4 chefes novos: cada mecânica tem efeito de entrada e de saída', () => {
    expect(CHEFE_IDS.length).toBe(4);
    for (const id of CHEFE_IDS) expect(CHEFE_MECANICA[id].length).toBeGreaterThan(0);
    for (const e of Object.values(EFEITO_CHEFE)) if (e) camadasDe(e).forEach(camadaValida);
    const pares: Array<[string, string, string]> = [
      ['escondeu', 'revelou', 'nevoa'],
      ['voou', 'pousou', 'voo'],
      ['escudo', 'escudoQuebrado', 'escudo'],
    ];
    for (const [liga, desliga, chave] of pares) {
      expect(EFEITO_CHEFE[liga as keyof typeof EFEITO_CHEFE]?.sustenta?.chave, liga).toBe(chave);
      expect(EFEITO_CHEFE[desliga as keyof typeof EFEITO_CHEFE]?.encerra ?? [], desliga).toContain(chave);
      expect(EFEITO_CHEFE[liga as keyof typeof EFEITO_CHEFE]?.brilha, liga).toBeTypeOf('boolean');
    }
    expect(EFEITO_CHEFE.cravou?.encerra ?? []).toContain('voo');
    // Os espelhos não têm 'encerra': cada pilar segue um reflexo e some quando ele quebra (teste do motor).
    expect(EFEITO_CHEFE.espelhos?.sustenta?.em).toBe('reflexos');
  });
});

describe('fase 28: atlas e partículas', () => {
  it('atlas gerado por código: cada sprite tem desenho e a borda do quadro é transparente', () => {
    const a = gerarAtlas(32);
    expect(a.largura).toBe(32 * ATLAS_GRADE);
    for (const s of SPRITE_IDS) {
      const { base, quadros } = SPRITE_QUADROS[s];
      for (let q = base; q < base + quadros; q++) {
        expect(coberturaDoQuadro(a, q), `${s}#${q}`).toBeGreaterThan(0.01);
        const tam = 32;
        const ox = (q % ATLAS_GRADE) * tam;
        const oy = Math.floor(q / ATLAS_GRADE) * tam;
        for (let k = 0; k < tam; k++) {
          expect(a.dados[(oy * a.largura + ox + k) * 4 + 3]).toBe(0);
          expect(a.dados[((oy + k) * a.largura + ox) * 4 + 3]).toBe(0);
        }
      }
    }
  });

  it("forma 'converge': as partículas do preparo chegam ao centro", () => {
    const sim = new ParticleSim(20);
    sim.emit({ x: 1, y: 2, z: 3, color: 0xffffff, count: 20, speed: 0, shape: 'converge', radius: 1, life: [0.3, 0.3] });
    const d0 = Math.hypot(sim.px[0] - 1, sim.py[0] - 2, sim.pz[0] - 3);
    expect(d0).toBeGreaterThan(0.5);
    for (let k = 0; k < 17; k++) sim.step(1 / 60);
    for (let i = 0; i < sim.count; i++) expect(Math.hypot(sim.px[i] - 1, sim.py[i] - 2, sim.pz[i] - 3)).toBeLessThan(0.25);
  });
});

describe('fase 28: motor em pool', () => {
  it('2000 efeitos seguidos: nada vaza, nenhum material ou geometria nova, tudo volta a zero', () => {
    // Os sustentados (contragolpe, postura) têm prazo no evento; aqui entram só os de duração própria.
    const SOLTOS = Object.values(EFEITO_COMBATE).filter((e) => !e.sustenta);
    const m = new MotorDeEfeitos({ tela: false });
    m.setQualidade('media');
    m.boost = 2.4;
    const mat0 = new THREE.MeshBasicMaterial().id;
    const geo0 = new THREE.BufferGeometry().id;
    const tex0 = new THREE.Texture().id;
    const materiais0 = m.materiais;
    let k = 0;
    for (let i = 0; i < 2000; i++) {
      const el = ELEMENT_IDS[i % 6];
      const cat = CATEGORIAS[i % 5];
      const x = (i % 7) - 3;
      if (i % 4 === 0) m.habilidade(visual(el, cat), 'impacto', x, 0.8, 0);
      else if (i % 4 === 1) m.reacao(REACAO_IDS[i % 15], x, 0, 1);
      else if (i % 4 === 2) m.efeito(SOLTOS[i % SOLTOS.length], x, 0, 2);
      else m.chefe(CHEFE_IDS[i % 4], 'furia', x, 0, 3, null);
      if (i % 3 === 0) m.update(1 / 60);
      k++;
      // Nunca passa do orçamento do preset.
      expect(m.vivos.formas).toBeLessThanOrEqual(ORCAMENTO_FX.alta.formas * 7);
    }
    expect(k).toBe(2000);
    // Chaves sustentadas (névoa, voo, escudo...) não foram ligadas aqui: em 10 s tudo acaba.
    andar(m, 10);
    const v = m.vivos;
    expect(v).toEqual({ formas: 0, particulas: 0, fumaca: 0, fitas: 0, emissores: 0, pendentes: 0, fantasmas: 0, sustentadas: 0 });
    expect(m.materiais).toBe(materiais0);
    // Um id a mais = só a sonda de agora; o motor não criou material, geometria nem textura.
    expect(new THREE.MeshBasicMaterial().id).toBe(mat0 + 1);
    expect(new THREE.BufferGeometry().id).toBe(geo0 + 1);
    expect(new THREE.Texture().id).toBe(tex0 + 1);
  }, 60000);

  it('o pool de formas nunca cresce: cheio, o mais velho cede o lugar', () => {
    const m = new MotorDeEfeitos({ tela: false });
    m.setQualidade('baixa');
    for (let i = 0; i < 400; i++) m.efeito(EFEITO_COMBATE.aparoPerfeito, 0, 0, 0);
    m.update(1 / 60);
    for (const pool of Object.values(m.formas)) expect(pool.mesh.count).toBeLessThanOrEqual(pool.capacidade);
    // O pool de instâncias é fixo (o da Alta, por primitiva) e o desenho respeita o preset.
    expect(m.vivos.formas).toBeLessThanOrEqual(ORCAMENTO_FX.alta.formas * Object.keys(m.formas).length);
    for (const pool of Object.values(m.formas)) expect(pool.mesh.count).toBeLessThanOrEqual(ORCAMENTO_FX.baixa.formas);
  });

  it('sustentadas: escondeu liga a névoa e revelou desliga; prazo do contragolpe apaga sozinho', () => {
    const m = new MotorDeEfeitos({ tela: false });
    const chefeRef: Ref = selvagem(100);
    const loc = localizador({ 'heroi:0': { x: 0, y: 0, z: 0, altura: 1.4 }, 'selvagem:100': { x: 0, y: 0, z: 6, altura: 3 } }, { chefe: () => chefeRef });
    const desligar = m.ligarCombate2(loc);
    emitirCombate2([{ tipo: 'chefe', chefe: 'brumagoa', acao: 'escondeu' }]);
    andar(m, 3);
    expect(m.vivos.sustentadas).toBe(1);
    expect(m.vivos.formas + m.vivos.emissores).toBeGreaterThan(0);
    emitirCombate2([{ tipo: 'chefe', chefe: 'brumagoa', acao: 'revelou' }]);
    andar(m, 4);
    expect(m.vivos.sustentadas).toBe(0);
    expect(m.vivos.formas).toBe(0);
    emitirCombate2([{ tipo: 'contraGolpe', ator: heroi(0), mult: 1.5, ms: 1500 }]);
    andar(m, 0.5);
    expect(m.vivos.sustentadas).toBe(1);
    andar(m, 4);
    expect(m.vivos.sustentadas).toBe(0);
    desligar();
    // Desligado, o barramento não desenha mais.
    emitirCombate2([{ tipo: 'reacao', reacao: 'vapor', alvo: selvagem(1), x: 0, z: 0, raio: 2 }]);
    expect(m.vivos.formas + m.vivos.particulas + m.vivos.pendentes).toBe(0);
  });

  it('espelhos: cada pilar segue um reflexo; quando o último quebra a chave se apaga sozinha', () => {
    const m = new MotorDeEfeitos({ tela: false });
    let reflexos = [
      { x: 3, z: 6 },
      { x: -3, z: 6 },
      { x: 0, z: 9 },
    ];
    const loc = localizador({ 'selvagem:100': { x: 0, y: 0, z: 6, altura: 3 } }, { chefe: () => selvagem(100), reflexos: () => reflexos });
    const desligar = m.ligarCombate2(loc);
    emitirCombate2([{ tipo: 'chefe', chefe: 'lumiara', acao: 'espelhos' }]);
    andar(m, 1);
    const pilares = () => m.formas.pilar.mesh.count;
    expect(pilares()).toBe(3);
    reflexos = reflexos.slice(1);
    emitirCombate2([{ tipo: 'chefe', chefe: 'lumiara', acao: 'espelhoQuebrado' }]);
    andar(m, 0.2);
    expect(pilares()).toBe(2);
    expect(m.vivos.sustentadas).toBe(1);
    reflexos = [];
    andar(m, 0.2);
    expect(pilares()).toBe(0);
    expect(m.vivos.sustentadas).toBe(0);
    desligar();
  });

  it('chefe que sai da cena leva a névoa junto (nada fica preso no pool)', () => {
    const m = new MotorDeEfeitos({ tela: false });
    const pos: Record<string, PontoFx> = { 'selvagem:100': { x: 0, y: 0, z: 6, altura: 3 } };
    const desligar = m.ligarCombate2(localizador(pos, { chefe: () => selvagem(100) }));
    emitirCombate2([{ tipo: 'chefe', chefe: 'brumagoa', acao: 'escondeu' }]);
    andar(m, 1);
    expect(m.vivos.sustentadas).toBe(1);
    delete pos['selvagem:100'];
    andar(m, 3);
    expect(m.vivos).toMatchObject({ formas: 0, emissores: 0, sustentadas: 0 });
    desligar();
  });

  it('eventos do Combate 2.0: reação, aviso em linha (retângulo) e marcas consumidas pela reação', () => {
    const m = new MotorDeEfeitos({ tela: false });
    const loc = localizador({
      'heroi:0': { x: 0, y: 0, z: 0, altura: 1.4 },
      'selvagem:1': { x: 2, y: 0, z: 2, altura: 1.2 },
      'selvagem:100': { x: 0, y: 0, z: 8, altura: 3 },
    });
    const desligar = m.ligarCombate2(loc);
    emitirCombate2([{ tipo: 'marcaElemental', alvo: selvagem(1), elemento: 'fogo' }]);
    m.update(1 / 60);
    const comMarca = m.vivos.formas;
    expect(comMarca).toBeGreaterThan(0);
    emitirCombate2([{ tipo: 'reacao', reacao: 'vapor', alvo: selvagem(1), x: 2, z: 2, raio: 2.5 }]);
    m.update(1 / 60);
    expect(m.vivos.fumaca).toBeGreaterThan(0);
    andar(m, 0.5);
    // A marca sai (0,25 s) quando a reação a consome, muito antes dos 4 s dela.
    emitirCombate2([{ tipo: 'aviso', origem: selvagem(100), golpe: 'linha-teste', ms: 800, defesa: 'esquivavel' }]);
    m.update(1 / 60);
    expect(m.vivos.formas).toBeGreaterThan(0);
    andar(m, 6);
    expect(m.vivos.formas).toBe(0);
    desligar();
  });

  it('aviso de golpe em linha vira um retângulo do chefe até o alvo', () => {
    const m = new MotorDeEfeitos({ tela: false });
    const ret = () => {
      const pool = m.formas.disco;
      const e = pool.geometry.getAttribute('aExtra').array as Float32Array;
      let tem = false;
      for (let i = 0; i < pool.mesh.count; i++) if (e[i * 4 + 1] > 0) tem = true;
      return tem;
    };
    m.aviso('esquivavel', { forma: 'linha', alcance: 8 }, { x: 0, y: 0, z: 8, altura: 3 }, { x: 0, y: 0, z: 0, altura: 1.4 }, 900);
    m.update(1 / 60);
    expect(ret()).toBe(true);
    m.limpar();
    m.aviso('aparavel', { forma: 'alvo', alcance: 3 }, { x: 0, y: 0, z: 8, altura: 3 }, { x: 0, y: 0, z: 0, altura: 1.4 }, 900);
    m.update(1 / 60);
    expect(ret()).toBe(false);
  });

  it('fora de magia a cor fica ≤ 1 mesmo com o boost do bloom, e as partículas vão para o pool sem soma', () => {
    const m = new MotorDeEfeitos({ tela: false });
    m.boost = 2.4;
    m.efeito(EFEITO_COMBATE.guarda, 0, 0, 0);
    m.efeito(EFEITO_COMBATE.aparoPerfeito, 0, 0, 0);
    m.habilidade(visual(null, 'golpe'), 'impacto', 0, 0.8, 0);
    m.update(1 / 60);
    expect(maiorCanalDasFormas(m)).toBeLessThanOrEqual(1 + 1e-6);
    expect(m.vivos.particulas).toBe(0);
    expect(m.vivos.fumaca).toBeGreaterThan(0);
    // Magia passa do limiar (1,05) nos anéis, mas sem branco: nenhum canal acima do teto.
    m.limpar();
    m.habilidade(visual('agua', 'area'), 'impacto', 0, 0.8, 0);
    m.update(1 / 60);
    const max = maiorCanalDasFormas(m);
    expect(max).toBeGreaterThan(1.05);
    expect(max).toBeLessThanOrEqual(TETO_FORMA + 1e-6);
    expect(TETO_CORPO).toBeLessThan(1.05);
    expect(m.vivos.particulas).toBeGreaterThan(0);
  });

  it('"Reduzir movimento": clarão fraco, sem vinheta, um fantasma só', () => {
    const m = new MotorDeEfeitos({ tela: false });
    m.setReduzirMovimento(true);
    m.tela.piscar(1, 0xffffff);
    m.tela.cameraLenta(600);
    m.update(1 / 60);
    expect(m.tela.estado.clarao).toBeLessThanOrEqual(CLARAO_REDUZIDO + 1e-6);
    expect(m.tela.estado.vinheta).toBe(0);
    expect(m.fantasmas.max).toBe(1);
    m.setReduzirMovimento(false);
    m.tela.piscar(1, 0xffffff);
    m.tela.cameraLenta(600);
    m.update(1 / 60);
    expect(m.tela.estado.clarao).toBeGreaterThan(CLARAO_REDUZIDO);
    expect(m.tela.estado.vinheta).toBeGreaterThan(0);
    expect(m.fantasmas.max).toBe(ORCAMENTO_FX.media.fantasmas);
    m.setQualidade('baixa');
    expect(m.fantasmas.max).toBe(ORCAMENTO_FX.baixa.fantasmas);
  });

  it('fantasmas da esquiva: clones feitos uma vez, materiais fixos nas próximas esquivas', () => {
    const m = new MotorDeEfeitos({ tela: false });
    const g = new THREE.BoxGeometry(1, 1, 1, 1, 1, 1);
    const n = g.getAttribute('position').count;
    g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(new Uint16Array(n * 4), 4));
    const w = new Float32Array(n * 4);
    for (let i = 0; i < n; i++) w[i * 4] = 1;
    g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(w, 4));
    const osso = new THREE.Bone();
    const pele = new THREE.SkinnedMesh(g, new THREE.MeshStandardMaterial());
    pele.add(osso);
    pele.bind(new THREE.Skeleton([osso]));
    const raiz = new THREE.Group();
    raiz.add(pele);
    m.prepararFantasmas(raiz);
    const depoisDePreparar = m.materiais;
    expect(depoisDePreparar).toBe(new MotorDeEfeitos({ tela: false }).materiais + ORCAMENTO_FX.media.fantasmas);
    for (let i = 0; i < 20; i++) {
      m.esquivaPerfeita(raiz, 0, 0, 0, null);
      andar(m, 0.2);
    }
    expect(m.materiais).toBe(depoisDePreparar);
    andar(m, 2);
    expect(m.vivos.fantasmas).toBe(0);
  });
});

describe('fase 28: custo por preset', () => {
  it('ondas de calor (passe extra) só na Alta; a Média fica sem custo extra de pós-processamento', () => {
    expect(QUALITY_PRESETS.baixa.ondasDeCalor).toBe(false);
    expect(QUALITY_PRESETS.media.ondasDeCalor).toBe(false);
    expect(QUALITY_PRESETS.alta.ondasDeCalor).toBe(true);
  });

  it('orçamento do motor cresce da Baixa para a Alta', () => {
    expect(ORCAMENTO_FX.baixa.formas).toBeLessThan(ORCAMENTO_FX.media.formas);
    expect(ORCAMENTO_FX.media.formas).toBeLessThanOrEqual(ORCAMENTO_FX.alta.formas);
    expect(ORCAMENTO_FX.baixa.fantasmas).toBe(1);
  });
});
