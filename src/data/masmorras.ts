/**
 * As 6 masmorras curtas da fase 31. Cada uma é uma grade de ladrilhos de 2 m, lida de norte (linha 0)
 * para sul. A legenda está em `docs/planos/fase-31.md`:
 * # parede · . chão · S entrada · X final · L alavanca · P placa · B bloco · D porta · ~ fosso
 * G gelo · V cipó · R laje de terra · T turbina · C cristal · F fonte elemental · $ baú.
 *
 * Portas, placas, alavancas, fontes, turbinas e cristais são numerados pela ordem de leitura
 * (linha a linha, da esquerda para a direita). A condição de uma porta usa esses números:
 * `p0` placa 0, `l1` alavanca 1, `t0` turbina 0, `c2` cristal 2.
 */
import type { ElementId } from './elements';
import type { ItemId } from './items';
import type { Arena31Id, MasmorraId } from './lugares31';
import type { BiomaId } from '../world/regioes';

import { L, ativarTextos } from '../i18n';
export interface PortaRegra {
  /** Abre enquanto todos os sinais forem verdadeiros. */
  quando?: string[];
  /** Abre de vez quando as alavancas são ligadas nesta ordem; errar desliga todas. */
  sequencia?: string[];
}

export interface MasmorraDef {
  id: MasmorraId;
  nome: string;
  tema: BiomaId;
  /** Uma frase para a tela de entrada. */
  descricao: string;
  /** Pista do quebra-cabeça (mural, inscrição), mostrada perto da peça. */
  dica: string;
  grade: readonly string[];
  portas: readonly PortaRegra[];
  /** Elemento de cada fonte `F`, na ordem de leitura. */
  fontes: readonly ElementId[];
  /** O que o baú e o final dão. */
  recompensa: ReadonlyArray<{ item: ItemId; qtd: number }>;
  /** Sala final com chefe (arena reservada para o agente RPG). */
  arena?: Arena31Id;
  /**
   * Salas com página do diário de lore (fase 37): entrar no retângulo de ladrilhos abre a página.
   * linhas e colunas são inclusivas, contadas como na grade.
   */
  salasLore?: ReadonlyArray<{ lore: string; linhas: readonly [number, number]; colunas: readonly [number, number] }>;
}

export const MASMORRAS: Record<MasmorraId, MasmorraDef> = {
  grutaMusgo: {
    id: 'grutaMusgo',
    nome: L('mundo.masmorras.grutaMusgo.nome'),
    tema: 'verdejante',
    descricao: L('mundo.masmorras.grutaMusgo.descricao'),
    dica: L('mundo.masmorras.grutaMusgo.dica'),
    grade: [
      '###############',
      '######$X.######',
      '######...######',
      '######~~~######',
      '######~~~######',
      '####F.R...#####',
      '####.......####',
      '#######D#######',
      '###.......#####',
      '###.B...P.#####',
      '###.......#####',
      '#######D#######',
      '####L.....#####',
      '####......#####',
      '######S########',
      '###############',
    ],
    portas: [{ quando: ['p0'] }, { quando: ['l0'] }],
    fontes: ['terra'],
    // O salão das raízes: depois da porta de cima, onde o fosso corta a gruta.
    salasLore: [{ lore: 'masmorra:raiz', linhas: [1, 6], colunas: [0, 14] }],
    recompensa: [
      { item: 'pedraFerro', qtd: 4 },
      { item: 'frutaDoce', qtd: 3 },
    ],
  },
  cavernaCristal: {
    id: 'cavernaCristal',
    nome: L('mundo.masmorras.cavernaCristal.nome'),
    tema: 'gelido',
    descricao: L('mundo.masmorras.cavernaCristal.descricao'),
    dica: L('mundo.masmorras.cavernaCristal.dica'),
    grade: [
      '###############',
      '######.X$######',
      '######...######',
      '#######D#######',
      '##...........##',
      '##.P.......P.##',
      '##...B...G...##',
      '##..###G###..##',
      '##..#.B...#..##',
      '##..#.....#..##',
      '##..###.###..##',
      '##F..........##',
      '######.S.######',
      '###############',
    ],
    portas: [{ quando: ['p0', 'p1'] }],
    fontes: ['fogo'],
    // O poço de cristal: a câmara fechada no meio da caverna, entre o gelo e a passagem de baixo.
    salasLore: [{ lore: 'masmorra:cristal', linhas: [8, 9], colunas: [5, 9] }],
    recompensa: [
      { item: 'cristalGelo', qtd: 5 },
      { item: 'chaQuente', qtd: 2 },
    ],
  },
  fornoAntigo: {
    id: 'fornoAntigo',
    nome: L('mundo.masmorras.fornoAntigo.nome'),
    tema: 'brasa',
    descricao: L('mundo.masmorras.fornoAntigo.descricao'),
    dica: L('mundo.masmorras.fornoAntigo.dica'),
    grade: [
      '#################',
      '####.........####',
      '####.........####',
      '####.........####',
      '####.........####',
      '####....X....####',
      '####.........####',
      '####.........####',
      '####.........####',
      '####.........####',
      '########D########',
      '###L.........L###',
      '###.....L.....###',
      '#######~~~#######',
      '#######~~~#######',
      '###.F..R......###',
      '###...........###',
      '######VVVVV######',
      '###.........F.###',
      '###.....S.....###',
      '#################',
    ],
    portas: [{ sequencia: ['l1', 'l0', 'l2'] }],
    fontes: ['terra', 'fogo'],
    recompensa: [
      { item: 'ambar', qtd: 5 },
      { item: 'areiaVitrea', qtd: 3 },
    ],
    arena: 'arenaForno',
  },
  cisternaBrejo: {
    id: 'cisternaBrejo',
    nome: L('mundo.masmorras.cisternaBrejo.nome'),
    tema: 'pantano',
    descricao: L('mundo.masmorras.cisternaBrejo.descricao'),
    dica: L('mundo.masmorras.cisternaBrejo.dica'),
    grade: [
      '###############',
      '######.X.######',
      '######..$######',
      '#######D#######',
      '###.P.....P.###',
      '###.........###',
      '###...B.....###',
      '#####~~~#######',
      '#####~~~#######',
      '###..R....B.###',
      '###.........###',
      '###F........###',
      '######.S.######',
      '###############',
    ],
    portas: [{ quando: ['p0', 'p1'] }],
    fontes: ['terra'],
    recompensa: [
      { item: 'musgoBrejo', qtd: 5 },
      { item: 'erva', qtd: 3 },
    ],
  },
  fendaVentos: {
    id: 'fendaVentos',
    nome: L('mundo.masmorras.fendaVentos.nome'),
    tema: 'planalto',
    descricao: L('mundo.masmorras.fendaVentos.descricao'),
    dica: L('mundo.masmorras.fendaVentos.dica'),
    grade: [
      '###############',
      '######.X.######',
      '######..$######',
      '#######D#######',
      '###T.......T###',
      '###...F.....###',
      '###.........###',
      '#######D#######',
      '###.........###',
      '###..B...P..###',
      '###.........###',
      '#######D#######',
      '###.T.....F.###',
      '###.........###',
      '######.S.######',
      '###############',
    ],
    portas: [{ quando: ['t0', 't1'] }, { quando: ['p0'] }, { quando: ['t2'] }],
    fontes: ['vento', 'vento'],
    recompensa: [
      { item: 'pedraVento', qtd: 5 },
      { item: 'fibra', qtd: 4 },
    ],
  },
  observatorio: {
    id: 'observatorio',
    nome: L('mundo.masmorras.observatorio.nome'),
    tema: 'gelido',
    descricao: L('mundo.masmorras.observatorio.descricao'),
    dica: L('mundo.masmorras.observatorio.dica'),
    grade: [
      '#################',
      '####.........####',
      '####.........####',
      '####.........####',
      '####.........####',
      '####....X....####',
      '####.........####',
      '####.........####',
      '####.........####',
      '####.........####',
      '########D########',
      '###C.........C###',
      '###......F....###',
      '###..C........###',
      '########D########',
      '###L.........L###',
      '###.....L.....###',
      '###.....S.....###',
      '#################',
    ],
    portas: [{ quando: ['c0', 'c1', 'c2'] }, { sequencia: ['l2', 'l0', 'l1'] }],
    fontes: ['luz'],
    recompensa: [
      { item: 'minerioEstelar', qtd: 2 },
      { item: 'cristalGelo', qtd: 3 },
    ],
    arena: 'arenaEstelar',
  },
};

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(MASMORRAS);
