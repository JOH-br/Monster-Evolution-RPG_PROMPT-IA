/**
 * Motor de efeitos (fase 28). Lê as camadas dos dados (`src/data/vfx.ts`, `src/data/vfxCombate.ts`) e desenha
 * com pools de capacidade fixa: formas instanciadas, fitas, dois `Points` de partículas (magia que soma luz e
 * fumaça que não soma), fantasmas e a camada de tela. Nenhum material nem geometria é criado depois do
 * construtor (os fantasmas criam no máximo um material por cópia, uma vez por modelo).
 *
 * Integração (docs/planos/fase-28.md §6): `habilidade(v, fase, ...)` nos quadros do clipe, `ligarCombate2(loc)`
 * para os eventos do Combate 2.0, `update(dt)` a cada quadro e `calor` para as ondas de calor da Alta.
 */
import * as THREE from 'three';
import { trocarCor } from '../../core/daltonismo';
import { CHEFES, type ChefeId, type GolpeChefe, type GolpeChefeId } from '../../data/chefes';
import { EFEITO_ELEMENTO, camadasDaFase, indiceDoEstilo, type Camada, type FaseHabilidade, type VisualDeHabilidade } from '../../data/vfx';
import {
  EFEITO_AVISO,
  EFEITO_CHEFE,
  EFEITO_COMBATE,
  EFEITO_GOLPE,
  EFEITO_PAPEL,
  EFEITO_REACAO,
  type AcaoChefeFx,
  type DefesaFx,
  type EfeitoFx,
} from '../../data/vfxCombate';
import type { ReacaoId } from '../../data/reacoes';
import { ouvirCombate2, type EventoCombate2, type Ref } from '../../systems/eventosCombate';
import { posicoesDosReflexos } from '../chefesNovos';
import { SPRITE_QUADROS } from './atlas';
import { Fantasmas } from './fantasmas';
import { PoolDeFitas } from './fitas';
import { PRIMITIVAS_FORMA, PoolDeFormas, tempoDosEfeitos, type PrimitivaForma } from './formas';
import { TelaFx } from './tela';
import { Particles } from '../particles';

export type QualidadeFx = 'baixa' | 'media' | 'alta';

/** Limites por preset (docs/planos/fase-28.md §3.5). */
export const ORCAMENTO_FX: Record<QualidadeFx, { formas: number; fitas: number; fumaca: number; fantasmas: number }> = {
  baixa: { formas: 32, fitas: 12, fumaca: 120, fantasmas: 1 },
  media: { formas: 64, fitas: 24, fumaca: 320, fantasmas: 3 },
  alta: { formas: 96, fitas: 32, fumaca: 600, fantasmas: 3 },
};
const MAX_FORMAS = ORCAMENTO_FX.alta.formas;
const MAX_FITAS = ORCAMENTO_FX.alta.fitas;
const PONTOS_FITA = 24;

/** Um ponto no mundo e a altura de quem está nele. */
export interface PontoFx {
  x: number;
  y: number;
  z: number;
  altura: number;
}

/** Escreve a posição atual em `out`; false quando o que seguia sumiu. */
export type Ancora = (out: PontoFx) => boolean;

/** O que o motor precisa saber da cena para os eventos do Combate 2.0. */
export interface LocalizadorFx {
  /** Pés de um herói ou selvagem (y = chão) e a altura do corpo. false se não existe. */
  posicao(ref: Ref, out: PontoFx): boolean;
  /** Ref do chefe novo na cena (o mesmo da LutaChefe). */
  chefe?(id: ChefeId): Ref | null;
  /** Modelo 3D (raiz), para os fantasmas da esquiva perfeita. */
  modelo?(ref: Ref): THREE.Object3D | null;
  /** Para onde o ator olha (rad, 0 = +z). */
  yaw?(ref: Ref): number;
  /** Quem o golpe avisado vai acertar (padrão: herói 0). */
  alvoDoAviso?(origem: Ref): Ref;
  /** Altura do chão. */
  chao?(x: number, z: number): number;
  /** Reflexos vivos da Lumiara (sem isso, três em volta do chefe). */
  reflexos?(id: ChefeId): ReadonlyArray<{ x: number; z: number }>;
}

/** Contexto de um disparo: onde, para onde, tamanho e duração vindos do evento, cores do elemento. */
export interface Ctx {
  x: number;
  y: number;
  z: number;
  chao: number;
  altura: number;
  yaw: number;
  raio: number;
  dur: number;
  el: number;
  el2: number;
  brilha: boolean;
  ancora: Ancora | null;
  chave: string;
  /** Aviso em linha: comprimento e largura do retângulo. */
  ret: { comp: number; larg: number } | null;
}

interface Inst {
  vivo: boolean;
  prim: PrimitivaForma;
  estilo: number;
  em: 'chao' | 'ar' | 'frente';
  ctx: Ctx;
  c: Camada;
  x: number;
  y: number;
  z: number;
  idade: number;
  vida: number;
  r: number;
  g: number;
  b: number;
  semente: number;
  /** Lasca: índice e total. */
  k: number;
  n: number;
  loop: boolean;
  /** Tempo de saída quando a chave sustentada acaba (s, contando para baixo; < 0 = não está saindo). */
  saindo: number;
  chave: string;
  ancora: Ancora | null;
}

interface Emissor {
  vivo: boolean;
  ctx: Ctx;
  c: Camada;
  restante: number;
  taxa: number;
  acumulado: number;
  loop: boolean;
  chave: string;
  ancora: Ancora | null;
}

interface Seguidor {
  vivo: boolean;
  fita: number;
  ancora: Ancora;
  restante: number;
  dy: number;
  chave: string;
}

interface Pendente {
  c: Camada;
  ctx: Ctx;
  falta: number;
  chave: string;
}

/** Fonte de calor (ondas de calor, só Alta). */
export interface FonteDeCalor {
  x: number;
  y: number;
  z: number;
  raio: number;
  forca: number;
  restante: number;
  total: number;
}

/**
 * Os tamanhos das partículas nos dados são em metros; o shader da fase 15 desenha o ponto com `420 / distância`
 * pixels por unidade, que numa tela de 720 linhas dá uns 45% do tamanho real. Este fator acerta a conta.
 */
export const TAM_PARTICULA = 2.2;

/**
 * Quanto do `boost` do bloom cada coisa usa. O boost (2,4 com bloom) é o da fase 15, pensado para faíscas
 * pequenas; numa forma grande (anel de área, pilar) ele estourava a tela em branco e a cor do elemento sumia.
 * Formas: 1 + (boost − 1) × 0,5 (1,7 com bloom). Partículas de magia: cor × 0,7 (o boost delas é do jogo).
 */
export const FATOR_BRILHO_FORMA = 0.5;
export const BRILHO_PARTICULA = 0.7;
/**
 * Teto do canal mais forte de uma forma de magia depois do realce. Passa do limiar do bloom (1,05), mas sem
 * levar os três canais ao branco: um amarelo continua amarelo e um azul continua azul.
 */
export const TETO_FORMA = 1.3;
/**
 * Teto das formas de área cheia (esfera, pilar, disco): elas cobrem muita tela, então ficam logo abaixo do
 * limiar e só brilham onde se somam a outra camada. Sem isso uma bolha de luz virava uma mancha branca.
 */
export const TETO_CORPO = 0.95;
const CORPO_CHEIO: ReadonlySet<string> = new Set(['esfera', 'pilar', 'disco']);

/** Cor hex multiplicada por k (0..1). */
function escurecer(hex: number, k: number): number {
  const r = Math.round(((hex >> 16) & 255) * k);
  const g = Math.round(((hex >> 8) & 255) * k);
  const b = Math.round((hex & 255) * k);
  return (r << 16) | (g << 8) | b;
}

const ZERO_ANCORA: PontoFx = { x: 0, y: 0, z: 0, altura: 1.6 };
const GOLPES: Partial<Record<GolpeChefeId, GolpeChefe>> = {};
for (const d of Object.values(CHEFES)) for (const g of Object.values(d.golpes) as GolpeChefe[]) GOLPES[g.id] = g;

const refKey = (r: Ref): string => `${r.lado[0]}${r.id}`;

export class MotorDeEfeitos {
  readonly group = new THREE.Group();
  /** Magia: soma luz (e passa do limiar do bloom com `boost`). */
  readonly particulas: Particles;
  /** Fumaça, poeira, lama e faíscas sem magia: mistura normal, nunca acende o bloom. */
  readonly fumaca: Particles;
  readonly formas: Record<PrimitivaForma, PoolDeFormas>;
  readonly fitas: PoolDeFitas;
  readonly fantasmas = new Fantasmas();
  readonly tela: TelaFx;
  /** Fontes de calor vivas (o GameRenderer projeta na tela; só a Alta usa). */
  readonly calor: FonteDeCalor[] = [];
  /** Multiplica as cores de magia (o mesmo `glow.boost` da fase 15: 2,4 com bloom, 1 sem). */
  boost = 1;
  /** Multiplicador das formas de magia (ver FATOR_BRILHO_FORMA). */
  /** Realce de uma cor de forma de magia: multiplica pelo brilho e corta no teto, mantendo o matiz. */
  realcar(c: THREE.Color, teto = TETO_FORMA): THREE.Color {
    c.multiplyScalar(this.brilhoForma);
    const m = Math.max(c.r, c.g, c.b);
    if (m > teto) c.multiplyScalar(teto / m);
    return c;
  }

  get brilhoForma(): number {
    return 1 + (this.boost - 1) * FATOR_BRILHO_FORMA;
  }
  reduzirMovimento = false;
  private qualidade: QualidadeFx = 'media';
  private limiteFormas = ORCAMENTO_FX.media.formas;

  private readonly insts: Inst[] = [];
  private readonly livres: Inst[] = [];
  private readonly emissores: Emissor[] = [];
  private readonly seguidores: Seguidor[] = [];
  private readonly pendentes: Pendente[] = [];
  private readonly sustentadas = new Set<string>();
  /** Dono de cada chave sustentada: quando ele some da cena (chefe vencido, fuga), a chave acaba. */
  private readonly donos = new Map<string, Ancora>();
  /** Fim de chave sustentada por tempo (contra-golpe, postura): chave → segundos que faltam. */
  private readonly prazos = new Map<string, number>();
  private readonly ultimoGolpe = new Map<string, { pesado: boolean; fim: boolean }>();
  private tempo = 0;
  /** Shaders já compilados (sem travada no primeiro efeito). */
  aquecido = false;
  private paraAquecer: { r: THREE.WebGLRenderer; sc: THREE.Scene; c: THREE.Camera } | null = null;
  private readonly cor = new THREE.Color();
  private readonly m = new THREE.Matrix4();
  private readonly q = new THREE.Quaternion();
  private readonly q2 = new THREE.Quaternion();
  private readonly e = new THREE.Euler();
  private readonly p = new THREE.Vector3();
  private readonly s = new THREE.Vector3();
  private readonly pt: PontoFx = { x: 0, y: 0, z: 0, altura: 1.6 };
  /** Câmera do último quadro desenhado (para o lado padrão do corte, sem pedir nada ao jogo). */
  readonly camera = { yaw: 0, x: 0, z: 0, tem: false };

  constructor(opts: { particulas?: number; tela?: HTMLElement | null | false } = {}) {
    this.group.name = 'efeitos';
    this.particulas = new Particles(opts.particulas ?? 800, true);
    this.fumaca = new Particles(ORCAMENTO_FX.media.fumaca, false);
    this.formas = Object.fromEntries(PRIMITIVAS_FORMA.map((p) => [p, new PoolDeFormas(p, MAX_FORMAS)])) as Record<PrimitivaForma, PoolDeFormas>;
    this.fitas = new PoolDeFitas(MAX_FITAS, PONTOS_FITA);
    this.tela = new TelaFx(opts.tela === false ? null : opts.tela);
    if (opts.tela === false) this.tela.dispose();
    this.group.add(this.fumaca.points, this.particulas.points, this.fitas.mesh, this.fantasmas.group);
    for (const p of PRIMITIVAS_FORMA) this.group.add(this.formas[p].mesh);
    // Sentinela: malha vazia, sempre "visível" e sem desenho (0 vértices). O three chama onBeforeRender dela
    // a cada quadro: daí vêm a câmera (lado padrão do corte) e o renderizador para aquecer os shaders.
    const sentinela = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
    sentinela.frustumCulled = false;
    sentinela.name = 'fx-sentinela';
    const cam = this.camera;
    const dir = new THREE.Vector3();
    sentinela.onBeforeRender = (r, sc, c) => {
      c.getWorldDirection(dir);
      cam.yaw = Math.atan2(dir.x, dir.z);
      cam.x = c.position.x;
      cam.z = c.position.z;
      cam.tem = true;
      if (!this.aquecido) this.paraAquecer = { r, sc, c };
    };
    this.group.add(sentinela);
    // Pool de instâncias: tudo alocado aqui.
    const total = MAX_FORMAS * PRIMITIVAS_FORMA.length;
    for (let i = 0; i < total; i++) this.livres.push(this.novaInst());
  }

  private novaInst(): Inst {
    return {
      vivo: false,
      prim: 'anel',
      estilo: 0,
      em: 'chao',
      ctx: null as unknown as Ctx,
      c: null as unknown as Camada,
      x: 0,
      y: 0,
      z: 0,
      idade: 0,
      vida: 1,
      r: 1,
      g: 1,
      b: 1,
      semente: 0,
      k: 0,
      n: 1,
      loop: false,
      saindo: -1,
      chave: '',
      ancora: null,
    };
  }

  // ---------- Configuração ----------

  setQualidade(q: QualidadeFx): void {
    this.qualidade = q;
    const o = ORCAMENTO_FX[q];
    this.limiteFormas = o.formas;
    this.fumaca.setCapacity(o.fumaca);
    this.fantasmas.max = this.reduzirMovimento ? 1 : o.fantasmas;
  }

  setReduzirMovimento(on: boolean): void {
    this.reduzirMovimento = on;
    this.tela.reduzirMovimento = on;
    this.fantasmas.max = on ? 1 : ORCAMENTO_FX[this.qualidade].fantasmas;
  }

  get qualidadeAtual(): QualidadeFx {
    return this.qualidade;
  }

  // ---------- Contagens (teste e depuração) ----------

  get vivos(): {
    formas: number;
    particulas: number;
    fumaca: number;
    fitas: number;
    emissores: number;
    pendentes: number;
    fantasmas: number;
    sustentadas: number;
  } {
    return {
      formas: this.insts.length,
      particulas: this.particulas.count,
      fumaca: this.fumaca.count,
      fitas: this.fitas.vivas,
      emissores: this.emissores.length,
      pendentes: this.pendentes.length,
      fantasmas: this.fantasmas.vivos,
      sustentadas: this.sustentadas.size,
    };
  }

  /** Materiais do motor (fixos depois do construtor, mais um por fantasma criado). */
  get materiais(): number {
    return PRIMITIVAS_FORMA.length + 3 + this.fantasmas.materiais;
  }

  limpar(): void {
    for (const i of this.insts) this.soltarInst(i);
    this.insts.length = 0;
    this.emissores.length = 0;
    this.seguidores.length = 0;
    this.pendentes.length = 0;
    this.sustentadas.clear();
    this.donos.clear();
    this.prazos.clear();
    this.calor.length = 0;
    this.particulas.clear();
    this.fumaca.clear();
    this.fitas.limpar();
    this.tela.limpar();
  }

  // ---------- Disparos ----------

  private ctx(x: number, y: number, z: number, o: Partial<Ctx> = {}): Ctx {
    return {
      x,
      y,
      z,
      chao: o.chao ?? y,
      altura: o.altura ?? 1.6,
      yaw: o.yaw ?? (this.camera.tem ? this.camera.yaw : 0),
      raio: o.raio ?? 1,
      dur: o.dur ?? 1,
      el: o.el ?? 0xffffff,
      el2: o.el2 ?? 0xffffff,
      brilha: o.brilha ?? true,
      ancora: o.ancora ?? null,
      chave: o.chave ?? '',
      ret: o.ret ?? null,
    };
  }

  /** Dispara todas as camadas de um efeito (com atraso, se tiver). */
  private disparar(camadas: readonly Camada[], ctx: Ctx, atrasoExtra = 0, chave = ''): void {
    for (const c of camadas) {
      const atraso = (c.atraso ?? 0) + atrasoExtra;
      if (atraso > 0) this.pendentes.push({ c, ctx, falta: atraso, chave });
      else this.camada(c, ctx, chave, false);
    }
  }

  private corDe(c: Camada, ctx: Ctx): number {
    // Fase 39: no modo de daltonismo, as cores de sentido (avisos de golpe, elementos) viram as do modo.
    return trocarCor(c.cor === 'el' ? ctx.el : c.cor === 'el2' ? ctx.el2 : c.cor);
  }

  /** Uma camada agora. `loop` = parte de um efeito sustentado. */
  private camada(c: Camada, ctx: Ctx, chave: string, loop: boolean, ancora: Ancora | null = null): void {
    const anc = ancora ?? (c.segue ? ctx.ancora : null);
    const vida = c.vida === 'evento' ? ctx.dur : c.vida;
    switch (c.p) {
      case 'particulas': {
        if (loop || (c.emite ?? 0) > 0) {
          const dur = loop ? Math.max(0.05, vida) : (c.emite as number);
          this.emissores.push({ vivo: true, ctx, c, restante: loop ? Infinity : dur, taxa: (c.n ?? 10) / dur, acumulado: 0, loop, chave, ancora: anc });
        } else this.emitir(c, ctx, c.n ?? 10, anc);
        return;
      }
      case 'fita': {
        const a = anc ?? ctx.ancora;
        if (!a) return;
        const cor = this.cor.setHex(this.corDe(c, ctx));
        if (ctx.brilha) this.realcar(cor);
        const f = this.fitas.abrir('rastro', cor, c.r1 ?? 0.3, 0.3, ctx.brilha);
        this.seguidores.push({ vivo: true, fita: f, ancora: a, restante: loop ? Infinity : vida, dy: c.y ?? 0.8, chave });
        return;
      }
      case 'raio': {
        const cor = this.cor.setHex(this.corDe(c, ctx));
        if (ctx.brilha) this.realcar(cor);
        const n = c.n ?? 1;
        const r = (c.r1 ?? 0) * (c.escala ? ctx.raio : 1);
        for (let k = 0; k < n; k++) {
          const a = Math.random() * Math.PI * 2;
          const d = n === 1 ? 0 : r * (0.3 + 0.7 * Math.random());
          const bx = ctx.x + Math.cos(a) * d;
          const bz = ctx.z + Math.sin(a) * d;
          this.fitas.raio(
            cor,
            bx + (Math.random() - 0.5) * 2,
            ctx.chao + (c.alt ?? 8),
            bz + (Math.random() - 0.5) * 2,
            bx,
            ctx.chao + 0.1,
            bz,
            0.22,
            vida,
            ctx.brilha,
          );
        }
        return;
      }
      default: {
        const prim = c.p as PrimitivaForma;
        const n = prim === 'lascas' ? (c.n ?? 6) : 1;
        const semente = Math.random();
        for (let k = 0; k < n; k++) {
          const i = this.pegarInst();
          i.vivo = true;
          i.prim = prim;
          i.estilo = c.estilo ? indiceDoEstilo(prim, c.estilo) : 0;
          i.em = c.em ?? (prim === 'corte' ? 'frente' : 'chao');
          i.ctx = ctx;
          i.c = c;
          i.idade = 0;
          i.vida = Math.max(0.01, vida);
          this.cor.setHex(this.corDe(c, ctx));
          if (ctx.brilha) this.realcar(this.cor, CORPO_CHEIO.has(prim) ? TETO_CORPO : TETO_FORMA);
          i.r = this.cor.r;
          i.g = this.cor.g;
          i.b = this.cor.b;
          i.semente = semente;
          i.k = k;
          i.n = n;
          i.loop = loop;
          i.saindo = -1;
          i.chave = chave;
          i.ancora = anc;
          this.insts.push(i);
        }
      }
    }
  }

  private pegarInst(): Inst {
    const i = this.livres.pop();
    if (i) return i;
    // Pool cheio: o mais velho cede o lugar (nunca cresce).
    let velho = 0;
    for (let k = 1; k < this.insts.length; k++)
      if (!this.insts[k].loop && this.insts[k].idade / this.insts[k].vida > this.insts[velho].idade / this.insts[velho].vida) velho = k;
    const v = this.insts[velho];
    this.insts.splice(velho, 1);
    return v;
  }

  private soltarInst(i: Inst): void {
    i.vivo = false;
    i.ancora = null;
    this.livres.push(i);
  }

  private emitir(c: Camada, ctx: Ctx, n: number, anc: Ancora | null): void {
    let x = ctx.x;
    let y = ctx.y;
    let z = ctx.z;
    let chao = ctx.chao;
    let altura = ctx.altura;
    if (anc && anc(this.pt)) {
      x = this.pt.x;
      z = this.pt.z;
      chao = this.pt.y;
      altura = this.pt.altura;
      y = chao + altura * 0.55;
    }
    const base = c.topo ? chao + altura : c.em === 'chao' ? chao : y;
    const sp = SPRITE_QUADROS[c.sprite ?? 'brilho'];
    const pool = c.fumaca || !ctx.brilha ? this.fumaca : this.particulas;
    pool.emit({
      x,
      y: base + (c.y ?? 0),
      z,
      color: pool === this.particulas ? escurecer(this.corDe(c, ctx), BRILHO_PARTICULA) : this.corDe(c, ctx),
      count: n,
      speed: c.vel ?? 0,
      shape: c.forma ?? 'esfera',
      radius: (c.raioE ?? 0.6) * (c.escala ? ctx.raio : 1),
      gravity: c.grav ?? 0,
      drag: c.arrasto ?? 0,
      life: c.vidaP ?? [0.4, 0.8],
      size: c.tam ? [c.tam[0] * TAM_PARTICULA, c.tam[1] * TAM_PARTICULA] : [0.25, 0.5],
      sprite: sp.base,
      frames: sp.quadros,
      grow: c.cresce ?? 1,
      alpha: c.alfa ?? 1,
    });
  }

  /** Fase de uma habilidade em (x, y, z) (y = peito, 0,8 m acima dos pés). O impacto agenda o fim. */
  habilidade(
    v: VisualDeHabilidade,
    fase: FaseHabilidade,
    x: number,
    y: number,
    z: number,
    opts: { yaw?: number; ancora?: Ancora | null; chao?: number } = {},
  ): void {
    const ctx = this.ctx(x, y, z, {
      chao: opts.chao ?? y - 0.8,
      yaw: opts.yaw,
      raio: v.raio,
      el: v.cor,
      el2: v.cor2,
      brilha: v.brilha,
      ancora: opts.ancora ?? null,
    });
    this.disparar(camadasDaFase(v, fase), ctx);
    if (fase === 'impacto') this.disparar(camadasDaFase(v, 'fim'), ctx, Math.max(0, v.tempos.fim - v.tempos.impacto));
  }

  /** Um efeito dos dados, num ponto (pés em `chao`). */
  efeito(e: EfeitoFx, x: number, chao: number, z: number, o: Partial<Ctx> = {}): void {
    const altura = o.altura ?? 1.6;
    const ctx = this.ctx(x, chao + altura * 0.55, z, { ...o, chao, altura, brilha: e.brilha });
    this.disparar(e.camadas, ctx);
    if (e.tela) this.tela.piscar(e.tela.clarao, e.tela.cor);
    if (e.calor) this.calor.push({ x, y: chao + 1, z, raio: e.calor.raio, forca: e.calor.forca, restante: e.calor.s, total: e.calor.s });
    if (e.encerra) for (const k of e.encerra) this.encerrar(`${o.chave ?? ''}:${k}`);
    if (e.sustenta) this.sustentar(e.sustenta.chave, e.sustenta.camadas, ctx, o.chave ?? '', e.sustenta.em === 'reflexos');
  }

  /** Camadas soltas num ponto com `y` (ar) e `chao` explícitos (o anel e a explosão antigos usam isto). */
  camadasEm(camadas: readonly Camada[], x: number, y: number, z: number, o: Partial<Ctx> = {}): void {
    this.disparar(camadas, this.ctx(x, y, z, o));
  }

  /** Liga camadas que ficam até `encerrar` (escudo, névoa, voo, espelhos, estrelas da postura). */
  private sustentar(nome: string, camadas: readonly Camada[], ctx: Ctx, dono: string, reflexos: boolean): void {
    const chave = `${dono}:${nome}`;
    this.encerrar(chave, true);
    this.sustentadas.add(chave);
    if (ctx.ancora) this.donos.set(chave, ctx.ancora);
    if (reflexos) {
      for (let k = 0; k < 4; k++) {
        const anc = this.ancoraDoReflexo(ctx, k);
        for (const c of camadas) this.camada(c, ctx, chave, true, anc);
      }
      return;
    }
    for (const c of camadas) this.camada(c, ctx, chave, true, c.segue ? ctx.ancora : null);
  }

  /** Desliga uma chave sustentada (formas saem em 0,4 s; emissores e fitas param). */
  encerrar(chave: string, ja = false): void {
    if (!this.sustentadas.has(chave) && !ja) return;
    this.sustentadas.delete(chave);
    this.prazos.delete(chave);
    this.donos.delete(chave);
    for (const i of this.insts) if (i.chave === chave && i.saindo < 0) i.saindo = ja ? 0 : 0.4;
    for (const e of this.emissores) if (e.chave === chave) e.vivo = false;
    for (const s of this.seguidores)
      if (s.chave === chave) {
        s.vivo = false;
        this.fitas.fechar(s.fita);
      }
  }

  /** Reflexos da Lumiara: posição do reflexo k (em volta da âncora do chefe, se a cena não disser). */
  private reflexosDe: ((k: number, out: PontoFx) => boolean) | null = null;
  private ancoraDoReflexo(ctx: Ctx, k: number): Ancora {
    return (out) => {
      if (this.reflexosDe) return this.reflexosDe(k, out);
      if (ctx.ancora && !ctx.ancora(out)) return false;
      const ps = posicoesDosReflexos(ctx.ancora ? out.x : ctx.x, ctx.ancora ? out.z : ctx.z, 3, this.tempo * 1000);
      if (k >= ps.length) return false;
      out.x = ps[k].x;
      out.z = ps[k].z;
      return true;
    };
  }

  // ---------- Atalhos usados pelo jogo e pela página de teste ----------

  reacao(id: ReacaoId, x: number, chao: number, z: number, raio = 2.5, altura = 1.4): void {
    this.efeito(EFEITO_REACAO[id], x, chao, z, { raio, altura });
  }

  aviso(
    defesa: DefesaFx,
    golpe: Pick<GolpeChefe, 'forma' | 'alcance'> | null,
    origem: PontoFx,
    alvo: PontoFx,
    ms: number,
    ancoraOrigem: Ancora | null = null,
  ): void {
    const e = EFEITO_AVISO[defesa];
    const dur = ms / 1000;
    const forma = golpe?.forma ?? 'circulo';
    const alcance = golpe?.alcance ?? 3;
    // O lampejo vai sobre a cabeça de quem vai golpear; a marca vai onde o golpe cai.
    const lampejo = e.camadas.filter((c) => c.topo);
    const marca = e.camadas.filter((c) => !c.topo);
    this.disparar(
      lampejo,
      this.ctx(origem.x, origem.y + origem.altura * 0.5, origem.z, { chao: origem.y, altura: origem.altura, brilha: false, ancora: ancoraOrigem }),
    );
    if (defesa === 'aparavel' || forma === 'alvo') {
      this.disparar(marca, this.ctx(alvo.x, alvo.y + 0.9, alvo.z, { chao: alvo.y, raio: alcance, dur, brilha: false }));
      return;
    }
    if (forma === 'circulo') {
      this.disparar(marca, this.ctx(origem.x, origem.y + 0.9, origem.z, { chao: origem.y, raio: alcance, dur, brilha: false }));
      return;
    }
    // Linha: retângulo do chefe na direção do alvo.
    const dx = alvo.x - origem.x;
    const dz = alvo.z - origem.z;
    const yaw = Math.atan2(dx, dz);
    const cx = origem.x + Math.sin(yaw) * alcance * 0.5;
    const cz = origem.z + Math.cos(yaw) * alcance * 0.5;
    this.disparar(
      marca,
      this.ctx(cx, origem.y + 0.9, cz, { chao: (origem.y + alvo.y) / 2, raio: 1, dur, brilha: false, yaw, ret: { comp: alcance * 0.5, larg: 1.2 } }),
    );
  }

  /** Esquiva perfeita: fantasmas do modelo, fita e anel. */
  esquivaPerfeita(modelo: THREE.Object3D | null, x: number, chao: number, z: number, ancora: Ancora | null): void {
    const e = EFEITO_COMBATE.esquivaPerfeita;
    this.efeito(e, x, chao, z, { ancora });
    if (modelo) this.fantasmas.soltar(modelo, this.cor.setHex(0x9fd8ff), e.fantasmas ?? 3, 0.55);
  }

  chefe(id: ChefeId, acao: AcaoChefeFx, x: number, chao: number, z: number, ancora: Ancora | null, altura = 2.6): void {
    const e = EFEITO_CHEFE[acao];
    const el = EFEITO_ELEMENTO[CHEFES[id].elemento];
    if (!e) return;
    this.efeito(e, x, chao, z, { el: el.cor, el2: el.cor2, ancora, chave: `chefe-${id}`, altura, raio: 1 });
  }

  // ---------- Eventos do Combate 2.0 ----------

  /** Passa a desenhar os eventos publicados com `emitirCombate2`. Devolve a função que desliga. */
  ligarCombate2(loc: LocalizadorFx): () => void {
    if (loc.reflexos) {
      const l = loc;
      this.reflexosDe = (k, out) => {
        const r = l.reflexos?.('lumiara') ?? [];
        if (k >= r.length) return false;
        out.x = r[k].x;
        out.z = r[k].z;
        out.y = l.chao ? l.chao(out.x, out.z) : out.y;
        return true;
      };
    }
    this.loc = loc;
    return ouvirCombate2((ev) => this.evento(ev, loc));
  }

  private ancoraDe(loc: LocalizadorFx, ref: Ref): Ancora {
    return (out) => loc.posicao(ref, out);
  }

  /** Desenha um evento (público para a página de teste e para quem não usa o barramento). */
  evento(ev: EventoCombate2, loc: LocalizadorFx): void {
    const p = this.pt;
    const onde = (r: Ref | null): PontoFx | null => {
      if (!r) return null;
      const o = { ...ZERO_ANCORA };
      return loc.posicao(r, o) ? o : null;
    };
    switch (ev.tipo) {
      case 'aparoPerfeito':
      case 'guarda': {
        const d = onde(ev.defensor);
        if (!d) return;
        const a = onde(ev.atacante);
        // A faísca fica entre os dois, do lado de quem defende.
        const x = a ? d.x + (a.x - d.x) * 0.35 : d.x;
        const z = a ? d.z + (a.z - d.z) * 0.35 : d.z;
        this.efeito(EFEITO_COMBATE[ev.tipo], x, d.y, z, { altura: d.altura });
        return;
      }
      case 'esquivaPerfeita': {
        const d = onde(ev.defensor);
        if (!d) return;
        this.esquivaPerfeita(loc.modelo?.(ev.defensor) ?? null, d.x, d.y, d.z, this.ancoraDe(loc, ev.defensor));
        return;
      }
      case 'cameraLenta':
        this.tela.cameraLenta(ev.ms);
        return;
      case 'contraGolpe': {
        const d = onde(ev.ator);
        if (!d) return;
        const chave = refKey(ev.ator);
        this.efeito(EFEITO_COMBATE.contraGolpe, d.x, d.y, d.z, { ancora: this.ancoraDe(loc, ev.ator), chave, altura: d.altura });
        this.prazos.set(`${chave}:contra`, ev.ms / 1000);
        return;
      }
      case 'posturaQuebrada': {
        const d = onde(ev.alvo);
        if (!d) return;
        const chave = refKey(ev.alvo);
        this.efeito(EFEITO_COMBATE.posturaQuebrada, d.x, d.y, d.z, { ancora: this.ancoraDe(loc, ev.alvo), chave, altura: d.altura });
        this.prazos.set(`${chave}:postura`, ev.ms / 1000);
        return;
      }
      case 'marcaElemental': {
        const d = onde(ev.alvo);
        if (!d) return;
        const chave = `marca-${refKey(ev.alvo)}`;
        this.apagarChave(chave);
        const el = EFEITO_ELEMENTO[ev.elemento];
        const ctx = this.ctx(d.x, d.y + 0.9, d.z, { chao: d.y, altura: d.altura, el: el.cor, el2: el.cor2, brilha: true, ancora: this.ancoraDe(loc, ev.alvo) });
        this.disparar(EFEITO_COMBATE.marcaElemental.camadas, ctx, 0, chave);
        return;
      }
      case 'reacao': {
        const d = onde(ev.alvo);
        const chao = d ? d.y : loc.chao ? loc.chao(ev.x, ev.z) : 0;
        this.apagarChave(`marca-${refKey(ev.alvo)}`);
        this.reacao(ev.reacao, ev.x, chao, ev.z, ev.raio || 2.5, d?.altura ?? 1.4);
        return;
      }
      case 'aviso': {
        const o = onde(ev.origem);
        if (!o) return;
        const alvoRef = loc.alvoDoAviso?.(ev.origem) ?? { lado: 'heroi' as const, id: 0 };
        const a = onde(alvoRef) ?? o;
        this.aviso(ev.defesa, GOLPES[ev.golpe as GolpeChefeId] ?? null, o, a, ev.ms, this.ancoraDe(loc, ev.origem));
        return;
      }
      case 'chefe': {
        const ref = loc.chefe?.(ev.chefe) ?? null;
        const d = onde(ref);
        if (!d || !ref) return;
        this.chefe(ev.chefe, ev.acao, d.x, d.y, d.z, this.ancoraDe(loc, ref), d.altura);
        return;
      }
      case 'golpe':
        this.ultimoGolpe.set(refKey(ev.ator), { pesado: ev.pesado, fim: ev.fim });
        return;
      case 'golpeAtivo': {
        if (!loc.posicao(ev.ator, p)) return;
        const g = this.ultimoGolpe.get(refKey(ev.ator));
        const e = EFEITO_GOLPE[g?.fim ? 'fim' : g?.pesado ? 'pesado' : 'leve'];
        const yaw = loc.yaw?.(ev.ator);
        this.efeito(e, p.x + Math.sin(yaw ?? 0) * 0.5, p.y, p.z + Math.cos(yaw ?? 0) * 0.5, { yaw, altura: p.altura });
        return;
      }
      case 'papel': {
        const e = EFEITO_PAPEL[ev.acao];
        const d = onde(ev.ator);
        if (e && d) this.efeito(e, d.x, d.y, d.z, { altura: d.altura, ancora: this.ancoraDe(loc, ev.ator) });
        return;
      }
      default:
        return;
    }
  }

  /** Apaga já tudo o que foi disparado com esta chave (marca consumida por uma reação). */
  private apagarChave(chave: string): void {
    for (const i of this.insts) if (i.chave === chave && i.saindo < 0) i.saindo = 0.25;
  }

  // ---------- Quadro ----------

  /**
   * Compila de uma vez todos os shaders do motor (formas, fitas, partículas e o fantasma), sem esperar o
   * primeiro efeito: sem isso, o primeiro uso de cada primitiva travava o quadro (medido: 0,7 s numa placa
   * integrada). Chamado sozinho no primeiro quadro desenhado; `compileAsync` não trava quando o navegador tem
   * compilação em paralelo.
   */
  aquecer(r: THREE.WebGLRenderer, cena: THREE.Scene, camera: THREE.Camera): void {
    this.aquecido = true;
    this.paraAquecer = null;
    this.gl = { r, cena, camera };
    const modelo = this.fantasmas.modeloParaAquecer();
    this.group.add(modelo);
    this.compilar(this.group, () => this.group.remove(modelo));
  }

  /** Renderizador, cena e câmera do último aquecimento (para compilar os fantasmas quando o modelo chegar). */
  private gl: { r: THREE.WebGLRenderer; cena: THREE.Scene; camera: THREE.Camera } | null = null;

  private compilar(obj: THREE.Object3D, fim: () => void = () => {}): void {
    const gl = this.gl;
    if (!gl) return fim();
    try {
      // Duas versões de cada shader: desenhando direto na tela (saída sRGB) e dentro do pós-processamento
      // (bloom, calor: alvo intermediário, saída linear). A chave do programa muda entre as duas.
      const alvo = new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType });
      const antes = gl.r.getRenderTarget();
      gl.r.setRenderTarget(alvo);
      gl.r.compile(obj, gl.camera, gl.cena);
      gl.r.setRenderTarget(antes);
      alvo.dispose();
      gl.r.compileAsync(obj, gl.camera, gl.cena).then(fim, fim);
    } catch {
      fim();
    }
  }

  /**
   * Clona o monstro para os fantasmas da esquiva perfeita antes da primeira vez (sem isso, a primeira esquiva
   * pagava o clone e o shader: 0,2 s medidos). O motor chama sozinho para o herói 0 do localizador.
   */
  prepararFantasmas(modelo: THREE.Object3D): void {
    if (this.fantasmas.preparar(modelo, this.cor.setHex(0x9fd8ff))) this.compilar(this.fantasmas.group);
  }

  private loc: LocalizadorFx | null = null;
  private proximaPreparacao = 0;

  update(dt: number, dtReal = dt): void {
    if (this.paraAquecer) this.aquecer(this.paraAquecer.r, this.paraAquecer.sc, this.paraAquecer.c);
    if (this.loc?.modelo && this.gl && this.tempo >= this.proximaPreparacao) {
      // A cada 2 s confere se o monstro do jogador mudou (evolução): aí refaz os clones fora da hora da esquiva.
      this.proximaPreparacao = this.tempo + 2;
      const m = this.loc.modelo({ lado: 'heroi', id: 0 });
      if (m) this.prepararFantasmas(m);
    }
    this.tempo += dt;
    tempoDosEfeitos.value = this.tempo;
    this.fumaca.density = this.particulas.density;
    // Pendentes (atraso).
    for (let k = this.pendentes.length - 1; k >= 0; k--) {
      const pe = this.pendentes[k];
      pe.falta -= dt;
      if (pe.falta <= 0) {
        this.pendentes.splice(k, 1);
        this.camada(pe.c, pe.ctx, pe.chave, false);
      }
    }
    // Chaves cujo dono saiu da cena.
    for (const [chave, anc] of this.donos) if (!anc(this.pt)) this.encerrar(chave);
    // Prazos de chaves sustentadas.
    for (const [chave, falta] of this.prazos) {
      if (falta - dt <= 0) this.encerrar(chave);
      else this.prazos.set(chave, falta - dt);
    }
    // Emissores.
    for (let k = this.emissores.length - 1; k >= 0; k--) {
      const e = this.emissores[k];
      if (!e.vivo || (e.ancora && !e.ancora(this.pt))) {
        this.emissores.splice(k, 1);
        continue;
      }
      const passo = Math.min(dt, e.restante);
      e.restante -= dt;
      e.acumulado += e.taxa * passo;
      const n = Math.floor(e.acumulado);
      if (n > 0) {
        e.acumulado -= n;
        this.emitir(e.c, e.ctx, n, e.ancora);
      }
      if (e.restante <= 0) this.emissores.splice(k, 1);
    }
    // Fitas que seguem alguém.
    for (let k = this.seguidores.length - 1; k >= 0; k--) {
      const s = this.seguidores[k];
      s.restante -= dt;
      if (!s.vivo || s.restante <= 0 || !s.ancora(this.pt)) {
        this.fitas.fechar(s.fita);
        this.seguidores.splice(k, 1);
        continue;
      }
      this.fitas.empurrar(s.fita, this.pt.x, this.pt.y + s.dy, this.pt.z);
    }
    // Calor.
    for (let k = this.calor.length - 1; k >= 0; k--) {
      this.calor[k].restante -= dt;
      if (this.calor[k].restante <= 0) this.calor.splice(k, 1);
    }
    this.atualizarFormas(dt);
    // Chave sustentada que ficou sem nada vivo (o chefe saiu da cena, o último reflexo quebrou) se apaga.
    for (const chave of this.sustentadas)
      if (!this.insts.some((i) => i.chave === chave) && !this.emissores.some((e) => e.chave === chave) && !this.seguidores.some((s) => s.chave === chave))
        this.encerrar(chave, true);
    this.particulas.update(dt);
    this.fumaca.update(dt);
    this.fitas.update(dt);
    this.fantasmas.update(dtReal);
    this.tela.update(dtReal);
  }

  private atualizarFormas(dt: number): void {
    for (const p of PRIMITIVAS_FORMA) this.formas[p].abrir();
    const pt = this.pt;
    for (let k = this.insts.length - 1; k >= 0; k--) {
      const i = this.insts[k];
      i.idade += dt;
      let fadeSai = 1;
      if (i.saindo >= 0) {
        i.saindo -= dt;
        if (i.saindo <= 0) {
          this.insts.splice(k, 1);
          this.soltarInst(i);
          continue;
        }
        fadeSai = i.saindo / 0.4;
      } else if (!i.loop && i.idade >= i.vida) {
        this.insts.splice(k, 1);
        this.soltarInst(i);
        continue;
      }
      const ctx = i.ctx;
      const c = i.c;
      let x = ctx.x;
      let z = ctx.z;
      let chao = ctx.chao;
      let altura = ctx.altura;
      let y = ctx.y;
      if (i.ancora) {
        // Quem ela seguia sumiu (morreu, saiu da cena, espelho quebrado): a forma vai junto.
        if (!i.ancora(pt)) {
          this.insts.splice(k, 1);
          this.soltarInst(i);
          continue;
        }
        x = pt.x;
        z = pt.z;
        chao = pt.y;
        altura = pt.altura;
        y = chao + altura * 0.55;
      }
      const t = i.loop ? (i.idade % i.vida) / i.vida : Math.min(1, i.idade / i.vida);
      // Sustentado: entra em 0,3 s; o estilo desenha o resto pelo t em laço.
      const alfa = (i.loop ? Math.min(1, i.idade / 0.3) : 1) * fadeSai;
      const pool = this.formas[i.prim];
      if (pool.vivas >= this.limiteFormas) continue;
      const esc = c.escala ? ctx.raio : 1;
      const r1 = (c.r1 ?? 1) * esc;
      const r0 = (c.r0 ?? c.r1 ?? 1) * esc;
      const linear = i.prim === 'anel' && c.estilo === 'fechando';
      const ease = i.loop ? 1 : linear ? t : 1 - (1 - t) * (1 - t);
      const r = r0 + (r1 - r0) * ease;
      const plano = i.prim === 'anel' || i.prim === 'disco';
      const baseY = c.topo ? chao + altura : plano && i.em === 'chao' ? chao + 0.06 : i.prim === 'lascas' || i.prim === 'pilar' ? chao : y;
      const py = baseY + (c.y ?? 0);
      let modo = 0;
      let ret = 0;
      const yaw = ctx.yaw;
      switch (i.prim) {
        case 'anel':
        case 'disco': {
          if (i.em === 'ar') {
            modo = 1;
            this.p.set(x, py, z);
            this.q.identity();
            this.s.set(r, r, 1);
          } else if (i.em === 'frente') {
            this.p.set(x, py, z);
            this.q.setFromEuler(this.e.set(0, yaw, 0));
            this.s.set(r, r, 1);
          } else {
            this.p.set(x, py + (i.prim === 'anel' ? 0.02 : 0), z);
            this.q.setFromEuler(this.e.set(-Math.PI / 2, 0, 0));
            if (ctx.ret) {
              ret = 1;
              this.q2.setFromEuler(this.e.set(0, yaw, 0));
              this.q.premultiply(this.q2);
              this.s.set(ctx.ret.larg, ctx.ret.comp, 1);
            } else {
              this.q2.setFromEuler(this.e.set(0, i.semente * 6.283, 0));
              this.q.premultiply(this.q2);
              this.s.set(r, r, 1);
            }
          }
          break;
        }
        case 'esfera':
          this.p.set(x, py, z);
          this.q.identity();
          this.s.set(r, r, r);
          break;
        case 'pilar':
          this.p.set(x, py, z);
          this.q.setFromEuler(this.e.set(0, i.semente * 6.283, 0));
          this.s.set(r, (c.alt ?? 2) * (i.loop ? 1 : 0.6 + 0.4 * Math.min(1, t * 5)), r);
          break;
        case 'corte':
          this.p.set(x, py, z);
          this.q.setFromEuler(this.e.set(0, yaw, c.inclina ?? 0, 'YXZ'));
          this.s.set(r, r, r);
          break;
        case 'lascas': {
          const rnd = (s: number) => {
            const v = Math.sin((i.semente * 97.1 + i.k * 13.7 + s) * 43758.5453);
            return v - Math.floor(v);
          };
          const a = (i.k / i.n) * Math.PI * 2 + i.semente * 6.283;
          const alt = (c.alt ?? 1) * (0.6 + 0.4 * rnd(1));
          if (c.estilo === 'vidro') {
            // Cacos voando para fora, com gravidade e giro.
            const sp = (2.5 + rnd(2) * 2.5) * (r1 / 1.5);
            const vy = 2 + rnd(3) * 2.5;
            const tt = i.idade;
            this.p.set(x + Math.cos(a) * (0.2 + sp * tt), Math.max(chao + 0.05, py + vy * tt - 4.9 * tt * tt), z + Math.sin(a) * (0.2 + sp * tt));
            this.q.setFromEuler(this.e.set(tt * (6 + rnd(4) * 6), a, tt * (4 + rnd(5) * 5)));
            const sc = alt * 0.45 * (1 - t * 0.5);
            this.s.set(sc, sc, sc);
          } else {
            // Cristais e pedras que brotam do chão num anel, inclinados para fora, e afundam no fim.
            const d = r1 * (0.55 + 0.45 * rnd(6));
            const sobe = t < 0.18 ? this.voltaAtras(t / 0.18) : 1;
            const afunda = t > 0.7 ? (t - 0.7) / 0.3 : 0;
            this.p.set(x + Math.cos(a) * d, py - afunda * alt * 0.9, z + Math.sin(a) * d);
            this.q.setFromEuler(this.e.set(0, -a, 0.35 + rnd(7) * 0.3, 'YXZ'));
            const larg = alt * (0.7 + rnd(8) * 0.5);
            this.s.set(larg, alt * sobe, larg);
          }
          break;
        }
      }
      this.m.compose(this.p, this.q, this.s);
      const aspecto = ctx.ret ? ctx.ret.comp / ctx.ret.larg : 1;
      pool.escrever(this.m, i.r, i.g, i.b, c.alfa ?? 1, t, alfa, i.semente, i.estilo, modo, ret, aspecto, ctx.brilha && i.prim !== 'lascas' ? 1 : 0);
    }
    for (const p of PRIMITIVAS_FORMA) this.formas[p].fechar();
  }

  /** Sobe passando um pouco do alvo e volta (easeOutBack). */
  private voltaAtras(x: number): number {
    const c1 = 1.70158;
    const c3 = c1 + 1;
    return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
  }

  /** Projéteis: núcleo claro, halo de fresnel e fita, tudo dos pools. Devolve o número do projétil. */
  private readonly projeteis = new Map<number, { nucleo: Inst; halo: Inst; fita: number; pos: PontoFx }>();
  private proximoProjetil = 1;
  projetil(cor: number, brilha = true, comFita = true): number {
    const id = this.proximoProjetil++;
    const pos: PontoFx = { x: 0, y: 0, z: 0, altura: 0 };
    const anc: Ancora = (out) => {
      out.x = pos.x;
      out.y = pos.y;
      out.z = pos.z;
      out.altura = 0;
      return true;
    };
    const ctx = this.ctx(0, 0, 0, { el: cor, el2: 0xffffff, brilha, ancora: anc });
    const chave = `proj-${id}`;
    this.sustentadas.add(chave);
    const nucleo: Camada = { p: 'esfera', cor: 'el2', vida: 1, estilo: 'solido', r1: 0.26, segue: true, topo: true };
    const halo: Camada = { p: 'esfera', cor: 'el', vida: 0.5, estilo: 'fresnel', r1: 0.5, segue: true, topo: true, alfa: 0.9 };
    this.camada(nucleo, ctx, chave, true, anc);
    const a = this.insts[this.insts.length - 1];
    this.camada(halo, ctx, chave, true, anc);
    const b = this.insts[this.insts.length - 1];
    let fita = -1;
    if (comFita) {
      const c = this.cor.setHex(cor);
      if (brilha) this.realcar(c);
      fita = this.fitas.abrir('rastro', c, 0.22, 0.25, brilha);
    }
    this.projeteis.set(id, { nucleo: a, halo: b, fita, pos });
    return id;
  }

  moverProjetil(id: number, x: number, y: number, z: number): void {
    const p = this.projeteis.get(id);
    if (!p) return;
    p.pos.x = x;
    p.pos.y = y;
    p.pos.z = z;
    if (p.fita >= 0) this.fitas.empurrar(p.fita, x, y, z);
  }

  soltarProjetil(id: number): void {
    const p = this.projeteis.get(id);
    if (!p) return;
    this.encerrar(`proj-${id}`, true);
    if (p.fita >= 0) this.fitas.fechar(p.fita);
    this.projeteis.delete(id);
  }

  get projeteisVivos(): number {
    return this.projeteis.size;
  }
}
