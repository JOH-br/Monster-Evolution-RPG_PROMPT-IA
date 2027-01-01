import type { ItemId } from './items';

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
    nome: 'Espetinho de fruta',
    estacao: 'fogueira',
    ingredientes: [['frutaDoce', 2]],
    resultado: 'espetoFruta',
    nota: 'Fruta no palito, tostadinha. Segura a fome na estrada.',
  }),
  ensopado: r({
    id: 'ensopado',
    nome: 'Ensopado quente',
    estacao: 'fogueira',
    ingredientes: [
      ['raizAssada', 1],
      ['carneTostada', 1],
      ['chaQuente', 1],
    ],
    resultado: 'ensopado',
    nota: 'Receita da Geada: o chá no caldo é o segredo.',
  }),
  peixeBrasa: r({
    id: 'peixeBrasa',
    nome: 'Peixe na brasa',
    estacao: 'fogueira',
    ingredientes: [['peixe', 1]],
    resultado: 'peixeBrasa',
    nota: 'Quem come peixe nada como peixe. Pelo menos por um tempo.',
    ondeAprende: 'Afinidade com o Bruma (3 corações).',
  }),
  tortaMel: r({
    id: 'tortaMel',
    nome: 'Torta de mel',
    estacao: 'fogueira',
    ingredientes: [
      ['mel', 1],
      ['frutaDoce', 2],
    ],
    resultado: 'tortaMel',
    nota: 'A Tita jura que cura até tristeza.',
    ondeAprende: 'Campanha (Ato 4) ou afinidade com a Tita Colmeia (3 corações).',
  }),
  saladaGelada: r({
    id: 'saladaGelada',
    nome: 'Salada gelada',
    estacao: 'fogueira',
    ingredientes: [
      ['frutaDoce', 1],
      ['cristalGelo', 1],
    ],
    resultado: 'saladaGelada',
    nota: 'Fruta picada num pedaço de gelo que nunca derrete.',
  }),
  carnePimenta: r({
    id: 'carnePimenta',
    nome: 'Carne apimentada',
    estacao: 'fogueira',
    ingredientes: [
      ['carneTostada', 1],
      ['escama', 1],
    ],
    resultado: 'carnePimenta',
    nota: 'A escama quente dá o ardido. Dá vontade de brigar.',
    ondeAprende: 'Missão "Cozinha de campo", da Fivela.',
  }),
  pocaoBrasa: r({
    id: 'pocaoBrasa',
    nome: 'Poção de brasa interna',
    estacao: 'caldeirao',
    ingredientes: [
      ['ambar', 1],
      ['chaQuente', 1],
    ],
    resultado: 'pocaoBrasa',
    nota: 'Um gole e o frio vira lembrança.',
  }),
  pocaoOrvalho: r({
    id: 'pocaoOrvalho',
    nome: 'Poção de orvalho',
    estacao: 'caldeirao',
    ingredientes: [
      ['cristalGelo', 1],
      ['sucoGelado', 1],
    ],
    resultado: 'pocaoOrvalho',
    nota: 'Deixa a pele úmida como manhã de campo, até no deserto.',
    ondeAprende: 'Afinidade com a Zaira (3 corações).',
  }),
  pocaoFolego: r({
    id: 'pocaoFolego',
    nome: 'Poção do fôlego',
    estacao: 'caldeirao',
    ingredientes: [
      ['erva', 1],
      ['cantil', 1],
      ['escama', 1],
    ],
    resultado: 'pocaoFolego',
    nota: 'Borbulha sozinha. Cheira a lago.',
    ondeAprende: 'Diário de lore: página do Geadinho.',
  }),
  pocaoCoruja: r({
    id: 'pocaoCoruja',
    nome: 'Poção olho-de-coruja',
    estacao: 'caldeirao',
    ingredientes: [
      ['cogumeloLume', 1],
      ['erva', 1],
    ],
    resultado: 'pocaoCoruja',
    nota: 'O mundo fica azulado e nítido, mesmo sem lua.',
    ondeAprende: 'Diário de lore: página do Rasteiro.',
  }),
  pocaoCasca: r({
    id: 'pocaoCasca',
    nome: 'Poção casca-dura',
    estacao: 'caldeirao',
    ingredientes: [
      ['pedraFerro', 1],
      ['erva', 1],
    ],
    resultado: 'pocaoCasca',
    nota: 'Tem gosto de pedra. É para ter.',
    ondeAprende: 'Afinidade com o Seu Malho (3 corações).',
  }),
  pocaoPluma: r({
    id: 'pocaoPluma',
    nome: 'Poção pluma',
    estacao: 'caldeirao',
    ingredientes: [
      ['fibra', 2],
      ['cantil', 1],
    ],
    resultado: 'pocaoPluma',
    nota: 'Leve como semente de dente-de-leão.',
    ondeAprende: 'Afinidade com o Duna (3 corações).',
  }),
  tonicoMente: r({
    id: 'tonicoMente',
    nome: 'Tônico da mente',
    estacao: 'caldeirao',
    ingredientes: [
      ['mel', 1],
      ['erva', 1],
    ],
    resultado: 'tonicoMente',
    nota: 'A Vovó Lã toma um toda manhã. Diz que é para lembrar dos pontos do tricô.',
    ondeAprende: 'Afinidade com a Vovó Lã (3 corações).',
  }),
};

export const RECEITA_IDS = Object.keys(RECEITAS) as ReceitaId[];
export const isReceitaId = (v: unknown): v is ReceitaId => typeof v === 'string' && v in RECEITAS;

/** As que o monstro já sabe ao nascer (e que os saves da v3 ganham). */
export const RECEITAS_INICIAIS: readonly ReceitaId[] = ['espetoFruta', 'ensopado', 'saladaGelada', 'pocaoBrasa'];

export const ESTACAO_LABEL: Record<EstacaoId, string> = { fogueira: 'Fogueira', caldeirao: 'Caldeirão' };

/**
 * Onde se cozinha. A fogueira da clareira fica em CAMPFIRE (data/npcs.ts); o caldeirão, ao lado do Velho Tomo.
 * O forno comunal da Geada também cozinha comida, mas só depois de construído (ver systems/culinaria).
 */
export const ESTACOES: Array<{ id: string; estacao: EstacaoId; x: number; z: number; raio: number; obra?: { village: 'geada'; build: 'forno' } }> = [
  { id: 'fogueiraClareira', estacao: 'fogueira', x: 0, z: -9, raio: 4 },
  { id: 'caldeiraoTomo', estacao: 'caldeirao', x: 10, z: -9.5, raio: 3 },
  { id: 'fornoGeada', estacao: 'fogueira', x: 10, z: -160.5, raio: 4, obra: { village: 'geada', build: 'forno' } },
];
