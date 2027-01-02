import type { NpcId } from './npcs';
import type { VillageId } from './places';
import type { QuestDef } from './quests';

import { L, ativarTextos } from '../i18n';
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
  circulo: { id: 'circulo', nome: L('historia.historia.finais.circulo.nome'), resumo: L('historia.historia.finais.circulo.resumo'), cena: 'final_circulo' },
  eco: { id: 'eco', nome: L('historia.historia.finais.eco.nome'), resumo: L('historia.historia.finais.eco.resumo'), cena: 'final_eco' },
  liberdade: {
    id: 'liberdade',
    nome: L('historia.historia.finais.liberdade.nome'),
    resumo: L('historia.historia.finais.liberdade.resumo'),
    cena: 'final_liberdade',
  },
  vigilia: {
    id: 'vigilia',
    nome: L('historia.historia.finais.vigilia.nome'),
    resumo: L('historia.historia.finais.vigilia.resumo'),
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
  eco_foge: cena('eco_foge', L('historia.historia.cenas.eco_foge.nome'), [
    {
      cam: volta(FENDA.x, FENDA.z, 200, 22, 9),
      alvo: [FENDA.x, 1, FENDA.z],
      dur: 3,
      fala: { quem: 'narrador', texto: L('historia.historia.cenas.eco_foge.0.fala.texto') },
    },
    { cam: volta(FENDA.x, FENDA.z, 240, 9, 2.5), alvo: [FENDA.x + 2, 0.6, FENDA.z + 1], dur: 3, fala: { quem: 'eco', texto: '…' }, efeito: 'escurecer' },
    {
      cam: volta(FENDA.x, FENDA.z, 300, 14, 4),
      alvo: [FENDA.x + 9, 0.6, FENDA.z + 6],
      dur: 2.5,
      fala: { quem: 'narrador', texto: L('historia.historia.cenas.eco_foge.2.fala.texto') },
    },
  ]),
  pedras_acendem: cena('pedras_acendem', L('historia.historia.cenas.pedras_acendem.nome'), [
    {
      cam: volta(RUINA_OESTE.x, RUINA_OESTE.z, 90, 16, 6),
      alvo: [RUINA_OESTE.x, 1.5, RUINA_OESTE.z],
      dur: 3,
      fala: { quem: 'narrador', texto: L('historia.historia.cenas.pedras_acendem.0.fala.texto') },
    },
    {
      cam: volta(RUINA_OESTE.x, RUINA_OESTE.z, 140, 6, 2),
      alvo: [RUINA_OESTE.x, 1.2, RUINA_OESTE.z],
      dur: 3,
      efeito: 'clarao',
      fala: { quem: 'guia', texto: L('historia.historia.cenas.pedras_acendem.1.fala.texto') },
    },
  ]),
  aurora_lago: cena('aurora_lago', L('historia.historia.cenas.aurora_lago.nome'), [
    {
      cam: volta(LAGO.x, LAGO.z, 20, 24, 3),
      alvo: [LAGO.x, 14, LAGO.z - 30],
      dur: 4,
      efeito: 'aurora',
      fala: { quem: 'nevasco', texto: L('historia.historia.cenas.aurora_lago.0.fala.texto') },
    },
    {
      cam: volta(LAGO.x, LAGO.z, 60, 8, 2),
      alvo: [LAGO.x, 1, LAGO.z],
      dur: 3,
      fala: { quem: 'nevasco', texto: L('historia.historia.cenas.aurora_lago.1.fala.texto') },
    },
  ]),
  eco_campina: cena('eco_campina', L('historia.historia.cenas.eco_campina.nome'), [
    {
      cam: volta(CAMPINA.x, CAMPINA.z, 180, 14, 5),
      alvo: [CAMPINA.x, 0.8, CAMPINA.z],
      dur: 3,
      efeito: 'escurecer',
      fala: { quem: 'narrador', texto: L('historia.historia.cenas.eco_campina.0.fala.texto') },
    },
    {
      cam: volta(CAMPINA.x, CAMPINA.z, 220, 5, 1.2),
      alvo: [CAMPINA.x, 0.6, CAMPINA.z],
      dur: 3,
      fala: { quem: 'eco', texto: L('historia.historia.cenas.eco_campina.1.fala.texto') },
    },
  ]),
  chamado: cena('chamado', L('historia.historia.cenas.chamado.nome'), [
    {
      cam: volta(RUINA_SUL.x, RUINA_SUL.z, 0, 30, 14),
      alvo: [RUINA_SUL.x, 2, RUINA_SUL.z],
      dur: 4,
      fala: { quem: 'narrador', texto: L('historia.historia.cenas.chamado.0.fala.texto') },
    },
    { cam: volta(CORACAO.x, CORACAO.z, 45, 10, 3), alvo: [CORACAO.x, 1, CORACAO.z], dur: 3, efeito: 'tremor' },
  ]),
  sombra_inteira: cena('sombra_inteira', L('historia.historia.cenas.sombra_inteira.nome'), [
    {
      cam: volta(FENDA.x, FENDA.z, 180, 26, 12),
      alvo: [FENDA.x, 4, FENDA.z],
      dur: 3,
      efeito: 'tremor',
      fala: { quem: 'narrador', texto: L('historia.historia.cenas.sombra_inteira.0.fala.texto') },
    },
    {
      cam: volta(FENDA.x, FENDA.z, 200, 12, 3),
      alvo: [FENDA.x, 3, FENDA.z],
      dur: 3,
      fala: { quem: 'guia', texto: L('historia.historia.cenas.sombra_inteira.1.fala.texto') },
    },
  ]),
  final_circulo: cena('final_circulo', L('historia.historia.cenas.final_circulo.nome'), [
    {
      cam: volta(CORACAO.x, CORACAO.z, 0, 18, 8),
      alvo: [CORACAO.x, 1, CORACAO.z],
      dur: 4,
      efeito: 'clarao',
      fala: { quem: 'narrador', texto: L('historia.historia.cenas.final_circulo.0.fala.texto') },
    },
    {
      cam: volta(CORACAO.x, CORACAO.z, 90, 7, 2),
      alvo: [CORACAO.x, 1.5, CORACAO.z],
      dur: 4,
      fala: { quem: 'guia', texto: L('historia.historia.cenas.final_circulo.1.fala.texto') },
    },
  ]),
  final_eco: cena('final_eco', L('historia.historia.cenas.final_eco.nome'), [
    {
      cam: volta(CORACAO.x, CORACAO.z, 180, 8, 2),
      alvo: [CORACAO.x, 0.6, CORACAO.z],
      dur: 4,
      fala: { quem: 'eco', texto: L('historia.historia.cenas.final_eco.0.fala.texto') },
    },
    {
      cam: volta(CLAREIRA.x, CLAREIRA.z, 45, 12, 4),
      alvo: [CLAREIRA.x, 0.6, CLAREIRA.z],
      dur: 4,
      fala: { quem: 'narrador', texto: L('historia.historia.cenas.final_eco.1.fala.texto') },
    },
  ]),
  final_liberdade: cena('final_liberdade', L('historia.historia.cenas.final_liberdade.nome'), [
    {
      cam: volta(CORACAO.x, CORACAO.z, 270, 16, 6),
      alvo: [CORACAO.x, 1, CORACAO.z],
      dur: 4,
      efeito: 'tremor',
      fala: { quem: 'narrador', texto: L('historia.historia.cenas.final_liberdade.0.fala.texto') },
    },
    {
      cam: volta(CORACAO.x, CORACAO.z, 320, 30, 18),
      alvo: [CORACAO.x, 0, CORACAO.z],
      dur: 4,
      fala: { quem: 'guia', texto: L('historia.historia.cenas.final_liberdade.1.fala.texto') },
    },
  ]),
  final_vigilia: cena('final_vigilia', L('historia.historia.cenas.final_vigilia.nome'), [
    {
      cam: volta(CORACAO.x, CORACAO.z, 30, 6, 1.8),
      alvo: [CORACAO.x, 1.4, CORACAO.z],
      dur: 4,
      fala: { quem: 'guia', texto: L('historia.historia.cenas.final_vigilia.0.fala.texto') },
    },
    {
      cam: volta(CLAREIRA.x, CLAREIRA.z, 120, 10, 3),
      alvo: [CLAREIRA.x + 2, 1.5, CLAREIRA.z + 3],
      dur: 4,
      efeito: 'clarao',
      fala: { quem: 'narrador', texto: L('historia.historia.cenas.final_vigilia.1.fala.texto') },
    },
  ]),
};

// ---------- Epílogo: uma linha por aldeia e uma do Eco ----------

export const EPILOGO_ALDEIA: Record<VillageId, { ficou: string; foi: string }> = {
  vale: {
    ficou: L('historia.historia.epilogoAldeia.vale.ficou'),
    foi: L('historia.historia.epilogoAldeia.vale.foi'),
  },
  geada: {
    ficou: L('historia.historia.epilogoAldeia.geada.ficou'),
    foi: L('historia.historia.epilogoAldeia.geada.foi'),
  },
  oasis: {
    ficou: L('historia.historia.epilogoAldeia.oasis.ficou'),
    foi: L('historia.historia.epilogoAldeia.oasis.foi'),
  },
};

export const EPILOGO_ECO: Record<'poupado' | 'dissipado' | 'misto', string> = {
  poupado: L('historia.historia.epilogoEco.poupado'),
  dissipado: L('historia.historia.epilogoEco.dissipado'),
  misto: L('historia.historia.epilogoEco.misto'),
};

// ---------- Missões ----------

const q = (d: QuestDef): QuestDef => d;

export const QUESTS_HISTORIA: QuestDef[] = [
  // ---------- Ato 4: Os Ecos ----------
  q({
    id: 'c4_silencio',
    title: L('historia.historia.questsHistoria.c4_silencio.title'),
    kind: 'campanha',
    act: 4,
    giver: 'guia',
    summary: L('historia.historia.questsHistoria.c4_silencio.summary'),
    intro: L('historia.historia.questsHistoria.c4_silencio.intro'),
    done: L('historia.historia.questsHistoria.c4_silencio.done'),
    objective: { type: 'vigiar', x: 146, z: -140, radius: 14, label: L('historia.historia.questsHistoria.c4_silencio.objective.label'), de: 20, ate: 4 },
    rewards: { xp: 300, brilhos: 120 },
    requires: ['c3_vazio'],
    cena: { fim: 'eco_foge' },
  }),
  q({
    id: 'c4_circulo',
    title: L('historia.historia.questsHistoria.c4_circulo.title'),
    kind: 'campanha',
    act: 4,
    giver: 'guia',
    summary: L('historia.historia.questsHistoria.c4_circulo.summary'),
    intro: L('historia.historia.questsHistoria.c4_circulo.intro'),
    done: L('historia.historia.questsHistoria.c4_circulo.done'),
    objective: { type: 'explorar', x: -160, z: 50, radius: 10, label: L('historia.historia.questsHistoria.c4_circulo.objective.label') },
    rewards: { xp: 320, brilhos: 120, skillPoints: 1, receita: 'tortaMel' },
    requires: ['c4_silencio'],
    cena: { fim: 'pedras_acendem' },
  }),
  q({
    id: 'c4_vale',
    title: L('historia.historia.questsHistoria.c4_vale.title'),
    kind: 'campanha',
    act: 4,
    giver: 'trigal',
    summary: L('historia.historia.questsHistoria.c4_vale.summary'),
    intro: L('historia.historia.questsHistoria.c4_vale.intro'),
    done: L('historia.historia.questsHistoria.c4_vale.done'),
    objective: { type: 'cozinhar', receita: 'tortaMel', count: 1 },
    rewards: { xp: 260, brilhos: 100, rep: { vale: 8 }, afinidade: { trigal: 6 } },
    requires: ['c4_circulo'],
    choice: {
      prompt: L('historia.historia.questsHistoria.c4_vale.choice.prompt'),
      options: [
        {
          label: L('historia.historia.questsHistoria.c4_vale.choice.options.0.label'),
          reply: L('historia.historia.questsHistoria.c4_vale.choice.options.0.reply'),
          rewards: { xp: 0, brilhos: 0, rep: { vale: 10 } },
        },
        {
          label: L('historia.historia.questsHistoria.c4_vale.choice.options.1.label'),
          reply: L('historia.historia.questsHistoria.c4_vale.choice.options.1.reply'),
          rewards: { xp: 60, brilhos: 0, items: [['runaForca2', 1]] },
        },
      ],
    },
  }),
  q({
    id: 'c4_geada',
    title: L('historia.historia.questsHistoria.c4_geada.title'),
    kind: 'campanha',
    act: 4,
    giver: 'nevasco',
    summary: L('historia.historia.questsHistoria.c4_geada.summary'),
    intro: L('historia.historia.questsHistoria.c4_geada.intro'),
    done: L('historia.historia.questsHistoria.c4_geada.done'),
    objective: { type: 'vigiar', x: 60, z: -175, radius: 16, label: L('historia.historia.questsHistoria.c4_geada.objective.label'), de: 22, ate: 3 },
    rewards: { xp: 260, brilhos: 100, rep: { geada: 8 }, afinidade: { nevasco: 6 } },
    requires: ['c4_circulo'],
    cena: { fim: 'aurora_lago' },
    choice: {
      prompt: L('historia.historia.questsHistoria.c4_geada.choice.prompt'),
      options: [
        {
          label: L('historia.historia.questsHistoria.c4_geada.choice.options.0.label'),
          reply: L('historia.historia.questsHistoria.c4_geada.choice.options.0.reply'),
          rewards: { xp: 0, brilhos: 0, rep: { geada: 10 } },
        },
        {
          label: L('historia.historia.questsHistoria.c4_geada.choice.options.1.label'),
          reply: L('historia.historia.questsHistoria.c4_geada.choice.options.1.reply'),
          rewards: { xp: 60, brilhos: 0, items: [['runaCasca2', 1]] },
        },
      ],
    },
  }),
  q({
    id: 'c4_oasis',
    title: L('historia.historia.questsHistoria.c4_oasis.title'),
    kind: 'campanha',
    act: 4,
    giver: 'zaira',
    turnIn: 'zaira',
    summary: L('historia.historia.questsHistoria.c4_oasis.summary'),
    intro: L('historia.historia.questsHistoria.c4_oasis.intro'),
    done: L('historia.historia.questsHistoria.c4_oasis.done'),
    objective: { type: 'escoltar', who: L('historia.historia.questsHistoria.c4_oasis.objective.who'), fromX: 30, fromZ: 150, to: 'oasis' },
    rewards: { xp: 260, brilhos: 100, rep: { oasis: 8 }, afinidade: { zaira: 6 } },
    requires: ['c4_circulo'],
    choice: {
      prompt: L('historia.historia.questsHistoria.c4_oasis.choice.prompt'),
      options: [
        {
          label: L('historia.historia.questsHistoria.c4_oasis.choice.options.0.label'),
          reply: L('historia.historia.questsHistoria.c4_oasis.choice.options.0.reply'),
          rewards: { xp: 0, brilhos: 0, rep: { oasis: 10 } },
        },
        {
          label: L('historia.historia.questsHistoria.c4_oasis.choice.options.1.label'),
          reply: L('historia.historia.questsHistoria.c4_oasis.choice.options.1.reply'),
          rewards: { xp: 60, brilhos: 0, items: [['runaMare2', 1]] },
        },
      ],
    },
  }),
  q({
    id: 'c4_eco',
    title: L('historia.historia.questsHistoria.c4_eco.title'),
    kind: 'campanha',
    act: 4,
    giver: 'guia',
    summary: L('historia.historia.questsHistoria.c4_eco.summary'),
    intro: L('historia.historia.questsHistoria.c4_eco.intro'),
    done: L('historia.historia.questsHistoria.c4_eco.done'),
    objective: { type: 'vigiar', x: -38, z: 34, radius: 12, label: L('historia.historia.questsHistoria.c4_eco.objective.label'), de: 19, ate: 5 },
    rewards: { xp: 280, brilhos: 110 },
    requires: ['c4_circulo'],
    cena: { fim: 'eco_campina' },
    choice: {
      prompt: L('historia.historia.questsHistoria.c4_eco.choice.prompt'),
      options: [
        {
          label: L('historia.historia.questsHistoria.c4_eco.choice.options.0.label'),
          reply: L('historia.historia.questsHistoria.c4_eco.choice.options.0.reply'),
          rewards: { xp: 0, brilhos: 0, afinidade: { guia: 4 } },
        },
        {
          label: L('historia.historia.questsHistoria.c4_eco.choice.options.1.label'),
          reply: L('historia.historia.questsHistoria.c4_eco.choice.options.1.reply'),
          rewards: { xp: 80, brilhos: 0 },
        },
      ],
    },
  }),
  // ---------- Ato 5: O Coração de Verdelume ----------
  q({
    id: 'c5_chamado',
    title: L('historia.historia.questsHistoria.c5_chamado.title'),
    kind: 'campanha',
    act: 5,
    giver: 'guia',
    summary: L('historia.historia.questsHistoria.c5_chamado.summary'),
    intro: L('historia.historia.questsHistoria.c5_chamado.intro'),
    done: L('historia.historia.questsHistoria.c5_chamado.done'),
    objective: { type: 'totem', totem: 'ruinaSul' },
    rewards: { xp: 400, brilhos: 160 },
    requires: ['c4_vale', 'c4_geada', 'c4_oasis', 'c4_eco'],
    minLevel: 24,
    cena: { fim: 'chamado' },
  }),
  q({
    id: 'c5_eco2',
    title: L('historia.historia.questsHistoria.c5_eco2.title'),
    kind: 'campanha',
    act: 5,
    giver: 'guia',
    summary: L('historia.historia.questsHistoria.c5_eco2.summary'),
    intro: L('historia.historia.questsHistoria.c5_eco2.intro'),
    done: L('historia.historia.questsHistoria.c5_eco2.done'),
    objective: { type: 'cacar', count: 8, minLevel: 18 },
    rewards: { xp: 420, brilhos: 160 },
    requires: ['c5_chamado'],
    choice: {
      prompt: L('historia.historia.questsHistoria.c5_eco2.choice.prompt'),
      options: [
        {
          label: L('historia.historia.questsHistoria.c5_eco2.choice.options.0.label'),
          reply: L('historia.historia.questsHistoria.c5_eco2.choice.options.0.reply'),
          rewards: { xp: 0, brilhos: 0, afinidade: { guia: 4 } },
        },
        {
          label: L('historia.historia.questsHistoria.c5_eco2.choice.options.1.label'),
          reply: L('historia.historia.questsHistoria.c5_eco2.choice.options.1.reply'),
          rewards: { xp: 100, brilhos: 0 },
        },
      ],
    },
  }),
  q({
    id: 'c5_aliados',
    title: L('historia.historia.questsHistoria.c5_aliados.title'),
    kind: 'campanha',
    act: 5,
    giver: 'guia',
    summary: L('historia.historia.questsHistoria.c5_aliados.summary'),
    intro: L('historia.historia.questsHistoria.c5_aliados.intro'),
    done: L('historia.historia.questsHistoria.c5_aliados.done'),
    objective: { type: 'companheiro' },
    rewards: { xp: 300, brilhos: 120, skillPoints: 1 },
    requires: ['c5_chamado'],
  }),
  q({
    id: 'c5_vazio',
    title: L('historia.historia.questsHistoria.c5_vazio.title'),
    kind: 'campanha',
    act: 5,
    giver: 'guia',
    summary: L('historia.historia.questsHistoria.c5_vazio.summary'),
    intro: L('historia.historia.questsHistoria.c5_vazio.intro'),
    done: L('historia.historia.questsHistoria.c5_vazio.done'),
    objective: { type: 'chefe', boss: 'vazio' },
    rewards: { xp: 900, brilhos: 500, skillPoints: 2 },
    requires: ['c5_eco2', 'c5_aliados'],
    minLevel: 26,
    cena: { inicio: 'sombra_inteira' },
  }),
  q({
    id: 'c5_coracao',
    title: L('historia.historia.questsHistoria.c5_coracao.title'),
    kind: 'campanha',
    act: 5,
    giver: 'guia',
    summary: L('historia.historia.questsHistoria.c5_coracao.summary'),
    intro: L('historia.historia.questsHistoria.c5_coracao.intro'),
    done: L('historia.historia.questsHistoria.c5_coracao.done'),
    objective: { type: 'explorar', x: 296, z: 348, radius: 10, label: L('historia.historia.questsHistoria.c5_coracao.objective.label') },
    rewards: { xp: 1200, brilhos: 800, skillPoints: 3, rep: { vale: 10, geada: 10, oasis: 10 } },
    requires: ['c5_vazio'],
    choice: {
      prompt: L('historia.historia.questsHistoria.c5_coracao.choice.prompt'),
      options: [
        {
          label: L('historia.historia.questsHistoria.c5_coracao.choice.options.0.label'),
          reply: L('historia.historia.questsHistoria.c5_coracao.choice.options.0.reply'),
          rewards: { xp: 0, brilhos: 0, afinidade: { guia: 10 } },
          cond: 'fragmentosMuitos',
          final: 'circulo',
        },
        {
          label: L('historia.historia.questsHistoria.c5_coracao.choice.options.1.label'),
          reply: L('historia.historia.questsHistoria.c5_coracao.choice.options.1.reply'),
          rewards: { xp: 0, brilhos: 0 },
          cond: 'ecoPoupadoSempre',
          final: 'eco',
        },
        {
          label: L('historia.historia.questsHistoria.c5_coracao.choice.options.2.label'),
          reply: L('historia.historia.questsHistoria.c5_coracao.choice.options.2.reply'),
          rewards: { xp: 0, brilhos: 300 },
          cond: 'fragmentosPoucos',
          final: 'liberdade',
        },
        {
          label: L('historia.historia.questsHistoria.c5_coracao.choice.options.3.label'),
          reply: L('historia.historia.questsHistoria.c5_coracao.choice.options.3.reply'),
          rewards: { xp: 0, brilhos: 0 },
          final: 'vigilia',
        },
      ],
    },
  }),
];

// Fase 39: os textos destas tabelas vêm dos arquivos de tradução e acompanham a troca de idioma.
ativarTextos(
  FINAL_IDS,
  FINAIS,
  QUESTS_FRAGMENTO,
  QUESTS_ECO,
  QUEST_FINAL,
  FENDA,
  RUINA_OESTE,
  LAGO,
  CAMPINA,
  RUINA_SUL,
  CORACAO,
  CLAREIRA,
  CENAS,
  EPILOGO_ALDEIA,
  EPILOGO_ECO,
  QUESTS_HISTORIA,
);
