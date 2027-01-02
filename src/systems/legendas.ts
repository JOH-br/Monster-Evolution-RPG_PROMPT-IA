/**
 * Legendas dos sons importantes (fase 39). Puro: recebe o som tocado (barramento do motor de som)
 * e devolve a legenda. Segue as diretrizes públicas de acessibilidade em jogos: só sons que dão
 * informação (aviso de golpe, chefe, inimigo fora da tela, vitória, descoberta), texto curto entre
 * colchetes, com a direção de quem fez o som e no máximo três ao mesmo tempo.
 */
import type { SomTocado } from '../audio/barramento';

export type Direcao = 'esquerda' | 'direita' | 'atras';

export interface Legenda {
  /** Uma legenda com o mesmo id troca a anterior (não empilha o mesmo aviso). */
  id: string;
  /** Chave de tradução (interface.legendas.*). */
  chave: string;
  direcao: Direcao | null;
  /** 3 = perigo imediato; 2 = chefe; 1 = informação. As de maior prioridade ficam quando passa de 3. */
  prioridade: number;
  /** Segundos na tela. */
  duracao: number;
}

export const LEGENDAS_MAX = 3;
/** Chamados de criatura que viram legenda só quando ela está fora da tela e perto. */
export const ALCANCE_FORA_DA_TELA = 28;

/** Onde está quem fez o som, para a legenda (null = na tela, não precisa de legenda). */
export interface PosicaoNaTela {
  naTela: boolean;
  direcao: Direcao;
}

export function legendaDoSom(s: SomTocado, pos: PosicaoNaTela | null = null): Legenda | null {
  switch (s.tipo) {
    case 'combate2':
      if (s.som === 'avisoAparavel') return { id: 'aviso', chave: 'interface.legendas.avisoAparavel', direcao: null, prioridade: 3, duracao: 1.6 };
      if (s.som === 'avisoEsquivavel') return { id: 'aviso', chave: 'interface.legendas.avisoEsquivavel', direcao: null, prioridade: 3, duracao: 1.6 };
      if (s.som === 'avisoArea') return { id: 'aviso', chave: 'interface.legendas.avisoArea', direcao: null, prioridade: 3, duracao: 1.6 };
      return null;
    case 'marcador':
      if (s.kind === 'vitoria') return { id: 'vitoria', chave: 'interface.legendas.vitoria', direcao: null, prioridade: 1, duracao: 2.6 };
      if (s.kind === 'descoberta') return { id: 'descoberta', chave: 'interface.legendas.descoberta', direcao: null, prioridade: 1, duracao: 2.6 };
      if (s.kind === 'faseChefe') return { id: 'chefe', chave: 'interface.legendas.faseChefe', direcao: null, prioridade: 2, duracao: 2.4 };
      if (s.kind === 'perigo') return { id: 'perigo', chave: 'interface.legendas.perigo', direcao: null, prioridade: 2, duracao: 2.2 };
      return null;
    case 'chefe':
      return { id: 'chefe', chave: 'interface.legendas.chefe', direcao: null, prioridade: 2, duracao: 2.8 };
    case 'criatura':
      if (s.call !== 'alerta' && s.call !== 'ataque') return null;
      if (!pos || pos.naTela) return null;
      if ((s.distancia ?? 0) > ALCANCE_FORA_DA_TELA) return null;
      return {
        id: `fora:${pos.direcao}`,
        chave: s.call === 'ataque' ? 'interface.legendas.ataqueForaDaTela' : 'interface.legendas.rosnadoForaDaTela',
        direcao: pos.direcao,
        prioridade: s.call === 'ataque' ? 3 : 2,
        duracao: 2,
      };
  }
}

/** Direção de um ponto em relação à câmera, pelo x na tela (-1 a 1) e se está atrás. */
export function direcaoNaTela(ndcX: number, atras: boolean): Direcao {
  if (atras) return Math.abs(ndcX) > 0.6 ? (ndcX > 0 ? 'esquerda' : 'direita') : 'atras';
  return ndcX < 0 ? 'esquerda' : 'direita';
}

/** As legendas na tela: o mesmo id troca; passou de 3, sai a de menor prioridade (e a mais velha). */
export class FilaDeLegendas {
  private itens: Array<Legenda & { ate: number; desde: number }> = [];

  mostrar(l: Legenda, agora: number): void {
    this.itens = this.itens.filter((x) => x.id !== l.id && x.ate > agora);
    this.itens.push({ ...l, ate: agora + l.duracao, desde: agora });
    while (this.itens.length > LEGENDAS_MAX) {
      let pior = 0;
      for (let i = 1; i < this.itens.length; i++) {
        const a = this.itens[i];
        const b = this.itens[pior];
        if (a.prioridade < b.prioridade || (a.prioridade === b.prioridade && a.desde < b.desde)) pior = i;
      }
      this.itens.splice(pior, 1);
    }
  }

  ativas(agora: number): Legenda[] {
    this.itens = this.itens.filter((x) => x.ate > agora);
    return [...this.itens].sort((a, b) => b.prioridade - a.prioridade || a.desde - b.desde);
  }

  limpar(): void {
    this.itens = [];
  }
}
