import type { Game } from '../../game';
import type { SistemaDoJogo } from '../sistema';
import { Screen } from '../../ui/dom';
import { definirIdioma, idiomaAtual, t } from '../../i18n';
import { usarModoDaltonismo, variaveisCss, type ModoDaltonismo } from '../../core/daltonismo';
import { conferirVersao } from '../../systems/versao';

/**
 * Idioma, cores para daltonismo, botões de toque e aviso de versão (fase 39).
 *
 * - Idioma: trocar nas Configurações vale na hora, sem recarregar. As marcas de `L()` (tabelas e
 *   telas montadas no construtor) se atualizam sozinhas; aqui as telas abertas se redesenham e o HUD
 *   de missões e a barra de ações refazem os textos.
 * - Daltonismo: as variáveis `--cor-*` da página e a troca de cor dos efeitos 3D (`trocarCor`).
 * - Toque: o layout salvo dos botões arrastados.
 * - Versão: se o aparelho abriu uma versão mais velha antes, um aviso diz que o jogo foi atualizado.
 */
const porJogo = new WeakMap<Game, () => number>();
/** Quantas trocas de idioma ao vivo já terminaram (depuração). */
export const trocasDeIdiomaDe = (jogo: Game): number => porJogo.get(jogo)?.() ?? 0;

export function acessibilidade(): SistemaDoJogo<Game> & { trocas(): number } {
  let modoAplicado: ModoDaltonismo | null = null;
  let trocasDeIdioma = 0;
  let pedido = '';

  const redesenhar = (jogo: Game): void => {
    for (const v of Object.values(jogo)) {
      if (v instanceof Screen && v.visible) (v as Screen & { render?: () => void }).render?.();
    }
    // O HUD se refaz no próximo quadro (nível, lugar, condições), mesmo com o jogo pausado.
    jogo.hudTimer = 0;
    const h = jogo.p1;
    if (h?.session) {
      jogo.refreshQuestHud(h);
      jogo.refreshSpells(h, true);
    }
  };

  const sistema: SistemaDoJogo<Game> & { trocas(): number } = {
    id: 'acessibilidade',

    init(jogo) {
      porJogo.set(jogo, () => trocasDeIdioma);
      const aviso = conferirVersao(jogo.store, __VERSAO__);
      if (aviso === 'nova') window.setTimeout(() => jogo.toast(t('interface.pwa.atualizado', { versao: __VERSAO__ }), 'good'), 1200);
    },

    aoMudarConfiguracoes(jogo) {
      const s = jogo.settings;
      const root = document.documentElement;
      if (s.access.daltonismo !== modoAplicado) {
        modoAplicado = s.access.daltonismo;
        usarModoDaltonismo(modoAplicado);
        for (const [k, v] of Object.entries(variaveisCss(modoAplicado))) root.style.setProperty(k, v);
        root.dataset.daltonismo = modoAplicado;
      }
      jogo.input.touch.aplicarLayout(s.controls.touchLayout);
      const idioma = s.ui.idioma;
      if (idioma !== idiomaAtual() && idioma !== pedido) {
        pedido = idioma;
        definirIdioma(idioma)
          .then(() => {
            trocasDeIdioma++;
            redesenhar(jogo);
          })
          .catch((err: unknown) => console.warn(err))
          .finally(() => {
            pedido = '';
          });
      }
    },

    trocas: () => trocasDeIdioma,
  };
  return sistema;
}
