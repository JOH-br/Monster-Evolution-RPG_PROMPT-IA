/**
 * Corpo do Combate 2.0 (fase 27 sobre a fase 32): liga os eventos de `eventosCombate` aos clipes do monstro.
 * A regra continua sem saber de clipe; a cena só chama `ligarClipesDeCombate2` uma vez, com a função que acha o
 * modelo de um herói ou de um selvagem. Os comandos que não geram evento (apertar aparar ou esquivar) são
 * tocados pela cena com `clipeDoComando`.
 */
import { ouvirCombate2, type EventoCombate2, type Ref } from '../../systems/eventosCombate';

/** O que o corpo precisa saber fazer (SculptCreature cumpre). */
export interface CorpoDeCombate {
  golpeCombo(corrente: string): boolean;
  aparar(): boolean;
  aparoPerfeito(): boolean;
  bloquear(): boolean;
  esquivar(perfeita?: boolean): boolean;
  atordoar(ms?: number): void;
  acaoDePapel(acao: 'disparo' | 'cura' | 'curaInterrompida' | 'proteger' | 'ordem' | 'fuga' | 'moralQuebrada'): boolean;
  tocarClipe(nome: string, reiniciar?: boolean): boolean;
}

/** Para cada evento: em quem (ref) e o que o corpo faz. Null quando o evento não mexe no corpo (som, câmera, marca). */
export function reacaoDoCorpo(e: EventoCombate2): { ref: Ref; fazer: (c: CorpoDeCombate) => void } | null {
  switch (e.tipo) {
    case 'golpe':
      return { ref: e.ator, fazer: (c) => c.golpeCombo(e.corrente) };
    case 'aparoPerfeito':
      return { ref: e.defensor, fazer: (c) => c.aparoPerfeito() };
    case 'guarda':
      return { ref: e.defensor, fazer: (c) => c.bloquear() };
    case 'esquivaPerfeita':
      return { ref: e.defensor, fazer: (c) => c.esquivar(true) };
    case 'posturaQuebrada':
      return { ref: e.alvo, fazer: (c) => c.atordoar(e.ms) };
    case 'aviso':
      // O canal da cura começa no aviso; o evento 'cura' do clipe cai quando a cura sai (mesmo tempo da IA).
      return e.golpe === 'cura' ? { ref: e.origem, fazer: (c) => c.tocarClipe('cura') } : null;
    case 'papel':
      // A cura já toca desde o aviso; as outras ações tocam aqui.
      return e.acao === 'cura' ? null : { ref: e.ator, fazer: (c) => c.acaoDePapel(e.acao) };
    default:
      return null;
  }
}

/** Clipe de um comando apertado (aparar e esquivar não geram evento; os golpes geram 'golpe'). */
export function clipeDoComando(cmd: 'L' | 'P' | 'aparar' | 'esquivar'): string | null {
  return cmd === 'aparar' ? 'aparar' : cmd === 'esquivar' ? 'esquiva' : null;
}

/** Passa a animar os corpos pelos eventos do Combate 2.0. Devolve a função que desliga. */
export function ligarClipesDeCombate2(modeloDe: (ref: Ref) => CorpoDeCombate | null | undefined): () => void {
  return ouvirCombate2((e) => {
    const r = reacaoDoCorpo(e);
    if (!r) return;
    const c = modeloDe(r.ref);
    if (c) r.fazer(c);
  });
}
