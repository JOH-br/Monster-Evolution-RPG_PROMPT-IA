/**
 * A luta dos chefes novos (fase 32, §14). Cada chefe tem fases por vida, golpes avisados (aparáveis,
 * esquiváveis ou de área) e uma mecânica que pede o Combate 2.0: névoa, voo, guarda, espelhos e escudo.
 * O relógio é em ms e é do próprio chefe (`l.tempo`); o registro de marcas das reações usa o mesmo relógio.
 *
 * Como a cena usa (e a simulação também):
 * 1. `iniciarLuta` ao entrar na arena;
 * 2. a cada quadro, `passoChefe` (dt do jogo, já com a câmera lenta): devolve avisos e impactos;
 * 3. para cada impacto, a cena chama `resolverImpacto` do combate2 e depois `responderImpacto` aqui;
 * 4. para cada golpe do jogador no chefe, `golpeNoChefe` com o dano já mitigado: devolve o dano final.
 * Pure: sem three.
 */
import type { Rng } from '../core/rng';
import { JANELAS, POSTURA } from '../data/combate2';
import { CHEFES, statsDoChefe, type ChefeDef, type ChefeId, type FaseChefe, type GolpeChefe, type GolpeChefeId } from '../data/chefes';
import type { ElementId } from '../data/elements';
import { novaPostura, quebrada, recuperarPostura, somarPostura, type Postura, type ResultadoDefesa } from './combate2';
import type { EventoCombate2, Ref } from './eventosCombate';
import { marcar, reagir, type RegistroMarcas } from './reacoes';
import type { ReacaoDef } from '../data/reacoes';

/** Rugido entre fases: não leva dano. */
export const RUGIDO_MS = 1600;
/** Depois de uma reação com `dissipa`, a névoa não volta por este tempo. */
export const DISSIPA_MS = 10000;

export interface LutaChefe {
  id: ChefeId;
  def: ChefeDef;
  /** Id do chefe na cena (o mesmo do WildState), para as marcas e os eventos. */
  ref: Ref;
  nivel: number;
  assistido: boolean;
  vida: number;
  vidaMax: number;
  ataque: number;
  defesa: number;
  fase: number;
  tempo: number;
  /** ms até o próximo golpe (corre só sem golpe no ar e fora da recuperação). */
  proximo: number;
  golpe: { id: GolpeChefeId; falta: number; restantes: number; n: number } | null;
  ultimo: GolpeChefeId | null;
  ordem: number;
  recuperaAte: number;
  rugeAte: number;
  postura: Postura;
  expostoAte: number;
  nevoa: { ativa: boolean; ate: number; proxima: number; boteCd: number; dissipadaAte: number };
  voo: { noAr: boolean; ate: number; proxima: number };
  espelhos: { copias: number; proxima: number };
  escudo: { ativo: boolean; ate: number; proxima: number };
  marcaProxima: number;
  vencido: boolean;
}

export function iniciarLuta(id: ChefeId, opts: { ref?: Ref; nivel?: number; assistido?: boolean } = {}): LutaChefe {
  const def = CHEFES[id];
  const nivel = opts.nivel ?? def.nivel;
  const st = statsDoChefe(id, nivel);
  const l: LutaChefe = {
    id,
    def,
    ref: opts.ref ?? { lado: 'selvagem', id: 0 },
    nivel,
    assistido: !!opts.assistido,
    vida: st.vida,
    vidaMax: st.vida,
    ataque: st.ataque,
    defesa: st.defesa,
    fase: 0,
    tempo: 0,
    proximo: 2500,
    golpe: null,
    ultimo: null,
    ordem: 0,
    recuperaAte: 0,
    rugeAte: 0,
    postura: novaPostura(def.postura),
    expostoAte: -1,
    nevoa: { ativa: false, ate: 0, proxima: 0, boteCd: 0, dissipadaAte: -1 },
    voo: { noAr: false, ate: 0, proxima: 0 },
    espelhos: { copias: 0, proxima: 0 },
    escudo: { ativo: false, ate: 0, proxima: 0 },
    marcaProxima: 0,
    vencido: false,
  };
  armarMecanicas(l, def.fases[0], 4000);
  return l;
}

/** Os relógios das mecânicas da fase começam `em` ms depois (a fase nova dá um respiro). */
function armarMecanicas(l: LutaChefe, f: FaseChefe, em: number): void {
  const m = f.mecanicas;
  if (m.nevoa) l.nevoa.proxima = l.tempo + em + 2000;
  if (m.voo) l.voo.proxima = l.tempo + em + 4000;
  if (m.espelhos) l.espelhos.proxima = l.tempo + em;
  if (m.escudo) l.escudo.proxima = l.tempo + em + 1000;
}

export const faseAtual = (l: LutaChefe): FaseChefe => l.def.fases[l.fase];
export const golpeDe = (l: LutaChefe, id: GolpeChefeId): GolpeChefe => l.def.golpes[id] as GolpeChefe;
export const exposto = (l: LutaChefe): boolean => l.tempo < l.expostoAte || quebrada(l.postura, l.tempo);
/** Tempo de aviso de um golpe (o assistido avisa mais cedo). */
export const avisoDe = (l: LutaChefe, g: GolpeChefe): number => Math.round(g.aviso * (1 + (l.assistido ? JANELAS.assistido.avisoExtra : 0)));

export interface ImpactoChefe {
  golpe: GolpeChefe;
  /** Mordida × poder, antes da defesa do monstro. */
  dano: number;
  /** Qual acerto da corrente (0 = primeiro). */
  acerto: number;
}

const ev = (l: LutaChefe, acao: Extract<EventoCombate2, { tipo: 'chefe' }>['acao'], extra: { fase?: number; golpe?: GolpeChefeId } = {}): EventoCombate2 => ({
  tipo: 'chefe',
  chefe: l.id,
  acao,
  ...extra,
});

function revelar(l: LutaChefe, out: EventoCombate2[]): void {
  if (!l.nevoa.ativa) return;
  l.nevoa.ativa = false;
  l.nevoa.proxima = l.tempo + (faseAtual(l).mecanicas.nevoa?.cada ?? 15000);
  out.push(ev(l, 'revelou'));
}

function pousar(l: LutaChefe, out: EventoCombate2[], cravou: boolean): void {
  if (!l.voo.noAr) return;
  l.voo.noAr = false;
  l.voo.proxima = l.tempo + (faseAtual(l).mecanicas.voo?.cada ?? 15000);
  out.push(ev(l, cravou ? 'cravou' : 'pousou'));
}

function quebrarEscudo(l: LutaChefe, out: EventoCombate2[]): void {
  if (!l.escudo.ativo) return;
  l.escudo.ativo = false;
  l.escudo.proxima = l.tempo + (faseAtual(l).mecanicas.escudo?.cada ?? 15000);
  out.push(ev(l, 'escudoQuebrado'));
}

function quebrarEspelho(l: LutaChefe, out: EventoCombate2[]): void {
  if (l.espelhos.copias <= 0) return;
  l.espelhos.copias--;
  out.push(ev(l, 'espelhoQuebrado'));
  if (l.espelhos.copias === 0) l.espelhos.proxima = l.tempo + (faseAtual(l).mecanicas.espelhos?.cada ?? 16000);
}

/** Escolhe o próximo golpe: a fase abre com o primeiro da lista; depois, qualquer um que não seja o último. */
function escolher(l: LutaChefe, rng: Rng): GolpeChefeId | null {
  const f = faseAtual(l);
  let pool: GolpeChefeId[];
  if (l.nevoa.ativa) return null;
  if (l.voo.noAr) pool = (Object.keys(l.def.golpes) as GolpeChefeId[]).filter((id) => golpeDe(l, id).so === 'ar');
  else pool = f.golpes.filter((id) => !golpeDe(l, id).so);
  if (!pool.length) return null;
  if (l.ordem === 0) return pool[0];
  const outros = pool.filter((id) => id !== l.ultimo);
  const lista = outros.length ? outros : pool;
  return lista[Math.floor(rng() * lista.length)];
}

function comecarGolpe(l: LutaChefe, id: GolpeChefeId, out: EventoCombate2[]): void {
  const g = golpeDe(l, id);
  l.golpe = { id, falta: avisoDe(l, g), restantes: g.acertos, n: 0 };
  l.ultimo = id;
  l.ordem++;
  out.push({ tipo: 'aviso', origem: l.ref, golpe: id, ms: avisoDe(l, g), defesa: g.defesa });
}

/** Um passo da luta. `reg` é o registro de marcas das reações (o mesmo que a cena usa para os golpes). */
export function passoChefe(l: LutaChefe, dtMs: number, rng: Rng, reg: RegistroMarcas): { eventos: EventoCombate2[]; impactos: ImpactoChefe[] } {
  const out: EventoCombate2[] = [];
  const impactos: ImpactoChefe[] = [];
  if (l.vencido) return { eventos: out, impactos };
  l.tempo += dtMs;
  const t = l.tempo;

  // Fase nova: ruge, limpa o golpe e rearma as mecânicas.
  const share = l.vida / l.vidaMax;
  const alvo = l.def.fases.reduce((acc, f, i) => (share <= f.em + 1e-9 ? i : acc), 0);
  if (alvo > l.fase) {
    l.fase = alvo;
    l.rugeAte = t + RUGIDO_MS;
    l.golpe = null;
    l.ordem = 0;
    l.proximo = RUGIDO_MS + 600;
    revelar(l, out);
    pousar(l, out, false);
    quebrarEscudo(l, out);
    l.espelhos.copias = 0;
    armarMecanicas(l, faseAtual(l), RUGIDO_MS);
    out.push(ev(l, 'fase', { fase: alvo }));
  }
  const f = faseAtual(l);
  const m = f.mecanicas;

  // A marca do próprio elemento volta de tempos em tempos: é o que abre as reações.
  if (t >= l.marcaProxima) {
    marcar(reg, l.ref.id, l.def.elemento, t, l.def.marcaCada);
    l.marcaProxima = t + l.def.marcaCada;
    out.push(ev(l, 'marca'));
  }

  // Névoa: some, só ataca com o bote, e volta quando o tempo acaba (ou quando é revelada).
  if (m.nevoa) {
    if (!l.nevoa.ativa && !l.golpe && t >= l.nevoa.proxima && t >= l.nevoa.dissipadaAte && t >= l.rugeAte) {
      l.nevoa.ativa = true;
      l.nevoa.ate = t + (l.assistido ? m.nevoa.duraAssistido : m.nevoa.dura);
      l.nevoa.boteCd = 1200;
      out.push(ev(l, 'escondeu'));
    }
    if (l.nevoa.ativa) {
      if (t >= l.nevoa.ate && !l.golpe) revelar(l, out);
      else if (!l.golpe) {
        l.nevoa.boteCd -= dtMs;
        if (l.nevoa.boteCd <= 0) {
          l.nevoa.boteCd = m.nevoa.boteCada;
          comecarGolpe(l, 'bote', out);
        }
      }
    }
  }
  // Voo: sobe, ataca do alto e desce quando o tempo acaba (ou cravado por uma esquiva perfeita).
  if (m.voo) {
    if (!l.voo.noAr && !l.golpe && t >= l.voo.proxima && !exposto(l) && t >= l.rugeAte) {
      l.voo.noAr = true;
      l.voo.ate = t + (l.assistido ? m.voo.duraAssistido : m.voo.dura);
      out.push(ev(l, 'voou'));
    }
    if (l.voo.noAr && t >= l.voo.ate && !l.golpe) pousar(l, out, false);
  }
  if (m.espelhos && l.espelhos.copias === 0 && t >= l.espelhos.proxima && t >= l.rugeAte) {
    l.espelhos.copias = l.assistido ? m.espelhos.copiasAssistido : m.espelhos.copias;
    l.espelhos.proxima = Infinity;
    out.push(ev(l, 'espelhos'));
  }
  if (m.escudo) {
    if (!l.escudo.ativo && t >= l.escudo.proxima && t >= l.rugeAte) {
      l.escudo.ativo = true;
      l.escudo.ate = l.assistido ? t + m.escudo.duraAssistido : Infinity;
      out.push(ev(l, 'escudo'));
    }
    if (l.escudo.ativo && t >= l.escudo.ate) quebrarEscudo(l, out);
  }

  // Golpe em andamento: cada acerto cai no fim do seu tempo.
  if (l.golpe) {
    l.golpe.falta -= dtMs;
    while (l.golpe && l.golpe.falta <= 0) {
      const g = golpeDe(l, l.golpe.id);
      impactos.push({ golpe: g, dano: l.ataque * g.poder, acerto: l.golpe.n });
      l.golpe.n++;
      l.golpe.restantes--;
      if (l.golpe.restantes > 0) l.golpe.falta += g.intervalo;
      else {
        l.golpe = null;
        l.recuperaAte = t + g.recuperacao;
        l.proximo = f.intervalo;
      }
    }
  } else if (!l.nevoa.ativa && t >= l.rugeAte && t >= l.recuperaAte && !exposto(l)) {
    l.proximo -= dtMs;
    if (l.proximo <= 0) {
      const id = escolher(l, rng);
      if (id) comecarGolpe(l, id, out);
      else l.proximo = 500;
    }
  }
  recuperarPostura(l.postura, t, dtMs);
  return { eventos: out, impactos };
}

/**
 * O jogador respondeu a um impacto (resultado do resolverImpacto do combate2). Aplica o que o aparo e a esquiva
 * perfeita fazem neste chefe e devolve o dano que volta para ele (penas e raio refletidos).
 */
export function responderImpacto(l: LutaChefe, imp: ImpactoChefe, r: ResultadoDefesa): { refletido: number; eventos: EventoCombate2[] } {
  const out: EventoCombate2[] = [];
  let refletido = 0;
  const g = imp.golpe;
  if (r === 'aparado' && g.aoAparar) {
    const a = g.aoAparar;
    if (a.postura && somarPostura(l.postura, a.postura, l.tempo)) quebrouPostura(l, out);
    if (a.reflete) refletido = imp.dano * a.reflete;
    if (a.quebraEspelho) quebrarEspelho(l, out);
    if (a.expoeMs) expor(l, a.expoeMs, out);
  }
  if (r === 'esquivaPerfeita' && g.aoEsquivaPerfeita) {
    const e = g.aoEsquivaPerfeita;
    if (e.revela) revelar(l, out);
    if (e.crava) pousar(l, out, true);
    if (e.expoeMs) expor(l, e.expoeMs, out);
  }
  if (refletido > 0) l.vida = Math.max(0, l.vida - refletido);
  if (l.vida <= 0) vencer(l, out);
  return { refletido, eventos: out };
}

function expor(l: LutaChefe, ms: number, out: EventoCombate2[]): void {
  l.expostoAte = Math.max(l.expostoAte, l.tempo + ms);
  out.push(ev(l, 'exposto'));
}

function quebrouPostura(l: LutaChefe, out: EventoCombate2[]): void {
  l.golpe = null;
  out.push({ tipo: 'posturaQuebrada', alvo: l.ref, ms: POSTURA.quebraMs });
  if (faseAtual(l).mecanicas.guarda) out.push(ev(l, 'guardaQuebrada'));
}

function vencer(l: LutaChefe, _out: EventoCombate2[]): void {
  l.vencido = true;
  l.golpe = null;
}

export interface GolpeDoJogador {
  /** Dano já mitigado pela defesa do chefe (rollHit), antes das mecânicas. */
  dano: number;
  elemento: ElementId | null;
  postura: number;
  quebraGuarda?: boolean;
}

export interface ResultadoGolpe {
  /** Dano que entrou de fato. */
  dano: number;
  /** Multiplicador das mecânicas (0 na névoa ou num reflexo). */
  mult: number;
  reacao: ReacaoDef | null;
  /** Bateu num reflexo (Lumiara). */
  reflexo: boolean;
  eventos: EventoCombate2[];
}

/**
 * Um golpe do jogador chega no chefe. Ordem: rugido e névoa anulam; reflexos (chance de ser a verdadeira:
 * 1 / (cópias + 1)); reação por marca (quebra escudo e um espelho, dissipa névoa); escudo; voo; guarda; exposto.
 */
export function golpeNoChefe(l: LutaChefe, reg: RegistroMarcas, gj: GolpeDoJogador, rng: Rng): ResultadoGolpe {
  const out: EventoCombate2[] = [];
  const nada = (reflexo = false): ResultadoGolpe => ({ dano: 0, mult: 0, reacao: null, reflexo, eventos: out });
  if (l.vencido || l.tempo < l.rugeAte || l.nevoa.ativa) return nada();
  const f = faseAtual(l).mecanicas;
  const real = l.espelhos.copias <= 0 || rng() < 1 / (l.espelhos.copias + 1);
  // Os reflexos carregam a marca também: uma reação em qualquer um quebra um espelho.
  const r = reagir(reg, l.ref, gj.elemento, l.tempo);
  out.push(...r.eventos);
  let mult = 1;
  if (r.reacao) {
    out.push({ tipo: 'reacao', reacao: r.reacao.id, alvo: l.ref, x: 0, z: 0, raio: 2 });
    quebrarEspelho(l, out);
    quebrarEscudo(l, out);
    if (r.reacao.dissipa) l.nevoa.dissipadaAte = l.tempo + DISSIPA_MS;
    if (r.reacao.postura && somarPostura(l.postura, r.reacao.postura, l.tempo)) quebrouPostura(l, out);
    mult *= r.reacao.mult;
  }
  if (!real) return { dano: 0, mult: 0, reacao: r.reacao, reflexo: true, eventos: out };
  if (l.escudo.ativo && f.escudo) mult *= f.escudo.passa;
  if (l.voo.noAr && f.voo) mult *= f.voo.danoNoAr;
  const guardaAberta = quebrada(l.postura, l.tempo);
  const posturaGolpe = gj.postura * (gj.quebraGuarda && f.guarda ? 2 : 1);
  if (posturaGolpe > 0 && somarPostura(l.postura, posturaGolpe, l.tempo)) quebrouPostura(l, out);
  if (f.guarda && !guardaAberta) mult *= l.assistido ? f.guarda.passaAssistido : f.guarda.passa;
  if (exposto(l)) mult *= POSTURA.expostoMult;
  const dano = gj.dano * mult;
  l.vida = Math.max(0, l.vida - dano);
  if (l.vida <= 0) vencer(l, out);
  return { dano, mult, reacao: r.reacao, reflexo: false, eventos: out };
}

/** Pode levar golpe agora (para a mira e para o HUD): fora da névoa e do rugido. */
export const alvejavel = (l: LutaChefe): boolean => !l.vencido && !l.nevoa.ativa && l.tempo >= l.rugeAte;

/** Anota a vitória sobre um chefe novo. Devolve true na primeira (recompensa completa e entrada no diário). */
export function registrarVitoria(w: { chefes: Partial<Record<ChefeId, number>> }, id: ChefeId): boolean {
  const n = (w.chefes[id] ?? 0) + 1;
  w.chefes[id] = Math.min(99, n);
  return n === 1;
}

// ---------- Onde o golpe cai (fase 32, integração) ----------

/** A marca de um golpe no chão, fixada quando o aviso começa: quem estiver dentro no impacto é atingido. */
export interface MarcaDoGolpe {
  forma: GolpeChefe['forma'];
  /** Centro (círculo e alvo) ou começo da linha. */
  x: number;
  z: number;
  /** Direção da linha (normalizada). */
  dx: number;
  dz: number;
  /** Raio (círculo e alvo) ou comprimento (linha). */
  alcance: number;
}

/** Raio da marca "alvo" (no jogador) e meia largura da linha, em metros. */
export const RAIO_ALVO = 2.2;
export const MEIA_LARGURA_LINHA = 1.3;

/**
 * Monta a marca de um golpe: "círculo" em volta do chefe, "alvo" em cima do jogador (no momento do aviso) e
 * "linha" do chefe até o jogador, com o comprimento do alcance.
 */
export function marcaDoGolpe(g: GolpeChefe, chefe: { x: number; z: number }, alvo: { x: number; z: number }): MarcaDoGolpe {
  const d = Math.hypot(alvo.x - chefe.x, alvo.z - chefe.z) || 1;
  const dx = (alvo.x - chefe.x) / d;
  const dz = (alvo.z - chefe.z) / d;
  if (g.forma === 'alvo') return { forma: 'alvo', x: alvo.x, z: alvo.z, dx, dz, alcance: RAIO_ALVO };
  return { forma: g.forma, x: chefe.x, z: chefe.z, dx, dz, alcance: g.alcance };
}

/** Quem está no ponto (px, pz) está dentro da marca? `folga` soma o tamanho do corpo. */
export function dentroDaMarca(m: MarcaDoGolpe, px: number, pz: number, folga = 0.4): boolean {
  if (m.forma !== 'linha') return Math.hypot(px - m.x, pz - m.z) <= m.alcance + folga;
  const ax = px - m.x;
  const az = pz - m.z;
  const ao = ax * m.dx + az * m.dz;
  if (ao < -folga || ao > m.alcance + folga) return false;
  return Math.abs(ax * m.dz - az * m.dx) <= MEIA_LARGURA_LINHA + folga;
}
