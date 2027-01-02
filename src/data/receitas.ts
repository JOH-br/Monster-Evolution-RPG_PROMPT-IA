import type { ItemId } from './items';

import { L, ativarTextos } from '../i18n';
/**
 * Culinária e poções (fase 36). Cada receita dá um item de consumo (data/items.ts) com um efeito nomeado
 * e duração. Comidas saem na fogueira, poções no caldeirão. Números no plano docs/planos/fase-36.md.
 */
export type EstacaoId = 'fogueira' | 'caldeirao';

export type ReceitaId =
  | 'espetoFruta'
  | 'ensopado'
  | 'peixeBrasa'
  | 'tortaMel'
  | 'saladaGelada'
  | 'carnePimenta'
  | 'pocaoBrasa'
  | 'pocaoOrvalho'
  | 'pocaoFolego'
  | 'pocaoCoruja'
  | 'pocaoCasca'
  | 'pocaoPluma'
  | 'tonicoMente';

export interface ReceitaDef {
  id: ReceitaId;
  nome: string;
  estacao: EstacaoId;
  ingredientes: Array<[ItemId, number]>;
  /** O item que sai (sempre 1). */
  resultado: ItemId;
  /** Uma linha de sabor, no livro de receitas. */
  nota: string;
  /** Onde se aprende, para a dica no livro (as conhecidas no começo não têm). */
  ondeAprende?: string;
}

const r = (d: ReceitaDef): ReceitaDef => d;

export const RECEITAS: Record<ReceitaId, ReceitaDef> = {
  espetoFruta: r({
    id: 'espetoFruta',
    nome: L('itens.receitas.espetoFruta.nome'),
    estacao: 'fogueira',
    ingredientes: [['frutaDoce', 2]],
    resultado: 'espetoFruta',
    nota: L('itens.receitas.espetoFruta.nota'),
  }),
  ensopado: r({
    id: 'ensopado',
    nome: L('itens.receitas.ensopado.nome'),
    estacao: 'fogueira',
    ingredientes: [
      ['raizAssada', 1],
      ['carneTostada', 1],
      ['chaQuente', 1],
    ],
    resultado: 'ensopado',
    nota: L('itens.receitas.ensopado.nota'),
  }),
  peixeBrasa: r({
    id: 'peixeBrasa',
    nome: L('itens.receitas.peixeBrasa.nome'),
    estacao: 'fogueira',
    ingredientes: [['peixe', 1]],
    resultado: 'peixeBrasa',
    nota: L('itens.receitas.peixeBrasa.nota'),
    ondeAprende: L('itens.receitas.peixeBrasa.ondeAprende'),
  }),
  tortaMel: r({
    id: 'tortaMel',
    nome: L('itens.receitas.tortaMel.nome'),
    estacao: 'fogueira',
    ingredientes: [
      ['mel', 1],
      ['frutaDoce', 2],
    ],
    resultado: 'tortaMel',
    nota: L('itens.receitas.tortaMel.nota'),
    ondeAprende: L('itens.receitas.tortaMel.ondeAprende'),
  }),
  saladaGelada: r({
    id: 'saladaGelada',
    nome: L('itens.receitas.saladaGelada.nome'),
    estacao: 'fogueira',
    ingredientes: [
      ['frutaDoce', 1],
      ['cristalGelo', 1],
    ],
    resultado: 'saladaGelada',
    nota: L('itens.receitas.saladaGelada.nota'),
  }),
  carnePimenta: r({
    id: 'carnePimenta',
    nome: L('itens.receitas.carnePimenta.nome'),
    estacao: 'fogueira',
    ingredientes: [
      ['carneTostada', 1],
      ['escama', 1],
    ],
    resultado: 'carnePimenta',
    nota: L('itens.receitas.carnePimenta.nota'),
    ondeAprende: L('itens.receitas.carnePimenta.ondeAprende'),
  }),
  pocaoBrasa: r({
    id: 'pocaoBrasa',
    nome: L('itens.receitas.pocaoBrasa.nome'),
    estacao: 'caldeirao',
    ingredientes: [
      ['ambar', 1],
      ['chaQuente', 1],
    ],
    resultado: 'pocaoBrasa',
    nota: L('itens.receitas.pocaoBrasa.nota'),
  }),
  pocaoOrvalho: r({
    id: 'pocaoOrvalho',
    nome: L('itens.receitas.pocaoOrvalho.nome'),
    estacao: 'caldeirao',
    ingredientes: [
      ['cristalGelo', 1],
      ['sucoGelado', 1],
    ],
    resultado: 'pocaoOrvalho',
    nota: L('itens.receitas.pocaoOrvalho.nota'),
    ondeAprende: L('itens.receitas.pocaoOrvalho.ondeAprende'),
  }),
  pocaoFolego: r({
    id: 'pocaoFolego',
    nome: L('itens.receitas.pocaoFolego.nome'),
    estacao: 'caldeirao',
    ingredientes: [
      ['erva', 1],
      ['cantil', 1],
      ['escama', 1],
    ],
    resultado: 'pocaoFolego',
    nota: L('itens.receitas.pocaoFolego.nota'),
    ondeAprende: L('itens.receitas.pocaoFolego.ondeAprende'),
  }),
  pocaoCoruja: r({
    id: 'pocaoCoruja',
    nome: L('itens.receitas.pocaoCoruja.nome'),
    estacao: 'caldeirao',
    ingredientes: [
      ['cogumeloLume', 1],
      ['erva', 1],
    ],
    resultado: 'pocaoCoruja',
    nota: L('itens.receitas.pocaoCoruja.nota'),
    ondeAprende: L('itens.receitas.pocaoCoruja.ondeAprende'),
  }),
  pocaoCasca: r({
    id: 'pocaoCasca',
    nome: L('itens.receitas.pocaoCasca.nome'),
    estacao: 'caldeirao',
    ingredientes: [
      ['pedraFerro', 1],
      ['erva', 1],
    ],
    resultado: 'pocaoCasca',
    nota: L('itens.receitas.pocaoCasca.nota'),
    ondeAprende: L('itens.receitas.pocaoCasca.ondeAprende'),
  }),
  pocaoPluma: r({
    id: 'pocaoPluma',
    nome: L('itens.receitas.pocaoPluma.nome'),
    estacao: 'caldeirao',
    ingredientes: [
      ['fibra', 2],
      ['cantil', 1],
    ],
    resultado: 'pocaoPluma',
    nota: L('itens.receitas.pocaoPluma.nota'),
    ondeAprende: L('itens.receitas.pocaoPluma.ondeAprende'),
  }),
  tonicoMente: r({
    id: 'tonicoMente',
    nome: L('itens.receitas.tonicoMente.nome'),
    estacao: 'caldeirao',
    ingredientes: [
      ['mel', 1],
      ['erva', 1],
    ],
    resultado: 'tonicoMente',
    nota: L('itens.receitas.tonicoMente.nota'),
    ondeAprende: L('itens.receitas.tonicoMente.ondeAprende'),
  }),
};

export const RECEITA_IDS = Object.keys(RECEITAS) as ReceitaId[];
export const isReceitaId = (v: unknown): v is ReceitaId => typeof v === 'string' && v in RECEITAS;

/** As que o monstro já sabe ao nascer (e que os saves da v3 ganham). */
export const RECEITAS_INICIAIS: readonly ReceitaId[] = ['espetoFruta', 'ensopado', 'saladaGelada', 'pocaoBrasa'];

export const ESTACAO_LABEL: Record<EstacaoId, string> = {
  fogueira: L('itens.receitas.estacaoLabel.fogueira'),
  caldeirao: L('itens.receitas.estacaoLabel.caldeirao'),
};

/**
 * Onde se cozinha. A fogueira da clareira fica em CAMPFIRE (data/npcs.ts); o caldeirão, ao lado do Velho Tomo.
 * O forno comunal da Geada também cozinha comida, mas só depois de construído (ver systems/culinaria).
 */
export const ESTACOES: Array<{ id: string; estacao: EstacaoId; x: number; z: number; raio: number; obra?: { village: 'geada'; build: 'forno' } }> = [
  { id: 'fogueiraClareira', estacao: 'fogueira', x: 0, z: -9, raio: 4 },
  { id: 'caldeiraoTomo', estacao: 'caldeirao', x: 10, z: -9.5, raio: 3 },
  { id: 'fornoGeada', estacao: 'fogueira', x: 10, z: -160.5, raio: 4, obra: { village: 'geada', build: 'forno' } },
];

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(RECEITAS, RECEITA_IDS, RECEITAS_INICIAIS, ESTACAO_LABEL, ESTACOES);
