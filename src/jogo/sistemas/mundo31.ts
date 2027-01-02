import type { Game } from '../../game';
import { EstadoMapa31 } from '../mapa31';
import type { SistemaDoJogo } from '../sistema';

/**
 * Fase 31 (mapa maior): névoa e cor das regiões, eventos do mundo (meteoros, bandos, ninhos), as
 * portas das masmorras, casas e Toca, e o quebra-cabeça de dentro da masmorra. A lógica está na
 * parte `jogo/mapa31.ts`; este sistema cria o estado e a chama a cada quadro.
 */
export function mundo31(): SistemaDoJogo<Game> {
  return {
    id: 'mundo31',
    init(jogo) {
      const st = new EstadoMapa31(jogo);
      jogo.mapa31 = st;
      jogo.gfx.scene.add(st.entradasView.group, st.eventosView.group);
      jogo.hud.root.parentElement?.append(st.tocaTela.root);
    },
    update(jogo, _dt, quadro) {
      jogo.atualizarMapa31(quadro.congelado ? 0 : quadro.simDt, quadro.jogando);
    },
    aoSairDoMundo(jogo) {
      // Roda antes do último save: sai pela porta, para o save guardar o jogador no mundo.
      jogo.sairDoEspaco(true);
    },
    dispose(jogo) {
      const st = jogo.mapa31;
      if (!st) return;
      jogo.sairDoEspaco(false);
      jogo.gfx.scene.remove(st.entradasView.group, st.eventosView.group);
      st.tocaTela.root.remove();
      jogo.mapa31 = null;
    },
  };
}
