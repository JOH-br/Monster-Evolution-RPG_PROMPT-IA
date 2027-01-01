/**
 * Combate 2.0 (fase 32): o lado do jogador. Aparar no tempo certo, esquiva perfeita com câmera lenta curta,
 * combos leves e pesados, buffer de entrada e hitstop. Tudo em milissegundos e sem three: a cena chama
 * `comandar` quando o jogador aperta um botão, `passo` a cada quadro (com o dt real) e `resolverImpacto`
 * quando um golpe inimigo cai. Cada função devolve os eventos para o som e os efeitos.
 */
import {
  CAMERA_LENTA,
  COMBOS,
  CONTRA_GOLPE,
  GUARDA_DANO,
  HITSTOP,
  JANELA_EMENDA,
  JANELAS,
  passoDe,
  POSTURA,
  type BotaoGolpe,
  type JanelasCombate,
  type PassoCombo,
} from '../data/combate2';
import type { DefesaGolpe, EventoCombate2, Ref } from './eventosCombate';

export type Comando = BotaoGolpe | 'aparar' | 'esquivar';

/** Invulnerabilidade da esquiva comum (a mesma do game.ts: DODGE.iframes = 0,36 s). */
export const IFRAMES_ESQUIVA = 360;

export interface Lutador {
  ref: Ref;
  assistido: boolean;
  /** "Reduzir movimento" (acessibilidade): sem câmera lenta. */
  reduzirMovimento: boolean;
  /** Relógio do lutador, em ms de tempo real. */
  agora: number;
  /** O golpe em andamento e há quanto tempo começou. */
  acao: { passo: PassoCombo; t: number; ativou: boolean } | null;
  /** A corrente do combo até agora ('' = nenhuma). */
  corrente: string;
  /** Até quando dá para emendar o próximo golpe da corrente. */
  emendaAte: number;
  /** Comando guardado para sair assim que a ação atual acabar. */
  buffer: { cmd: Comando; em: number } | null;
  /** Quando apertou aparar (null = não está aparando). */
  aparouEm: number | null;
  /** Não pode aparar de novo antes disto (apertou a esmo). */
  travaAte: number;
  /** Quando começou a esquiva (null = não está esquivando). */
  esquivouEm: number | null;
  /** Câmera lenta: até quando dura e quando pode vir de novo. */
  lentaAte: number;
  lentaRecargaAte: number;
  /** Contra-golpe pronto: multiplicador e prazo. */
  contra: { mult: number; ate: number } | null;
}

export function novoLutador(ref: Ref, opts: { assistido?: boolean; reduzirMovimento?: boolean } = {}): Lutador {
  return {
    ref,
    assistido: !!opts.assistido,
    reduzirMovimento: !!opts.reduzirMovimento,
    agora: 0,
    acao: null,
    corrente: '',
    emendaAte: -1,
    buffer: null,
    aparouEm: null,
    travaAte: 0,
    esquivouEm: null,
    lentaAte: 0,
    lentaRecargaAte: 0,
    contra: null,
  };
}

export const janelasDe = (l: Pick<Lutador, 'assistido'>): JanelasCombate => (l.assistido ? JANELAS.assistido : JANELAS.normal);

/** Duração total de um golpe do combo. */
export const duracao = (p: PassoCombo): number => p.preparo + p.ativo + p.recuperacao;

/** O próximo passo da corrente: emenda se a corrente com o botão existe, senão começa de novo com o botão. */
export function proximoPasso(corrente: string, botao: BotaoGolpe): PassoCombo {
  return passoDe(corrente + botao) ?? (passoDe(botao) as PassoCombo);
}

/** Quanto falta para a ação atual acabar (0 sem ação). */
export const faltaAcao = (l: Lutador): number => (l.acao ? Math.max(0, duracao(l.acao.passo) - l.acao.t) : 0);

/** Está na recuperação do golpe (depois do quadro ativo): esquiva e aparar cancelam daqui. */
const naRecuperacao = (l: Lutador): boolean => !!l.acao && l.acao.t >= l.acao.passo.preparo + l.acao.passo.ativo;

function comecarGolpe(l: Lutador, botao: BotaoGolpe, out: EventoCombate2[]): void {
  const corrente = l.agora <= l.emendaAte ? l.corrente : '';
  const passo = proximoPasso(corrente, botao);
  l.corrente = passo.corrente;
  l.acao = { passo, t: 0, ativou: false };
  out.push({ tipo: 'golpe', ator: l.ref, corrente: passo.corrente, nome: passo.nome, pesado: botao === 'P', fim: !!passo.fim });
}

function executar(l: Lutador, cmd: Comando, out: EventoCombate2[]): boolean {
  if (cmd === 'L' || cmd === 'P') {
    comecarGolpe(l, cmd, out);
    return true;
  }
  if (cmd === 'aparar') {
    if (l.agora < l.travaAte) return false;
    if (l.aparouEm !== null) return false;
    l.acao = null;
    l.aparouEm = l.agora;
    return true;
  }
  l.acao = null;
  l.esquivouEm = l.agora;
  return true;
}

export type ResultadoComando = 'feito' | 'guardado' | 'ignorado';

/**
 * O jogador apertou um botão. Sem ação em andamento, sai na hora. Durante um golpe: esquivar e aparar cancelam
 * a recuperação; qualquer comando que chegue até `buffer` ms antes do fim fica guardado e sai quando o golpe
 * acaba (vale o último apertado); antes disso, é ignorado.
 */
export function comandar(l: Lutador, cmd: Comando): { resultado: ResultadoComando; eventos: EventoCombate2[] } {
  const out: EventoCombate2[] = [];
  if (!l.acao) return { resultado: executar(l, cmd, out) ? 'feito' : 'ignorado', eventos: out };
  if ((cmd === 'esquivar' || cmd === 'aparar') && naRecuperacao(l)) {
    return { resultado: executar(l, cmd, out) ? 'feito' : 'ignorado', eventos: out };
  }
  if (faltaAcao(l) <= janelasDe(l).buffer) {
    l.buffer = { cmd, em: l.agora };
    return { resultado: 'guardado', eventos: out };
  }
  return { resultado: 'ignorado', eventos: out };
}

/**
 * Avança o relógio do lutador `dtMs` (tempo real). Devolve os eventos: o quadro ativo do golpe (a cena aplica o
 * dano aí), o fim do golpe (e o comando guardado, se houver) e o aparo no vazio (trava).
 */
export function passo(l: Lutador, dtMs: number): EventoCombate2[] {
  const out: EventoCombate2[] = [];
  let resto = Math.max(0, dtMs);
  // O relógio anda em pedaços: um golpe pode acabar no meio do quadro e o guardado começar no mesmo quadro.
  for (;;) {
    if (!l.acao) {
      l.agora += resto;
      break;
    }
    const p = l.acao.passo;
    const d = Math.min(resto, duracao(p) - l.acao.t);
    l.agora += d;
    l.acao.t += d;
    resto -= d;
    if (!l.acao.ativou && l.acao.t >= p.preparo) {
      l.acao.ativou = true;
      out.push({ tipo: 'golpeAtivo', ator: l.ref, corrente: p.corrente });
    }
    if (l.acao.t < duracao(p)) break;
    l.acao = null;
    l.emendaAte = l.agora + JANELA_EMENDA;
    const b = l.buffer;
    l.buffer = null;
    if (b) executar(l, b.cmd, out);
    if (resto <= 0) break;
  }
  const j = janelasDe(l);
  if (l.aparouEm !== null && l.agora - l.aparouEm > j.aparar + j.guarda) {
    l.aparouEm = null;
    l.travaAte = l.agora + j.travaAparar;
    out.push({ tipo: 'aparoNoVazio', defensor: l.ref, travaMs: j.travaAparar });
  }
  if (l.esquivouEm !== null && l.agora - l.esquivouEm > IFRAMES_ESQUIVA) l.esquivouEm = null;
  if (l.contra && l.agora > l.contra.ate) l.contra = null;
  return out;
}

export type ResultadoDefesa = 'aparado' | 'guarda' | 'esquivaPerfeita' | 'esquivou' | 'acertou';

export interface GolpeRecebido {
  defesa: DefesaGolpe;
  /** O golpe pegaria o jogador (estava na marca / no alcance). Esquiva perfeita só conta se pegaria. */
  acertaria: boolean;
  atacante?: Ref | null;
}

/**
 * Um golpe inimigo cai agora. Ordem: aparar (só golpe aparável), depois esquiva, depois acerta.
 * - Aparar até `aparar` ms antes: aparado (sem dano, contra-golpe ×1,5). Um pouco mais cedo (`guarda`): leva metade.
 * - Esquiva começada até `esquivaPerfeita` ms antes: perfeita (câmera lenta curta, contra-golpe ×1,35).
 *   Depois disso, dentro da invulnerabilidade: esquivou (sem dano, sem bônus).
 * O aparo e a esquiva perfeita valem para um golpe só: o próximo golpe de uma corrente pede outro botão.
 */
export function resolverImpacto(l: Lutador, g: GolpeRecebido): { resultado: ResultadoDefesa; danoMult: number; eventos: EventoCombate2[] } {
  const out: EventoCombate2[] = [];
  const j = janelasDe(l);
  const atacante = g.atacante ?? null;
  if (!g.acertaria) return { resultado: 'acertou', danoMult: 0, eventos: out };
  if (g.defesa === 'aparavel' && l.aparouEm !== null) {
    const dt = l.agora - l.aparouEm;
    if (dt >= 0 && dt <= j.aparar) {
      l.aparouEm = null;
      l.contra = { mult: CONTRA_GOLPE.aparar.mult, ate: l.agora + CONTRA_GOLPE.aparar.ms };
      out.push({ tipo: 'aparoPerfeito', defensor: l.ref, atacante }, { tipo: 'hitstop', ms: HITSTOP.aparo });
      out.push({ tipo: 'contraGolpe', ator: l.ref, mult: CONTRA_GOLPE.aparar.mult, ms: CONTRA_GOLPE.aparar.ms });
      return { resultado: 'aparado', danoMult: 0, eventos: out };
    }
    if (dt > j.aparar && dt <= j.aparar + j.guarda) {
      out.push({ tipo: 'guarda', defensor: l.ref, atacante });
      return { resultado: 'guarda', danoMult: GUARDA_DANO, eventos: out };
    }
  }
  if (l.esquivouEm !== null) {
    const dt = l.agora - l.esquivouEm;
    if (dt >= 0 && dt <= j.esquivaPerfeita) {
      l.esquivouEm = null;
      l.contra = { mult: CONTRA_GOLPE.esquivaPerfeita.mult, ate: l.agora + CONTRA_GOLPE.esquivaPerfeita.ms };
      out.push({ tipo: 'esquivaPerfeita', defensor: l.ref, atacante });
      if (!l.reduzirMovimento && l.agora >= l.lentaRecargaAte) {
        l.lentaAte = l.agora + CAMERA_LENTA.ms;
        l.lentaRecargaAte = l.agora + CAMERA_LENTA.recarga;
        out.push({ tipo: 'cameraLenta', fator: CAMERA_LENTA.fator, ms: CAMERA_LENTA.ms });
      }
      out.push({ tipo: 'contraGolpe', ator: l.ref, mult: CONTRA_GOLPE.esquivaPerfeita.mult, ms: CONTRA_GOLPE.esquivaPerfeita.ms });
      return { resultado: 'esquivaPerfeita', danoMult: 0, eventos: out };
    }
    if (dt >= 0 && dt <= IFRAMES_ESQUIVA) return { resultado: 'esquivou', danoMult: 0, eventos: out };
  }
  return { resultado: 'acertou', danoMult: 1, eventos: out };
}

/** Fator de tempo do mundo agora: a câmera lenta desacelera tudo, menos o relógio do jogador. */
export const escalaTempo = (l: Lutador): number => (l.agora < l.lentaAte ? CAMERA_LENTA.fator : 1);

/** Usa o contra-golpe (se houver): devolve o multiplicador do golpe e gasta o bônus. */
export function gastarContra(l: Lutador): number {
  if (!l.contra || l.agora > l.contra.ate) {
    l.contra = null;
    return 1;
  }
  const m = l.contra.mult;
  l.contra = null;
  return m;
}

/** A pausa de impacto de um golpe do combo. */
export function hitstopDe(p: PassoCombo, critico = false): number {
  const base = p.fim ? HITSTOP.fimDeCombo : p.corrente.endsWith('P') ? HITSTOP.pesado : HITSTOP.leve;
  return Math.min(HITSTOP.teto, base + (critico ? HITSTOP.critico : 0));
}

// ---------- Postura ----------

export interface Postura {
  max: number;
  valor: number;
  /** Quebrada até (relógio do alvo, ms). */
  quebradaAte: number;
  /** Último momento em que levou postura. */
  ultimo: number;
}

export const novaPostura = (max: number): Postura => ({ max, valor: 0, quebradaAte: -1, ultimo: -1e9 });
export const quebrada = (p: Postura, agora: number): boolean => agora < p.quebradaAte;

/** Soma postura. Devolve true quando quebra neste golpe. Quebrada não soma (nem quebra de novo). */
export function somarPostura(p: Postura, quanto: number, agora: number): boolean {
  if (quebrada(p, agora) || quanto <= 0) return false;
  p.valor += quanto;
  p.ultimo = agora;
  if (p.valor >= p.max) {
    p.valor = 0;
    p.quebradaAte = agora + POSTURA.quebraMs;
    return true;
  }
  return false;
}

/** Recupera a postura com o tempo (depois da espera sem levar postura). */
export function recuperarPostura(p: Postura, agora: number, dtMs: number): void {
  if (quebrada(p, agora) || agora - p.ultimo < POSTURA.esperaMs) return;
  p.valor = Math.max(0, p.valor - (POSTURA.recuperaPorSeg * dtMs) / 1000);
}

/** Todas as correntes, para a tela de controles e para os testes. */
export const CORRENTES = COMBOS.map((c) => c.corrente);
