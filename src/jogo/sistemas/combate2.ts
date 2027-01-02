import type { Game } from '../../game';
import type { SistemaDoJogo } from '../sistema';
import { passo } from '../../systems/combate2';

/**
 * Combate 2.0 (fase 32) a cada quadro: o relógio de cada lutador (tempo real), o golpe guardado no buffer,
 * os bandos, os campos das reações e a luta do chefe novo (tempo do mundo, com hitstop e câmera lenta).
 * As ações e as respostas ficam em src/jogo/combate2.ts.
 */
export function combate2(): SistemaDoJogo<Game> {
  return {
    id: 'combate2',
    update(jogo, dt, quadro) {
      const c = jogo.c2;
      // Fase 31: dentro de uma masmorra, os selvagens e o chefe da sala final andam no chão do espaço.
      jogo.combat.usarChao(jogo.mapa31?.espaco?.chao ?? null);
      // Numa sala LAN de outra pessoa, quem decide o combate é o anfitrião.
      if (!quadro.jogando || quadro.congelado || jogo.net?.joined) return;
      const realMs = dt * 1000;
      const escala = jogo.escalaDoMundoC2();
      const mundoMs = quadro.simDt * 1000 * escala;
      c.real += realMs;
      c.relogio += mundoMs;
      for (const h of jogo.players) {
        const l = jogo.lutadorDe(h);
        const antes = l.esquivouEm;
        const evs = passo(l, realMs);
        // Esquiva que estava guardada no buffer e saiu agora: o corpo sai do lugar neste quadro.
        if (l.esquivouEm !== null && l.esquivouEm !== antes) jogo.esquivarC2(h);
        jogo.tratarEventosC2(h, evs);
      }
      jogo.passoBandosC2(mundoMs);
      jogo.passoCamposC2();
      jogo.passoChefeNovo(mundoMs);
      jogo.vigiarArenasC2();
    },
    init(jogo) {
      jogo.ligarCorposC2();
    },
    dispose(jogo) {
      jogo.desligarCorposC2();
    },
    aoEntrarNoMundo(jogo) {
      jogo.limparC2();
    },
    aoSairDoMundo(jogo) {
      jogo.limparC2();
    },
    aoMudarConfiguracoes(jogo) {
      jogo.ajustarLutadoresC2();
    },
  };
}
