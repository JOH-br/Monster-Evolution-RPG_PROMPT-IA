/**
 * Catálogo de peças da Toca do monstro (fase 31). Cada peça tem tamanho em ladrilhos de 1 m, uma
 * camada (tapete no chão, móvel que bloqueia, peça de parede) e um jeito de conseguir:
 * - achado: feita com materiais coletados no mundo;
 * - forja: feita na forja, com materiais mais caros;
 * - troféu: ganha ao vencer um chefe, concluir uma masmorra ou pegar um ovo de ninho.
 */
import type { BossId } from './bosses';
import type { ItemId } from './items';
import type { MasmorraId } from './lugares31';

export type CamadaPeca = 'tapete' | 'movel' | 'parede';
export type OrigemPeca = 'inicial' | 'achado' | 'forja' | 'trofeu';

export type RequisitoPeca = { tipo: 'chefe'; id: BossId } | { tipo: 'masmorra'; id: MasmorraId } | { tipo: 'ovos'; qtd: number };

export interface PecaDef {
  id: PecaId;
  nome: string;
  camada: CamadaPeca;
  /** Largura (eixo x) e fundo (eixo z), em ladrilhos, sem girar. */
  w: number;
  d: number;
  /** Quanto a peça soma no conforto da Toca. */
  conforto: number;
  origem: OrigemPeca;
  custo: ReadonlyArray<{ item: ItemId; qtd: number }>;
  requisito?: RequisitoPeca;
  /** Cor principal (sRGB), para o renderizador montar a peça. */
  cor: number;
  /** Peça que dá luz (o renderizador põe um brilho). */
  luz?: boolean;
}

export type PecaId =
  | 'camaPalha'
  | 'camaPeles'
  | 'tapeteFibra'
  | 'tapeteCouro'
  | 'bauMadeira'
  | 'mesaPedra'
  | 'banquinho'
  | 'fogareiro'
  | 'lanternaAmbar'
  | 'cristalLuz'
  | 'vasoErvas'
  | 'estanteRaiz'
  | 'cortinaJuncos'
  | 'cataVento'
  | 'pedraEstelar'
  | 'ninhoVazio'
  | 'trofeuVale'
  | 'trofeuGelo'
  | 'trofeuBrasa'
  | 'trofeuVazio'
  | 'estatuaMusgo'
  | 'globoEstelar'
  | 'espelhoAreia'
  | 'mapaParede';

const p = (
  id: PecaId,
  nome: string,
  camada: CamadaPeca,
  w: number,
  d: number,
  conforto: number,
  origem: OrigemPeca,
  custo: Array<[ItemId, number]>,
  cor: number,
  extra: Partial<Pick<PecaDef, 'requisito' | 'luz'>> = {},
): PecaDef => ({ id, nome, camada, w, d, conforto, origem, custo: custo.map(([item, qtd]) => ({ item, qtd })), cor, ...extra });

export const PECAS: Record<PecaId, PecaDef> = {
  camaPalha: p('camaPalha', 'Cama de palha', 'movel', 2, 1, 5, 'inicial', [], 0xd8c27a),
  camaPeles: p(
    'camaPeles',
    'Cama de peles',
    'movel',
    2,
    2,
    12,
    'forja',
    [
      ['couro', 4],
      ['fibra', 4],
    ],
    0x8a6b45,
  ),
  tapeteFibra: p('tapeteFibra', 'Tapete de fibra', 'tapete', 2, 2, 4, 'achado', [['fibra', 3]], 0xc9a25a),
  tapeteCouro: p('tapeteCouro', 'Tapete de couro', 'tapete', 3, 2, 6, 'achado', [['couro', 3]], 0x9a5a3a),
  bauMadeira: p(
    'bauMadeira',
    'Baú de madeira',
    'movel',
    1,
    1,
    3,
    'achado',
    [
      ['fibra', 2],
      ['pedraFerro', 1],
    ],
    0x7a5332,
  ),
  mesaPedra: p('mesaPedra', 'Mesa de pedra', 'movel', 2, 1, 4, 'forja', [['pedraFerro', 3]], 0x8d8479),
  banquinho: p('banquinho', 'Banquinho', 'movel', 1, 1, 2, 'achado', [['fibra', 2]], 0xa07a50),
  fogareiro: p(
    'fogareiro',
    'Fogareiro',
    'movel',
    1,
    1,
    8,
    'forja',
    [
      ['pedraFerro', 2],
      ['ambar', 1],
    ],
    0x5a4a44,
    { luz: true },
  ),
  lanternaAmbar: p('lanternaAmbar', 'Lanterna de âmbar', 'parede', 1, 1, 5, 'forja', [['ambar', 2]], 0xffa040, { luz: true }),
  cristalLuz: p('cristalLuz', 'Cristal de luz', 'movel', 1, 1, 5, 'achado', [['cristalGelo', 3]], 0xbfe6ff, { luz: true }),
  vasoErvas: p('vasoErvas', 'Vaso de ervas', 'movel', 1, 1, 4, 'achado', [['erva', 2]], 0x5c9e43),
  estanteRaiz: p(
    'estanteRaiz',
    'Estante de raiz',
    'parede',
    2,
    1,
    5,
    'forja',
    [
      ['fibra', 3],
      ['pedraFerro', 2],
    ],
    0x6b4a30,
  ),
  cortinaJuncos: p('cortinaJuncos', 'Cortina de juncos', 'parede', 2, 1, 4, 'achado', [['musgoBrejo', 3]], 0x6f8a45),
  cataVento: p('cataVento', 'Cata-vento', 'movel', 1, 1, 5, 'achado', [['pedraVento', 3]], 0xe8d9a8),
  pedraEstelar: p('pedraEstelar', 'Pedra estelar', 'movel', 1, 1, 10, 'forja', [['minerioEstelar', 1]], 0x9fb4ff, { luz: true }),
  ninhoVazio: p('ninhoVazio', 'Ninho vazio', 'movel', 1, 1, 6, 'trofeu', [], 0xb38b5a, { requisito: { tipo: 'ovos', qtd: 1 } }),
  trofeuVale: p('trofeuVale', 'Troféu do Guardião do Vale', 'parede', 1, 1, 8, 'trofeu', [], 0x6aae4c, { requisito: { tipo: 'chefe', id: 'guardiaoVale' } }),
  trofeuGelo: p('trofeuGelo', 'Troféu do Guardião do Gelo', 'parede', 1, 1, 8, 'trofeu', [], 0xa8dcf5, { requisito: { tipo: 'chefe', id: 'guardiaoGelo' } }),
  trofeuBrasa: p('trofeuBrasa', 'Troféu do Guardião da Brasa', 'parede', 1, 1, 8, 'trofeu', [], 0xff8a3a, {
    requisito: { tipo: 'chefe', id: 'guardiaoBrasa' },
  }),
  trofeuVazio: p('trofeuVazio', 'Troféu do Vazio', 'parede', 1, 1, 10, 'trofeu', [], 0x6a4a9a, { requisito: { tipo: 'chefe', id: 'vazio' } }),
  estatuaMusgo: p('estatuaMusgo', 'Estátua de musgo', 'movel', 1, 1, 6, 'trofeu', [], 0x5d7a3a, { requisito: { tipo: 'masmorra', id: 'grutaMusgo' } }),
  globoEstelar: p('globoEstelar', 'Globo estelar', 'movel', 1, 1, 9, 'trofeu', [], 0x3a4a8a, {
    requisito: { tipo: 'masmorra', id: 'observatorio' },
    luz: true,
  }),
  espelhoAreia: p('espelhoAreia', 'Espelho de areia vítrea', 'parede', 1, 1, 5, 'forja', [['areiaVitrea', 3]], 0xe0d0b0),
  mapaParede: p(
    'mapaParede',
    'Mapa na parede',
    'parede',
    2,
    1,
    4,
    'achado',
    [
      ['couro', 2],
      ['fibra', 2],
    ],
    0xd8c59a,
  ),
};

export const PECA_IDS = Object.keys(PECAS) as PecaId[];
export const isPecaId = (v: unknown): v is PecaId => typeof v === 'string' && v in PECAS;
