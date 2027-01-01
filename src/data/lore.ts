import type { BossId } from './bosses';
import type { VillageId, TotemId } from './places';
import type { ReceitaId } from './receitas';
import type { WildSpeciesId } from './wild';

/**
 * Diário de lore (fase 37): páginas que se abrem no bestiário, nas ruínas, nas masmorras, nas aldeias e na
 * campanha. Texto original. As masmorras são do agente MAPA: ele chama desbloquearLore com o id da página.
 */
export type CapituloLore = 'criaturas' | 'guardioes' | 'ruinas' | 'masmorras' | 'aldeias' | 'circulo';
export const CAPITULOS: Record<CapituloLore, string> = {
  criaturas: 'Criaturas',
  guardioes: 'Guardiões',
  ruinas: 'Ruínas',
  masmorras: 'Masmorras',
  aldeias: 'Aldeias',
  circulo: 'O Círculo',
};

export type FonteLore =
  | { tipo: 'criatura'; especie: WildSpeciesId; derrotados: number }
  | { tipo: 'chefe'; boss: BossId }
  | { tipo: 'totem'; totem: TotemId }
  | { tipo: 'aldeia'; village: VillageId }
  | { tipo: 'missao'; quest: string }
  /** Aberta pelo jogo (masmorras): desbloquearLore(s, id). */
  | { tipo: 'evento' };

export interface LoreDef {
  id: string;
  capitulo: CapituloLore;
  titulo: string;
  texto: string;
  /** Onde achar, mostrado enquanto a página está fechada. */
  pista: string;
  fonte: FonteLore;
  /** Uma receita aprendida ao ler. */
  receita?: ReceitaId;
}

const p = (d: LoreDef): LoreDef => d;

export const LORE: readonly LoreDef[] = [
  // ---------- Criaturas ----------
  p({
    id: 'criatura:rasteiro',
    capitulo: 'criaturas',
    titulo: 'Rasteiros',
    texto:
      'Rasteiros fuçam a terra atrás de cogumelo-lume. Quando comem muito, os olhos deles brilham no escuro por uma noite inteira. Alguém, um dia, resolveu fazer poção com isso.',
    pista: 'Derrote 5 Rasteiros.',
    fonte: { tipo: 'criatura', especie: 'rasteiro', derrotados: 5 },
    receita: 'pocaoCoruja',
  }),
  p({
    id: 'criatura:geadinho',
    capitulo: 'criaturas',
    titulo: 'Geadinhos',
    texto:
      'Geadinhos seguram o fôlego por meia hora debaixo do gelo. O segredo está na escama, que guarda ar em bolhinhas. Os pescadores da Geada copiaram a ideia num caldeirão.',
    pista: 'Derrote 5 Geadinhos.',
    fonte: { tipo: 'criatura', especie: 'geadinho', derrotados: 5 },
    receita: 'pocaoFolego',
  }),
  p({
    id: 'criatura:escaldante',
    capitulo: 'criaturas',
    titulo: 'Escaldantes',
    texto: 'Escaldantes nascem dentro de pedras quentes da cratera. Saem brigando porque passaram meses presos. Com o tempo, acalmam. Um pouco.',
    pista: 'Derrote 5 Escaldantes.',
    fonte: { tipo: 'criatura', especie: 'escaldante', derrotados: 5 },
  }),
  // ---------- Guardiões ----------
  p({
    id: 'chefe:guardiaoVale',
    capitulo: 'guardioes',
    titulo: 'O Guardião do Vale',
    texto: 'Era uma árvore que aprendeu a andar para proteger as outras. Quando o cinza chegou, ela esqueceu quem era árvore e quem era inimigo.',
    pista: 'Vença o Guardião do Vale.',
    fonte: { tipo: 'chefe', boss: 'guardiaoVale' },
  }),
  p({
    id: 'chefe:guardiaoGelo',
    capitulo: 'guardioes',
    titulo: 'O Guardião do Gelo',
    texto: 'Dormia no fundo do lago e sonhava a aurora. O Vazio trocou os sonhos dele por frio, e o lago congelou de baixo para cima.',
    pista: 'Vença o Guardião do Gelo.',
    fonte: { tipo: 'chefe', boss: 'guardiaoGelo' },
  }),
  p({
    id: 'chefe:guardiaoBrasa',
    capitulo: 'guardioes',
    titulo: 'O Guardião de Brasa',
    texto: 'Cuidava para que a cratera nunca apagasse nem transbordasse. Sem equilíbrio, fez as duas coisas ao mesmo tempo.',
    pista: 'Vença o Guardião de Brasa.',
    fonte: { tipo: 'chefe', boss: 'guardiaoBrasa' },
  }),
  p({
    id: 'chefe:vazio',
    capitulo: 'guardioes',
    titulo: 'O Vazio',
    texto: 'Não era um guardião. Era o buraco que sobrou quando o Círculo rachou: uma fome sem boca que engolia o que os elementos tinham de brilho.',
    pista: 'Vença o Vazio.',
    fonte: { tipo: 'chefe', boss: 'vazio' },
  }),
  // ---------- Ruínas ----------
  p({
    id: 'ruina:ruinaNorte',
    capitulo: 'ruinas',
    titulo: 'A Ruína do Norte',
    texto: 'Foi uma forja de pedra, a maior de Verdelume. A bigorna do Malho saiu daqui. As paredes ainda guardam marcas de martelo do tamanho de uma mão aberta.',
    pista: 'Acenda o totem da Ruína do Norte.',
    fonte: { tipo: 'totem', totem: 'ruinaNorte' },
  }),
  p({
    id: 'ruina:ruinaOeste',
    capitulo: 'ruinas',
    titulo: 'A Ruína do Oeste',
    texto: 'Um observatório sem telhado. As pedras do chão formam um anel partido em sete pedaços. Alguém desenhou, com muito cuidado, onde cada pedaço foi parar.',
    pista: 'Acenda o totem da Ruína do Oeste.',
    fonte: { tipo: 'totem', totem: 'ruinaOeste' },
  }),
  p({
    id: 'ruina:ruinaSul',
    capitulo: 'ruinas',
    titulo: 'A Ruína do Sul',
    texto: 'Escadas que descem mais do que deviam. No fundo, a terra é morna e bate devagar, como se alguém muito grande estivesse dormindo lá embaixo.',
    pista: 'Acenda o totem da Ruína do Sul.',
    fonte: { tipo: 'totem', totem: 'ruinaSul' },
  }),
  p({
    id: 'ruina:cumeNorte',
    capitulo: 'ruinas',
    titulo: 'O Cume Gélido',
    texto: 'No alto do cume há um banco de pedra virado para o sul. Dá para ver o mundo inteiro dali, e alguém sentou ali muitas vezes.',
    pista: 'Acenda o totem do Cume Gélido.',
    fonte: { tipo: 'totem', totem: 'cumeNorte' },
  }),
  p({
    id: 'ruina:dunasLeste',
    capitulo: 'ruinas',
    titulo: 'As Dunas do Leste',
    texto: 'Um totem meio enterrado, com marcas de lanterna. As caravanas antigas paravam aqui para contar quem tinha chegado e quem não.',
    pista: 'Acenda o totem das Dunas do Leste.',
    fonte: { tipo: 'totem', totem: 'dunasLeste' },
  }),
  p({
    id: 'ruina:margemOeste',
    capitulo: 'ruinas',
    titulo: 'A Margem Oeste',
    texto: 'Onde o mundo acaba em água. Na pedra do totem, alguém riscou um barquinho e a palavra "volto". O traço é igual ao da letra do Tomo.',
    pista: 'Acenda o totem da Margem Oeste.',
    fonte: { tipo: 'totem', totem: 'margemOeste' },
  }),
  // ---------- Aldeias ----------
  p({
    id: 'aldeia:vale',
    capitulo: 'aldeias',
    titulo: 'Aldeia do Vale',
    texto: 'O Vale foi fundado por uma família que plantou uma semente em cada casa. A regra até hoje: quem chega, planta; quem parte, rega antes.',
    pista: 'Visite a Aldeia do Vale.',
    fonte: { tipo: 'aldeia', village: 'vale' },
  }),
  p({
    id: 'aldeia:geada',
    capitulo: 'aldeias',
    titulo: 'Vila Geada',
    texto: 'Na Geada, ninguém tranca a porta no inverno. Se alguém bate, entra. Se ninguém bate, alguém vai ver por quê.',
    pista: 'Visite a Vila Geada.',
    fonte: { tipo: 'aldeia', village: 'geada' },
  }),
  p({
    id: 'aldeia:oasis',
    capitulo: 'aldeias',
    titulo: 'Oásis Rubro',
    texto: 'O Oásis começou com um poço cavado por uma pessoa só. A primeira lanterna foi pendurada no balde, para avisar que ali tinha água.',
    pista: 'Visite o Oásis Rubro.',
    fonte: { tipo: 'aldeia', village: 'oasis' },
  }),
  // ---------- Masmorras (o agente MAPA abre) ----------
  p({
    id: 'masmorra:porta',
    capitulo: 'masmorras',
    titulo: 'A porta de pedra',
    texto: 'Desenhos de martelos e de pedras encaixadas. A porta abre para quem pisa nas placas na ordem em que o Círculo foi montado.',
    pista: 'Entre na primeira masmorra.',
    fonte: { tipo: 'evento' },
  }),
  p({
    id: 'masmorra:eco',
    capitulo: 'masmorras',
    titulo: 'A caverna do eco',
    texto: 'Aqui o eco responde antes da voz. Os antigos guardavam nesta caverna as perguntas que não tinham coragem de fazer em voz alta.',
    pista: 'Chegue ao fundo da caverna do eco.',
    fonte: { tipo: 'evento' },
  }),
  p({
    id: 'masmorra:raiz',
    capitulo: 'masmorras',
    titulo: 'O salão das raízes',
    texto: 'Raízes do tamanho de pontes seguram o teto. Cada uma vem de uma árvore do Vale. As árvores sabem disso e crescem devagar, para não derrubar nada.',
    pista: 'Ache o salão das raízes numa masmorra.',
    fonte: { tipo: 'evento' },
  }),
  p({
    id: 'masmorra:cristal',
    capitulo: 'masmorras',
    titulo: 'O poço de cristal',
    texto: 'Um poço de cristal de gelo que nunca derrete, nem no pântano. No fundo, refletida, a aurora aparece de dia.',
    pista: 'Ache o poço de cristal numa masmorra.',
    fonte: { tipo: 'evento' },
  }),
  // ---------- O Círculo (campanha dos atos 4 e 5) ----------
  p({
    id: 'circulo:eco',
    capitulo: 'circulo',
    titulo: 'O que sobrou',
    texto: 'Quando a Fenda fechou, um pedaço do Vazio ficou do lado de cá. Pequeno, com frio, com fome. Ninguém ensinou para ele que existe outro jeito de viver.',
    pista: 'Campanha: Ato 4.',
    fonte: { tipo: 'missao', quest: 'c4_silencio' },
  }),
  p({
    id: 'circulo:anel',
    capitulo: 'circulo',
    titulo: 'O Círculo',
    texto: 'Sete pedras em anel, uma para cada elemento e uma para o meio. Enquanto o anel estava inteiro, nenhum elemento podia comer o outro.',
    pista: 'Campanha: Ato 4.',
    fonte: { tipo: 'missao', quest: 'c4_circulo' },
  }),
  p({
    id: 'circulo:fome',
    capitulo: 'circulo',
    titulo: 'Fome não é maldade',
    texto: 'O Eco não odeia ninguém. Ele come brilho porque nunca teve o próprio. O Tomo diz que isso é fome, não maldade. E que fome tem jeito.',
    pista: 'Campanha: Ato 4.',
    fonte: { tipo: 'missao', quest: 'c4_eco' },
  }),
  p({
    id: 'circulo:coracao',
    capitulo: 'circulo',
    titulo: 'O Coração de Verdelume',
    texto: 'O mundo tem um coração, e ele fica debaixo da Ruína do Sul. Ele bate mais forte quando alguém de bom coração se aproxima. Ou pelo menos é o que dizem as abelhas.',
    pista: 'Campanha: Ato 5.',
    fonte: { tipo: 'missao', quest: 'c5_chamado' },
  }),
  p({
    id: 'circulo:escolha',
    capitulo: 'circulo',
    titulo: 'A escolha',
    texto: 'Um recém-nascido chegou ao Coração e escolheu o que Verdelume ia ser. Esta página é sobre você. O resto, o mundo vai lembrar.',
    pista: 'Campanha: o final.',
    fonte: { tipo: 'missao', quest: 'c5_coracao' },
  }),
];

export const LORE_MAP = new Map(LORE.map((d) => [d.id, d]));
export const isLoreId = (v: unknown): v is string => typeof v === 'string' && LORE_MAP.has(v);
