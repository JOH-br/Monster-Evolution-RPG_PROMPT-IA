import type { Game } from '../../game';
import type { SistemaDoJogo } from '../sistema';
import { efeitos } from './efeitos';
import { qualidadeAutomatica } from './qualidadeAutomatica';
import { combate2 } from './combate2';
import { mundo31 } from './mundo31';
import { sistemaDeAudio } from './audio';
import { conteudo } from './conteudo';
import { sistemaDeVoo } from './voo';
import { acessibilidade } from './acessibilidade';
import { legendas } from './legendas';
import { vibracao } from './vibracao';

/**
 * Os sistemas ligados ao jogo, na ordem em que rodam a cada quadro.
 * Para ligar um sistema novo: crie um arquivo nesta pasta que exporte uma fábrica
 * (`export function meuSistema(): SistemaDoJogo<Game>`) e acrescente a chamada abaixo.
 * Veja docs/planos/fase-35.md.
 */
export function criarSistemas(): SistemaDoJogo<Game>[] {
  // O voo roda antes do áudio: o vento do voo (`Hero.ventoDoVoo`) já vale no mesmo quadro. O combate2 roda antes
  // dos efeitos: os eventos do quadro saem antes de o motor andar.
  // Fase 39: acessibilidade (idioma, daltonismo, toque e versão) vem primeiro; legendas e vibração escutam o som e o combate.
  return [acessibilidade(), qualidadeAutomatica(), sistemaDeVoo(), sistemaDeAudio(), conteudo(), mundo31(), combate2(), efeitos(), legendas(), vibracao()];
}
