import { L, ativarTextos } from '../i18n';
/**
 * Números do Combate 2.0 (fase 32, complemento da §14): aparar, esquiva perfeita, buffer de entrada, hitstop,
 * combos leves e pesados e postura. Todo tempo aqui é em milissegundos, para a janela ser medida e testada.
 * Só dados: as regras ficam em systems/combate2.
 */

/** Um lado do ajuste: o normal e o modo assistido. */
export interface JanelasCombate {
  /** Aparar perfeito: o botão foi apertado até este tanto antes do impacto. */
  aparar: number;
  /** Guarda (bloqueio parcial): a faixa logo antes da janela perfeita. */
  guarda: number;
  /** Aparar sem nada vindo: tempo sem poder aparar de novo (o castigo por apertar a esmo). */
  travaAparar: number;
  /** Esquiva perfeita: a esquiva começou até este tanto antes do impacto. */
  esquivaPerfeita: number;
  /** Buffer de entrada: o comando apertado durante a recuperação sai se faltar até isto para ela acabar. */
  buffer: number;
  /** Tokens de ataque: quantos selvagens podem morder ao mesmo tempo. */
  tokens: number;
  /** Aviso extra nos golpes de chefe (fração do aviso normal). */
  avisoExtra: number;
}

export const JANELAS: { normal: JanelasCombate; assistido: JanelasCombate } = {
  normal: { aparar: 160, guarda: 240, travaAparar: 300, esquivaPerfeita: 130, buffer: 150, tokens: 2, avisoExtra: 0 },
  assistido: { aparar: 280, guarda: 300, travaAparar: 150, esquivaPerfeita: 240, buffer: 250, tokens: 1, avisoExtra: 0.35 },
};

/** Quanto do dano passa pela guarda (aparar um pouco cedo). */
export const GUARDA_DANO = 0.5;

/** Câmera lenta curta da esquiva perfeita. `ms` é tempo real (não o do jogo desacelerado). */
export const CAMERA_LENTA = { fator: 0.35, ms: 450, recarga: 2500 } as const;

/** Contra-golpe: o próximo golpe do jogador dentro do prazo bate mais forte. */
export const CONTRA_GOLPE = {
  aparar: { mult: 1.5, ms: 900 },
  esquivaPerfeita: { mult: 1.35, ms: 1200 },
} as const;

/** Hitstop: a pausa curta no impacto, que dá peso ao golpe. */
export const HITSTOP = { leve: 45, pesado: 80, fimDeCombo: 110, aparo: 110, reacao: 70, critico: 25, teto: 140 } as const;

// ---------- Combos ----------

export type BotaoGolpe = 'L' | 'P';

export interface PassoCombo {
  /** A corrente inteira até este golpe, por exemplo 'LLP'. */
  corrente: string;
  nome: string;
  /** Preparo (antes de acertar), ativo (quando acerta) e recuperação (depois), em ms. */
  preparo: number;
  ativo: number;
  recuperacao: number;
  /** Dano, em vezes a força corpo a corpo (meleePower). */
  dano: number;
  /** Postura que tira do alvo. */
  postura: number;
  /** Último golpe da corrente (o hitstop e o som são os de fim de combo). */
  fim?: boolean;
  empurra?: boolean;
  /** Derruba: 1 pilha de atordoado. */
  derruba?: boolean;
  /** Quebra guarda: dobra a postura contra quem está de guarda (escudeiro, Grilhão). */
  quebraGuarda?: boolean;
}

/** Depois da recuperação, quanto tempo há para emendar o próximo golpe da corrente. */
export const JANELA_EMENDA = 380;

export const COMBOS: readonly PassoCombo[] = [
  { corrente: 'L', nome: L('combate.combate2.combos.0.nome'), preparo: 110, ativo: 60, recuperacao: 180, dano: 0.65, postura: 6 },
  { corrente: 'LL', nome: L('combate.combate2.combos.1.nome'), preparo: 100, ativo: 60, recuperacao: 200, dano: 0.7, postura: 7 },
  { corrente: 'LLL', nome: L('combate.combate2.combos.2.nome'), preparo: 130, ativo: 80, recuperacao: 320, dano: 1.1, postura: 12, fim: true, empurra: true },
  { corrente: 'P', nome: L('combate.combate2.combos.3.nome'), preparo: 280, ativo: 90, recuperacao: 380, dano: 1.4, postura: 22 },
  { corrente: 'LP', nome: L('combate.combate2.combos.4.nome'), preparo: 240, ativo: 90, recuperacao: 360, dano: 1.3, postura: 20, derruba: true },
  {
    corrente: 'LLP',
    nome: L('combate.combate2.combos.5.nome'),
    preparo: 300,
    ativo: 100,
    recuperacao: 420,
    dano: 1.7,
    postura: 45,
    fim: true,
    quebraGuarda: true,
  },
  { corrente: 'PP', nome: L('combate.combate2.combos.6.nome'), preparo: 360, ativo: 110, recuperacao: 480, dano: 1.9, postura: 35, fim: true },
];

export const passoDe = (corrente: string): PassoCombo | undefined => COMBOS.find((c) => c.corrente === corrente);

// ---------- Postura ----------

export const POSTURA = {
  /** Tempo quebrado (atordoado, guarda aberta), em ms. */
  quebraMs: 2200,
  /** Dano extra enquanto quebrado. */
  expostoMult: 1.5,
  /** Recupera por segundo depois de `esperaMs` sem levar postura. */
  recuperaPorSeg: 8,
  esperaMs: 2000,
} as const;

/** Postura de um escudeiro pelo nível. */
export const posturaEscudeiro = (nivel: number): number => 60 + 3 * Math.max(1, nivel);

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(JANELAS, GUARDA_DANO, CAMERA_LENTA, CONTRA_GOLPE, HITSTOP, JANELA_EMENDA, COMBOS, POSTURA);
