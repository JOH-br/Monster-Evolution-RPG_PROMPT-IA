import * as THREE from 'three';
import type { Game } from '../../game';
import type { SistemaDoJogo } from '../sistema';
import { ouvirSons, type SomTocado } from '../../audio/barramento';
import { FilaDeLegendas, direcaoNaTela, legendaDoSom, type Legenda, type PosicaoNaTela } from '../../systems/legendas';
import { t } from '../../i18n';

/** As legendas de cada jogo, para a depuração (`__mer.acesso()`). */
const porJogo = new WeakMap<Game, { visiveis(): string[]; total(): number }>();
export const estadoDasLegendas = (jogo: Game) => porJogo.get(jogo) ?? null;

const SETA: Record<string, string> = { esquerda: '◀ ', direita: '▶ ', atras: '▼ ' };

/**
 * Legendas dos sons importantes (fase 39). Escuta o barramento do motor de som (`ouvirSons`): uma
 * legenda só aparece quando o som toca de verdade. Fica embaixo, no centro, acima da barra de ações.
 */
export function legendas(): SistemaDoJogo<Game> & { visiveis(): string[]; total(): number } {
  const fila = new FilaDeLegendas();
  let caixa: HTMLElement | null = null;
  let cancelar: (() => void) | null = null;
  let relogio = 0;
  let chaveTela = '';
  let total = 0;
  const v = new THREE.Vector3();

  const posicao = (jogo: Game, s: SomTocado): PosicaoNaTela | null => {
    if (s.tipo !== 'criatura' || s.x === undefined || s.z === undefined) return null;
    const cam = jogo.gfx.camera;
    v.set(s.x, jogo.world.heightAt(s.x, s.z) + 1, s.z).project(cam);
    const atras = v.z > 1;
    const naTela = !atras && Math.abs(v.x) <= 1 && Math.abs(v.y) <= 1;
    return { naTela, direcao: direcaoNaTela(v.x, atras) };
  };

  const texto = (l: Legenda): string => `[${l.direcao ? SETA[l.direcao] : ''}${t(l.chave)}]`;

  const sistema: SistemaDoJogo<Game> & { visiveis(): string[]; total(): number } = {
    id: 'legendas',

    init(jogo) {
      porJogo.set(jogo, sistema);
      caixa = document.createElement('div');
      caixa.className = 'legendas';
      caixa.setAttribute('aria-live', 'polite');
      (document.getElementById('ui') ?? document.body).append(caixa);
      cancelar = ouvirSons((s) => {
        if (!jogo.settings.access.legendas) return;
        const l = legendaDoSom(s, posicao(jogo, s));
        if (!l) return;
        total++;
        fila.mostrar(l, relogio);
      });
    },

    update(jogo, dt) {
      relogio += dt;
      if (!caixa) return;
      // Só com o jogo correndo: por cima da pausa e dos menus a legenda só atrapalha.
      const ligadas = jogo.settings.access.legendas && jogo.mode === 'playing';
      const ativas = ligadas ? fila.ativas(relogio) : [];
      const linhas = ativas.map(texto);
      const chave = linhas.join('|');
      if (chave === chaveTela) return;
      chaveTela = chave;
      caixa.replaceChildren(
        ...ativas.map((l, i) => {
          const p = document.createElement('p');
          p.className = `legenda prioridade-${l.prioridade}`;
          p.textContent = linhas[i];
          return p;
        }),
      );
    },

    aoSairDoMundo() {
      fila.limpar();
    },

    dispose() {
      cancelar?.();
      caixa?.remove();
    },

    visiveis: () => (caixa ? [...caixa.querySelectorAll('.legenda')].map((p) => p.textContent ?? '') : []),
    total: () => total,
  };
  return sistema;
}
