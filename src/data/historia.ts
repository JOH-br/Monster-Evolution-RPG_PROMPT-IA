import type { NpcId } from './npcs';
import type { VillageId } from './places';
import type { QuestDef } from './quests';

/**
 * Atos 4 e 5 da campanha (fase 37): os Ecos do Vazio, o Círculo antigo e quatro finais.
 * História original. O final sai de duas contagens (fragmentos entregues e vezes que o Eco foi poupado)
 * e de uma escolha final, que só aparece quando as contagens a sustentam (systems/historia.ts).
 */

export type FinalId = 'circulo' | 'eco' | 'liberdade' | 'vigilia';
export const FINAL_IDS: readonly FinalId[] = ['circulo', 'eco', 'liberdade', 'vigilia'];
export const isFinalId = (v: unknown): v is FinalId => typeof v === 'string' && (FINAL_IDS as readonly string[]).includes(v);

export interface FinalDef {
  id: FinalId;
  nome: string;
  /** Uma frase para a tela de créditos e o diário. */
  resumo: string;
  cena: string;
}

export const FINAIS: Record<FinalId, FinalDef> = {
  circulo: { id: 'circulo', nome: 'O Círculo restaurado', resumo: 'As pedras voltaram ao anel, e os elementos dormem tranquilos.', cena: 'final_circulo' },
  eco: { id: 'eco', nome: 'O Eco acolhido', resumo: 'A sombra que sobrou do Vazio ganhou um nome e um canto na clareira.', cena: 'final_eco' },
  liberdade: { id: 'liberdade', nome: 'O Círculo partido', resumo: 'Sem anel, cada aldeia aprendeu a cuidar do próprio equilíbrio.', cena: 'final_liberdade' },
  vigilia: {
    id: 'vigilia',
    nome: 'A vigília do Tomo',
    resumo: 'O velho guia virou pedra e selo. A clareira ganhou uma estátua que sorri.',
    cena: 'final_vigilia',
  },
};

/** As missões de fragmento: opção 0 = o fragmento fica na aldeia; opção 1 = vai para o Círculo. */
export const QUESTS_FRAGMENTO: Record<VillageId, string> = { vale: 'c4_vale', geada: 'c4_geada', oasis: 'c4_oasis' };
/** As missões do Eco: opção 0 = poupar; opção 1 = dissipar. */
export const QUESTS_ECO: readonly string[] = ['c4_eco', 'c5_eco2'];
export const QUEST_FINAL = 'c5_coracao';

// ---------- Cenas de câmera ----------

/** Quem fala numa cena: um morador, o Eco ou o narrador (texto sem balão). */
export type Falante = NpcId | 'eco' | 'narrador';
export type EfeitoCena = 'tremor' | 'clarao' | 'escurecer' | 'aurora';

/**
 * Uma tomada: a câmera vai de onde estava até `cam`, olhando para `alvo`, em `dur` segundos.
 * As alturas (o y) são medidas a partir do chão no ponto; o jogo soma a altura do terreno.
 */
export interface Tomada {
  cam: [number, number, number];
  alvo: [number, number, number];
  dur: number;
  fala?: { quem: Falante; texto: string };
  efeito?: EfeitoCena;
}

export interface CenaDef {
  id: string;
  nome: string;
  tomadas: Tomada[];
}

const cena = (id: string, nome: string, tomadas: Tomada[]): CenaDef => ({ id, nome, tomadas });
/** Ponto de vista em volta de um lugar: ângulo em graus, distância e altura. */
const volta = (x: number, z: number, graus: number, dist: number, alt: number): [number, number, number] => {
  const a = (graus * Math.PI) / 180;
  return [Math.round((x + Math.sin(a) * dist) * 10) / 10, alt, Math.round((z + Math.cos(a) * dist) * 10) / 10];
};

const FENDA = { x: 146, z: -140 };
const RUINA_OESTE = { x: -160, z: 50 };
const LAGO = { x: 60, z: -175 };
const CAMPINA = { x: -38, z: 34 };
const RUINA_SUL = { x: 288, z: 336 };
const CORACAO = { x: 296, z: 348 };
const CLAREIRA = { x: 5, z: -10 };

export const CENAS: Record<string, CenaDef> = {
  eco_foge: cena('eco_foge', 'O Eco foge', [
    {
      cam: volta(FENDA.x, FENDA.z, 200, 22, 9),
      alvo: [FENDA.x, 1, FENDA.z],
      dur: 3,
      fala: { quem: 'narrador', texto: 'Onde a Fenda fechou, a grama ainda não cresce.' },
    },
    { cam: volta(FENDA.x, FENDA.z, 240, 9, 2.5), alvo: [FENDA.x + 2, 0.6, FENDA.z + 1], dur: 3, fala: { quem: 'eco', texto: '…' }, efeito: 'escurecer' },
    {
      cam: volta(FENDA.x, FENDA.z, 300, 14, 4),
      alvo: [FENDA.x + 9, 0.6, FENDA.z + 6],
      dur: 2.5,
      fala: { quem: 'narrador', texto: 'Uma sombra do tamanho de um gato corre para o mato.' },
    },
  ]),
  pedras_acendem: cena('pedras_acendem', 'As pedras acendem', [
    {
      cam: volta(RUINA_OESTE.x, RUINA_OESTE.z, 90, 16, 6),
      alvo: [RUINA_OESTE.x, 1.5, RUINA_OESTE.z],
      dur: 3,
      fala: { quem: 'narrador', texto: 'As marcas nas pedras formam um anel quebrado em sete.' },
    },
    {
      cam: volta(RUINA_OESTE.x, RUINA_OESTE.z, 140, 6, 2),
      alvo: [RUINA_OESTE.x, 1.2, RUINA_OESTE.z],
      dur: 3,
      efeito: 'clarao',
      fala: { quem: 'guia', texto: 'O Círculo… eu era mais novo que você quando ele rachou.' },
    },
  ]),
  aurora_lago: cena('aurora_lago', 'A aurora no lago', [
    {
      cam: volta(LAGO.x, LAGO.z, 20, 24, 3),
      alvo: [LAGO.x, 14, LAGO.z - 30],
      dur: 4,
      efeito: 'aurora',
      fala: { quem: 'nevasco', texto: 'Hm. Meu pai dizia que a aurora é o gelo sonhando.' },
    },
    {
      cam: volta(LAGO.x, LAGO.z, 60, 8, 2),
      alvo: [LAGO.x, 1, LAGO.z],
      dur: 3,
      fala: { quem: 'nevasco', texto: 'A pedra está no fundo do lago. Sempre esteve.' },
    },
  ]),
  eco_campina: cena('eco_campina', 'O Eco na campina', [
    {
      cam: volta(CAMPINA.x, CAMPINA.z, 180, 14, 5),
      alvo: [CAMPINA.x, 0.8, CAMPINA.z],
      dur: 3,
      efeito: 'escurecer',
      fala: { quem: 'narrador', texto: 'O Eco come o brilho das flores, uma por uma.' },
    },
    { cam: volta(CAMPINA.x, CAMPINA.z, 220, 5, 1.2), alvo: [CAMPINA.x, 0.6, CAMPINA.z], dur: 3, fala: { quem: 'eco', texto: 'fome… frio… sozinho…' } },
  ]),
  chamado: cena('chamado', 'O chamado', [
    {
      cam: volta(RUINA_SUL.x, RUINA_SUL.z, 0, 30, 14),
      alvo: [RUINA_SUL.x, 2, RUINA_SUL.z],
      dur: 4,
      fala: { quem: 'narrador', texto: 'Debaixo da Ruína do Sul, algo bate. Devagar, como um coração.' },
    },
    { cam: volta(CORACAO.x, CORACAO.z, 45, 10, 3), alvo: [CORACAO.x, 1, CORACAO.z], dur: 3, efeito: 'tremor' },
  ]),
  sombra_inteira: cena('sombra_inteira', 'A sombra inteira', [
    {
      cam: volta(FENDA.x, FENDA.z, 180, 26, 12),
      alvo: [FENDA.x, 4, FENDA.z],
      dur: 3,
      efeito: 'tremor',
      fala: { quem: 'narrador', texto: 'Os Ecos se juntam. O Vazio tem forma outra vez.' },
    },
    {
      cam: volta(FENDA.x, FENDA.z, 200, 12, 3),
      alvo: [FENDA.x, 3, FENDA.z],
      dur: 3,
      fala: { quem: 'guia', texto: 'Não é raiva, pequeno. É fome. Lembre disso.' },
    },
  ]),
  final_circulo: cena('final_circulo', 'O Círculo restaurado', [
    {
      cam: volta(CORACAO.x, CORACAO.z, 0, 18, 8),
      alvo: [CORACAO.x, 1, CORACAO.z],
      dur: 4,
      efeito: 'clarao',
      fala: { quem: 'narrador', texto: 'As pedras sobem do chão e se encaixam. O anel se fecha.' },
    },
    {
      cam: volta(CORACAO.x, CORACAO.z, 90, 7, 2),
      alvo: [CORACAO.x, 1.5, CORACAO.z],
      dur: 4,
      fala: { quem: 'guia', texto: 'Eu fugi uma vez. Agora fico. Obrigado por me trazer de volta.' },
    },
  ]),
  final_eco: cena('final_eco', 'O Eco acolhido', [
    { cam: volta(CORACAO.x, CORACAO.z, 180, 8, 2), alvo: [CORACAO.x, 0.6, CORACAO.z], dur: 4, fala: { quem: 'eco', texto: 'não… sozinho?' } },
    {
      cam: volta(CLAREIRA.x, CLAREIRA.z, 45, 12, 4),
      alvo: [CLAREIRA.x, 0.6, CLAREIRA.z],
      dur: 4,
      fala: { quem: 'narrador', texto: 'Na clareira, uma sombrinha dorme perto da fogueira. Ninguém tem medo dela.' },
    },
  ]),
  final_liberdade: cena('final_liberdade', 'O Círculo partido', [
    {
      cam: volta(CORACAO.x, CORACAO.z, 270, 16, 6),
      alvo: [CORACAO.x, 1, CORACAO.z],
      dur: 4,
      efeito: 'tremor',
      fala: { quem: 'narrador', texto: 'As pedras rolam para longe, cada uma para um canto do mundo.' },
    },
    {
      cam: volta(CORACAO.x, CORACAO.z, 320, 30, 18),
      alvo: [CORACAO.x, 0, CORACAO.z],
      dur: 4,
      fala: { quem: 'guia', texto: 'Sem anel, sem dono. Talvez seja assim que tinha de ser.' },
    },
  ]),
  final_vigilia: cena('final_vigilia', 'A vigília do Tomo', [
    {
      cam: volta(CORACAO.x, CORACAO.z, 30, 6, 1.8),
      alvo: [CORACAO.x, 1.4, CORACAO.z],
      dur: 4,
      fala: { quem: 'guia', texto: 'Não chore, pequeno. Pedra também escuta.' },
    },
    {
      cam: volta(CLAREIRA.x, CLAREIRA.z, 120, 10, 3),
      alvo: [CLAREIRA.x + 2, 1.5, CLAREIRA.z + 3],
      dur: 4,
      efeito: 'clarao',
      fala: { quem: 'narrador', texto: 'Na clareira, uma estátua do Velho Tomo aponta o caminho para quem acaba de nascer.' },
    },
  ]),
};

// ---------- Epílogo: uma linha por aldeia e uma do Eco ----------

export const EPILOGO_ALDEIA: Record<VillageId, { ficou: string; foi: string }> = {
  vale: {
    ficou: 'No Vale, a Mestra Trigal enterrou o fragmento no meio do trigal. Dizem que ali o trigo cresce em espiral.',
    foi: 'O Vale deu a sua pedra. Em troca, a Mestra Trigal plantou uma árvore no lugar. Ela cresce torta, rindo do vento.',
  },
  geada: {
    ficou: 'Na Geada, o Nevasco guardou a pedra no fundo do lago. Toda aurora, ele desce para dar boa-noite a ela.',
    foi: 'A Geada deu a sua pedra, e o Nevasco aprendeu a sorrir sem se esconder. Quase.',
  },
  oasis: {
    ficou: 'No Oásis, a Zaira pendurou o fragmento na lanterna mais alta. As caravanas se guiam por ele.',
    foi: 'O Oásis deu a sua pedra. A Zaira acende uma lanterna a mais toda noite, para quem partiu.',
  },
};

export const EPILOGO_ECO: Record<'poupado' | 'dissipado' | 'misto', string> = {
  poupado: 'O Eco, poupado duas vezes, aprendeu que nem todo brilho é para comer.',
  dissipado: 'Do Eco, não sobrou nem sombra. Às vezes a clareira fica quieta demais.',
  misto: 'O Eco foi poupado uma vez e dissipado outra. Ninguém sabe se o que sobrou dele lembra de qual.',
};

// ---------- Missões ----------

const q = (d: QuestDef): QuestDef => d;

export const QUESTS_HISTORIA: QuestDef[] = [
  // ---------- Ato 4: Os Ecos ----------
  q({
    id: 'c4_silencio',
    title: 'O silêncio depois',
    kind: 'campanha',
    act: 4,
    giver: 'guia',
    summary: 'Vigie a Fenda fechada à noite (das 20h às 4h).',
    intro: 'Verdelume respira… mas escute. Tem um zumbido no fundo de tudo. Vá até onde a Fenda fechou, de noite, e me conte o que vê.',
    done: 'Um eco do Vazio… pequeno e com medo. Então ele não sumiu de todo.',
    objective: { type: 'vigiar', x: 146, z: -140, radius: 14, label: 'A Fenda fechada', de: 20, ate: 4 },
    rewards: { xp: 300, brilhos: 120 },
    requires: ['c3_vazio'],
    cena: { fim: 'eco_foge' },
  }),
  q({
    id: 'c4_circulo',
    title: 'O Círculo antigo',
    kind: 'campanha',
    act: 4,
    giver: 'guia',
    summary: 'Leia as pedras da Ruína do Oeste.',
    intro: 'Tem uma coisa que eu nunca te contei. Antes dos guardiões, havia um Círculo. As pedras da Ruína do Oeste lembram. Vá ler.',
    done: 'Sete pedras. Três foram parar nas aldeias, como herança. As outras… no Coração. Leve a receita da torta de mel: no Vale, quem chega com torta é ouvido.',
    objective: { type: 'explorar', x: -160, z: 50, radius: 10, label: 'Pedras da Ruína do Oeste' },
    rewards: { xp: 320, brilhos: 120, skillPoints: 1, receita: 'tortaMel' },
    requires: ['c4_silencio'],
    cena: { fim: 'pedras_acendem' },
  }),
  q({
    id: 'c4_vale',
    title: 'A pedra do trigal',
    kind: 'campanha',
    act: 4,
    giver: 'trigal',
    summary: 'Cozinhe uma Torta de mel para a mesa da colheita.',
    intro: 'A pedra? Ela está com o Vale há seis gerações. Antes de falar nela, sente à mesa com a gente. Traga uma torta de mel feita por você.',
    done: 'Quem cozinha para o Vale é do Vale. Agora, sobre a pedra…',
    objective: { type: 'cozinhar', receita: 'tortaMel', count: 1 },
    rewards: { xp: 260, brilhos: 100, rep: { vale: 8 }, afinidade: { trigal: 6 } },
    requires: ['c4_circulo'],
    choice: {
      prompt: 'O fragmento protege o trigal desde a minha avó. Ele fica aqui, ou vai com você para o Círculo?',
      options: [
        { label: 'Fica no Vale', reply: 'Obrigada por entender. O Vale vai cuidar bem dela.', rewards: { xp: 0, brilhos: 0, rep: { vale: 10 } } },
        {
          label: 'Vai para o Círculo',
          reply: 'Leve. Se é para o mundo inteiro ficar bem, o trigal aguenta.',
          rewards: { xp: 60, brilhos: 0, items: [['runaForca2', 1]] },
        },
      ],
    },
  }),
  q({
    id: 'c4_geada',
    title: 'A pedra do lago',
    kind: 'campanha',
    act: 4,
    giver: 'nevasco',
    summary: 'Veja a aurora no lago congelado com o Nevasco (das 22h às 3h).',
    intro: 'Hm. A pedra fica no fundo do lago. Só falo dela debaixo da aurora. Me encontre lá, de noite.',
    done: 'Hm. Bonito, não é? Pois é. Agora decida.',
    objective: { type: 'vigiar', x: 60, z: -175, radius: 16, label: 'Lago Congelado', de: 22, ate: 3 },
    rewards: { xp: 260, brilhos: 100, rep: { geada: 8 }, afinidade: { nevasco: 6 } },
    requires: ['c4_circulo'],
    cena: { fim: 'aurora_lago' },
    choice: {
      prompt: 'A pedra segura o gelo no lugar. Fica no lago ou vai com você?',
      options: [
        { label: 'Fica no lago', reply: 'Hm. Bom. O lago agradece.', rewards: { xp: 0, brilhos: 0, rep: { geada: 10 } } },
        { label: 'Vai para o Círculo', reply: 'Hm. Então vai. Cuide dela como a gente cuidou.', rewards: { xp: 60, brilhos: 0, items: [['runaCasca2', 1]] } },
      ],
    },
  }),
  q({
    id: 'c4_oasis',
    title: 'A pedra das dunas',
    kind: 'campanha',
    act: 4,
    giver: 'zaira',
    turnIn: 'zaira',
    summary: 'Leve a Velha Sarça, guardiã da pedra, até o Oásis.',
    intro: 'A pedra está com a Velha Sarça, que mora sozinha nas dunas. Ela não anda mais sozinha. Traga-a até aqui, e conversamos as três: eu, ela e você.',
    done: 'Sarça, sente aqui na sombra. Pronto. Agora a pergunta que importa…',
    objective: { type: 'escoltar', who: 'Velha Sarça', fromX: 30, fromZ: 150, to: 'oasis' },
    rewards: { xp: 260, brilhos: 100, rep: { oasis: 8 }, afinidade: { zaira: 6 } },
    requires: ['c4_circulo'],
    choice: {
      prompt: 'A Sarça diz que a pedra guia as caravanas. Fica no Oásis ou vai para o Círculo?',
      options: [
        { label: 'Fica no Oásis', reply: 'As caravanas vão agradecer. E eu também.', rewards: { xp: 0, brilhos: 0, rep: { oasis: 10 } } },
        {
          label: 'Vai para o Círculo',
          reply: 'A Sarça sorriu. Disse que esperou a vida toda por alguém para levar.',
          rewards: { xp: 60, brilhos: 0, items: [['runaMare2', 1]] },
        },
      ],
    },
  }),
  q({
    id: 'c4_eco',
    title: 'O Eco faminto',
    kind: 'campanha',
    act: 4,
    giver: 'guia',
    summary: 'Ache o Eco na campina da Fenda, à noite (das 19h às 5h).',
    intro: 'As flores da campina estão apagando, uma por noite. É o Eco, comendo brilho. Vá até lá. O que fazer com ele… você decide.',
    done: 'Você voltou. E o Eco?',
    objective: { type: 'vigiar', x: -38, z: 34, radius: 12, label: 'Campina da Fenda', de: 19, ate: 5 },
    rewards: { xp: 280, brilhos: 110 },
    requires: ['c4_circulo'],
    cena: { fim: 'eco_campina' },
    choice: {
      prompt: 'O Eco treme na sua frente, com fome e com frio. O que você faz?',
      options: [
        {
          label: 'Poupar o Eco',
          reply: 'Ele fugiu, mas olhou para trás. Isso quer dizer alguma coisa.',
          rewards: { xp: 0, brilhos: 0, afinidade: { guia: 4 } },
        },
        { label: 'Dissipar o Eco', reply: 'Virou fumaça. As flores vão voltar a brilhar. Espero que tenha sido o certo.', rewards: { xp: 80, brilhos: 0 } },
      ],
    },
  }),
  // ---------- Ato 5: O Coração de Verdelume ----------
  q({
    id: 'c5_chamado',
    title: 'O chamado',
    kind: 'campanha',
    act: 5,
    giver: 'guia',
    summary: 'Acenda o totem da Ruína do Sul.',
    intro: 'As pedras que sobraram estão no Coração, debaixo da Ruína do Sul, lá longe. Sinto ele bater daqui. Acenda o totem de lá.',
    done: 'Você sentiu? Tum… tum… Ele sabe que você está chegando.',
    objective: { type: 'totem', totem: 'ruinaSul' },
    rewards: { xp: 400, brilhos: 160 },
    requires: ['c4_vale', 'c4_geada', 'c4_oasis', 'c4_eco'],
    minLevel: 24,
    cena: { fim: 'chamado' },
  }),
  q({
    id: 'c5_eco2',
    title: 'O Eco cresceu',
    kind: 'campanha',
    act: 5,
    giver: 'guia',
    summary: 'Acalme 8 selvagens agitados pelo Eco (nível 18 ou mais).',
    intro: 'O Eco voltou, maior. Por onde ele passa, os selvagens ficam agitados. Acalme oito, e ele vai aparecer para ver quem foi.',
    done: 'Ele veio, não veio? Dá para ver no seu olho.',
    objective: { type: 'cacar', count: 8, minLevel: 18 },
    rewards: { xp: 420, brilhos: 160 },
    requires: ['c5_chamado'],
    choice: {
      prompt: 'O Eco está do tamanho de um lobo agora, e não foge. O que você faz desta vez?',
      options: [
        {
          label: 'Poupar de novo',
          reply: 'Ele sentou. Como um bicho que não sabe o que é carinho, mas quer saber.',
          rewards: { xp: 0, brilhos: 0, afinidade: { guia: 4 } },
        },
        { label: 'Dissipar', reply: 'Mais fumaça. Mas o zumbido não parou de todo.', rewards: { xp: 100, brilhos: 0 } },
      ],
    },
  }),
  q({
    id: 'c5_aliados',
    title: 'Quem vem junto',
    kind: 'campanha',
    act: 5,
    giver: 'guia',
    summary: 'Tenha um companheiro selvagem ao seu lado.',
    intro: 'Ninguém desce ao Coração sozinho. Nem eu desci, da primeira vez. Ajude um selvagem e traga ele com você.',
    done: 'Olha só, um amigo. Agora sim.',
    objective: { type: 'companheiro' },
    rewards: { xp: 300, brilhos: 120, skillPoints: 1 },
    requires: ['c5_chamado'],
  }),
  q({
    id: 'c5_vazio',
    title: 'A sombra inteira',
    kind: 'campanha',
    act: 5,
    giver: 'guia',
    summary: 'Vença o Vazio mais uma vez, na Fenda.',
    intro: 'Os Ecos se juntaram de novo, onde a Fenda era. O Vazio tem corpo outra vez. Vá, e volte. É tudo o que eu peço, de novo.',
    done: 'Ele caiu. E o Coração bateu mais forte. Está na hora.',
    objective: { type: 'chefe', boss: 'vazio' },
    rewards: { xp: 900, brilhos: 500, skillPoints: 2 },
    requires: ['c5_eco2', 'c5_aliados'],
    minLevel: 26,
    cena: { inicio: 'sombra_inteira' },
  }),
  q({
    id: 'c5_coracao',
    title: 'O Coração de Verdelume',
    kind: 'campanha',
    act: 5,
    giver: 'guia',
    summary: 'Chegue ao Coração de Verdelume, debaixo da Ruína do Sul.',
    intro: 'Eu vou com você até a porta. Lá dentro, a escolha é sua. Sempre foi.',
    done: 'Está feito. Qualquer que seja o caminho, foi você que escolheu. E eu tenho orgulho.',
    objective: { type: 'explorar', x: 296, z: 348, radius: 10, label: 'O Coração de Verdelume' },
    rewards: { xp: 1200, brilhos: 800, skillPoints: 3, rep: { vale: 10, geada: 10, oasis: 10 } },
    requires: ['c5_vazio'],
    choice: {
      prompt: 'O Coração bate na sua frente. As pedras esperam. O Tomo espera. O que Verdelume vai ser?',
      options: [
        {
          label: 'Restaurar o Círculo',
          reply: 'As pedras obedecem. O anel se fecha.',
          rewards: { xp: 0, brilhos: 0, afinidade: { guia: 10 } },
          cond: 'fragmentosMuitos',
          final: 'circulo',
        },
        {
          label: 'Acolher o Eco',
          reply: 'O Eco chega perto. Você abre espaço. Ele entra.',
          rewards: { xp: 0, brilhos: 0 },
          cond: 'ecoPoupadoSempre',
          final: 'eco',
        },
        {
          label: 'Deixar o Círculo partido',
          reply: 'Você solta as pedras. Cada uma rola para um lado.',
          rewards: { xp: 0, brilhos: 300 },
          cond: 'fragmentosPoucos',
          final: 'liberdade',
        },
        { label: 'Deixar o Tomo selar', reply: 'O Tomo segura a sua mão, sorri, e dá um passo à frente.', rewards: { xp: 0, brilhos: 0 }, final: 'vigilia' },
      ],
    },
  }),
];
