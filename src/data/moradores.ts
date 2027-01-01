import type { ItemId } from './items';
import type { NpcId } from './npcs';
import type { QuestDef } from './quests';
import type { ReceitaId } from './receitas';

/**
 * Afinidade com os moradores (fase 37): gostos de presente, dia favorito, três trechos de história
 * (abertos com 1, 3 e 5 corações), o presente de cada marco e um pedido pessoal por morador.
 */

export const AFINIDADE_MAX = 100;
export const PONTOS_POR_CORACAO = 20;
export const CORACOES_MAX = 5;
/** Corações para o pedido pessoal aparecer. */
export const CORACOES_PEDIDO = 2;
/** Corações que abrem cada trecho de história. */
export const CORACOES_HISTORIA: readonly number[] = [1, 3, 5];

export const GANHO = { amado: 8, gosta: 4, neutro: 1, naoGosta: -2, conversa: 2, pedido: 15 } as const;
export type Reacao = 'amado' | 'gosta' | 'neutro' | 'naoGosta';
export const REACAO_LABEL: Record<Reacao, string> = { amado: 'Amou!', gosta: 'Gostou.', neutro: 'Aceitou.', naoGosta: 'Não gostou…' };
/** Um item entre os últimos tantos presentes cai uma faixa. */
export const MEMORIA_PRESENTES = 3;

export const DIAS_SEMANA: readonly string[] = ['Domingo', 'Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado'];

export interface MoradorDef {
  id: NpcId;
  amados: ItemId[];
  gosta: ItemId[];
  naoGosta: ItemId[];
  /** Dia da semana do jogo (0 a 6) em que o presente vale o dobro. */
  diaFavorito: number;
  /** Três trechos, abertos com 1, 3 e 5 corações. */
  historias: [string, string, string];
  /** O que o morador dá com 3 corações (uma receita, ou um item se a receita já for conhecida). */
  marco3: { receita?: ReceitaId; item: [ItemId, number] };
  /** O presente dos 5 corações. */
  marco5: [ItemId, number];
  /** O que diz ao receber o presente amado. */
  obrigado: string;
}

const m = (d: MoradorDef): MoradorDef => d;

export const MORADORES: Record<NpcId, MoradorDef> = {
  guia: m({
    id: 'guia',
    amados: ['chaQuente', 'tortaMel'],
    gosta: ['erva', 'mel', 'ensopado'],
    naoGosta: ['carnePimenta'],
    diaFavorito: 0,
    historias: [
      'O Tomo nasceu na clareira, como você. Diz que o primeiro passo dele foi para trás, de susto com uma borboleta.',
      'Quando o Círculo rachou, ele correu até o mar. Voltou anos depois, a pé, e jurou que nunca mais fugiria de nada.',
      'Ele guarda um caderno com o nome de cada recém-nascido que ajudou. O seu está na última página, com uma estrelinha.',
    ],
    marco3: { item: ['erva', 4] },
    marco5: ['runaMente3', 1],
    obrigado: 'Ora, ora… você lembrou do que o velho gosta.',
  }),
  mercador: m({
    id: 'mercador',
    amados: ['ambar', 'mel'],
    gosta: ['frutaDoce', 'espetoFruta', 'areiaVitrea'],
    naoGosta: ['pedraFerro'],
    diaFavorito: 1,
    historias: [
      'A Fivela começou vendendo botões. Daí o nome. Até hoje guarda o primeiro, costurado no avental.',
      'O Pipo não é parente dela. Ela o achou chorando na estrada, anos atrás, e disse "vem, que eu preciso de ajudante".',
      'Ela sonha em abrir uma banca em cada aldeia. Já escolheu o nome de todas. São todas "Banca da Fivela".',
    ],
    marco3: { item: ['mel', 3] },
    marco5: ['runaVento3', 1],
    obrigado: 'Isso vale mais do que eu cobraria por ele! Obrigada, viu?',
  }),
  ferreiro: m({
    id: 'ferreiro',
    amados: ['carnePimenta', 'pedraFerro'],
    gosta: ['carneTostada', 'escama', 'ensopado'],
    naoGosta: ['fibra'],
    diaFavorito: 2,
    historias: [
      'O Malho aprendeu a forjar com o avô, que batia ferro cantando. O Malho não canta. Ele assobia, e mal.',
      'A bigorna dele veio da Ruína do Norte, carregada nas costas por três dias. Ele diz que ela "ainda está quente do caminho".',
      'Ele tem medo de altura. Não conte para ninguém. Ele sobe no telhado da forja toda semana, só para enfrentar o medo.',
    ],
    marco3: { receita: 'pocaoCasca', item: ['pedraFerro', 6] },
    marco5: ['runaForca3', 1],
    obrigado: 'Opa! Isso sim é presente de ferreiro.',
  }),
  trigal: m({
    id: 'trigal',
    amados: ['tortaMel', 'frutaDoce'],
    gosta: ['mel', 'fibra', 'espetoFruta'],
    naoGosta: ['escama'],
    diaFavorito: 3,
    historias: [
      'A Mestra Trigal conhece cada pé de trigo pelo tamanho. Ela fala com eles de manhã. Jura que eles respondem.',
      'Quando o Guardião do Vale ficou cinzento, ela foi sozinha ao bosque com uma lanterna. Voltou sem a lanterna e sem coragem de contar.',
      'A avó dela enterrou uma semente em cada casa do Vale. A da sua visita, ela disse, vai brotar quando você voltar de longe.',
    ],
    marco3: { item: ['frutaDoce', 8] },
    marco5: ['runaCasca3', 1],
    obrigado: 'Ah, que doçura! Você tem mão boa, sabia?',
  }),
  nevasco: m({
    id: 'nevasco',
    amados: ['ensopado', 'cristalGelo'],
    gosta: ['chaQuente', 'peixeBrasa', 'couro'],
    naoGosta: ['sucoGelado'],
    diaFavorito: 4,
    historias: [
      'Hm. O Nevasco fala pouco porque perdeu a voz numa nevasca, quando era pequeno. Ela voltou. O hábito ficou.',
      'Ele e o Bruma brigaram há anos por um peixe. Ninguém lembra de quem era o peixe. Os dois lembram da briga.',
      'Toda aurora, ele sobe na torre da vila e conta as casas com luz acesa. Se falta uma, ele vai bater na porta.',
    ],
    marco3: { item: ['chaQuente', 4] },
    marco5: ['runaBrasa3', 1],
    obrigado: 'Hm. …Obrigado. De verdade.',
  }),
  zaira: m({
    id: 'zaira',
    amados: ['sucoGelado', 'saladaGelada'],
    gosta: ['ambar', 'areiaVitrea', 'cantil'],
    naoGosta: ['chaQuente'],
    diaFavorito: 5,
    historias: [
      'A Zaira chegou ao Oásis numa caravana que não voltou. Ficou, cavou o primeiro poço e nunca mais saiu.',
      'Ela acende uma lanterna para cada caravana que partiu. São quarenta e duas. Ela sabe o nome de todas.',
      'Ela quer ver o mar antes de ficar velha. Diz que é a única água que ela ainda não conhece.',
    ],
    marco3: { receita: 'pocaoOrvalho', item: ['sucoGelado', 4] },
    marco5: ['runaMare3', 1],
    obrigado: 'Fresquinho! Você sabe chegar no coração do deserto.',
  }),
  moleiro: m({
    id: 'moleiro',
    amados: ['ensopado', 'raizAssada'],
    gosta: ['fibra', 'carneTostada'],
    naoGosta: ['cristalGelo'],
    diaFavorito: 6,
    historias: [
      'O Grão conta os sacos de farinha em voz alta para dormir. Já chegou a mil e quatro numa noite ruim.',
      'O moinho velho foi do pai dele. Quando rachou, o Grão dormiu lá dentro uma semana, para ele não se sentir sozinho.',
      'Ele está escrevendo um livro de receitas só com farinha. Tem trezentas páginas. Metade é pão.',
    ],
    marco3: { item: ['raizAssada', 5] },
    marco5: ['runaForca2', 2],
    obrigado: 'Isso enche o bucho e o coração. Valeu!',
  }),
  colmeia: m({
    id: 'colmeia',
    amados: ['frutaDoce', 'tortaMel'],
    gosta: ['erva', 'fibra'],
    naoGosta: ['carnePimenta'],
    diaFavorito: 0,
    historias: [
      'A Tita dá nome a cada rainha. A atual se chama Zum, e é a mais teimosa de todas.',
      'Ela foi picada tantas vezes que as abelhas a reconhecem pelo cheiro e pousam no chapéu dela para descansar.',
      'A Tita acha que as abelhas sabem onde fica o Coração de Verdelume. Elas voam para o sul toda primavera e voltam quietas.',
    ],
    marco3: { receita: 'tortaMel', item: ['mel', 3] },
    marco5: ['runaVento2', 2],
    obrigado: 'Zzz… quer dizer, obrigada! As abelhas também agradecem.',
  }),
  bruma: m({
    id: 'bruma',
    amados: ['peixe', 'peixeBrasa'],
    gosta: ['chaQuente', 'cristalGelo'],
    naoGosta: ['areiaVitrea'],
    diaFavorito: 1,
    historias: [
      'O Bruma pesca no gelo desde os seis anos. Diz que o segredo é ficar tão quieto que o peixe esquece de você.',
      'O peixe da briga com o Nevasco era dele. Ele tem certeza. Bom, quase certeza.',
      'Ele nunca pescou o peixe-lua, que só aparece na aurora. Ele não quer pescar. Só quer ver de perto, uma vez.',
    ],
    marco3: { receita: 'peixeBrasa', item: ['peixe', 4] },
    marco5: ['runaMare2', 2],
    obrigado: 'Shh… obrigado. Silêncio, que o peixe escuta.',
  }),
  tecela: m({
    id: 'tecela',
    amados: ['couro', 'tonicoMente'],
    gosta: ['chaQuente', 'mel', 'fibra'],
    naoGosta: ['escama'],
    diaFavorito: 2,
    historias: [
      'A Vovó Lã tricota um gorro para cada bebê da Geada. Já são noventa e sete gorros, e ela lembra de todos.',
      'Ela foi a maior corredora da vila na juventude. Ganhou do Nevasco três vezes. Ele diz que foram duas.',
      'O gorro que ela usa foi o primeiro que fez, com oito anos. Está torto, e ela não troca por nada.',
    ],
    marco3: { receita: 'tonicoMente', item: ['chaQuente', 3] },
    marco5: ['runaCasca2', 2],
    obrigado: 'Ai, que coisa boa, querido. Vem cá, deixa eu ajeitar sua gola.',
  }),
  duna: m({
    id: 'duna',
    amados: ['areiaVitrea', 'cantil'],
    gosta: ['sucoGelado', 'couro', 'pocaoOrvalho'],
    naoGosta: ['cristalGelo'],
    diaFavorito: 3,
    historias: [
      'O Duna lê o deserto como quem lê um livro: cada marca na areia é uma palavra, cada duna, uma página.',
      'Ele se perdeu uma vez, de propósito, só para ver se sabia voltar. Voltou em quatro dias, com um lagarto de estimação.',
      'O lagarto se chama Mapa. Ele dorme na mochila e acorda sempre virado para o Oásis.',
    ],
    marco3: { receita: 'pocaoPluma', item: ['cantil', 4] },
    marco5: ['runaVento3', 1],
    obrigado: 'A areia me disse que você vinha com presente. Ela acertou.',
  }),
  ferrolho: m({
    id: 'ferrolho',
    amados: ['pedraFerro', 'carnePimenta'],
    gosta: ['ambar', 'areiaVitrea', 'raizAssada'],
    naoGosta: ['mel'],
    diaFavorito: 4,
    historias: [
      'O Ferrolho mede tudo duas vezes. As paredes, as janelas, o prato do almoço. Diz que é hábito de pedreiro.',
      'A primeira parede que ele levantou caiu na primeira chuva. Ele guarda um tijolo dela em cima da cama.',
      'Ele quer construir uma torre no Oásis alta o bastante para ver a Geada. Já mediu. Faltam trezentos metros.',
    ],
    marco3: { item: ['pedraFerro', 8] },
    marco5: ['runaCasca3', 1],
    obrigado: 'Medi e conferi: é presente de primeira!',
  }),
};

export const MORADOR_IDS = Object.keys(MORADORES) as NpcId[];

// ---------- Pedidos pessoais (um por morador, com 2 corações) ----------

const q = (d: QuestDef): QuestDef => d;
const pedido = (npc: NpcId, d: Omit<QuestDef, 'kind' | 'giver' | 'minAfinidade'> & { xp: number; brilhos: number }): QuestDef => {
  const { xp, brilhos, ...rest } = d;
  return q({ ...rest, kind: 'lateral', giver: npc, minAfinidade: CORACOES_PEDIDO, rewards: { ...rest.rewards, xp, brilhos, afinidade: { ...rest.rewards.afinidade, [npc]: GANHO.pedido } } });
};

export const QUESTS_PESSOAIS: QuestDef[] = [
  pedido('guia', {
    id: 'p_tomo',
    title: 'O caderno do Tomo',
    summary: 'Ache o velho acampamento do Tomo, ao sul da clareira.',
    intro: 'Quando eu era novo, acampei uma noite ao sul daqui, antes de fugir. Deixei um caderno lá. Bobagem de velho… mas você vai ver?',
    done: 'Está tudo molhado, mas dá para ler. "Hoje eu fugi." Pois é. Obrigado por trazer isso de volta.',
    objective: { type: 'explorar', x: -30, z: -62, radius: 8, label: 'Velho acampamento' },
    rewards: { xp: 0, brilhos: 0, items: [['chaQuente', 2]] },
    requires: ['c1_passos'],
    xp: 140,
    brilhos: 80,
  }),
  pedido('mercador', {
    id: 'p_fivela',
    title: 'A balança misteriosa',
    summary: 'Vigie a banca da Fivela à noite (das 22h às 2h).',
    intro: 'Toda manhã a minha balança amanhece fora do lugar. Alguém mexe nela de noite. Fica de olho para mim?',
    done: 'O Pipo?! Treinando malabarismo com os meus pesos para me fazer uma surpresa? Ai, esse menino.',
    objective: { type: 'vigiar', x: -7, z: -6, radius: 6, label: 'Banca da Fivela', de: 22, ate: 2 },
    rewards: { xp: 0, brilhos: 0, items: [['mel', 2]] },
    requires: ['c1_passos'],
    xp: 130,
    brilhos: 90,
  }),
  pedido('ferreiro', {
    id: 'p_malho',
    title: 'O martelo do avô',
    summary: 'Forje uma peça épica ou lendária.',
    intro: 'Meu avô dizia que o ferreiro só é ferreiro quando forja algo melhor que ele mesmo. Me mostra uma peça épica feita por você.',
    done: 'Olha isso. O avô ia assobiar. Eu vou assobiar por ele. …Pronto, assobiei mal.',
    objective: { type: 'forjar', count: 1, minRarity: 'epico' },
    rewards: { xp: 0, brilhos: 0, items: [['ambar', 3]] },
    requires: ['c1_forja'],
    xp: 220,
    brilhos: 120,
  }),
  pedido('trigal', {
    id: 'p_trigal',
    title: 'Sementes que andam',
    summary: 'Ajude 2 selvagens que precisam de ajuda.',
    intro: 'A minha avó dizia que os selvagens carregam sementes no pelo. Quem ajuda um selvagem planta sem saber. Ajude dois?',
    done: 'Está vendo aquele broto novo na beira da estrada? Foi você.',
    objective: { type: 'ajudar', count: 2 },
    rewards: { xp: 0, brilhos: 0, items: [['frutaDoce', 6]] },
    requires: ['c1_vale'],
    xp: 160,
    brilhos: 90,
  }),
  pedido('nevasco', {
    id: 'p_nevasco',
    title: 'Palavras difíceis',
    summary: 'Leve um recado do Nevasco ao Bruma.',
    intro: 'Hm. Diga ao Bruma que… que o peixe era dele. Pronto. Falei. Vai logo, antes que eu mude de ideia.',
    done: 'Ele riu? Hm. Riu bom ou riu ruim? …Bom. Hm. Bom.',
    objective: { type: 'falar', npc: 'bruma' },
    rewards: { xp: 0, brilhos: 0, afinidade: { bruma: 6 } },
    requires: ['c2_geada'],
    xp: 160,
    brilhos: 90,
  }),
  pedido('zaira', {
    id: 'p_zaira',
    title: 'A última lanterna',
    summary: 'Acenda uma lanterna na duna alta, à noite (das 21h às 3h).',
    intro: 'Falta uma lanterna: a da caravana em que eu cheguei. Ela tem de ser acesa na duna alta, de noite. Eu nunca tive coragem.',
    done: 'Dá para ver daqui. Quarenta e três. Obrigada, pequeno.',
    objective: { type: 'vigiar', x: 40, z: 108, radius: 8, label: 'Duna alta', de: 21, ate: 3 },
    rewards: { xp: 0, brilhos: 0, items: [['sucoGelado', 3]] },
    requires: ['c2_oasis'],
    xp: 180,
    brilhos: 100,
  }),
  pedido('moleiro', {
    id: 'p_grao',
    title: 'Comida de moinho',
    summary: 'Cozinhe um Ensopado quente para o pessoal do moinho.',
    intro: 'Farinha eu tenho. O que falta é alguém que cozinhe algo que não seja pão. Um ensopado? Por favor?',
    done: 'Sopa! Sopa de verdade! Vou botar no livro, na página trezentos e um.',
    objective: { type: 'cozinhar', receita: 'ensopado', count: 1 },
    rewards: { xp: 0, brilhos: 0, items: [['raizAssada', 4]] },
    requires: ['c1_vale'],
    xp: 150,
    brilhos: 80,
  }),
  pedido('colmeia', {
    id: 'p_tita',
    title: 'A rainha fujona',
    summary: 'Leve a rainha Zum de volta para a colmeia do Vale.',
    intro: 'A Zum fugiu de novo! Está num tronco a oeste do Vale, emburrada. Ela segue quem for gentil. Traz ela de volta?',
    done: 'Zum, sua teimosa! Obrigada, querido. Ela gostou de você, dá para ver pelo zumbido.',
    objective: { type: 'escoltar', who: 'Rainha Zum', fromX: -104, fromZ: 44, to: 'vale' },
    rewards: { xp: 0, brilhos: 0, items: [['mel', 3]] },
    requires: ['c1_vale'],
    xp: 160,
    brilhos: 90,
  }),
  pedido('bruma', {
    id: 'p_bruma',
    title: 'Pescador paciente',
    summary: 'Ganhe prata ou ouro no campo de Mente.',
    intro: 'Quer aprender a pescar o peixe-lua comigo? Primeiro, paciência. Vá treinar a mente e volte com uma prata.',
    done: 'Agora sim você sabe ficar quieto. Na próxima aurora, a gente vai junto.',
    objective: { type: 'treinar', ground: 'mente', medal: 2 },
    rewards: { xp: 0, brilhos: 0, items: [['peixe', 3]] },
    requires: ['c2_geada'],
    xp: 170,
    brilhos: 90,
  }),
  pedido('tecela', {
    id: 'p_la',
    title: 'Um gorro para quem?',
    summary: 'Traga o seu companheiro selvagem para a Vovó Lã medir.',
    intro: 'Querido, eu já fiz gorro para todo mundo da vila. Agora quero fazer um para um selvagem! Traz o seu amigo aqui?',
    done: 'Cabeça pequena, orelha grande… pronto, anotado. O gorro fica pronto antes do inverno.',
    objective: { type: 'companheiro' },
    rewards: { xp: 0, brilhos: 0, items: [['couro', 4]] },
    requires: ['c2_geada'],
    xp: 180,
    brilhos: 90,
  }),
  pedido('duna', {
    id: 'p_duna',
    title: 'Mapa de estrelas',
    summary: 'Acenda o totem das Dunas do Leste.',
    intro: 'O Mapa, meu lagarto, anda virado para o leste. Tem um totem velho lá, nas dunas. Acenda, que eu quero ver se ele muda de lado.',
    done: 'Ele virou! Agora aponta para lá e para cá. O Mapa tem dois lares agora.',
    objective: { type: 'totem', totem: 'dunasLeste' },
    rewards: { xp: 0, brilhos: 0, items: [['areiaVitrea', 5]] },
    requires: ['c2_oasis'],
    xp: 200,
    brilhos: 110,
  }),
  pedido('ferrolho', {
    id: 'p_ferrolho',
    title: 'Pedra de outro lugar',
    summary: 'Vença a Fenda 3 ou mais alta.',
    intro: 'Para a minha torre, preciso de uma pedra que não seja deste mundo. Dizem que as Fendas estão cheias delas. Vença uma das fundas.',
    done: 'Medi duas vezes: é pedra de outro lugar mesmo. Primeiro tijolo da torre!',
    objective: { type: 'fenda', tier: 3 },
    rewards: { xp: 0, brilhos: 0, items: [['pedraFerro', 6]] },
    requires: ['c2_oasis'],
    xp: 220,
    brilhos: 120,
  }),
];
