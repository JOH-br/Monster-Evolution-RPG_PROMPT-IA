import type { Game } from '../../game';
import type { SistemaDoJogo } from '../sistema';
import { efeitos } from './efeitos';
import { qualidadeAutomatica } from './qualidadeAutomatica';
import { combate2 } from './combate2';
import { mundo31 } from './mundo31';
import { sistemaDeAudio } from './audio';
import { conteudo } from './conteudo';

/**
 * Os sistemas ligados ao jogo, na ordem em que rodam a cada quadro.
 * Para ligar um sistema novo: crie um arquivo nesta pasta que exporte uma fábrica
 * (`export function meuSistema(): SistemaDoJogo<Game>`) e acrescente a chamada abaixo.
 * Veja docs/planos/fase-35.md.
 */
export function criarSistemas(): SistemaDoJogo<Game>[] {
  return [qualidadeAutomatica(), sistemaDeAudio(), conteudo(), mundo31(), combate2(), efeitos()];
}
